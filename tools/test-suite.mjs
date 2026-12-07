#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ALIGNMENT_PARAMS,
  ENGINE_VERSION,
  analyzeSample,
  alignRead,
  alleleHasHighlightedEdit,
  buildAlleleCsv,
  buildAlleleReportSvg,
  buildBaseCompositionSvg,
  buildDelInsProfileSvg,
  buildExpectedEditSummary,
  buildFileGroups,
  buildHtmlReport,
  buildIndelDistributionSvg,
  buildIndelEventsCsv,
  buildLegacyMutationSummaryCsv,
  buildLegacyPerPositionMutationCsv,
  buildMutationCsv,
  buildPrimeOutcomeSummarySvg,
  buildRefIndex,
  buildReport,
  buildSampleSummaryCsv,
  buildSettingTemplateCsv,
  buildSiteResult,
  buildSubstitutionMatrix,
  buildSummaryJson,
  buildSvgFigure,
  buildTargetCsv,
  buildTargetMatrixData,
  classifyReadPrimeDetails,
  clipByDisplayWidth,
  collectEdits,
  composeAlignments,
  computeBaseEditPurityFromAlleles,
  computeIndelBreakdownFromAlleles,
  computePngCanvasSize,
  csvEncode,
  deriveAssayFromValues,
  detectEndogenousSnpCandidates,
  gotohSemiGlobal,
  inferReadRole,
  inferSampleName,
  inputKind,
  isFastqName,
  isHiddenSystemFile,
  leftAlignStrings,
  mergeOverlappingReads,
  normalizeSettings,
  openBrowserFastqStream,
  pairMateKey,
  parseCsvLine,
  parseExpectedEdit,
  parseFastqText,
  parseFileGroupWithStreamOpener,
  parsePairedFastqIterables,
  parsePairedFastqTexts,
  parseSettingCsv,
  projectAlleleWindow,
  recomputeSampleSignal,
  releaseDpBuffers,
  reverseComplement,
  routeSampleToSites,
  safeFileName,
  sampleNumberFromName,
  sanitizeSpreadsheetFormula,
  trimTailByMott,
  wilsonCI95
} from '../src/core.js';
import { buildZipBytes } from '../src/zip.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(error?.stack || error?.message || String(error));
  }
}

// ---------------------------------------------------------------------------
// Deterministic PRNG
// ---------------------------------------------------------------------------
function makeRng(seed = 20261124) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function randomDna(rng, len) {
  const bases = ['A', 'C', 'G', 'T'];
  let out = '';
  for (let i = 0; i < len; i += 1) out += bases[Math.floor(rng() * 4)];
  return out;
}

// ---------------------------------------------------------------------------
// Independent Standalone Exact Unbanded Gotoh Semi-Global DP Oracle
// ---------------------------------------------------------------------------
function oracleGotohScoreSingleStrand(ref, read) {
  const n = ref.length;
  const m = read.length;
  const NEG = -1e9;
  const M = Array.from({ length: n + 1 }, () => new Int32Array(m + 1).fill(NEG));
  const D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1).fill(NEG));
  const I = Array.from({ length: n + 1 }, () => new Int32Array(m + 1).fill(NEG));
  for (let i = 0; i <= n; i += 1) M[i][0] = 0;
  for (let j = 0; j <= m; j += 1) M[0][j] = 0;

  let best = 0;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      D[i][j] = Math.max(
        M[i - 1][j] + ALIGNMENT_PARAMS.gapOpen,
        D[i - 1][j] + ALIGNMENT_PARAMS.gapExtend,
        I[i - 1][j] + ALIGNMENT_PARAMS.gapOpen
      );
      I[i][j] = Math.max(
        M[i][j - 1] + ALIGNMENT_PARAMS.gapOpen,
        I[i][j - 1] + ALIGNMENT_PARAMS.gapExtend,
        D[i][j - 1] + ALIGNMENT_PARAMS.gapOpen
      );
      const subst = (ref[i - 1] === 'N' || read[j - 1] === 'N')
        ? ALIGNMENT_PARAMS.neutralN
        : (ref[i - 1] === read[j - 1] ? ALIGNMENT_PARAMS.match : ALIGNMENT_PARAMS.mismatch);
      M[i][j] = Math.max(M[i - 1][j - 1], D[i - 1][j - 1], I[i - 1][j - 1]) + subst;
      if (i === n || j === m) {
        best = Math.max(best, M[i][j], D[i][j], I[i][j]);
      }
    }
  }
  return best;
}

function oracleGotohBestScore(ref, seq) {
  return Math.max(
    oracleGotohScoreSingleStrand(ref, seq),
    oracleGotohScoreSingleStrand(ref, reverseComplement(seq))
  );
}

// ---------------------------------------------------------------------------
// Strict Mathematical Conservation Invariant Checker
// ---------------------------------------------------------------------------
function assertConservationInvariants(sample, label = '') {
  const q = sample.qc;
  assert.equal(
    q.parsedRecords,
    q.passedReads + q.droppedShort + q.droppedQuality + q.droppedN + q.malformedRecords + (q.unjoinedPairs || 0) + (q.unpairedReads || 0),
    `${label}: parsedRecords conservation failed`
  );
  assert.equal(
    q.passedReads,
    q.alignedReads + q.lowIdentityReads + (q.lowCoverageReads || 0),
    `${label}: passedReads conservation failed`
  );
  assert.equal(
    q.noIndelReads + (q.anyIndelReads || 0),
    q.alignedReads,
    `${label}: indel split conservation failed`
  );
  for (const row of sample.positionRows) {
    assert.equal(
      row.refReads + row.substitutionReads + row.deletionReads,
      row.coveredReads,
      `${label} pos ${row.position}: ref+sub+del !== coveredReads`
    );
    assert.equal(
      row.A + row.C + row.G + row.T,
      row.substitutionReads,
      `${label} pos ${row.position}: A+C+G+T !== substitutionReads`
    );
    assert.ok(row.percent >= 0 && row.percent <= 100.0 + 1e-9, `${label} pos ${row.position}: percent out of bounds: ${row.percent}`);
  }
  if (q.primeSummary) {
    const pe = q.primeSummary;
    const evaluable = pe.pureIntendedReads + pe.intendedWithUnwantedReads + pe.partialIntendedReads + (pe.partialIntendedWithUnwantedReads || 0) + pe.unwantedIndelReads + pe.unwantedSubReads + pe.uneditedReads;
    assert.equal(evaluable, pe.evaluableReads ?? q.alignedReads, `${label}: Prime evaluable classification sum !== evaluableReads`);
    assert.equal(evaluable + (pe.uncoveredReads || 0), q.alignedReads, `${label}: Prime read-level classification sum !== alignedReads`);
  }
}

// ---------------------------------------------------------------------------
// Test 1: Independent Unbanded Gotoh DP Oracle Fuzz Test (250 seeded reads)
// ---------------------------------------------------------------------------
await runTest('1. Independent unbanded Gotoh DP oracle fuzz equivalence (250 reads)', () => {
  const rng = makeRng(42);
  for (let t = 0; t < 250; t += 1) {
    const refLen = 140 + Math.floor(rng() * 80); // > 120 so banded path also triggers!
    const ref = randomDna(rng, refLen);
    const refIndex = buildRefIndex(ref);
    let read = ref;
    const mode = t % 9;

    if (mode === 0) {
      // Sparse substitutions
      const arr = read.split('');
      for (let s = 0; s < 3; s += 1) {
        const p = 10 + Math.floor(rng() * (refLen - 20));
        arr[p] = arr[p] === 'A' ? 'G' : 'A';
      }
      read = arr.join('');
    } else if (mode === 1) {
      // Single contiguous deletion 1..22 bp
      const delPos = 20 + Math.floor(rng() * (refLen - 55));
      const delLen = 1 + Math.floor(rng() * 22);
      read = read.slice(0, delPos) + read.slice(delPos + delLen);
    } else if (mode === 2) {
      // Single contiguous insertion 1..22 bp
      const insPos = 20 + Math.floor(rng() * (refLen - 40));
      const insLen = 1 + Math.floor(rng() * 22);
      read = read.slice(0, insPos) + randomDna(rng, insLen) + read.slice(insPos);
    } else if (mode === 3) {
      // Balanced 1bp del + 1bp ins within 10 bp (traps naive directAlignment!)
      const p = 25 + Math.floor(rng() * (refLen - 55));
      read = read.slice(0, p) + read.slice(p + 1, p + 6) + (ref[p] === 'A' ? 'T' : 'A') + read.slice(p + 6);
    } else if (mode === 4) {
      // Homopolymer indel + substitution
      const hp = 30 + Math.floor(rng() * (refLen - 60));
      read = read.slice(0, hp) + 'AAAAAA' + read.slice(hp);
    } else if (mode === 5) {
      // Partial read (5' + 3' truncated)
      const s = 15 + Math.floor(rng() * 30);
      const e = refLen - 15 - Math.floor(rng() * 30);
      read = read.slice(s, e);
    } else if (mode === 6) {
      // 5' and 3' adapter overhangs
      read = randomDna(rng, 22) + read.slice(0, refLen - 10) + randomDna(rng, 18);
    } else if (mode === 7) {
      // Multiple indels + N bases
      const p1 = 20 + Math.floor(rng() * 30);
      const p2 = refLen - 40 - Math.floor(rng() * 20);
      read = read.slice(0, p1) + read.slice(p1 + 3, p2) + 'NN' + randomDna(rng, 4) + read.slice(p2);
    } else {
      // Random edit mix
      const arr = read.split('');
      for (let k = 0; k < 6; k += 1) {
        const p = Math.floor(rng() * arr.length);
        arr[p] = ['A', 'C', 'G', 'T', 'N'][Math.floor(rng() * 5)];
      }
      read = arr.join('');
    }

    if (rng() < 0.5) read = reverseComplement(read);

    const aln = alignRead(ref, read, refIndex);
    const expectedScore = oracleGotohBestScore(ref, read);
    assert.equal(aln.score, expectedScore, `Fuzz #${t} (mode=${mode}) score mismatch: alignRead=${aln.score} vs oracle=${expectedScore}`);
  }
});

// ---------------------------------------------------------------------------
// Test 2: Smart Filename Grouping & Sample Numbering
// ---------------------------------------------------------------------------
await runTest('2. Replicate-safe filename grouping & smart sample numbering', () => {
  const repNames = ['WT_1.fastq.gz', 'WT_2.fastq.gz', 'WT_3.fastq.gz'];
  assert.deepEqual(repNames.map((n) => inferReadRole(n, repNames)), ['single', 'single', 'single']);
  assert.deepEqual(repNames.map((n) => inferSampleName(n, repNames)), ['WT_1', 'WT_2', 'WT_3']);

  const numericSingles = ['1.fastq.gz', '2.fastq.gz'];
  assert.deepEqual(numericSingles.map((n) => inferReadRole(n, numericSingles)), ['single', 'single']);
  assert.deepEqual(numericSingles.map((n) => inferSampleName(n, numericSingles)), ['1', '2']);

  const barePaired = ['expA_1.fastq.gz', 'expA_2.fastq.gz'];
  assert.deepEqual(barePaired.map((n) => inferReadRole(n, barePaired)), ['R1', 'R2']);
  assert.deepEqual(barePaired.map((n) => inferSampleName(n, barePaired)), ['expA', 'expA']);

  const explicitPaired = ['S1_R1.fastq.gz', 'S1_R2.fastq.gz', 'S1_R3_extra.fastq.gz'];
  assert.equal(inferReadRole('S1_R1.fastq.gz', explicitPaired), 'R1');
  assert.equal(inferReadRole('S1_R2.fastq.gz', explicitPaired), 'R2');

  const groupsForcedSingle = buildFileGroups(
    [{ name: 'S1_R1.fastq.gz' }, { name: 'S1_R2.fastq.gz' }],
    { autoPair: false }
  );
  assert.equal(groupsForcedSingle.length, 2);
  assert.equal(groupsForcedSingle[0].sample, 'S1_R1');

  assert.equal(sampleNumberFromName('261124_ND1_05'), 5);
  assert.equal(sampleNumberFromName('20261124_Cox3.1_sample_12'), 12);
  assert.equal(sampleNumberFromName('S08_rep1'), 8);
  assert.equal(sampleNumberFromName('003'), 3);
});

// ---------------------------------------------------------------------------
// Test 3: Paired-End Dovetail (offset < 0), Consensus, Out-of-order & Orphans
// ---------------------------------------------------------------------------
await runTest('3. Paired-end dovetail trimming, Phred consensus, out-of-order & orphan accounting', async () => {
  const rng = makeRng(777);
  const amplicon = randomDna(rng, 120);
  const editedAmplicon = amplicon.slice(0, 59) + (amplicon[59] === 'A' ? 'G' : 'A') + amplicon.slice(60);
  const adapter3 = 'AGATCGGAAGAGCACACGTCTGAACTCCAG'; // 30 bp read-through
  const adapter5Rev = 'AGATCGGAAGAGCGTCGTGTAGGGAAAGAG'; // 30 bp rev-comp 3' read-through on R2

  const r1Lines = [];
  const r2Lines = [];
  const N = 100;
  for (let i = 0; i < N; i += 1) {
    const seq = i < 40 ? editedAmplicon : amplicon;
    const r1Full = seq + adapter3; // 150 bp reading 30 bp past 3' end
    const r2Full = reverseComplement(adapter5Rev + seq); // 150 bp reading 30 bp past 5' end
    r1Lines.push(`@DOVE:${i}`, r1Full, '+', 'I'.repeat(r1Full.length));
    r2Lines.push(`@DOVE:${i}`, r2Full, '+', 'I'.repeat(r2Full.length));
  }
  // Out-of-order pair + 1 R1 orphan + 1 R2 orphan
  const r1Out = [
    `@ORD:2`, amplicon.slice(0, 90), '+', 'I'.repeat(90),
    `@ORD:1`, amplicon.slice(0, 90), '+', 'I'.repeat(90),
    `@R1_ONLY`, amplicon.slice(0, 90), '+', 'I'.repeat(90),
    ...r1Lines
  ].join('\n') + '\n';
  const r2Out = [
    `@ORD:1`, reverseComplement(amplicon.slice(30, 120)), '+', 'I'.repeat(90),
    `@ORD:2`, reverseComplement(amplicon.slice(30, 120)), '+', 'I'.repeat(90),
    `@R2_ONLY`, reverseComplement(amplicon.slice(30, 120)), '+', 'I'.repeat(90),
    ...r2Lines
  ].join('\n') + '\n';

  const settings = normalizeSettings({ minQ: 20, minLen: 30, minIdentity: 0.85, minCoverage: 0.5, signalMode: 'substitution' });
  const parsed = parsePairedFastqTexts([r1Out], [r2Out], settings);
  assert.equal(parsed.pairStats.joinedPairs, 102);
  assert.equal(parsed.pairStats.unpairedReads, 2);
  assert.equal(parsed.estimatedRecords, 103); // pair count, NOT 206!

  // Direct dovetail consensus length check (must trim adapters cleanly to 120 bp!)
  const doveMerged = mergeOverlappingReads(amplicon + adapter3, 'I'.repeat(150), adapter5Rev + amplicon, 'I'.repeat(150));
  assert.ok(doveMerged, 'dovetail merge should succeed');
  assert.equal(doveMerged.sequence, amplicon);

  // Phred consensus discordance & boost checks
  const disc = mergeOverlappingReads('AAACCCGGGTTTAAA', 'IIIIIIIIII!IIII', 'AAACCCGGGTATAAA', 'IIIIIIIIIIIIIII');
  assert.equal(disc.sequence[10], 'A'); // higher Q ('I'=40 vs '!'=0) wins
  assert.equal(disc.sequence.charCodeAt(0) === 65, true);
  assert.equal(disc.quality.charCodeAt(10) - 33, 40);
  assert.equal(disc.quality.charCodeAt(0) - 33, 41); // concordant capped at 41

  const sample = await analyzeSample({ sample: 'dovetail', files: ['d_R1.fq', 'd_R2.fq'], roles: ['R1', 'R2'] }, parsed, amplicon, settings);
  assertConservationInvariants(sample, 'dovetail');
  const pos60 = sample.positionRows[59];
  assert.ok(Math.abs(pos60.percent - (40 / 102 * 100)) < 1e-6);
});

// ---------------------------------------------------------------------------
// Test 4: Primer-dimer rejection & Balanced Indel trap
// ---------------------------------------------------------------------------
await runTest('4. Primer-dimer minCoverage rejection & balanced 1bp del + 1bp ins accuracy', async () => {
  const rng = makeRng(101);
  const ref = randomDna(rng, 200);
  const primerDimer = ref.slice(0, 22); // 11% coverage, 100% identity
  const balancedIndel = ref.slice(0, 90) + ref.slice(91, 96) + (ref[95] === 'A' ? 'G' : 'A') + ref.slice(96); // same length 200 bp: 1bp del at 91 + 1bp ins at 96!

  const fastq = [
    '@DIMER_1', primerDimer, '+', 'I'.repeat(primerDimer.length),
    '@BAL_1', balancedIndel, '+', 'I'.repeat(balancedIndel.length),
    '@WT_1', ref, '+', 'I'.repeat(ref.length)
  ].join('\n') + '\n';

  const settings = normalizeSettings({ minQ: 20, minLen: 15, minIdentity: 0.8, minCoverage: 0.25, signalMode: 'all' });
  const parsed = parseFastqText(fastq, settings);
  const sample = await analyzeSample({ sample: 'dimer_bal', files: ['t.fq'], roles: ['single'] }, parsed, ref, settings, null, { refIndex: buildRefIndex(ref) });

  assertConservationInvariants(sample, 'dimer_bal');
  assert.equal(sample.qc.lowCoverageReads, 1);
  assert.equal(sample.qc.alignedReads, 2);
  const balAllele = sample.alleles.find((a) => a.sequence === balancedIndel);
  assert.ok(balAllele, 'balanced indel read aligned');
  assert.equal(balAllele.deletionCount, 1, 'must detect 1bp deletion instead of multi-substitution artifact');
  assert.equal(balAllele.insertionCount, 1, 'must detect 1bp insertion instead of multi-substitution artifact');
});

// ---------------------------------------------------------------------------
// Test 5: Per-Base Q Masking (minBaseQ) & N Exclusion
// ---------------------------------------------------------------------------
await runTest('5. Per-base Q masking (minBaseQ) & N-base exclusion', async () => {
  const ref = 'ACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGT';
  // Pos 20 mutated C->T with Q=5 ('&'), all other bases Q=40 ('I') -> mean Q ~39.3
  const readSeq = ref.slice(0, 19) + 'T' + ref.slice(20);
  const lowBaseQual = 'I'.repeat(19) + '&' + 'I'.repeat(ref.length - 20);
  const rawNSeq = ref.slice(0, 24) + 'N' + ref.slice(25);

  const fastq = [
    '@NOISY_1', readSeq, '+', lowBaseQual,
    '@RAW_N_1', rawNSeq, '+', 'I'.repeat(rawNSeq.length),
    '@WT_1', ref, '+', 'I'.repeat(ref.length)
  ].join('\n') + '\n';

  const settings = normalizeSettings({ minQ: 20, minBaseQ: 20, minLen: 20, minIdentity: 0.8, minCoverage: 0.5, dropN: false, signalMode: 'substitution' });
  const parsed = parseFastqText(fastq, settings);
  assert.equal(parsed.keptRecords, 3);
  assert.equal(parsed.maskedBases, 1);

  const sample = await analyzeSample({ sample: 'mask', files: ['m.fq'], roles: ['single'] }, parsed, ref, settings);
  assertConservationInvariants(sample, 'mask');
  // Pos 20: 1 masked N + 2 non-N WT -> coveredReads=2, substitutionReads=0, N=1!
  assert.equal(sample.positionRows[19].coveredReads, 2);
  assert.equal(sample.positionRows[19].N, 1);
  assert.equal(sample.positionRows[19].substitutionReads, 0);
  // Pos 25: raw N excluded even with dropN=false!
  assert.equal(sample.positionRows[24].coveredReads, 2);
  assert.equal(sample.positionRows[24].N, 1);
  assert.equal(sample.positionRows[24].substitutionReads, 0);
});

// ---------------------------------------------------------------------------
// Test 6: TALED & Cas Ground-Truth Recovery (0.000% Error)
// ---------------------------------------------------------------------------
await runTest('6. TALED double-strand (A>G/T>C) & Cas forward/reverse exact recovery', async () => {
  const ref = 'GCGGTAGTTGGAGCTGGTGGCGTAGGCAAGAGTGCCTTGACGATCTGACCGTTACCGATGGCCA';
  // Left TALE: GCGGTAGTTG (1-10), Right TALE: ACGATCTGAC (40-49), spacer 11-39
  const taleAssay = deriveAssayFromValues(ref, { type: 'tale', left: 'GCGGTAGTTG', right: 'ACGATCTGAC' }, '24,23');
  assert.equal(taleAssay.spacerRegion.start, 11);
  assert.equal(taleAssay.spacerRegion.end, 39);

  // Cas reverse-complement spacer with NGG PAM (CCC at start -> revcomp PAM NGG? Wait: ref has CGG at pos 1-3? Wait: for reverse strand PAM is 5' of spacer-RC match!)
  // ref[0..3] = 'GCGG', so RC('GCGG') = 'CCGC'; let's use spacer at pos 4..20 ('GTAGTTGGAGCTGGTGG') -> 5' PAM on forward ref[0..2]='GCG' -> let's test spacer with forward PAM 'CGG' at pos 17-19 or ref[25..27]='GGC'/'AGG':
  // Wait: ref has 'AGG' at pos 25-27 ('CGTAGG' -> pos 22-24='CGT', pos 25-27='AGG' -> forward spacer pos 5-24 = 'TAGTTGGAGCTGGTGGCGTA', PAM at pos 25-27 = 'AGG'!)
  // And for reverse-strand test: ref[1..3] = 'CGG' -> RC is 'CCG' -> wait: reverse strand 3' PAM on ref is 5'-CCN-3' BEFORE the match! Pos 1-3 is 'GCG' -> pos 14-15 'CT' -> pos 10-12 'GGA', pos 35-36 'CC' ('GCCTTG' pos 34-39, so pos 35-37='CCT' matches 5'-CCN' on forward strand -> spacer RC starts at pos 38!).
  // Actually let's test BOTH forward spacer (with AGG PAM) and reverse spacer (with 5'-CCT PAM before pos 38..54)!
  const fwdCas = deriveAssayFromValues(ref, { type: 'cas', spacer: ref.slice(3, 23), pam: 'NGG', spacerWindow: '4-8' }, '');
  assert.equal(fwdCas.details.orientation, 'forward');
  assert.equal(fwdCas.warning, ''); // ref.slice(23, 26) = 'AGG'

  const revSpacerOnRef = ref.slice(37, 57);
  const revCas = deriveAssayFromValues(ref, { type: 'cas', spacer: reverseComplement(revSpacerOnRef), pam: 'NGG', spacerWindow: '4-8' }, '');
  assert.equal(revCas.details.orientation, 'reverse');
  assert.equal(revCas.warning, ''); // ref.slice(34, 37) = 'CCT'!

  const lines = [];
  // 35 A>G at pos 24 (ref[23]='A'), 25 T>C at pos 23 (ref[22]='T'), 40 WT
  assert.equal(ref[23], 'A');
  assert.equal(ref[22], 'T');
  for (let i = 0; i < 35; i += 1) {
    const s = ref.slice(0, 23) + 'G' + ref.slice(24);
    lines.push(`@AG:${i}`, s, '+', 'I'.repeat(s.length));
  }
  for (let i = 0; i < 25; i += 1) {
    const s = ref.slice(0, 22) + 'C' + ref.slice(23);
    lines.push(`@TC:${i}`, s, '+', 'I'.repeat(s.length));
  }
  for (let i = 0; i < 40; i += 1) {
    lines.push(`@WT:${i}`, ref, '+', 'I'.repeat(ref.length));
  }

  const settings = normalizeSettings({ minQ: 20, minLen: 20, signalMode: 'substitution' });
  settings.targets = taleAssay.targets;
  const parsed = parseFastqText(lines.join('\n') + '\n', settings);
  const sample = await analyzeSample({ sample: 'taled1', files: ['taled.fq'], roles: ['single'] }, parsed, ref, settings);
  assertConservationInvariants(sample, 'taled1');
  assert.equal(sample.positionRows[23].percent, 35.0);
  assert.equal(sample.positionRows[22].percent, 25.0);

  const site = buildSiteResult([sample], { siteId: 'primary', siteName: 'TALED_Site', reference: ref, settings });
  const csv = buildSampleSummaryCsv({ sites: [site], mutationRows: site.mutationRows, qcRows: site.qcRows });
  const csvLines = csv.split('\n').map(parseCsvLine);
  const header = csvLines[0];
  const row = csvLines[1];
  assert.ok(header.includes('target_A_to_G_pct'));
  assert.ok(header.includes('target_max_indel_pct'));
  assert.ok(header.includes('read_limit_reached'));
  assert.equal(Number(row[header.indexOf('target_max_edit_pct')]), 35);
  assert.equal(Number(row[header.indexOf('target_A_to_G_pct')]), 35);
  assert.equal(Number(row[header.indexOf('target_T_to_C_pct')]), 25);
});

// ---------------------------------------------------------------------------
// Test 6b: Canonical Homopolymer Indel Left-Alignment
// ---------------------------------------------------------------------------
await runTest('6b. Canonical homopolymer indel left-alignment consistency', () => {
  const ref = 'ATGGCATACCCCCCCCCCGATCGATAGTCAGTCAGTCAGT';
  // C10 homopolymer starts at 1-based pos 9 (index 8) -> 2-bp C deletion must left-align to pos 9-10
  const delRead = 'ATGGCATACCCCCCCCGATCGATAGTCAGTCAGTCAGT';
  const alnDel = alignRead(ref, delRead);
  const edDel = collectEdits(alnDel);
  assert.equal(edDel.items.length, 1);
  assert.equal(edDel.items[0].type, 'deletion');
  assert.equal(edDel.items[0].position, 9);
  assert.equal(edDel.items[0].endPosition, 10);

  // 2-bp AT tandem repeat insertion in ATATAT -> left-aligns cleanly to pos 7
  const repRef = 'GGCCTTAATATATATGGCCAATTCCGGAATTC';
  const insRead = 'GGCCTTAATATATATATGGCCAATTCCGGAATTC';
  const alnIns = alignRead(repRef, insRead);
  const edIns = collectEdits(alnIns);
  assert.equal(edIns.items.length, 1);
  assert.equal(edIns.items[0].type, 'insertion');
  assert.equal(edIns.items[0].position, 7);
});

// ---------------------------------------------------------------------------
// Test 7: Prime Editing Event-Level & Read-Level Accuracy
// ---------------------------------------------------------------------------
await runTest('7. Prime Editing multi-base ins/del, <=100% invariant, & read-level PE quantification', async () => {
  const ref = 'ACGTTGCATGCAAGTCGATCGTACCGATGCTAGTCAGTACGATCGATGCTACGATCGTAGCTAGCATCGATCGTACGATCGATGCT';
  // Intended edits: 30insATG AND del45-47
  const primeAssay = deriveAssayFromValues(ref, {
    type: 'prime',
    primeEdits: '30insATG, del45-47',
    primeIgnore: '1-10'
  }, '');

  // Also check 52insAA is NOT collapsed into 52insA and RC primeEditedSequence works!
  const insAaModel = deriveAssayFromValues(ref, { type: 'prime', primeEdits: '52insAA' }, '');
  assert.equal(insAaModel.primeModel.intendedEdits[0].alt, 'AA');
  const rcEdited = reverseComplement(ref.slice(0, 30) + 'ATG' + ref.slice(30, 44) + ref.slice(47));
  const rcModel = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: rcEdited }, '');
  assert.equal(rcModel.primeModel.intendedEdits.length, 2);

  // Build exact synthetic read ground truth (100 reads):
  // - 40 Pure Intended (30insATG + del45-47)
  // - 10 Intended + Unwanted (30insATG + del45-47 + sub at pos 60)
  // - 10 Partial Intended (only 30insATG)
  // - 15 Unwanted Sub (30insGTA wrong seq -> must NOT count as intended!)
  // - 10 Unwanted Sub at ignored pos 5 + WT elsewhere -> must count as UNEDITED WT!
  // - 15 Pure WT
  const makePurePe = () => ref.slice(0, 30) + 'ATG' + ref.slice(30, 44) + ref.slice(47);
  const withSub = (s, pos0) => s.slice(0, pos0) + (s[pos0] === 'A' ? 'G' : 'A') + s.slice(pos0 + 1);

  const reads = [];
  for (let i = 0; i < 40; i += 1) reads.push(makePurePe());
  for (let i = 0; i < 10; i += 1) reads.push(withSub(makePurePe(), 59));
  for (let i = 0; i < 10; i += 1) reads.push(ref.slice(0, 30) + 'ATG' + ref.slice(30));
  for (let i = 0; i < 15; i += 1) reads.push(ref.slice(0, 30) + 'GTA' + ref.slice(30)); // wrong insertion!
  for (let i = 0; i < 10; i += 1) reads.push(withSub(ref, 4)); // ignored region edit
  for (let i = 0; i < 15; i += 1) reads.push(ref);

  const fastq = reads.map((s, idx) => `@PE:${idx}\n${s}\n+\n${'I'.repeat(s.length)}`).join('\n') + '\n';
  const settings = normalizeSettings({ minQ: 20, minLen: 20, signalMode: 'intended' });
  settings.targets = primeAssay.targets;
  settings.primeModel = primeAssay.primeModel;

  const parsed = parseFastqText(fastq, settings);
  const sample = await analyzeSample({ sample: 'pe1', files: ['pe.fq'], roles: ['single'] }, parsed, ref, settings);
  assertConservationInvariants(sample, 'pe1');

  const pe = sample.qc.primeSummary;
  assert.equal(pe.pureIntendedReads, 40);
  assert.equal(pe.intendedWithUnwantedReads, 10);
  assert.equal(pe.partialIntendedReads, 10);
  assert.equal(pe.unwantedIndelReads, 15); // wrong 30insGTA!
  assert.equal(pe.unwantedSubReads, 0);
  assert.equal(pe.uneditedReads, 25); // 15 WT + 10 ignored-only!
  // Pos 30 insertion percent <= 100% (40+10+10 = 60% intended, NOT 180%!)
  assert.equal(sample.positionRows[29].intendedEditReads, 60);
  assert.equal(sample.positionRows[29].unwantedEditReads, 15);
  assert.equal(sample.positionRows[29].percent, 60.0);
});

// ---------------------------------------------------------------------------
// Test 8: Allele Report SVG Alignment Projection
// ---------------------------------------------------------------------------
await runTest('8. Allele Report SVG alignment projection (reverse strand & upstream/in-window indels)', async () => {
  const ref = 'GACTAGCATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATC';
  // Upstream 3-bp deletion at pos 5-7 + target sub at pos 26
  const edited = ref.slice(0, 4) + ref.slice(7, 25) + (ref[25] === 'A' ? 'G' : 'A') + ref.slice(26);
  const rcEdited = reverseComplement(edited);
  const settings = normalizeSettings({ minQ: 20, minLen: 20, signalMode: 'all' });
  settings.targets = new Set([26]);
  const fastq = `@A1\n${rcEdited}\n+\n${'I'.repeat(rcEdited.length)}\n`;
  const parsed = parseFastqText(fastq, settings);
  const sample = await analyzeSample({ sample: 'allele_proj', files: ['a.fq'], roles: ['single'] }, parsed, ref, settings);
  const site = buildSiteResult([sample], { siteId: 'primary', siteName: 'ProjSite', reference: ref, settings });

  const allele = sample.alleles[0];
  assert.equal(allele.orientation, 'reverse');
  const range = { start: 22, end: 30 };
  const cells = projectAlleleWindow(allele, ref, range);
  const pos26Cell = cells.find((c) => c.pos === 26);
  assert.equal(pos26Cell.status, 'sub');
  assert.equal(pos26Cell.displayBase, ref[25] === 'A' ? 'G' : 'A');
  assert.equal(alleleHasHighlightedEdit(allele, site, range), true);

  const svg = buildAlleleReportSvg(site, sample);
  assert.ok(svg.includes('<svg') && svg.includes('class="mut"'));
});

// ---------------------------------------------------------------------------
// Test 9: Multi-site Setting CSV & 7-mer Auto-Routing
// ---------------------------------------------------------------------------
await runTest('9. Multi-site Setting CSV preservation & 7-mer auto-routing', () => {
  const rng = makeRng(909);
  const refA = randomDna(rng, 100);
  const refB = randomDna(rng, 100);
  const refC = randomDna(rng, 100);
  const spacerA = refA.slice(20, 40);
  const pamA = refA.slice(40, 43);

  const csv = [
    'site_name,reference_amplicon_sequence,target_positions,assay_type,spacer_sequence,pam_sequence,spacer_window,tale_left_sequence,tale_right_sequence,prime_intended_edits,sample_start,sample_end',
    `SiteA,${refA},,cas,${spacerA},${pamA},4-8,,,,1,4`,
    `SiteB,${refB},30-35,tale,,, ,${refB.slice(10, 20)},${refB.slice(45, 55)},,5,8`,
    `SiteC,${refC},,prime,,,,,,C50T,9,12`
  ].join('\n');

  const parsedCsv = parseSettingCsv(csv);
  assert.equal(parsedCsv.sites.length, 3);
  assert.equal(parsedCsv.sites[0].assayType, 'cas');
  assert.equal(parsedCsv.sites[1].assayType, 'tale');
  assert.equal(parsedCsv.sites[2].assayType, 'prime');
  assert.equal(parsedCsv.sites[1].sampleStart, 5);
  assert.equal(parsedCsv.sites[1].sampleEnd, 8);

  const entries = [
    { siteId: 'siteA', refIndex: buildRefIndex(refA) },
    { siteId: 'siteB', refIndex: buildRefIndex(refB) },
    { siteId: 'siteC', refIndex: buildRefIndex(refC) }
  ];
  const parsedB = parseFastqText(`@R1\n${reverseComplement(refB)}\n+\n${'I'.repeat(100)}\n`, normalizeSettings({ minQ: 20, minLen: 20 }));
  assert.deepEqual(routeSampleToSites(parsedB, entries), ['siteB']);
});

// ---------------------------------------------------------------------------
// Test 10: ZIP Archive Integrity Verified via Python zipfile.testzip()
// ---------------------------------------------------------------------------
await runTest('10. src/zip.js archive round-trip verified by Python zipfile', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngs-zip-test-'));
  try {
    const zipPath = path.join(tmpDir, 'test_bundle.zip');
    const entries = [
      { name: 'sample_summary.csv', data: 'site,sample,rate\nEMX1,S1,26.87\n' },
      { name: 'nested/report_한글.txt', data: 'Amplicon Analyzer v2.0 UTF-8 check: 정상 통과\n' }
    ];
    fs.writeFileSync(zipPath, buildZipBytes(entries));
    const out = execFileSync('python', ['-c', `
import zipfile, json
with zipfile.ZipFile(r"${zipPath}", "r") as zf:
    bad = zf.testzip()
    assert bad is None, f"CRC mismatch on {bad}"
    data = {n: zf.read(n).decode("utf-8") for n in zf.namelist()}
print(json.dumps(data, ensure_ascii=False))
`], { encoding: 'utf8' });
    const unpacked = JSON.parse(out);
    assert.equal(unpacked['sample_summary.csv'], entries[0].data);
    assert.equal(unpacked['nested/report_한글.txt'], entries[1].data);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Test 11: Paired-End Truth Fixture & EMX1 Benchmark + Conservation Regression
// ---------------------------------------------------------------------------
await runTest('11. validate-paired-end.mjs & EMX1 benchmark + full conservation invariants', () => {
  execFileSync(process.execPath, [path.join(repoRoot, 'tools', 'validate-paired-end.mjs')], { cwd: repoRoot, stdio: 'pipe' });
  const emxConfig = path.join(repoRoot, 'benchmarks', 'public', 'crispresso2_base_editor', 'config.json');
  execFileSync(process.execPath, [path.join(repoRoot, 'tools', 'amplicon-analyzer-benchmark.mjs'), emxConfig], { cwd: repoRoot, stdio: 'pipe' });

  const resultsDir = path.join(repoRoot, 'benchmarks', 'public', 'crispresso2_base_editor', 'results');
  const summary = JSON.parse(fs.readFileSync(path.join(resultsDir, 'summary.json'), 'utf8'));
  const qc = summary.qcRows[0];

  assert.equal(qc.passedReads, 25000);
  assert.equal(qc.parsedRecords, qc.passedReads + qc.droppedShort + qc.droppedQuality + qc.droppedN + qc.malformedRecords);
  assert.equal(qc.passedReads, qc.alignedReads + qc.lowIdentityReads + qc.lowCoverageReads);
  assert.ok(qc.alignedReads >= 24950 && qc.alignedReads <= 25000, `Unexpected alignedReads: ${qc.alignedReads}`);

  const top = summary.summary.topTargetPosition;
  assert.equal(top.position, 136);
  assert.equal(top.refBase, 'C');
  assert.ok(Math.abs(top.expectedEditPercent - 26.86) <= 0.25, `C136>T drifted unexpectedly: ${top.expectedEditPercent}`);
  assert.ok(fs.existsSync(path.join(resultsDir, 'sample_summary.csv')), 'sample_summary.csv must be generated');
  assert.ok(fs.existsSync(path.join(resultsDir, 'amplicon_run_summary.json')), 'amplicon_run_summary.json must be generated');
  assert.ok(fs.existsSync(path.join(resultsDir, 'amplicon_run_report.html')), 'amplicon_run_report.html must be generated');
});

// ---------------------------------------------------------------------------
// Test 12: Gotoh Adversarial Edge Cases (1-bp Shift, Band Shift >48, Strand Rescue)
// ---------------------------------------------------------------------------
await runTest('12. Gotoh adversarial edge cases (shift repeat, >48 band shift, strand rescue, buffer release)', () => {
  // Construct 1-bp-shifted repeat (m = 100) where naive <=4 mismatch direct path loses to shift + indel
  const repeatRef = 'GACTAGCTAG' + 'ACGT'.repeat(20) + 'TCGATAGCTA'; // 100 bp
  const shiftedRead = 'GACTAGCTAG' + 'CGTA'.repeat(20) + 'TCGATAGCTA'; // 1-bp shifted repeat in middle
  assert.equal(alignRead(repeatRef, shiftedRead, buildRefIndex(repeatRef)).score, oracleGotohBestScore(repeatRef, shiftedRead));

  // Verify 1-mismatch path still agrees with exact oracle
  const oneSub = repeatRef.slice(0, 40) + (repeatRef[40] === 'A' ? 'T' : 'A') + repeatRef.slice(41);
  assert.equal(alignRead(repeatRef, oneSub, buildRefIndex(repeatRef)).score, oracleGotohBestScore(repeatRef, oneSub));

  // Shifted long read inside n = 200 amplicon (offset > 48 bandHalf)
  const rng = makeRng(20261125);
  const longRef = randomDna(rng, 200);
  const tailExt = randomDna(rng, 55);
  const shiftedLongRead = longRef.slice(55) + tailExt; // m = 200, true offset = -55 (> bandHalf 48)
  const longIdx = buildRefIndex(longRef);
  assert.equal(alignRead(longRef, shiftedLongRead, longIdx).score, oracleGotohBestScore(longRef, shiftedLongRead));

  // Opposite-strand rescue when k-mer decoy triggers pre-check on wrong strand
  const decoyPrefix = longRef.slice(0, 12) + 'TTT' + longRef.slice(14, 26) + 'TTT' + longRef.slice(28, 40) + 'TTT';
  const trapRead = decoyPrefix + reverseComplement(longRef.slice(40, 185));
  assert.equal(alignRead(longRef, trapRead, longIdx).score, oracleGotohBestScore(longRef, trapRead));

  releaseDpBuffers();
  assert.equal(alignRead(longRef, oneSub + longRef.slice(100), buildRefIndex(longRef)).score, oracleGotohBestScore(longRef, oneSub + longRef.slice(100)));
});

// ---------------------------------------------------------------------------
// Test 13: Assay Derivation (Cas12a 5'-PAM TTTV, Cas Manual Override, TALE Padding)
// ---------------------------------------------------------------------------
await runTest('13. Assay derivation (Cas12a 5-PAM TTTV, Cas manual override, TALE padding)', () => {
  const protospacer = 'GATGCTAGCTAGTCGATCGA';
  const fwdRef = 'AAAAAAAATTTA' + protospacer + 'CCCCCCCCCC'; // TTTA at 9-12, protospacer at 13-32
  const cas12Fwd = deriveAssayFromValues(fwdRef, { type: 'cas', spacer: protospacer, pam: 'TTTV', spacerWindow: '1-5' }, '');
  assert.equal(cas12Fwd.details.orientation, 'forward');
  assert.equal(cas12Fwd.warning, '');
  assert.equal(cas12Fwd.details.pamStart, 9);
  assert.equal(cas12Fwd.details.pamEnd, 12);

  // Reverse-strand Cas12a: 5'-protospacer + revcomp(TTTV) at 3' on ref
  const revRef = 'GGGGGGGGGG' + reverseComplement(protospacer) + 'GAAATTTCCC'; // RC(GAAA) = TTTC!
  const cas12Rev = deriveAssayFromValues(revRef, { type: 'cas', spacer: protospacer, pam: 'TTTV', spacerWindow: '1-5' }, '');
  assert.equal(cas12Rev.details.orientation, 'reverse');
  assert.equal(cas12Rev.warning, '');
  assert.equal(cas12Rev.details.pamStart, 31);
  assert.equal(cas12Rev.details.pamEnd, 34);

  // Cas manual target override
  const casManual = deriveAssayFromValues(fwdRef, { type: 'cas', spacer: protospacer, pam: 'TTTV', spacerWindow: '1-5', preferManualTargets: true }, '18,22');
  assert.deepEqual(Array.from(casManual.targets).sort((a, b) => a - b), [18, 22]);
  assert.equal(casManual.spacerRegion.start, 13);

  // TALE padding + default spacer targets
  const taleRef = 'ACGTACGTACGGGGGGGGGGTTTTTTTTTTCCCCCCCCCCACGTACGTAC'; // left 11-20 (G*10), right 31-40 (C*10), spacer 21-30
  const taleAssay = deriveAssayFromValues(taleRef, { type: 'tale', left: 'GGGGGGGGGG', right: 'CCCCCCCCCC', padding: '3' }, '');
  assert.equal(taleAssay.spacerRegion.start, 21);
  assert.equal(taleAssay.spacerRegion.end, 30);
  const targets = Array.from(taleAssay.targets).sort((a, b) => a - b);
  assert.equal(targets[0], 18);
  assert.equal(targets[targets.length - 1], 33);
});

// ---------------------------------------------------------------------------
// Test 14: Prime Manual Indel Left-Alignment & N-Masked Insertion Guard
// ---------------------------------------------------------------------------
await runTest('14. Prime manual homopolymer deletion left-alignment, 0-index guard, & N-masked insertion exclusion', async () => {
  const ref = 'ATGCGATCGATCCCCCCATCGATCGATCGATCGATCGATCGATCGATCGATC';
  // C6 homopolymer at 12-17; manual del15 must canonicalize to del12 to match Gotoh aligned reads!
  const peAssay = deriveAssayFromValues(ref, { type: 'prime', primeEdits: 'del15, 0insATG' }, '');
  assert.equal(peAssay.primeModel.intendedEdits.length, 1);
  assert.equal(peAssay.primeModel.intendedEdits[0].position, 12);
  assert.ok(peAssay.warning.includes('0insATG'));

  const delRead = ref.slice(0, 11) + ref.slice(12);
  // Also craft a read with an insertion right after an N-masked base (pos 25 masked to N, 2bp AA ins after pos 25)
  const insRead = ref.slice(0, 25) + 'AA' + ref.slice(25);
  const insQual = 'I'.repeat(24) + '&' + 'I'.repeat(insRead.length - 25); // pos 25 (index 24) has Q=5 < minBaseQ 20
  const fastq = [
    `@DEL1\n${delRead}\n+\n${'I'.repeat(delRead.length)}`,
    `@INS_N\n${insRead}\n+\n${insQual}`,
    `@WT1\n${ref}\n+\n${'I'.repeat(ref.length)}`
  ].join('\n') + '\n';

  const settings = normalizeSettings({ minQ: 20, minBaseQ: 20, minLen: 20, dropN: false, signalMode: 'all' });
  settings.targets = peAssay.targets;
  settings.primeModel = peAssay.primeModel;
  const parsed = parseFastqText(fastq, settings);
  const sample = await analyzeSample({ sample: 'pe_canon', files: ['pe.fq'], roles: ['single'] }, parsed, ref, settings);
  assertConservationInvariants(sample, 'pe_canon');
  assert.equal(sample.qc.primeSummary.pureIntendedReads, 1);
  // Pos 25 had N at 1 read, so coveredReads = 2, and N-masked insertion must not push indelReads above coveredReads!
  assert.equal(sample.positionRows[24].coveredReads, 2);
  assert.equal(sample.positionRows[24].insertionReads, 0);
});

// ---------------------------------------------------------------------------
// Test 15: Allele Projection insertionBefore & Immutability
// ---------------------------------------------------------------------------
await runTest('15. projectAlleleWindow boundary insertionBefore & non-mutation', async () => {
  const ref = 'ACGTACGTACGTACGTACGTACGTACGTACGTACGTACGT';
  // Insertion ATG right after pos 10 (= right before range.start 11)
  const seq = ref.slice(0, 10) + 'ATG' + ref.slice(10);
  const settings = normalizeSettings({ minQ: 20, minLen: 20, signalMode: 'all' });
  settings.targets = new Set([11]);
  const parsed = parseFastqText(`@INS\n${seq}\n+\n${'I'.repeat(seq.length)}\n`, settings);
  const sample = await analyzeSample({ sample: 'ins_bound', files: ['ib.fq'], roles: ['single'] }, parsed, ref, settings);
  const site = buildSiteResult([sample], { siteId: 'primary', siteName: 'BoundaryIns', reference: ref, settings });

  const strippedAllele = { sample: 'ins_bound', sequence: seq, nReads: 1, ratio: 1, editSignature: '10insATG' };
  const range = { start: 11, end: 20 };
  const cells = projectAlleleWindow(strippedAllele, ref, range);
  assert.equal(strippedAllele.coveredStart, undefined, 'projectAlleleWindow must not mutate caller allele object');
  assert.equal(cells[0].pos, 11);
  assert.equal(cells[0].insertionBefore, 'ATG');
  assert.equal(alleleHasHighlightedEdit(strippedAllele, site, range), true);

  const svg = buildAlleleReportSvg({ ...site, samples: [{ ...sample, alleles: [strippedAllele] }] }, { ...sample, alleles: [strippedAllele] });
  assert.ok(svg.includes('>^<title>ins10ATG</title>'), 'boundary insertion caret must render before first window base');
});

// ---------------------------------------------------------------------------
// Test 16: Dovetail Asymmetric R2, N/N Consensus, Duplicate IDs FIFO, readLimit & Unjoined Fallback
// ---------------------------------------------------------------------------
await runTest('16. PE dovetail R2 extension, N/N Q, duplicate IDs FIFO, readLimit & fallback conservation', async () => {
  const s1 = 'ACGTACGTACGTACGTACGTACGTACGT'; // 28 bp
  const dove = mergeOverlappingReads(s1, 'I'.repeat(s1.length), 'GGGGCC' + s1, 'I'.repeat(6 + s1.length));
  assert.equal(dove.sequence, s1, 'R2 5prime adapter before R1 start trimmed cleanly without truncating');
  const doveR2Long = mergeOverlappingReads('ACGTACGTACGTACGTACGT', 'I'.repeat(20), 'ACGTACGTACGTACGTACGTTTTAAA', 'I'.repeat(26));
  assert.equal(doveR2Long.sequence, 'ACGTACGTACGTACGTACGTTTTAAA', 'R2 extension past R1 end preserved');

  const nn = mergeOverlappingReads('ACGTNACGTACGTAC', 'IIIIIIIIIIIIIII', 'ACGTNACGTACGTAC', 'IIII&IIIIIIIIII');
  assert.equal(nn.sequence[4], 'N');
  assert.equal(nn.quality.charCodeAt(4) - 33, 5, 'N+N preserves min Q instead of boosting');

  // Duplicate read IDs in FIFO order + mid-pair readLimit guard
  const amp = 'ATGGCATGCATGCATGCATGCATGCATGCATGCATGCATG';
  const r1Dup = [
    `@DUP\n${amp}\n+\n${'I'.repeat(amp.length)}`,
    `@DUP\n${amp.slice(0, 10) + 'A' + amp.slice(11)}\n+\n${'I'.repeat(amp.length)}`,
    `@LIMIT_R1\n${amp}\n+\n${'I'.repeat(amp.length)}`,
    `@TAIL\n${amp}\n+\n${'I'.repeat(amp.length)}`
  ].join('\n') + '\n';
  const r2Dup = [
    `@WAIT_R2\n${reverseComplement(amp)}\n+\n${'I'.repeat(amp.length)}`,
    `@DUP\n${reverseComplement(amp)}\n+\n${'I'.repeat(amp.length)}`,
    `@DUP\n${reverseComplement(amp.slice(0, 10) + 'A' + amp.slice(11))}\n+\n${'I'.repeat(amp.length)}`,
    `@TAIL\n${reverseComplement(amp)}\n+\n${'I'.repeat(amp.length)}`
  ].join('\n') + '\n';
  const dupParsed = parsePairedFastqTexts([r1Dup], [r2Dup], normalizeSettings({ minQ: 20, minLen: 20, readLimit: 2 }));
  assert.equal(dupParsed.pairStats.joinedPairs, 2);
  assert.equal(dupParsed.readLimitReached, true);
  assert.equal(dupParsed.pairStats.unpairedReads, 0, 'truncated tail buffers must not become phantom unpaired reads');

  // Unjoined fallback via parseFileGroupWithStreamOpener must not triple-count totalRecords
  const enc = new TextEncoder();
  const makeStream = (txt) => new ReadableStream({ start(c) { c.enqueue(enc.encode(txt)); c.close(); } });
  const r1NonOv = ['@A1\nACGTACGTACGTACGTACGT\n+\nIIIIIIIIIIIIIIIIIIII', '@A2\nACGTACGTACGTACGTACGT\n+\nIIIIIIIIIIIIIIIIIIII'].join('\n') + '\n';
  const r2NonOv = ['@A1\nTTTTTTTTTTTTTTTTTTTT\n+\nIIIIIIIIIIIIIIIIIIII', '@A2\nGGGGGGGGGGGGGGGGGGGG\n+\nIIIIIIIIIIIIIIIIIIII'].join('\n') + '\n';
  const opened = await parseFileGroupWithStreamOpener(
    { sample: 'fallback', files: ['fb_R1.fq', 'fb_R2.fq'], roles: new Set(['R1', 'R2']) },
    ['fb_R1.fq', 'fb_R2.fq'],
    normalizeSettings({ minQ: 20, minLen: 15 }),
    async (f) => makeStream(f.includes('_R1') ? r1NonOv : r2NonOv)
  );
  assert.equal(opened.pairStats.pairedReads, 0, 'unjoined discarded pairedStats should not be merged on fallback');
  assert.equal(opened.totalRecords, 4, 'independent R1+R2 fallback analyzes exact 4 reads (not 6)');
  assert.equal(opened.keptRecords, 4);
});

// ---------------------------------------------------------------------------
// Test 17: Substitution Matrix Denominator, CSV/HTML/Template Parity, & Formula Safety
// ---------------------------------------------------------------------------
await runTest('17. Substitution matrix full C-denominator, CSV schema/formula guard, & HTML/Setting template', async () => {
  // Reference with 10 C bases; only 1 C mutates to T at pos 1 -> overall C>T must be 10%, NOT 100%!
  const ref = 'CCCCCCCCCCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const mutated = 'TCCCCCCCCCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const fastq = Array.from({ length: 10 }, (_, i) => `@R${i}\n${mutated}\n+\n${'I'.repeat(ref.length)}`).join('\n') + '\n';
  const settings = normalizeSettings({ minQ: 20, minLen: 20, expectedEdit: 'C>T', signalMode: 'all' });
  const parsed = parseFastqText(fastq, settings);
  const sample = await analyzeSample({ sample: '=CMD("calc")', files: ['f.fq'], roles: ['single'] }, parsed, ref, settings);
  const mat = buildSubstitutionMatrix([sample]);
  assert.equal(mat[0].refBase, 'C');
  assert.equal(mat[0].altBase, 'T');
  assert.equal(mat[0].reads, 10);
  assert.equal(mat[0].denominator, 100, 'denominator must include all 10 covered C positions * 10 reads');
  assert.equal(mat[0].percent, 10);

  // Sample summary with empty targets omits target_* metrics cleanly + neutralizes formula label
  const siteEmpty = buildSiteResult([sample], { siteId: 'primary', siteName: 'SubSite', reference: ref, settings });
  const runObj = { sites: [siteEmpty], mutationRows: siteEmpty.mutationRows, qcRows: siteEmpty.qcRows, runName: 'FormulaTest', createdAt: new Date() };
  const sCsv = buildSampleSummaryCsv(runObj);
  const sRows = sCsv.split('\n').map(parseCsvLine);
  const sh = sRows[0];
  assert.ok(sRows[1][sh.indexOf('sample')].startsWith("'=CMD"), 'formula-like sample string must be apostrophe-neutralized');
  assert.equal(sRows[1][sh.indexOf('target_max_edit_pct')], '');
  assert.equal(sRows[1][sh.indexOf('target_C_to_T_pct')], '');
  assert.equal(Number(sRows[1][sh.indexOf('amplicon_max_edit_pct')]), 100);
  assert.ok(buildMutationCsv(runObj).split('\n')[0].includes('signal_mode'));
  assert.ok(buildTargetCsv(runObj).split('\n')[0].includes('signal_mode'));

  // Setting template preserves ="4-13" and ="1-8" unescaped (not apostrophe-corrupted) and includes signal_mode
  const tpl = buildSettingTemplateCsv();
  assert.ok(tpl.includes(',signal_mode,'));
  assert.ok(tpl.includes('"=""4-13"""'), 'formulaSafe=false must keep Excel spreadsheetText ="4-13" without leading apostrophe');
  assert.ok(tpl.includes('"=""1-8"""'));
  assert.ok(!tpl.includes("'=\\\""), 'template must not apostrophe-prefix spreadsheetText formulas');
  const parsedTpl = parseSettingCsv(tpl);
  assert.equal(parsedTpl.sites[0].signalMode, 'substitution');
  assert.equal(parsedTpl.sites[0].assayValues.spacerWindow, '4-13');
  assert.equal(parsedTpl.sites[2].assayValues.primeIgnore, '1-8');

  // HTML report on Prime multi-site renders Prime table & multiple heatmaps
  const peAssay = deriveAssayFromValues(ref, { type: 'prime', primeEdits: 'C1T' }, '1');
  const sPe = { ...settings, targets: peAssay.targets, primeModel: peAssay.primeModel, assayType: 'prime', signalMode: 'unwanted' };
  const peSample = await analyzeSample({ sample: 'S1', files: ['p.fq'], roles: ['single'] }, parsed, ref, sPe);
  const site1 = buildSiteResult([peSample], { siteId: 'primary', siteName: 'Site1', reference: ref, settings: sPe });
  const site2 = buildSiteResult([peSample], { siteId: 'site2', siteName: 'Site2', reference: ref, settings: sPe });
  const html = buildHtmlReport({ runName: 'HTMLTest', createdAt: new Date(), sites: [site1, site2], qcRows: [...site1.qcRows, ...site2.qcRows] }, site1);
  assert.ok(html.includes('Prime Editing Read-Level Classification'));
  assert.ok(html.includes('Prime Editing Efficiency Summary'));
  assert.equal((html.match(/aria-label="Prime Editing efficiency summary"/g) || []).length, 2, 'multi-site Prime HTML report renders PE efficiency SVG for every site');
  assert.equal((html.match(/<svg /g) || []).length, 4, 'multi-site Prime HTML report renders 2 heatmaps + 2 PE efficiency summaries');
});

// ---------------------------------------------------------------------------
// Test 18: SVG Scale=0 Auto, Out-of-range Targets, Gradient IDs, Korean safeFileName, ZIP Dedup, Canvas Clamp
// ---------------------------------------------------------------------------
await runTest('18. SVG scaleMax=0 auto, target clamp, gradient IDs, Unicode safeFileName, ZIP dedup & canvas clamp', async () => {
  const ref = 'ACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGT';
  // 5% edit so Auto scaleMax resolves to 10 instead of 50!
  const edited = 'TCGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGTACGT';
  const fastq = [
    ...Array.from({ length: 5 }, (_, i) => `@E${i}\n${edited}\n+\n${'I'.repeat(ref.length)}`),
    ...Array.from({ length: 95 }, (_, i) => `@W${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const settings = normalizeSettings({ minQ: 20, minLen: 20, signalMode: 'substitution' });
  settings.targets = new Set([1, 9999]); // includes out-of-range target 9999
  const parsed = parseFastqText(fastq, settings);
  const sample = await analyzeSample({ sample: '한글_샘플_1', files: ['k.fq'], roles: ['single'] }, parsed, ref, settings);
  const site = buildSiteResult([sample], { siteId: 'primary', siteName: 'SiteKR', reference: ref, settings });

  const svgAuto = buildSvgFigure(site, { scaleMax: 0, cropMode: 'target10' });
  const svg50 = buildSvgFigure(site, { scaleMax: 50, cropMode: 'target10' });
  assert.ok(svgAuto.includes('heat-cell'), 'out-of-range target 9999 must not break cropped heatmap');
  assert.notEqual(svgAuto.match(/fill="(rgb\([^)]+\)|#[0-9a-f]+)"/i)?.[0], undefined);
  assert.notEqual(svgAuto.replace(/heatGradient_\d+/g, 'G'), svg50.replace(/heatGradient_\d+/g, 'G'), 'scaleMax=0 auto must differ visually from scaleMax=50');
  const idA = svgAuto.match(/id="(heatGradient_\d+)"/)?.[1];
  const idB = svg50.match(/id="(heatGradient_\d+)"/)?.[1];
  assert.ok(idA && idB && idA !== idB, 'SVG legend gradient IDs must be globally unique');

  assert.notEqual(safeFileName('샘플_가'), safeFileName('샘플_나'), 'Korean filenames must remain distinct');

  // ZIP dedup test via Python
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngs-zip-dedup-'));
  try {
    const zipPath = path.join(tmpDir, 'dedup.zip');
    fs.writeFileSync(zipPath, buildZipBytes([
      { name: 'amplicon_mutation_heatmap_site.svg', data: '<svg>1</svg>' },
      { name: 'amplicon_mutation_heatmap_site.svg', data: '<svg>2</svg>' }
    ]));
    const namesJson = execFileSync('python', ['-c', `
import zipfile, json
with zipfile.ZipFile(r"${zipPath}", "r") as zf:
    assert zf.testzip() is None
    print(json.dumps(sorted(zf.namelist())))
`], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(namesJson), ['amplicon_mutation_heatmap_site.svg', 'amplicon_mutation_heatmap_site_2.svg']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const clamped = computePngCanvasSize(25000, 10000, 2);
  assert.ok(clamped.width <= 16384 && clamped.height <= 16384 && clamped.width * clamped.height <= 100000000);
});

// ---------------------------------------------------------------------------
// Test 19: FASTQ Hardening (BOM, Blank Lines, Multi-Line Wrap, @-Resync, Phred+64, Mott trimQ)
// ---------------------------------------------------------------------------
await runTest('19. FASTQ hardening: BOM, whitespace blanks, wrapped seq/qual, @-resync, Phred+64 & Mott trimQ', () => {
  const seq40 = 'ACGTACGTACGTACGTACGTACGTACGTACGTACGTACGT';
  // BOM + blank whitespace lines + wrapped 2-line seq/qual + corrupted record followed by valid @-header
  const messyFq = '\uFEFF\n   \n@R1 wrapped\n'
    + seq40.slice(0, 20) + '\n' + seq40.slice(20) + '\n+\n'
    + 'I'.repeat(20) + '\n' + 'I'.repeat(20) + '\n'
    + '   \n@BAD_NO_PLUS\nACGTACGTACGT\n@R2 recovered\n'
    + seq40 + '\n+\n' + 'I'.repeat(40) + '\n';
  const parsedMessy = parseFastqText(messyFq, normalizeSettings({ minQ: 20, minLen: 20 }));
  assert.equal(parsedMessy.keptRecords, 2, 'BOM, wrapped lines & @-resync must recover both valid reads');
  assert.equal(parsedMessy.malformedRecords, 1, 'corrupted record without + must be counted once');

  // Phred+64 auto-detect & conversion ('h' = ASCII 104 => Q40 in Phred+64, warning emitted)
  const p64Fq = `@P64_1\n${seq40}\n+\n${'h'.repeat(40)}\n@P64_2\n${seq40}\n+\n${'h'.repeat(40)}\n`;
  const parsed64 = parseFastqText(p64Fq, normalizeSettings({ minQ: 20, minLen: 20 }));
  assert.equal(parsed64.phredOffset, 64);
  assert.equal(parsed64.keptRecords, 2);
  assert.ok(parsed64.warnings.some((w) => /Phred\+64/i.test(w)), 'Phred+64 warning must be reported');

  // Exact prefix-maximum Mott 3' trimming (high-Q 30 bp followed by 10 bp Q2 tail)
  const trimmed = trimTailByMott(seq40, 'I'.repeat(30) + '#'.repeat(10), 20);
  assert.equal(trimmed.trimmedBases, 10);
  assert.equal(trimmed.sequence.length, 30);
  const fqMott = `@MOTT\n${seq40}\n+\n${'I'.repeat(30) + '#'.repeat(10)}\n`;
  const parsedMott = parseFastqText(fqMott, normalizeSettings({ minQ: 20, trimQ: 20, minLen: 25 }));
  assert.equal(parsedMott.keptRecords, 1);
  assert.equal(parsedMott.trimmedBases, 10);
  assert.equal(Array.from(parsedMott.unique.keys())[0].length, 30);
});

// ---------------------------------------------------------------------------
// Test 20: Paired-End v2.1 (Bayesian Phred + 0.75 Clamp, Equal-Q Tie N vs dropN, BGI IDs, Overlap Indel, Dovetail offset=0)
// ---------------------------------------------------------------------------
await runTest('20. PE v2.1: Edgar-Flyvbjerg Bayesian consensus, tie-N dropN safety, BGI IDs, ±3 indel & offset=0 dovetail', () => {
  const rng = makeRng(2020);
  const amp = randomDna(rng, 100);
  const r1 = amp.slice(0, 70);
  const r2Fwd = amp.slice(30, 100);
  // Equal-Q disagreement at overlap index 10 (amp pos 40) -> must call 'N' at Q2
  const r2Tie = r2Fwd.slice(0, 10) + (r2Fwd[10] === 'A' ? 'G' : 'A') + r2Fwd.slice(11);
  const mergedTie = mergeOverlappingReads(r1, 'I'.repeat(70), r2Tie, 'I'.repeat(70));
  assert.ok(mergedTie, 'equal-Q overlap read pair must merge');
  assert.equal(mergedTie.sequence[40], 'N', 'equal-Q disagreement must emit N');
  assert.equal(mergedTie.quality.charCodeAt(40) - 33, 2, 'equal-Q disagreement must assign Q=2');

  // High-Q vs Q0 mismatch must stay <= Q40 (0.75 max-entropy clamp prevents Q41 anti-oracle boost)
  const q1High = 'I'.repeat(70);
  const q2Zero = 'I'.repeat(10) + '!' + 'I'.repeat(59);
  const mergedClamp = mergeOverlappingReads(r1, q1High, r2Tie, q2Zero);
  assert.ok(mergedClamp);
  assert.equal(mergedClamp.sequence[40], r1[40]);
  assert.equal(mergedClamp.quality.charCodeAt(40) - 33, 40, '0.75 max-entropy clamp prevents Q>40 inflation on Q0 disagreement');

  // Tie-N consensus read MUST be kept when dropN=true, whereas raw N in R1 MUST still be dropped
  const rawNSeq = r1.slice(0, 5) + 'N' + r1.slice(6);
  const bgiR1 = `@CL10001_1\n${r1}\n+\n${'I'.repeat(70)}\n@CL10002_1\n${rawNSeq}\n+\n${'I'.repeat(70)}\n`;
  const bgiR2 = `@CL10001_2\n${reverseComplement(r2Tie)}\n+\n${'I'.repeat(70)}\n@CL10002_2\n${reverseComplement(r2Fwd)}\n+\n${'I'.repeat(70)}\n`;
  const bgiParsed = parsePairedFastqTexts([bgiR1], [bgiR2], normalizeSettings({ minQ: 20, minLen: 30, dropN: true }));
  assert.equal(bgiParsed.pairStats.pairedReads, 2, 'BGI _1/_2 suffixes must be paired automatically');
  assert.equal(bgiParsed.pairStats.joinedPairs, 1, 'clean pair with consensus tie-N must survive while raw-N pair is dropped');
  assert.equal(bgiParsed.droppedN, 1, 'raw-N read must be counted in droppedN');
  assert.equal(bgiParsed.keptRecords, 1, 'tie-N consensus read must NOT be discarded by raw dropN filter');

  // Narrow banded ±3 overlap indel fallback (1 bp deletion inside overlap of R2)
  const r2Indel = r2Fwd.slice(0, 18) + r2Fwd.slice(19);
  const mergedIndel = mergeOverlappingReads(r1, 'I'.repeat(70), r2Indel, 'I'.repeat(r2Indel.length));
  assert.ok(mergedIndel, 'banded overlap indel fallback must rescue 1-bp overlap indel');

  // Dovetail offset === 0 where R2 is shorter than R1 (3' adapter overhang past R2 end trimmed cleanly)
  const shortAmp = amp.slice(0, 50);
  const r1Overhang = shortAmp + 'AGATCGGAAGAGC';
  const dove0 = mergeOverlappingReads(r1Overhang, 'I'.repeat(r1Overhang.length), shortAmp, 'I'.repeat(shortAmp.length));
  assert.ok(dove0);
  assert.equal(dove0.sequence, shortAmp, 'dovetail at offset===0 must trim R1 3prime adapter past R2 end');
});

// ---------------------------------------------------------------------------
// Test 21: Multi-Lane 1-to-1 pairMateKey, MSH6_R1_R2, .extendedFrags, Orphan Isolation & Fair Fallback
// ---------------------------------------------------------------------------
await runTest('21. Multi-lane 1-to-1 pairMateKey, MSH6_R1_R2, .extendedFrags, orphan lane isolation & fair fallback', async () => {
  const names = ['MSH6_R1_R1.fastq.gz', 'MSH6_R1_R2.fastq.gz', 's1.extendedFrags.fastq.gz'];
  assert.equal(inferReadRole('MSH6_R1_R1.fastq.gz', names), 'R1');
  assert.equal(inferReadRole('MSH6_R1_R2.fastq.gz', names), 'R2');
  assert.equal(inferSampleName('MSH6_R1_R2.fastq.gz', names), 'MSH6_R1');
  assert.equal(inputKind('s1.extendedFrags.fastq.gz'), 'joined');
  assert.equal(pairMateKey('S1_L001_R1_001.fastq.gz'), pairMateKey('S1_L001_R2_001.fastq.gz'));
  assert.notEqual(pairMateKey('S1_L001_R1_001.fastq.gz'), pairMateKey('S1_L002_R2_001.fastq.gz'));

  const rng = makeRng(2121);
  const amp = randomDna(rng, 90);
  const r1Seq = amp.slice(0, 60);
  const r2Seq = reverseComplement(amp.slice(30, 90));
  const enc = new TextEncoder();
  const makeStream = (txt) => new ReadableStream({ start(c) { c.enqueue(enc.encode(txt)); c.close(); } });
  const fqMap = {
    'S1_L001_R1.fq': `@L1A\n${r1Seq}\n+\n${'I'.repeat(60)}\n`,
    'S1_L001_R2.fq': `@L1A\n${r2Seq}\n+\n${'I'.repeat(60)}\n`,
    'S1_L002_R1.fq': `@L2A\n${r1Seq}\n+\n${'I'.repeat(60)}\n`,
    'S1_L010_R1.fq': `@L10A\n${r1Seq}\n+\n${'I'.repeat(60)}\n`,
    'S1_L010_R2.fq': `@L10A\n${r2Seq}\n+\n${'I'.repeat(60)}\n`
  };
  const files = Object.keys(fqMap);
  const multiLane = await parseFileGroupWithStreamOpener(
    { sample: 'S1', files, roles: new Set(['R1', 'R2']) },
    files,
    normalizeSettings({ minQ: 20, minLen: 20 }),
    async (f) => makeStream(fqMap[f])
  );
  assert.equal(multiLane.pairStats.joinedPairs, 2, 'L001 and L010 pairs must join 1-to-1');
  assert.equal(multiLane.keptRecords, 3, 'orphan L002 R1 must be analyzed as single-end without mismatching L010 R2');

  // ID-mismatch fallback emits distinct ID-mismatch warning + splits readLimit fairly across R1 & R2
  const r1Id = Array.from({ length: 6 }, (_, i) => `@X${i}\n${r1Seq}\n+\n${'I'.repeat(60)}`).join('\n') + '\n';
  const r2Id = Array.from({ length: 6 }, (_, i) => `@Y${i}\n${r2Seq}\n+\n${'I'.repeat(60)}`).join('\n') + '\n';
  const idFb = await parseFileGroupWithStreamOpener(
    { sample: 'idmis', files: ['m_R1.fq', 'm_R2.fq'], roles: new Set(['R1', 'R2']) },
    ['m_R1.fq', 'm_R2.fq'],
    normalizeSettings({ minQ: 20, minLen: 20, readLimit: 4 }),
    async (f) => makeStream(f.includes('_R1') ? r1Id : r2Id)
  );
  assert.ok(idFb.warnings.some((w) => /read IDs did not match/i.test(w)), 'must emit specific ID-mismatch warning');
  assert.equal(idFb.keptRecords, 4);
  assert.equal(idFb.unique.size, 2, 'fair readLimit split on fallback must keep 2 reads from R1 and 2 from R2');
});

// ---------------------------------------------------------------------------
// Test 22: Aligner v2.1 (Gap-Compressed Identity, OOM Guard, Band Fallback, LeftAlign D+I, 600bp Ins, Non-N Cov, 9-mer Pre-filter)
// ---------------------------------------------------------------------------
await runTest('22. Aligner v2.1: gap-compressed id, OOM guard, cluster fallback, D+I left-align, 300bp ins, non-N cov & 9-mer filter', async () => {
  const rng = makeRng(2222);
  const ref = randomDna(rng, 200);
  // 40 bp internal deletion: raw identity ~80%, gap-compressed identity = 160 / (160 + 1) = 99.38%
  const del40 = ref.slice(0, 80) + ref.slice(120);
  const alnDel40 = alignRead(ref, del40, buildRefIndex(ref));
  assert.ok(alnDel40.identity > 0.98, `gap-compressed identity must rescue 40 bp deletion, got ${alnDel40.identity}`);
  assert.ok((alnDel40.refCoverage ?? 0) >= 0.95, 'internal deletion counts as covered reference span');

  // 128M cell OOM guard
  assert.throws(() => gotohSemiGlobal('A'.repeat(12000), 'A'.repeat(12000)), /exceeds safety limit/i);

  // 30-bp local mismatch cluster triggering banded -> full fallback equivalence
  const clusterMut = ref.slice(0, 70) + Array.from(ref.slice(70, 90), (b) => (b === 'A' ? 'T' : 'A')).join('') + ref.slice(90);
  const bandedRes = gotohSemiGlobal(ref, clusterMut, 'forward', false);
  const fullRes = gotohSemiGlobal(ref, clusterMut, 'forward', true);
  assert.equal(bandedRes.score, fullRes.score, 'local error-cluster fallback must match full unbanded Gotoh');

  // leftAlignStrings D+I edge-base simplification + <2 col '-/-' strip
  const simplified = leftAlignStrings('ACGT-G', 'AC-TGG');
  assert.ok(!simplified.alignedRef.includes('-') || !simplified.alignedRead.includes('-') || simplified.alignedRef.length <= 6);
  const stripped = leftAlignStrings('-', '-');
  assert.equal(stripped.alignedRef, '');
  assert.equal(stripped.alignedRead, '');

  // 300 bp internal insertion on 400 bp ref (> old refLen + 250 ceiling, rescued by refLen + 1200 ceiling)
  const longRef400 = randomDna(makeRng(2223), 400);
  const ins300 = longRef400.slice(0, 200) + randomDna(rng, 300) + longRef400.slice(200);
  const alnIns300 = alignRead(longRef400, ins300, buildRefIndex(longRef400));
  assert.ok(alnIns300.identity > 0.95 && (alnIns300.refCoverage ?? 0) >= 0.95, '300 bp insertion on 400 bp ref must align cleanly');

  // Ghost N-heavy read (passes 9-mer pre-filter & 100% identity on non-N bases, fails non-N refCoverage = 50/200 = 25% < 70%)
  assert.equal(alignRead(ref, 'N'.repeat(200)).refCoverage, 0, 'all-N read must have 0 non-N refCoverage');
  const mostlyNRead = ref.slice(0, 50) + 'N'.repeat(150);
  const offTarget = randomDna(makeRng(99999), 200);
  const fq = `@WT\n${ref}\n+\n${'I'.repeat(200)}\n@MOSTLYN\n${mostlyNRead}\n+\n${'I'.repeat(200)}\n@OFF\n${offTarget}\n+\n${'I'.repeat(200)}\n`;
  const settings = normalizeSettings({ minQ: 20, minLen: 30, minIdentity: 0.8, minCoverage: 0.7, dropN: false });
  const parsed = parseFastqText(fq, settings);
  const res = await analyzeSample({ sample: 'align21', files: ['a.fq'], roles: ['single'] }, parsed, ref, settings);
  assertConservationInvariants(res, 'align21');
  assert.equal(res.qc.alignedReads, 1);
  assert.equal(res.qc.lowCoverageReads, 1, 'N-heavy ghost read must fail non-N refCoverage');
  assert.equal(res.qc.lowIdentityReads, 1, 'unrelated read must be rejected by 9-mer pre-filter into lowIdentityReads');
});

// ---------------------------------------------------------------------------
// Test 23: Prime Editing v2.1 (delins, MNP, 61_63del, Ref Mismatch Warning, Uncovered, Partial+Unwanted, Live Recompute)
// ---------------------------------------------------------------------------
await runTest('23. Prime v2.1: delins/MNP/61_63del, ref-mismatch warning, uncovered exclusion, partial+unwanted & live recompute', async () => {
  const ref = 'ATGCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATCGATC';
  // delins + ref mismatch warning
  const badRefWarn = deriveAssayFromValues(ref, { type: 'prime', primeEdits: 'T1A' }, '');
  assert.ok(badRefWarn.warning.includes('reference is A'), 'mismatched reference base token must emit warning');

  const delinsAssay = deriveAssayFromValues(ref, { type: 'prime', primeEdits: '20_22delinsGGG' }, '');
  assert.equal(delinsAssay.warning, '');
  assert.ok(delinsAssay.primeModel.intendedEdits.length >= 1, 'delins token must canonicalize to intended edits');

  // Composite 2-edit model (pos 20 + pos 45) to test pure, partial clean, partial+unwanted, uncovered, and live recompute
  const b20 = ref[19] === 'A' ? 'G' : 'A';
  const b45 = ref[44] === 'C' ? 'T' : 'C';
  const pe2 = deriveAssayFromValues(ref, { type: 'prime', primeEdits: `${ref[19]}20${b20}, ${ref[44]}45${b45}` }, '');
  const pureSeq = ref.slice(0, 19) + b20 + ref.slice(20, 44) + b45 + ref.slice(45);
  const partialClean = ref.slice(0, 19) + b20 + ref.slice(20);
  const partialUnwanted = ref.slice(0, 9) + (ref[9] === 'A' ? 'T' : 'A') + ref.slice(10, 19) + b20 + ref.slice(20);
  const uncoveredTrunc = ref.slice(0, 35); // covers pos 20, does NOT cover pos 45 (~48.6% coverage)
  const fq = [
    `@PURE\n${pureSeq}\n+\n${'I'.repeat(pureSeq.length)}`,
    `@PC\n${partialClean}\n+\n${'I'.repeat(partialClean.length)}`,
    `@PU\n${partialUnwanted}\n+\n${'I'.repeat(partialUnwanted.length)}`,
    `@UNCOV\n${uncoveredTrunc}\n+\n${'I'.repeat(uncoveredTrunc.length)}`,
    `@WT\n${ref}\n+\n${'I'.repeat(ref.length)}`
  ].join('\n') + '\n';

  // Pass explicit minCoverage: 0.25 so the 35/72 bp truncated read aligns and tests 'uncovered' PE classification
  const settings = normalizeSettings({ minQ: 20, minLen: 20, minCoverage: 0.25, signalMode: 'intended' });
  settings.targets = pe2.targets;
  settings.primeModel = pe2.primeModel;
  const parsed = parseFastqText(fq, settings);
  const sample = await analyzeSample({ sample: 'pe21', files: ['p.fq'], roles: ['single'] }, parsed, ref, settings);
  assertConservationInvariants(sample, 'pe21');
  const ps = sample.qc.primeSummary;
  assert.equal(ps.alignedReads, 5);
  assert.equal(ps.uncoveredReads, 1);
  assert.equal(ps.evaluableReads, 4);
  assert.equal(ps.pureIntendedReads, 1);
  assert.equal(ps.partialIntendedReads, 1);
  assert.equal(ps.partialIntendedWithUnwantedReads, 1);
  assert.equal(ps.uneditedReads, 1);

  // Live recomputeSampleSignal with ignore region covering pos 10 flips partial+unwanted -> partial clean!
  const pe2Ignore = deriveAssayFromValues(ref, { type: 'prime', primeEdits: `${ref[19]}20${b20}, ${ref[44]}45${b45}`, primeIgnore: '1-15' }, '');
  recomputeSampleSignal(sample, { ...settings, primeModel: pe2Ignore.primeModel, signalMode: 'unwanted' });
  assert.equal(sample.qc.primeSummary.partialIntendedWithUnwantedReads, 0);
  assert.equal(sample.qc.primeSummary.partialIntendedReads, 2);
});

// ---------------------------------------------------------------------------
// Test 24: Base Editing Purity (Window-Scoped Indels), Net-Indel Distribution, Frameshift & Wilson 95% CI
// ---------------------------------------------------------------------------
await runTest('24. Base Editing purity (primer-end indel immune), net-indel distribution, frameshift & Wilson 95% CI', async () => {
  const rng = makeRng(2424);
  const ref = randomDna(rng, 40) + 'CCCCC' + randomDna(rng, 55); // 100 bp, C5 at 41-45
  // 1) Pure C42>T with distant primer-end 1-bp deletion at pos 5 -> MUST count as pure expected in window 41-45!
  const pureWithPrimerDel = ref.slice(0, 4) + ref.slice(5, 41) + 'T' + ref.slice(42);
  // 2) C42>T with in-window 1-bp deletion at pos 45 -> MUST count as expected + byproduct!
  const withLocalDel = ref.slice(0, 41) + 'T' + ref.slice(42, 44) + ref.slice(45);
  // 3) Balanced net-0 indel (del3 at 20-22 + ins3 'GGG' at 70, well separated) -> net size 0, in-frame!
  const balancedNet0 = ref.slice(0, 19) + ref.slice(22, 70) + 'GGG' + ref.slice(70);
  const fq = [
    `@P1\n${pureWithPrimerDel}\n+\n${'I'.repeat(pureWithPrimerDel.length)}`,
    `@P2\n${withLocalDel}\n+\n${'I'.repeat(withLocalDel.length)}`,
    `@BAL\n${balancedNet0}\n+\n${'I'.repeat(balancedNet0.length)}`,
    `@WT\n${ref}\n+\n${'I'.repeat(ref.length)}`
  ].join('\n') + '\n';
  const settings = normalizeSettings({ minQ: 20, minLen: 20, expectedEdit: 'C>T', signalMode: 'substitution' });
  settings.targets = new Set([41, 42, 43, 44, 45]);
  const parsed = parseFastqText(fq, settings);
  const sample = await analyzeSample({ sample: 'be21', files: ['b.fq'], roles: ['single'] }, parsed, ref, settings);
  assertConservationInvariants(sample, 'be21');

  const bp = sample.qc.baseEditPurity;
  assert.equal(bp.expectedPureReads, 1, 'distant primer-end 1-bp deletion must not penalize window BE product purity');
  assert.equal(bp.expectedWithByproductReads, 1, 'in-window deletion must count as expected + byproduct');
  assert.equal(bp.productPurityPct, 50);

  // Net-indel conservation & frameshift/in-frame accounting
  const distSum = sample.indelDistribution.reduce((s, d) => s + d.reads, 0);
  assert.equal(distSum, sample.qc.anyIndelReads, 'sum of net-indel distribution must equal anyIndelReads');
  assert.ok(sample.indelDistribution.some((d) => d.size === 0 && d.reads === 1), 'balanced del3+ins3 must land at net size 0');
  assert.equal(sample.qc.frameshiftIndelReads + sample.qc.inframeIndelReads, sample.qc.anyIndelReads);
  assert.equal(sample.qc.frameshiftIndelReads, 2);
  assert.equal(sample.qc.inframeIndelReads, 1);

  // Live recomputeSampleSignal switches expectedEdit to A>G
  recomputeSampleSignal(sample, { ...settings, expectedEdit: { from: 'A', to: 'G', label: 'A>G' } });
  assert.equal(sample.qc.baseEditPurity.label, 'A>G');
  assert.equal(sample.qc.baseEditPurity.expectedPureReads, 0);

  // Wilson 95% CI sanity
  const ci = wilsonCI95(50, 100);
  assert.ok(ci.pctLow > 39 && ci.pctLow < 41 && ci.pctHigh > 59 && ci.pctHigh < 61);
  assert.equal(wilsonCI95(0, 0).pctHigh, 0);
});

// ---------------------------------------------------------------------------
// Test 25: Multiplexed routeSampleToSites, Zero-Duplication buildAlleleCsv & buildSummaryJson Null Omission
// ---------------------------------------------------------------------------
await runTest('25. Multiplexed routeSampleToSites, buildAlleleCsv via run.sites & buildSummaryJson figurePng omission', async () => {
  const rng = makeRng(2525);
  const refA = randomDna(rng, 100);
  const refB = randomDna(rng, 100);
  const noise = randomDna(rng, 100);
  const siteEntries = [
    { siteId: 'siteA', refIndex: buildRefIndex(refA, 7) },
    { siteId: 'siteB', refIndex: buildRefIndex(refB, 7) }
  ];
  const pooledFq = [
    ...Array.from({ length: 7 }, (_, i) => `@A${i}\n${refA}\n+\n${'I'.repeat(100)}`),
    ...Array.from({ length: 3 }, (_, i) => `@B${i}\n${refB}\n+\n${'I'.repeat(100)}`)
  ].join('\n') + '\n';
  const parsedPooled = parseFastqText(pooledFq, normalizeSettings({ minQ: 20, minLen: 20 }));
  assert.deepEqual(routeSampleToSites(parsedPooled, siteEntries), ['siteA', 'siteB']);

  const parsedNoise = parseFastqText(`@N1\n${noise}\n+\n${'I'.repeat(100)}\n`, normalizeSettings({ minQ: 20, minLen: 20 }));
  assert.deepEqual(routeSampleToSites(parsedNoise, siteEntries), []);

  // buildSiteResult with includeAlleleRows: false + buildAlleleCsv reading run.sites directly + buildSummaryJson omitting figurePng: null
  const settings = normalizeSettings({ minQ: 20, minLen: 20, trimQ: 15 });
  const sampleA = await analyzeSample({ sample: 'S1', files: ['s1.fq'], roles: ['single'] }, parsedPooled, refA, settings);
  const site = buildSiteResult([sampleA], { siteId: 'primary', siteName: 'SiteA', reference: refA, settings }, (s) => s, { includeAlleleRows: false });
  assert.equal(site.alleleRows.length, 0, 'includeAlleleRows: false must avoid duplicating alleleRows');
  const run = { runName: 'ZeroDup', createdAt: new Date(), sites: [site], alleleRows: [], qcRows: site.qcRows, mutationRows: site.mutationRows };
  const alleleCsv = buildAlleleCsv(run);
  assert.ok(alleleCsv.split('\n').length >= 2 && alleleCsv.includes('WT'), 'buildAlleleCsv must read directly from run.sites');
  const summaryObj = JSON.parse(buildSummaryJson(run, site, (s) => s, { outputs: { figurePng: null } }));
  assert.equal('figurePng' in summaryObj.outputs, false, 'null output keys must be omitted from amplicon_run_summary.json');
  assert.equal(summaryObj.sites[0].qcSettings.trimQ, 15);
});

// ---------------------------------------------------------------------------
// Test 26: SVG v2.1 (Control Background Subtraction, Edge Tick Guard, Net-0 Balanced & Frameshift %)
// ---------------------------------------------------------------------------
await runTest('26. SVG v2.1: controlSample bg subtraction, BaseComp edge tick guard & IndelDist 0 (bal) / Frameshift %', async () => {
  const rng = makeRng(2626);
  const ref = randomDna(rng, 100); // non-repetitive 100 bp so del3+ins3 stays cleanly resolved
  const mut10 = ref.slice(0, 9) + (ref[9] === 'C' ? 'T' : 'C') + ref.slice(10);
  const bal = ref.slice(0, 20) + ref.slice(23, 70) + 'GGG' + ref.slice(70); // net 0
  const fs1 = ref.slice(0, 45) + ref.slice(46); // -1 frameshift
  const settings = normalizeSettings({ minQ: 20, minLen: 20, signalMode: 'all' });
  settings.targets = new Set([10]);

  const ctrlFq = `@C1\n${mut10}\n+\n${'I'.repeat(100)}\n@C2\n${ref}\n+\n${'I'.repeat(100)}\n`;
  const treatFq = `@T1\n${mut10}\n+\n${'I'.repeat(100)}\n@T2\n${bal}\n+\n${'I'.repeat(100)}\n@T3\n${fs1}\n+\n${'I'.repeat(99)}\n@T4\n${ref}\n+\n${'I'.repeat(100)}\n`;
  const sCtrl = await analyzeSample({ sample: 'ctrl', files: ['c.fq'], roles: ['single'] }, parseFastqText(ctrlFq, settings), ref, settings);
  const sTreat = await analyzeSample({ sample: 'treat', files: ['t.fq'], roles: ['single'] }, parseFastqText(treatFq, settings), ref, settings);
  const site = buildSiteResult([sCtrl, sTreat], { siteId: 'primary', siteName: 'BgSite', reference: ref, settings });

  const svgBg = buildSvgFigure(site, { controlSample: 'ctrl' });
  assert.ok(svgBg.includes('BgSite (Δ vs ctrl)'), 'title must indicate control background subtraction');
  assert.ok(svgBg.includes('0.00% (raw 50.00% - ctrl 50.00%'), 'control row self-delta must subtract to 0.00%');

  const baseCompSvg = buildBaseCompositionSvg(site, sTreat, { padding: 6 });
  assert.ok(baseCompSvg.includes('<svg') && baseCompSvg.includes('Base Composition'));

  const indelSvg = buildIndelDistributionSvg(site, sTreat);
  assert.ok(indelSvg.includes('0 (bal)'), 'balanced net-0 indel bar must render with 0 (bal) label');
  assert.ok(indelSvg.includes('Frameshift 50.0%'), 'indel title must show Frameshift percentage');
  assert.ok(!indelSvg.includes('>-20</text>') && !indelSvg.includes('>20</text>'), '±20 ticks must be suppressed next to ≤-21 / ≥+21');
});

// ---------------------------------------------------------------------------
// Test 27: src/zip.js Security & Limits (Path Traversal, DOS Year Clamping, >65535 Limit)
// ---------------------------------------------------------------------------
await runTest('27. src/zip.js path traversal sanitization, DOS year clamping (1970/2200) & >65535 entry guard', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngs-zip-sec-'));
  try {
    const zipPath = path.join(tmpDir, 'sec.zip');
    const bytes = buildZipBytes([
      { name: '..\\..\\C:\\evil\\..\\report.txt', data: 'ok1', mtime: new Date('1970-01-01T00:00:00Z') },
      { name: '/abs/./sub/data.csv', data: 'ok2', mtime: new Date('2200-06-15T12:00:00Z') }
    ]);
    fs.writeFileSync(zipPath, bytes);
    const infoJson = execFileSync('python', ['-c', `
import zipfile, json
with zipfile.ZipFile(r"${zipPath}", "r") as zf:
    assert zf.testzip() is None
    infos = [{"name": i.filename, "year": i.date_time[0]} for i in zf.infolist()]
    print(json.dumps(infos))
`], { encoding: 'utf8' });
    const infos = JSON.parse(infoJson);
    assert.ok(infos.every((i) => !i.name.includes('..') && !i.name.includes('\\') && !i.name.startsWith('/') && !i.name.includes(':')));
    assert.equal(infos[0].year, 1980, 'pre-1980 date must clamp to DOS epoch 1980');
    assert.equal(infos[1].year, 2107, 'post-2107 date must clamp to DOS max 2107');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  const tooMany = Array.from({ length: 65536 }, (_, i) => ({ name: `f${i}.txt`, data: '' }));
  assert.throws(() => buildZipBytes(tooMany), /65,535/);
});

// ---------------------------------------------------------------------------
// Test 28: IBS Row-Based Setting CSV (pamStart Forward & Reverse Offset + Sample Range Inference)
// ---------------------------------------------------------------------------
await runTest('28. IBS row-based Setting CSV: pamStart offset (forward & reverse) and sample range inference', () => {
  const rng = makeRng(2828);
  const ref = randomDna(rng, 215);
  const siteFwd = ref.slice(60, 76); // 1-based 61..76 -> pamStart = 61 + 13 = 74; 74 - 32 = 42 -> 42..96
  const csvFwd = [
    `arg,aseq3,${ref}`,
    `arg,site3,${siteFwd}`,
    'opts,opts1,--user_region_length 55 --user_region_beg_offset 32',
    'run_align_mutations,opts1,aseq3,site3,97.fastqjoin,98.fastqjoin,176.fastqjoin'
  ].join('\n');
  const parsedFwd = parseSettingCsv(csvFwd);
  assert.equal(parsedFwd.targets, '42-96');
  assert.equal(parsedFwd.firstSample, 97);
  assert.equal(parsedFwd.lastSample, 176);
  assert.equal(parsedFwd.expectedSampleCount, 3);

  // Reverse-strand mirror symmetry test
  const refRc = reverseComplement(ref);
  const csvRev = [
    `arg,aseq3,${refRc}`,
    `arg,site3,${siteFwd}`,
    'opts,opts1,--user_region_length 55 --user_region_beg_offset 32',
    'run_align_mutations,opts1,aseq3,site3,10.fastqjoin,12.fastqjoin'
  ].join('\n');
  const parsedRev = parseSettingCsv(csvRev);
  // Mirror of 42..96 on 215-bp ref is (216 - 96)..(216 - 42) = 120..174
  assert.equal(parsedRev.targets, '120-174', 'reverse-strand pamStart offset must be exact mirror of forward strand');
  assert.equal(parsedRev.firstSample, 10);
  assert.equal(parsedRev.lastSample, 12);
  assert.equal(parsedRev.expectedSampleCount, 2);
});

// ---------------------------------------------------------------------------
// Test 29: Browser Multi-Member Gzip (Illumina bcl2fastq / pigz) + False-Positive 1f 8b 08 + BGZF
// ---------------------------------------------------------------------------
await runTest('29. openBrowserFastqStream: multi-member concatenated gzip, payload 1f8b08 false-positive & BGZF', async () => {
  const part1 = '@R1\nACGTACGTACGTACGTACGT\n+\nIIIIIIIIIIIIIIIIIIII\n';
  const part2 = '@R2\nTGCATGCATGCATGCATGCA\n+\nIIIIIIIIIIIIIIIIIIII\n';
  const part3 = '@R3\nGGGGCCCCAAAATTTTGGGG\n+\nIIIIIIIIIIIIIIIIIIII\n';
  const multiBuf = Buffer.concat([zlib.gzipSync(part1), zlib.gzipSync(part2), zlib.gzipSync(part3)]);
  const multiBlob = new Blob([multiBuf]);
  const stream1 = await openBrowserFastqStream(multiBlob, true);
  const text1 = await new Response(stream1).text();
  assert.equal(text1, part1 + part2 + part3, 'multi-member concatenated gzip must decompress all members completely');

  // Level-0 (stored) gzip containing literal 0x1f 0x8b 0x08 0x00 inside compressed payload + second member
  const poisonPayload = Buffer.concat([Buffer.from('HEADER_'), Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x01, 0x02]), Buffer.from('_TAIL\n')]);
  const poisonMember = zlib.gzipSync(poisonPayload, { level: 0 });
  const tailMember = zlib.gzipSync(Buffer.from('SECOND_MEMBER_OK\n'));
  const combinedPoison = new Blob([Buffer.concat([poisonMember, tailMember])]);
  const stream2 = await openBrowserFastqStream(combinedPoison, true);
  const out2 = Buffer.from(await new Response(stream2).arrayBuffer());
  assert.deepEqual(out2, Buffer.concat([poisonPayload, Buffer.from('SECOND_MEMBER_OK\n')]),
    'false-positive 1f 8b 08 00 bytes inside DEFLATE payload must not split or corrupt member');

  // BGZF block with FEXTRA 'BC' subfield + standard 28-byte BGZF empty EOF block
  const rawDeflate = zlib.deflateRawSync(Buffer.from(part1));
  const rawCrc = zlib.gzipSync(Buffer.from(part1)).subarray(-8);
  const bsizeMinus1 = 18 + rawDeflate.length + 8 - 1;
  const bgzfHeader = Buffer.from([
    0x1f, 0x8b, 0x08, 0x04, 0, 0, 0, 0, 0, 0xff,
    0x06, 0x00, // XLEN = 6
    0x42, 0x43, 0x02, 0x00, // 'BC', SLEN = 2
    bsizeMinus1 & 0xff, (bsizeMinus1 >> 8) & 0xff
  ]);
  const bgzfEof = Buffer.from([
    0x1f, 0x8b, 0x08, 0x04, 0, 0, 0, 0, 0, 0xff, 0x06, 0x00, 0x42, 0x43, 0x02, 0x00, 0x1b, 0x00,
    0x03, 0x00, 0, 0, 0, 0, 0, 0, 0, 0
  ]);
  const bgzfBlob = new Blob([Buffer.concat([bgzfHeader, rawDeflate, rawCrc, bgzfEof])]);
  const stream3 = await openBrowserFastqStream(bgzfBlob, true);
  assert.equal(await new Response(stream3).text(), part1, 'BGZF block + empty 28-byte EOF block must decompress cleanly');
});

// ---------------------------------------------------------------------------
// Test 30: Hidden & macOS Metadata File Guard (__MACOSX, ._*, .DS_Store)
// ---------------------------------------------------------------------------
await runTest('30. v2.2: isHiddenSystemFile & isFastqName reject __MACOSX / ._ AppleDouble / .DS_Store', () => {
  assert.equal(isHiddenSystemFile('__MACOSX/A/._15.fastqjoin'), true);
  assert.equal(isHiddenSystemFile('A\\__MACOSX\\._15.fastqjoin'), true);
  assert.equal(isHiddenSystemFile('._15.fastqjoin'), true);
  assert.equal(isHiddenSystemFile('.DS_Store'), true);
  assert.equal(isHiddenSystemFile('Thumbs.db'), true);
  assert.equal(isHiddenSystemFile({ name: '15.fastqjoin', webkitRelativePath: '__MACOSX/A/15.fastqjoin' }), true);
  assert.equal(isHiddenSystemFile({ name: '._15.fastqjoin', webkitRelativePath: 'A/._15.fastqjoin' }), true);
  assert.equal(isHiddenSystemFile({ name: '15.fastqjoin', webkitRelativePath: 'A/15.fastqjoin' }), false);

  assert.equal(isFastqName('._15.fastqjoin'), false);
  assert.equal(isFastqName('__MACOSX/A/._15.fastqjoin'), false);
  assert.equal(isFastqName('A/15.fastqjoin'), true);
  assert.equal(isFastqName('Sample_1_R1.fastq.gz'), true);
});

// ---------------------------------------------------------------------------
// Test 31: Dual-Reference Prime Editing Alignment for Large +90bp Insertion & -90bp Deletion
// ---------------------------------------------------------------------------
await runTest('31. v2.2: Dual-Reference PE alignment recovers large +90bp ins & -90bp del (exact, RC, +SNP)', async () => {
  const rng = makeRng(3131);
  const ref = randomDna(rng, 200);
  const insPayload = randomDna(rng, 90);
  // Insert +90 bp near 5' flank (after pos 35 -> only 35 bp left flank where single-ref Gotoh clips!)
  const editedIns = ref.slice(0, 35) + insPayload + ref.slice(35);
  const assayIns = deriveAssayFromValues(ref, {
    type: 'prime',
    primeEditedSequence: editedIns,
    primeWindow: 15
  }, '');
  assert.ok(assayIns.primeModel && assayIns.primeModel.editedRef === editedIns);
  assert.equal(assayIns.primeModel.netLengthChange, 90);
  assert.equal(assayIns.primeModel.editSummaryType, 'insertion');
  assert.ok(assayIns.primeModel.intendedEdits.some((e) => e.type === 'insertion' && e.alt === insPayload));

  // Build synthetic reads: 40 exact fwd, 10 exact RC, 20 edited+distal SNP at pos 190 (outside ±15bp window), 30 WT
  const editedDistalSnp = editedIns.slice(0, editedIns.length - 10) + (editedIns[editedIns.length - 10] === 'A' ? 'G' : 'A') + editedIns.slice(editedIns.length - 9);
  const fqIns = [
    ...Array.from({ length: 40 }, (_, i) => `@IF${i}\n${editedIns}\n+\n${'I'.repeat(editedIns.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@IR${i}\n${reverseComplement(editedIns)}\n+\n${'I'.repeat(editedIns.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@IS${i}\n${editedDistalSnp}\n+\n${'I'.repeat(editedDistalSnp.length)}`),
    ...Array.from({ length: 30 }, (_, i) => `@WT${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const sIns = normalizeSettings({ minQ: 20, minLen: 30, minIdentity: 80, minCoverage: 70, signalMode: 'intended' });
  sIns.targets = assayIns.targets;
  sIns.primeModel = assayIns.primeModel;
  const parsedIns = parseFastqText(fqIns, sIns);
  const resIns = await analyzeSample({ sample: 'PE_INS90', files: ['ins90.fq'], roles: ['single'] }, parsedIns, ref, sIns);
  assert.equal(resIns.qc.alignedReads, 100, 'all 100 reads (+90bp ins fwd, RC, +SNP, WT) must align via Dual-Ref');
  assert.equal(resIns.qc.primeSummary.pureIntendedReads, 70, '40 fwd + 10 RC + 20 with distal out-of-window SNP = 70 pure PE');
  assert.equal(resIns.qc.primeSummary.uneditedReads, 30);
  assert.equal(resIns.qc.primeSummary.unwantedIndelReads, 0);

  // Large -90 bp deletion (pos 61..150) via manual primeEdits syntax!
  const editedDel = ref.slice(0, 60) + ref.slice(150);
  const assayDel = deriveAssayFromValues(ref, {
    type: 'prime',
    primeEdits: 'del61-150',
    primeWindow: 15
  }, '');
  assert.equal(assayDel.primeModel.editedRef, editedDel, 'manual del61-150 must reconstruct editedRef for Dual-Ref');
  assert.equal(assayDel.primeModel.netLengthChange, -90);
  assert.equal(assayDel.primeModel.editSummaryType, 'deletion');
  const editedDelWithSnp = editedDel.slice(0, 5) + (editedDel[5] === 'A' ? 'T' : 'A') + editedDel.slice(6);
  const fqDel = [
    ...Array.from({ length: 45 }, (_, i) => `@DF${i}\n${editedDel}\n+\n${'I'.repeat(editedDel.length)}`),
    ...Array.from({ length: 15 }, (_, i) => `@DS${i}\n${editedDelWithSnp}\n+\n${'I'.repeat(editedDelWithSnp.length)}`),
    ...Array.from({ length: 40 }, (_, i) => `@DW${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const sDel = normalizeSettings({ minQ: 20, minLen: 30, minIdentity: 80, minCoverage: 70, signalMode: 'intended' });
  sDel.targets = assayDel.targets;
  sDel.primeModel = assayDel.primeModel;
  const parsedDel = parseFastqText(fqDel, sDel);
  const resDel = await analyzeSample({ sample: 'PE_DEL90', files: ['del90.fq'], roles: ['single'] }, parsedDel, ref, sDel);
  assert.equal(resDel.qc.alignedReads, 100, 'all 100 reads (-90bp del exact, +SNP, WT) must align via Dual-Ref');
  assert.equal(resDel.qc.primeSummary.pureIntendedReads, 60, '45 exact + 15 with distal pos-6 SNP = 60 pure PE in ±15bp window');
  assert.equal(resDel.qc.primeSummary.uneditedReads, 40);
});

// ---------------------------------------------------------------------------
// Test 32: PE Quantification Window, Unwanted Indel/Sub Split, Scaffold Incorporation & Live Toggle
// ---------------------------------------------------------------------------
await runTest('32. v2.2: PE window, unwanted indel/sub split, scaffold incorporation & live recompute', async () => {
  const rng = makeRng(3232);
  const ref = randomDna(rng, 220);
  // Intended: -5 bp deletion at pos 111..115
  const peDel5 = ref.slice(0, 110) + ref.slice(115);
  // Intended -5 bp PLUS primer-end 1-bp deletion at pos 10 (far outside ±15 bp window!)
  const peDel5PlusPrimerDel = peDel5.slice(0, 9) + peDel5.slice(10);
  // Intended -5 bp PLUS in-window unwanted SNP at pos 120
  const peDel5PlusInWinSnp = peDel5.slice(0, 114) + (peDel5[114] === 'A' ? 'C' : 'A') + peDel5.slice(115);
  // Real SpCas9 pegRNA 5'->3' scaffold (RT readthrough past RTT copies the 3' tail ...GGCACCGAGTCGGTGC -> RC GCACCGACTCGGTGCC)
  const fullScaffold = 'GTTTTAGAGCTAGAAATAGCAAGTTAAAATAAGGCTAGTCCGTTATCAACTTGAAAAAGTGGCACCGAGTCGGTGC';
  const scafReadthrough6 = reverseComplement(fullScaffold.slice(-6)); // GCACCG
  // Intended -5 bp PLUS 6-bp RT scaffold readthrough 4 bp downstream (co-occurring intended + unwanted scaffold indel!)
  const pePlusScaffoldRead = peDel5.slice(0, 114) + scafReadthrough6 + peDel5.slice(114);
  // Unwanted indel-only in-window WITH 6-bp scaffold tail inserted at pos 112
  const scaffoldOnlyRead = ref.slice(0, 112) + scafReadthrough6 + ref.slice(112);
  // Unwanted sub-only in-window at pos 113
  const unwSubRead = ref.slice(0, 112) + (ref[112] === 'G' ? 'T' : 'G') + ref.slice(113);
  // Unwanted primer-end 1-bp deletion only (WT inside window!)
  const wtPrimerDelOnly = ref.slice(0, 8) + ref.slice(9);

  const fq = [
    ...Array.from({ length: 30 }, (_, i) => `@P${i}\n${peDel5}\n+\n${'I'.repeat(peDel5.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@PP${i}\n${peDel5PlusPrimerDel}\n+\n${'I'.repeat(peDel5PlusPrimerDel.length)}`),
    ...Array.from({ length: 5 }, (_, i) => `@PI${i}\n${peDel5PlusInWinSnp}\n+\n${'I'.repeat(peDel5PlusInWinSnp.length)}`),
    ...Array.from({ length: 5 }, (_, i) => `@PS${i}\n${pePlusScaffoldRead}\n+\n${'I'.repeat(pePlusScaffoldRead.length)}`),
    ...Array.from({ length: 5 }, (_, i) => `@SC${i}\n${scaffoldOnlyRead}\n+\n${'I'.repeat(scaffoldOnlyRead.length)}`),
    ...Array.from({ length: 5 }, (_, i) => `@US${i}\n${unwSubRead}\n+\n${'I'.repeat(unwSubRead.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@WP${i}\n${wtPrimerDelOnly}\n+\n${'I'.repeat(wtPrimerDelOnly.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@WT${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';

  const assayWin = deriveAssayFromValues(ref, {
    type: 'prime',
    primeEditedSequence: peDel5,
    primeWindow: 15,
    primeScaffold: fullScaffold
  }, '');
  const s = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'intended' });
  s.targets = assayWin.targets;
  s.primeModel = assayWin.primeModel;
  const parsed = parseFastqText(fq, s);
  const sample = await analyzeSample({ sample: 'PE_WIN', files: ['win.fq'], roles: ['single'] }, parsed, ref, s);
  const pe = sample.qc.primeSummary;

  assert.equal(pe.evaluableReads, 100);
  assert.equal(pe.pureIntendedReads, 50, '±15bp window recovers 30 exact + 20 primer-end-del reads as Pure PE');
  assert.equal(pe.intendedWithUnwantedReads, 10, '5 in-window SNP + 5 intended+scaffold reads = 10 intendedWithUnwanted');
  assert.equal(pe.unwantedIndelReads, 5, '5 scaffoldOnly = 5 mutually-exclusive unwantedIndel-only');
  assert.equal(pe.anyUnwantedIndelReads, 10, '5 scaffoldOnly + 5 intended+scaffold = 10 anyUnwantedIndelReads');
  assert.equal(pe.unwantedSubReads, 5, 'in-window sub counted separately from unwanted indel');
  assert.equal(pe.uneditedReads, 30, '20 exact WT + 10 primer-end-del-only WT = 30 unedited in window');
  assert.equal(pe.scaffoldIncorpReads, 10, '3-prime RTT-adjacent scaffold tail GCACCG detected in all 10 readthrough reads');
  assert.ok(Math.abs(pe.pePurityPct - (50 / 60) * 100) < 0.05, 'PE purity = pure / (pure + anyUnwantedIndelReads)');
  assert.ok(Math.abs(pe.editToIndelRatio - 5) < 0.01, 'Edit:Indel = 50 / 10 = 5.0');
  assert.ok(pe.pureIntendedCiLow > 39 && pe.pureIntendedCiHigh < 61, 'Wilson 95% CI populated');

  // Co-occurring intended SNP + separate unwanted scaffold indel must ALSO count in anyUnwantedIndelReads!
  const snpRef = ref.slice(0, 109) + (ref[109] === 'A' ? 'G' : 'A') + ref.slice(110);
  const snpPlusScaf = snpRef.slice(0, 114) + scafReadthrough6 + snpRef.slice(114);
  const assaySnp = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: snpRef, primeWindow: 15, primeScaffold: fullScaffold }, '');
  const sSnp = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'intended' });
  sSnp.targets = assaySnp.targets;
  sSnp.primeModel = assaySnp.primeModel;
  const fqCo = [
    ...Array.from({ length: 30 }, (_, i) => `@A${i}\n${snpRef}\n+\n${'I'.repeat(snpRef.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@B${i}\n${snpPlusScaf}\n+\n${'I'.repeat(snpPlusScaf.length)}`),
    ...Array.from({ length: 60 }, (_, i) => `@C${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const resCo = await analyzeSample({ sample: 'PE_CO', files: ['co.fq'], roles: ['single'] }, parseFastqText(fqCo, sSnp), ref, sSnp);
  assert.equal(resCo.qc.primeSummary.intendedWithUnwantedReads, 10);
  assert.equal(resCo.qc.primeSummary.unwantedIndelReads, 0, 'mutually exclusive unwantedIndel-only = 0');
  assert.equal(resCo.qc.primeSummary.anyUnwantedIndelReads, 10, 'anyUnwantedIndel includes intendedWithUnwanted scaffold indels');
  assert.equal(resCo.qc.primeSummary.scaffoldIncorpReads, 10);
  assert.ok(Math.abs(resCo.qc.primeSummary.pePurityPct - 75.0) < 0.05, 'PE purity = 30/(30+10) = 75.0%, NOT inflated 100%');
  assert.ok(Math.abs(resCo.qc.primeSummary.editToIndelRatio - 3.0) < 0.01, 'Edit:Indel = 30/10 = 3.0x');

  // Live toggle window -> 0 (full amplicon): primer-end deletions now count as unwanted!
  const assayFull = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: peDel5, primeWindow: 0, primeScaffold: fullScaffold }, '');
  s.primeModel = assayFull.primeModel;
  recomputeSampleSignal(sample, s);
  assert.equal(sample.qc.primeSummary.pureIntendedReads, 30, 'full amplicon drops 20 primer-del reads out of pure PE');
  assert.equal(sample.qc.primeSummary.intendedWithUnwantedReads, 30, '20 primer-del + 5 in-win SNP + 5 intended+scaf = 30 intended+unwanted');
  assert.equal(sample.qc.primeSummary.unwantedIndelReads, 15, '5 scaffoldOnly + 10 WT primer-del = 15 unwantedIndel-only');
  assert.equal(sample.qc.primeSummary.anyUnwantedIndelReads, 40, '15 unwantedIndel-only + 20 intended+primer-del + 5 intended+scaf = 40 anyUnwantedIndel');
});

// ---------------------------------------------------------------------------
// Test 33: Signal Modes (deletion / insertion) & Read-Level Indel Breakdown + Events CSV
// ---------------------------------------------------------------------------
await runTest('33. v2.2: signalMode deletion/insertion separation, indelSummary (scoped vs full) & indel_events_table.csv', async () => {
  const rng = makeRng(3333);
  const ref = randomDna(rng, 160);
  // Pure deletion at pos 80..82 (-3 bp, in-frame)
  const del3 = ref.slice(0, 79) + ref.slice(82);
  // Pure insertion at pos 85 (+2 bp, frameshift)
  const ins2 = ref.slice(0, 85) + 'AT' + ref.slice(85);
  // Complex del + ins in same read (del 80..80 + ins 85+C -> net 0, in-frame)
  const delIns = ref.slice(0, 79) + ref.slice(80, 85) + 'C' + ref.slice(85);
  // Distal deletion at pos 10 (outside target 75-90 ± 5 bp window)
  const distalDel = ref.slice(0, 9) + ref.slice(10);

  const fq = [
    ...Array.from({ length: 25 }, (_, i) => `@D${i}\n${del3}\n+\n${'I'.repeat(del3.length)}`),
    ...Array.from({ length: 15 }, (_, i) => `@I${i}\n${ins2}\n+\n${'I'.repeat(ins2.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@C${i}\n${delIns}\n+\n${'I'.repeat(delIns.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@O${i}\n${distalDel}\n+\n${'I'.repeat(distalDel.length)}`),
    ...Array.from({ length: 40 }, (_, i) => `@W${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';

  const s = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'deletion' });
  s.targets = new Set([78, 79, 80, 81, 82, 83, 84, 85, 86]);
  const parsed = parseFastqText(fq, s);
  const sample = await analyzeSample({ sample: 'INDEL_S1', files: ['ind.fq'], roles: ['single'] }, parsed, ref, s);

  // Deletion-only signal mode: pos 80 has del3 (25) + delIns (10) = 35%, pos 85 has 0% deletion!
  assert.equal(sample.positionRows[79].displayReads, 35, 'deletion mode at pos 80 = 25 del3 + 10 delIns');
  assert.equal(sample.positionRows[84].displayReads, 0, 'deletion mode at pos 85 ignores pure insertions');

  // Switch live to insertion-only mode
  s.signalMode = 'insertion';
  recomputeSampleSignal(sample, s);
  assert.equal(sample.positionRows[79].displayReads, 0, 'insertion mode at pos 80 ignores pure deletions');
  assert.equal(sample.positionRows[84].displayReads, 25, 'insertion mode at pos 85 = 15 ins2 + 10 delIns');

  // Scoped vs Full indel breakdown
  const sc = sample.qc.indelSummary.scoped;
  const fl = sample.qc.indelSummary.full;
  assert.equal(sc.pureDeletionReads, 25, 'scoped excludes 10 distal pos-10 deletions');
  assert.equal(sc.pureInsertionReads, 15);
  assert.equal(sc.complexDelInsReads, 10);
  assert.equal(sc.anyDeletionReads, 35);
  assert.equal(sc.anyInsertionReads, 25);
  assert.equal(sc.anyIndelReads, 50);
  assert.equal(sc.frameshiftReads, 15, 'only +2bp ins2 is frameshift; del3 (-3) and delIns (0) are in-frame');
  assert.ok(Math.abs(sc.delToInsRatio - 35 / 25) < 1e-6);

  assert.equal(fl.pureDeletionReads, 35, 'full amplicon includes the 10 distal pos-10 deletions');
  assert.equal(fl.anyIndelReads, 60);
  assert.equal(sc.topDeletions[0].reads, 25);
  assert.equal(sc.topInsertions[0].reads, 15);

  const site = buildSiteResult([sample], { siteId: 'primary', siteName: 'IndelSite', reference: ref, settings: s });
  const csv = buildIndelEventsCsv({ sites: [site] }, (x) => x, 'scoped');
  assert.ok(csv.includes('event_type') && csv.includes('deletion') && csv.includes('insertion'));
});

// ---------------------------------------------------------------------------
// Test 34: New v2.2 SVGs, Report Tables, Sample Summary Columns & Setting Template Round-Trip
// ---------------------------------------------------------------------------
await runTest('34. v2.2: Prime Outcome SVG, Del/Ins Profile SVG, Scoped Indel Dist SVG, CSV & Template round-trip', async () => {
  const rng = makeRng(3434);
  const ref = randomDna(rng, 140);
  const peIns = ref.slice(0, 70) + 'ACGTTA' + ref.slice(70);
  const assay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: peIns, primeWindow: 15 }, '');
  const s = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'intended' });
  s.targets = assay.targets;
  s.primeModel = assay.primeModel;
  const fq = [
    ...Array.from({ length: 40 }, (_, i) => `@E${i}\n${peIns}\n+\n${'I'.repeat(peIns.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@D${i}\n${ref.slice(0, 68) + ref.slice(71)}\n+\n${'I'.repeat(ref.length - 3)}`),
    ...Array.from({ length: 50 }, (_, i) => `@W${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const parsed = parseFastqText(fq, s);
  const sample = await analyzeSample({ sample: 'PE_FIG', files: ['fig.fq'], roles: ['single'] }, parsed, ref, s);
  const site = buildSiteResult([sample], { siteId: 'primary', siteName: 'PE_Site', reference: ref, settings: s });
  const run = { runName: 'PE_v22', createdAt: new Date(), sites: [site], qcRows: site.qcRows };

  const peSvg = buildPrimeOutcomeSummarySvg(site);
  assert.ok(peSvg.startsWith('<svg ') && peSvg.includes('Prime Editing Efficiency') && peSvg.includes('40.0%'));
  const diSvg = buildDelInsProfileSvg(site, sample);
  assert.ok(diSvg.startsWith('<svg ') && diSvg.includes('Deletion vs Insertion Profile') && diSvg.includes('Deletion % (top)'));
  const indScopedSvg = buildIndelDistributionSvg(site, sample, { scope: 'scoped' });
  const expectedSpan = `[${sample.qc.indelSummary.scopeMin}–${sample.qc.indelSummary.scopeMax} bp]`;
  assert.ok(indScopedSvg.startsWith('<svg ') && indScopedSvg.includes(expectedSpan), 'scoped indel SVG includes exact window range');

  const summaryCsv = buildSampleSummaryCsv(run);
  const headerCols = parseCsvLine(summaryCsv.split('\n')[0]);
  assert.ok(headerCols.includes('pe_pure_ci95_low_pct'));
  assert.ok(headerCols.includes('pe_unwanted_indel_pct'));
  assert.ok(headerCols.includes('pe_edit_to_indel_ratio'));
  assert.ok(headerCols.includes('scoped_pure_del_pct'));
  assert.ok(headerCols.includes('scoped_pure_ins_pct'));

  const md = buildReport(run, site);
  assert.ok(md.includes('Insertion & Deletion Read-Level Breakdown') && md.includes('PE purity (Edit:Indel)'));

  const tpl = buildSettingTemplateCsv();
  const parsedTpl = parseSettingCsv(tpl);
  assert.equal(parsedTpl.sites[2].assayValues.primeWindow, '15', 'setting template prime row preserves prime_window=15');
});

// ---------------------------------------------------------------------------
// Test 35: composeAlignments Parity on Truncated Edited Read (refStartOffset > 0)
// ---------------------------------------------------------------------------
await runTest('35. v2.2: composeAlignments preserves exact WT coordinates & coverage for truncated edited reads', () => {
  const rng = makeRng(3535);
  const ref = randomDna(rng, 180);
  const ins = randomDna(rng, 40);
  const edited = ref.slice(0, 80) + ins + ref.slice(80);
  const assay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: edited, primeWindow: 15 }, '');
  // Truncated edited read missing first 20 bp and last 15 bp of editedRef
  const truncRead = edited.slice(20, edited.length - 15);
  const edAln = alignRead(edited, truncRead, buildRefIndex(edited));
  assert.equal(edAln.refStartOffset, 20);
  const composed = composeAlignments(assay.primeModel.wtToEditedAln, edAln, ref.length);
  const edits = collectEdits(composed);
  assert.equal(edits.coveredStart, 21, '1-based coveredStart after 20-bp 5-prime truncation must be 21');
  assert.equal(edits.coveredEnd, 165, '1-based coveredEnd after 15-bp 3-prime truncation must be 165');
  assert.equal(edits.items.length, 1, 'truncated edited read has exactly the 1 intended +40bp insertion');
  assert.equal(edits.items[0].type, 'insertion');
  assert.equal(edits.items[0].key, assay.primeModel.intendedEdits[0].key, 'canonical left-aligned insertion matches intended PE key');
  assert.equal(edits.items[0].alt.length, ins.length);
  assert.ok(Math.abs(composed.refCoverage - (145 / 180)) < 1e-6, 'refCoverage matches exact covered span / refLen');
});

// ---------------------------------------------------------------------------
// Test 36: Cold-Audit P0 Regressions — Dual-Ref Shifted-NHEJ Guard, Overhang Trim, 15-bp Recoding
// ---------------------------------------------------------------------------
await runTest('36. v2.2 Cold-Audit P0: shifted-NHEJ wtScore gate, D+I collapse, overhang trim & 15bp recoding', async () => {
  const rng = makeRng(3636);
  const L40 = randomDna(rng, 40);
  const mid12 = randomDna(rng, 12);
  const R42 = randomDna(rng, 42);
  // Amplicon: L40 + GGG + mid12 + CCC + R42 (100 bp)
  const ref = L40 + 'GGG' + mid12 + 'CCC' + R42;
  const intendedDel = L40 + 'CCC' + R42; // del41-55 (-15 bp)
  const shiftedNhej = L40 + 'GGG' + R42; // del44-58 (-15 bp shifted!)
  const adjByproduct = L40 + 'T' + 'CCC' + R42; // G41T + del42-55 (1-base sub + 14-bp del)

  const assay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: intendedDel, primeWindow: 15 }, '');
  const s = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'intended' });
  s.targets = assay.targets;
  s.primeModel = assay.primeModel;
  const fq = [
    ...Array.from({ length: 20 }, (_, i) => `@I${i}\n${intendedDel}\n+\n${'I'.repeat(intendedDel.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@N${i}\n${shiftedNhej}\n+\n${'I'.repeat(shiftedNhej.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@B${i}\n${adjByproduct}\n+\n${'I'.repeat(adjByproduct.length)}`),
    ...Array.from({ length: 40 }, (_, i) => `@W${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const res = await analyzeSample({ sample: 'NHEJ_GUARD', files: ['g.fq'], roles: ['single'] }, parseFastqText(fq, s), ref, s);
  assert.equal(res.qc.primeSummary.pureIntendedReads, 20, 'exact intended deletion recovered');
  assert.equal(res.qc.primeSummary.intendedWithUnwantedReads, 0, 'shifted NHEJ & adjacent byproduct must NOT be miscalled as intendedWithUnwanted');
  assert.equal(res.qc.primeSummary.unwantedIndelReads, 40, 'both shifted NHEJ (20) & adjacent byproduct (20) classified cleanly as unwantedIndel');
  assert.equal(res.qc.indelSummary.scoped.complexDelInsReads, 0, 'adjacent byproduct must NOT fabricate fake I+D complexDelIns');

  // Overhanging pasted edited amplicon ("TTTTT" + intendedDel) must trim editedRef to match wtToEditedAln
  const overhangAssay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: 'TTTTT' + intendedDel, primeWindow: 15 }, '');
  assert.equal(overhangAssay.primeModel.editedRef, intendedDel, '5-prime overhang trimmed to exact aligned editedRef');
  assert.equal(overhangAssay.primeModel.wtToEditedAln.alignedRead.replace(/-/g, ''), overhangAssay.primeModel.editedRef);

  // 15-bp multi-base recoding on 65-bp amplicon (WT identity 76.9% < 80%) must pass via editedIdentity!
  const shortRef = randomDna(rng, 65);
  const recode15 = shortRef.slice(25, 40).split('').map((b) => (b === 'A' ? 'C' : b === 'C' ? 'G' : b === 'G' ? 'T' : 'A')).join('');
  const recoded = shortRef.slice(0, 25) + recode15 + shortRef.slice(40);
  const recodedPlus1 = recoded.slice(0, 5) + (recoded[5] === 'A' ? 'T' : 'A') + recoded.slice(6);
  const recAssay = deriveAssayFromValues(shortRef, { type: 'prime', primeEditedSequence: recoded, primeWindow: 10 }, '');
  const sRec = normalizeSettings({ minQ: 20, minLen: 30, minIdentity: 80, signalMode: 'intended' });
  sRec.targets = recAssay.targets;
  sRec.primeModel = recAssay.primeModel;
  const fqRec = [
    ...Array.from({ length: 30 }, (_, i) => `@R${i}\n${recoded}\n+\n${'I'.repeat(recoded.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@S${i}\n${recodedPlus1}\n+\n${'I'.repeat(recodedPlus1.length)}`),
    ...Array.from({ length: 60 }, (_, i) => `@W${i}\n${shortRef}\n+\n${'I'.repeat(shortRef.length)}`)
  ].join('\n') + '\n';
  const resRec = await analyzeSample({ sample: 'RECODE15', files: ['r.fq'], roles: ['single'] }, parseFastqText(fqRec, sRec), shortRef, sRec);
  assert.equal(resRec.qc.alignedReads, 100, '15-bp recoding reads (76.9% WT id, 98-100% editedId) must NOT be dropped');
  assert.equal(resRec.qc.primeSummary.pureIntendedReads, 40, '30 exact + 10 distal-SNP recoded reads recovered as pure PE');
});

// ---------------------------------------------------------------------------
// Test 37: Cold-Audit P0/P1 Regressions — Unwanted Signal Fallback, Report Conservation, Order-Free Manual Edits & Hidden Dirs
// ---------------------------------------------------------------------------
await runTest('37. v2.2.1 Team-Audit: non-Prime unwanted=0 vs empty-Prime unwanted>0, report partial+unw, sub+ins order & hidden dirs', async () => {
  const rng = makeRng(3737);
  const ref = randomDna(rng, 120);
  const mut = ref.slice(0, 40) + (ref[40] === 'A' ? 'G' : 'A') + ref.slice(41);
  const fq = `@M1\n${mut}\n+\n${'I'.repeat(mut.length)}\n@W1\n${ref}\n+\n${'I'.repeat(ref.length)}\n`;

  // Non-Prime site (primeModel === null): intended base/indel edits must NOT be labeled unwanted_edit_reads
  const sNonPe = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'all' });
  sNonPe.targets = new Set([41]);
  const resNonPe = await analyzeSample({ sample: 'NON_PE', files: ['u.fq'], roles: ['single'] }, parseFastqText(fq, sNonPe), ref, sNonPe);
  assert.equal(resNonPe.positionRows[40].unwantedEditReads, 0, 'non-Prime site must keep unwantedEditReads === 0');

  // Prime mode with empty intendedEdits (primeModel != null, intendedEdits: []): unwanted signal counts edits
  const emptyPe = deriveAssayFromValues(ref, { type: 'prime' }, '41');
  const sUnw = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'unwanted' });
  sUnw.targets = emptyPe.targets;
  sUnw.primeModel = emptyPe.primeModel;
  const resUnw = await analyzeSample({ sample: 'UNW_EMPTY_PE', files: ['u.fq'], roles: ['single'] }, parseFastqText(fq, sUnw), ref, sUnw);
  assert.equal(resUnw.positionRows[40].unwantedEditReads, 1, 'empty Prime model counts edits under unwanted signal');
  assert.equal(resUnw.positionRows[40].displayReads, 1);

  // Manual sub + adjacent ins must work in BOTH input orders
  const b45 = ref[44];
  const alt45 = b45 === 'C' ? 'T' : 'C';
  const mOrder1 = deriveAssayFromValues(ref, { type: 'prime', primeEdits: `${b45}45${alt45}, 45insATG` }, '');
  const mOrder2 = deriveAssayFromValues(ref, { type: 'prime', primeEdits: `45insATG, ${b45}45${alt45}` }, '');
  assert.ok(mOrder1.primeModel.editedRef && mOrder1.primeModel.editedRef === mOrder2.primeModel.editedRef, 'sub+ins synthesis is order-independent');

  // Flank p=4 insertion (+10bp at pos 4) recovered cleanly without semi-global clipping
  const edgeIns = ref.slice(0, 4) + 'ACGTACGTAC' + ref.slice(4);
  const edgeAssay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: edgeIns, primeWindow: 15 }, '');
  assert.equal(edgeAssay.primeModel.intendedEdits.length, 1);
  assert.equal(edgeAssay.primeModel.intendedEdits[0].type, 'insertion');
  assert.equal(edgeAssay.primeModel.intendedEdits[0].alt.length, 10);

  // Report partial + partialWithUnwanted sum parity
  const e1 = `${ref[39]}40${ref[39] === 'A' ? 'G' : 'A'}`;
  const e2 = `${ref[49]}50${ref[49] === 'C' ? 'T' : 'C'}`;
  const pe2 = deriveAssayFromValues(ref, { type: 'prime', primeEdits: `${e1}, ${e2}`, primeWindow: 15 }, '');
  const partialPlusUnw = ref.slice(0, 39) + (ref[39] === 'A' ? 'G' : 'A') + ref.slice(40, 44) + (ref[44] === 'T' ? 'G' : 'T') + ref.slice(45);
  const s2 = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'intended' });
  s2.targets = pe2.targets;
  s2.primeModel = pe2.primeModel;
  const res2 = await analyzeSample({ sample: 'P2', files: ['p2.fq'], roles: ['single'] }, parseFastqText(`@A\n${partialPlusUnw}\n+\n${'I'.repeat(partialPlusUnw.length)}\n@W\n${ref}\n+\n${'I'.repeat(ref.length)}\n`, s2), ref, s2);
  const site2 = buildSiteResult([res2], { siteId: 'primary', siteName: 'S2', reference: ref, settings: s2 });
  const run2 = { runName: 'R2', createdAt: new Date(), sites: [site2], qcRows: site2.qcRows };
  const md2 = buildReport(run2, site2);
  const html2 = buildHtmlReport(run2, site2);
  assert.ok(md2.includes('50.00% (1)'), 'Markdown report includes partialIntendedWithUnwanted in partial column');
  assert.ok(html2.includes('50.00% (1)') && html2.includes('any unwanted indel'), 'HTML report includes partial+unwanted and any unwanted indel');

  // Hardened hidden directory & _relativePath checks
  assert.equal(isHiddenSystemFile('.git/config.txt'), true);
  assert.equal(isHiddenSystemFile('run/.hidden/1.fastq'), true);
  assert.equal(isHiddenSystemFile('__macosx/A/1.fastqjoin'), true);
  assert.equal(isHiddenSystemFile('Desktop.ini'), true);
  assert.equal(isHiddenSystemFile({ name: '1.fastqjoin', _relativePath: '__MACOSX/A/1.fastqjoin' }), true);
});

// ---------------------------------------------------------------------------
// Test 38: Cold-Audit P1-3/P1-4 — Deletion Flank Observability, PE Window Coverage, N-Ins & Boundary Symmetry
// ---------------------------------------------------------------------------
await runTest('38. v2.2.1 Team-Audit: deletion flank observability (no WT Dual-Ref hallucination), partial-window evaluability & wStart-1 symmetry', async () => {
  const rng = makeRng(3838);
  const ref = randomDna(rng, 160);
  // Intended deletion at pos 81..85, window ±15 -> 66..100
  const peDel = ref.slice(0, 80) + ref.slice(85);
  const assay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: peDel, primeWindow: 15 }, '');
  const s = normalizeSettings({ minQ: 20, minLen: 30, minCoverage: 50, signalMode: 'unwanted' });
  s.targets = assay.targets;
  s.primeModel = assay.primeModel;

  // Read truncated at 5' so coveredStart = 81 (misses left flank 80!) -> MUST stay exact WT & classify uncovered
  const truncAtDel = ref.slice(80);
  // Read truncated at 3' so coveredEnd = 90 (covers del 81..85 + flanks 80 & 86, partial window) -> evaluable as unedited!
  const truncHalfWin = ref.slice(0, 90);
  // Full read with boundary insertion anchored at wStart - 1 (pos 65 -> between 65 and 66)
  const wStart = assay.primeModel.windowRange.start;
  const boundaryInsRead = ref.slice(0, wStart - 1) + 'TT' + ref.slice(wStart - 1);

  const fq = [
    `@TD\n${truncAtDel}\n+\n${'I'.repeat(truncAtDel.length)}`,
    `@TW\n${truncHalfWin}\n+\n${'I'.repeat(truncHalfWin.length)}`,
    `@BI\n${boundaryInsRead}\n+\n${'I'.repeat(boundaryInsRead.length)}`,
    `@PE\n${peDel}\n+\n${'I'.repeat(peDel.length)}`
  ].join('\n') + '\n';
  const res = await analyzeSample({ sample: 'OBS_TEST', files: ['o.fq'], roles: ['single'] }, parseFastqText(fq, s), ref, s);
  assert.equal(res.qc.primeSummary.uncoveredReads, 1, 'flank-missing read classified uncovered (no Dual-Ref hallucination on WT read)');
  assert.equal(res.qc.primeSummary.evaluableReads, 3, 'partial-window read covering edit+flanks remains evaluable');
  assert.equal(res.qc.primeSummary.pureIntendedReads, 1);
  assert.equal(res.qc.primeSummary.uneditedReads, 1, 'truncHalfWin spanning del81-85 + flanks classified cleanly as unedited');
  assert.equal(res.qc.primeSummary.unwantedIndelReads, 1, 'boundary insertion at wStart-1 counted in PE unwantedIndel');
  assert.equal(res.qc.indelSummary.scoped.pureInsertionReads, 1, 'boundary insertion at wStart-1 also counted in scoped indelSummary');
  assert.equal(res.positionRows[wStart - 2].unwantedEditReads, 0, 'ignored position wStart-1 must not receive unwantedEditReads');
  assert.equal(res.positionRows[wStart - 1].unwantedEditReads, 1, 'boundary insertion unwantedEditReads attributed cleanly to wStart');
});

// ---------------------------------------------------------------------------
// Test 39: v2.2.1 Team-Audit P0 — Terminal Overhang Collapse Guard & 3-Silent-Sub NHEJ Counterexample
// ---------------------------------------------------------------------------
await runTest('39. v2.2.1 Team-Audit P0: collapseAdjacentIndels terminal guard & 3-silent-sub shifted-NHEJ rejection', async () => {
  const rng = makeRng(3939);
  const ref = randomDna(rng, 200);
  const ins80 = randomDna(rng, 80);
  const editedIns = ref.slice(0, 100) + ins80 + ref.slice(100);
  const assayIns = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: editedIns, primeWindow: 15 }, '');
  // Read truncated inside the +80 bp insertion (stops at 100 + 30 = 130 of editedRef, never reaches right flank!)
  const truncInIns = editedIns.slice(0, 130);
  const edAln = alignRead(editedIns, truncInIns, buildRefIndex(editedIns));
  const composed = composeAlignments(assayIns.primeModel.wtToEditedAln, edAln, ref.length);
  assert.ok(composed.refCoverage < 0.65, `truncated read inside +80bp ins must NOT collapse right overhang into full coverage (got ${composed.refCoverage})`);
  const truncEdits = collectEdits(composed);
  assert.equal(truncEdits.coveredEnd, 100, 'coveredEnd must stop at pos 100 before unaligned right flank');

  // Auditor #1 counterexample: intended 3 silent subs + del41-55 vs shifted NHEJ (3 silent subs + del43-56)
  const L30 = randomDna(rng, 30);
  const mid10 = randomDna(rng, 10);
  const del15 = 'ACGTACGTACGTACG';
  const R60 = randomDna(rng, 60);
  const ref2 = L30 + mid10 + del15 + R60; // 115 bp
  const flip = (b) => (b === 'A' ? 'G' : b === 'G' ? 'A' : b === 'C' ? 'T' : 'C');
  const s30 = ref2.slice(0, 10) + flip(ref2[10]) + ref2.slice(11, 20) + flip(ref2[20]) + ref2.slice(21, 30) + flip(ref2[30]) + ref2.slice(31, 40);
  const intended = s30 + R60; // 3 silent subs + del41-55 (-15 bp)
  const shiftedNhej = s30 + del15.slice(0, 2) + R60.slice(1); // 3 silent subs + del43-56 (-14 bp shifted!)
  const assay2 = deriveAssayFromValues(ref2, { type: 'prime', primeEditedSequence: intended, primeWindow: 20 }, '');
  const s2 = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'intended' });
  s2.targets = assay2.targets;
  s2.primeModel = assay2.primeModel;
  const fq2 = [
    ...Array.from({ length: 20 }, (_, i) => `@I${i}\n${intended}\n+\n${'I'.repeat(intended.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@N${i}\n${shiftedNhej}\n+\n${'I'.repeat(shiftedNhej.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@W${i}\n${ref2}\n+\n${'I'.repeat(ref2.length)}`)
  ].join('\n') + '\n';
  const res2 = await analyzeSample({ sample: 'SILENT_NHEJ', files: ['sn.fq'], roles: ['single'] }, parseFastqText(fq2, s2), ref2, s2);
  assert.equal(res2.qc.primeSummary.pureIntendedReads, 20);
  assert.equal(res2.qc.primeSummary.intendedWithUnwantedReads, 0, '3-sub shifted NHEJ must NOT be overwritten into intendedWithUnwanted');
  assert.equal(res2.qc.indelSummary.scoped.complexDelInsReads, 0, '3-sub shifted NHEJ must NOT fabricate fake del+ins');
});

// ---------------------------------------------------------------------------
// Test 40: v2.2.1 Team-Audit P0/P1 — N-Insertion Accounting, epegRNA Poly-T Scaffold & Terminal Manual Edits
// ---------------------------------------------------------------------------
await runTest('40. v2.2.1 Team-Audit: N-containing unwanted ins accounting, epegRNA scaffold trim & terminal del1-10', async () => {
  const rng = makeRng(4040);
  const ref = randomDna(rng, 160);
  const peIns = ref.slice(0, 80) + 'ATG' + ref.slice(80);
  // Full epegRNA pasted with tevopreQ1 + U6 poly-T terminator
  const epegScaffold = 'GTTTTAGAGCTAGAAATAGCAAGTTAAAATAAGGCTAGTCCGTTATCAACTTGAAAAAGTGGCACCGAGTCGGTGCGCGGTTCTATCTAGTTACGCGTTAAACCAACTAGAAATTTTTTT';
  const assay = deriveAssayFromValues(ref, {
    type: 'prime',
    primeEditedSequence: peIns,
    primeWindow: 15,
    primeScaffold: epegScaffold
  }, '');
  assert.ok(assay.primeModel.scaffoldSeq.endsWith('GGCACCGAGTCGGTGC'), 'epegRNA 3-prime motif + poly-T trimmed cleanly to SpCas9 scaffold core');
  assert.ok(assay.warning.toLowerCase().includes('trimmed'), 'user warned when epegRNA/poly-T tail trimmed');

  const s = normalizeSettings({ minQ: 20, minLen: 30, dropN: false, signalMode: 'intended' });
  s.targets = assay.targets;
  s.primeModel = assay.primeModel;
  // 1) Pure intended ATG + 10-bp N-containing unwanted insertion at pos 84 -> MUST count as unwantedIndel (NOT pureIntended!)
  const unwInsWithN = peIns.slice(0, 87) + 'GCACCGACTN' + peIns.slice(87);
  // 2) Intended ATG with an N base inside it (ANG) -> compatible with intended ATG -> MUST classify uncovered!
  const maskedIntended = ref.slice(0, 80) + 'ANG' + ref.slice(80);
  // 3) Merged intended + 1-mismatch scaffold readthrough (ATGGCACCCA vs GCACCG -> 1 mismatch in 6-bp tip!)
  const scaf1mm = ref.slice(0, 80) + 'ATG' + 'GCACCA' + ref.slice(80);
  const fq = [
    `@P1\n${peIns}\n+\n${'I'.repeat(peIns.length)}`,
    `@UN\n${unwInsWithN}\n+\n${'I'.repeat(unwInsWithN.length)}`,
    `@MI\n${maskedIntended}\n+\n${'I'.repeat(maskedIntended.length)}`,
    `@S1\n${scaf1mm}\n+\n${'I'.repeat(scaf1mm.length)}`
  ].join('\n') + '\n';
  const res = await analyzeSample({ sample: 'N_INS_SCAF', files: ['n.fq'], roles: ['single'] }, parseFastqText(fq, s), ref, s);
  assert.equal(res.qc.primeSummary.pureIntendedReads, 1, 'N-containing unwanted insertion must NEVER leak into pureIntended');
  assert.equal(res.qc.primeSummary.intendedWithUnwantedReads, 1, 'intended ATG + 10-bp N-containing insertion classified intendedWithUnwanted');
  assert.equal(res.qc.primeSummary.anyUnwantedIndelReads, 2, 'both N-containing unwanted ins & scaffold readthrough counted in anyUnwantedIndel');
  assert.equal(res.qc.primeSummary.uncoveredReads, 1, 'N-masked intended ATG (ANG) classified uncovered');
  assert.equal(res.qc.primeSummary.scaffoldIncorpReads, 1, '1-mismatch 6-bp scaffold junction tip detected after stripping intended ATG');

  // Terminal manual deletion del1-10 (0-bp left flank, unambiguous boundary bases): alignPrimeReferencePair recovers exact edit
  const termRef = 'A' + ref.slice(1, 10) + 'T' + ref.slice(11);
  const termAssay = deriveAssayFromValues(termRef, { type: 'prime', primeEdits: 'del1-10', primeWindow: 15 }, '');
  assert.equal(termAssay.primeModel.intendedEdits.length, 1);
  assert.equal(termAssay.primeModel.intendedEdits[0].type, 'deletion');
  assert.equal(termAssay.primeModel.intendedEdits[0].position, 1);
  assert.equal(termAssay.primeModel.intendedEdits[0].endPosition, 10);
});

// ---------------------------------------------------------------------------
// Test 41: v2.2.1 Team-Audit P1 — Indel Scope Guards, Y-Axis <= 100% Clamp & 96-Sample PE SVG
// ---------------------------------------------------------------------------
await runTest('41. v2.2.1 Team-Audit P1: Prime window=0 full scope, target clamp, Y-axis <=100% & 96-sample/0-eval PE SVG', async () => {
  const rng = makeRng(4141);
  const ref = randomDna(rng, 120);
  const peDel = ref.slice(0, 60) + ref.slice(63);
  const assay0 = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: peDel, primeWindow: 0 }, '');
  const s0 = normalizeSettings({ minQ: 20, minLen: 30, signalMode: 'intended' });
  s0.targets = assay0.targets;
  s0.primeModel = assay0.primeModel;
  // 95% deletion sample (tests Y-axis clamp <= 100% AND primeWindow=0 staying Full amplicon!)
  const fq95 = [
    ...Array.from({ length: 95 }, (_, i) => `@D${i}\n${peDel}\n+\n${'I'.repeat(peDel.length)}`),
    ...Array.from({ length: 5 }, (_, i) => `@W${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const res95 = await analyzeSample({ sample: 'HIGH95', files: ['h.fq'], roles: ['single'] }, parseFastqText(fq95, s0), ref, s0);
  assert.equal(res95.qc.indelSummary.hasScopedWindow, false, 'Prime primeWindow=0 must NOT invent a ±5bp scoped window');
  assert.equal(res95.qc.indelSummary.scopeLabel, 'Full amplicon');

  const site95 = buildSiteResult([res95], { siteId: 'primary', siteName: 'ClampSite', reference: ref, settings: s0 });
  const diSvg = buildDelInsProfileSvg(site95, res95);
  const indSvg = buildIndelDistributionSvg(site95, res95);
  assert.ok(!diSvg.includes('105%') && !diSvg.includes('110%'), 'Del/Ins Y-axis must clamp <= 100%');
  assert.ok(!indSvg.includes('105%') && !indSvg.includes('110%'), 'Indel Dist Y-axis must clamp <= 100%');

  // Out-of-bounds target positions (135-144 on 120-bp ref) must NOT invert scopeMin > scopeMax
  const badTargets = new Set([135, 136, 144]);
  const safeInd = computeIndelBreakdownFromAlleles(res95, { targets: badTargets, primeModel: null });
  assert.equal(safeInd.hasScopedWindow, false, 'out-of-bounds targets fall back cleanly to Full amplicon');
  assert.ok(safeInd.scopeMin <= safeInd.scopeMax);

  // 0-evaluable sample + 40-sample compact PE summary SVG + CJK clipByDisplayWidth
  const truncFq = `@T1\n${ref.slice(61)}\n+\n${'I'.repeat(ref.length - 61)}\n`;
  const s0Cov = { ...s0, minCoverage: 0.4 };
  const resZeroEval = await analyzeSample({ sample: 'ZERO_EVAL', files: ['z.fq'], roles: ['single'] }, parseFastqText(truncFq, s0Cov), ref, s0Cov);
  assert.equal(resZeroEval.qc.primeSummary.evaluableReads, 0);
  assert.ok(resZeroEval.warnings.includes('no evaluable Prime reads'), '0-evaluable sample emits explicit QC warning');
  const manySamples = Array.from({ length: 40 }, (_, i) => ({ ...res95, sample: `S${i + 1}` }));
  manySamples[0] = resZeroEval;
  const site40 = buildSiteResult(manySamples, { siteId: 'primary', siteName: 'Plate40', reference: ref, settings: s0 });
  const pe40Svg = buildPrimeOutcomeSummarySvg(site40);
  assert.ok(pe40Svg.includes('0 eval') && pe40Svg.includes('white-space:pre') && pe40Svg.includes('xml:space="preserve"'));
  assert.ok(clipByDisplayWidth('한국어샘플이름매우긴라벨테스트입니다', 12).endsWith('...'));
});

// ---------------------------------------------------------------------------
// Test 42: v2.2.1 Team-Audit P0 — 10-Locus Uneven Multiplexed Routing, Multi-Row IBS CSV & Formula Guard
// ---------------------------------------------------------------------------
await runTest('42. v2.2.1 Team-Audit P0: 10-locus uneven multiplexed routing (2.5% & +150bp PE), multi-row IBS CSV & formula guard', async () => {
  const rng = makeRng(4242);
  const refs = Array.from({ length: 10 }, () => randomDna(rng, 160));
  // Locus 9 is a +150 bp PE insertion locus
  const peBigIns = refs[9].slice(0, 80) + randomDna(rng, 150) + refs[9].slice(80);
  const entries = refs.map((r, i) => ({
    siteId: `L${i}`,
    refIndex: buildRefIndex(r, 7),
    editedRefIndex: i === 9 ? buildRefIndex(peBigIns, 7) : null
  }));
  // Pooled tube: 300 reads L0, 100 reads L1, 15 reads L2 (2.5% minor locus!), 20 reads L9 (+150bp PE edited reads!), 165 unlisted background reads
  const fqLines = [];
  for (let i = 0; i < 300; i += 1) fqLines.push(`@A${i}\n${refs[0]}\n+\n${'I'.repeat(160)}`);
  for (let i = 0; i < 100; i += 1) fqLines.push(`@B${i}\n${refs[1]}\n+\n${'I'.repeat(160)}`);
  for (let i = 0; i < 15; i += 1) fqLines.push(`@C${i}\n${refs[2]}\n+\n${'I'.repeat(160)}`);
  for (let i = 0; i < 20; i += 1) fqLines.push(`@P${i}\n${peBigIns}\n+\n${'I'.repeat(peBigIns.length)}`);
  const unlisted = randomDna(rng, 160);
  for (let i = 0; i < 165; i += 1) fqLines.push(`@U${i}\n${unlisted}\n+\n${'I'.repeat(160)}`);

  const parsedPool = parseFastqText(fqLines.join('\n') + '\n', normalizeSettings({ minQ: 20, minLen: 20 }));
  const routed = routeSampleToSites(parsedPool, entries);
  assert.ok(routed.includes('L0') && routed.includes('L1'), 'major loci routed');
  assert.ok(routed.includes('L2'), 'minor 2.5% co-pooled locus routed (not dropped by old 5% cutoff)');
  assert.ok(routed.includes('L9'), '+150bp PE insertion locus routed cleanly via editedRefIndex');
  assert.equal(routed.length, 4, 'unlisted background and absent loci L3..L8 not falsely routed');

  // Multi-row IBS Setting CSV (2 run_align_mutations rows)
  const refA = randomDna(rng, 180);
  const refB = randomDna(rng, 180);
  const ibsMulti = [
    `arg,aseq1,${refA}`,
    `arg,site1,${refA.slice(50, 66)}`,
    `arg,aseq2,${refB}`,
    `arg,site2,${refB.slice(60, 76)}`,
    'opts,o1,--user_region_length 40 --user_region_beg_offset 20',
    'run_align_mutations,o1,aseq1,site1,1.fastqjoin,2.fastqjoin',
    'run_align_mutations,o1,aseq2,site2,3.fastqjoin,4.fastqjoin'
  ].join('\n');
  const parsedIbs = parseSettingCsv(ibsMulti);
  assert.equal(parsedIbs.sites.length, 2, 'multi-row IBS Setting CSV parses all run_align_mutations rows');
  assert.equal(parsedIbs.firstSample, 1);
  assert.equal(parsedIbs.sites[0].sampleStart, 1);
  assert.equal(parsedIbs.sites[1].sampleStart, 3);

  // Whitespace-prefix & newline formula injection hardening
  assert.ok(sanitizeSpreadsheetFormula(' =SUM(A1)').startsWith("'"));
  assert.ok(sanitizeSpreadsheetFormula('  +1+1').startsWith("'"));
  assert.ok(csvEncode('\n=HYPERLINK("http://evil")').includes("'\n=HYPERLINK"));
});

// ---------------------------------------------------------------------------
// Test 43: v2.2.1 Team-Audit P1 — Benchmark CLI Parity & Non-Prime Unwanted=0 Lock
// ---------------------------------------------------------------------------
await runTest('43. v2.2.1 Team-Audit: CLI benchmark produces indel_events_table.csv & non-Prime unwanted_edit_reads=0', () => {
  const benchDir = path.join(repoRoot, 'benchmarks', 'public', 'crispresso2_base_editor');
  const cfgPath = path.join(benchDir, 'config.json');
  const resDir = path.join(benchDir, 'results');
  execFileSync(process.execPath, [path.join(repoRoot, 'tools', 'amplicon-analyzer-benchmark.mjs'), cfgPath], { stdio: 'pipe' });
  const indelEventsPath = path.join(resDir, 'indel_events_table.csv');
  assert.ok(fs.existsSync(indelEventsPath), 'CLI benchmark must emit indel_events_table.csv');
  const summaryJson = JSON.parse(fs.readFileSync(path.join(resDir, 'amplicon_run_summary.json'), 'utf8'));
  assert.equal(summaryJson.engineVersion, ENGINE_VERSION);
  assert.equal(summaryJson.outputs.indelEventsTable, 'indel_events_table.csv');
  const targetCsv = fs.readFileSync(path.join(resDir, 'target_window_table.csv'), 'utf8').trim().split(/\r?\n/);
  const hdr = parseCsvLine(targetCsv[0]);
  const unwIdx = hdr.indexOf('unwanted_edit_reads');
  assert.ok(unwIdx >= 0);
  for (let i = 1; i < targetCsv.length; i += 1) {
    assert.equal(Number(parseCsvLine(targetCsv[i])[unwIdx]), 0, 'Cas CBE benchmark target_window_table must have 0 unwanted_edit_reads');
  }
});

// ---------------------------------------------------------------------------
// Test 44: v3.0 Dual-Strand TALED (A>G+T>C) Purity, signalMode='expected', & Peak Target %
// ---------------------------------------------------------------------------
await runTest('44. v3.0 Dual-strand TALED (A>G+T>C) purity, signalMode=expected & peak target %', async () => {
  const ref = 'GCGTACGTACGTAATTCGTTACGTACGTACGTACGTACGTACGTACGTACGT';
  // pos 13=A, pos 14=A, pos 15=T, pos 16=T
  const editAG = ref.slice(0, 12) + 'G' + ref.slice(13); // A13G
  const editTC = ref.slice(0, 14) + 'C' + ref.slice(15); // T15C (opposite strand!)
  const editByprod = ref.slice(0, 12) + 'C' + ref.slice(13); // A13C byproduct
  const expDual = parseExpectedEdit('A>G+T>C');
  assert.equal(expDual.dual, true);
  assert.equal(expDual.pairs.length, 2);

  const settings = {
    ...normalizeSettings({ minQ: 20, minLen: 20, signalMode: 'expected', expectedEdit: 'A>G+T>C' }),
    assayType: 'tale',
    targets: new Set([13, 14, 15, 16])
  };
  const fq = [
    ...Array.from({ length: 40 }, (_, i) => `@AG${i}\n${editAG}\n+\n${'I'.repeat(ref.length)}`),
    ...Array.from({ length: 30 }, (_, i) => `@TC${i}\n${editTC}\n+\n${'I'.repeat(ref.length)}`),
    ...Array.from({ length: 10 }, (_, i) => `@BP${i}\n${editByprod}\n+\n${'I'.repeat(ref.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@WT${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`)
  ].join('\n') + '\n';
  const sample = await analyzeSample({ sample: 'TALED_1', files: ['t.fq'], roles: ['single'] }, parseFastqText(fq, settings), ref, settings);
  assertConservationInvariants(sample, 'TALED_1');
  // Both A13G (40) and T15C (30) count as pure expected (70/80 edited = 87.5% purity)!
  assert.equal(sample.qc.baseEditPurity.expectedPureReads, 70);
  assert.equal(sample.qc.baseEditPurity.byproductOnlyReads, 10);
  assert.ok(Math.abs(sample.qc.baseEditPurity.productPurityPct - 87.5) < 0.01);
  // signalMode='expected' shows 40% at pos 13 (ignoring A13C 10%) and 30% at pos 15!
  assert.ok(Math.abs(sample.positionRows[12].percent - 40.0) < 0.01);
  assert.ok(Math.abs(sample.positionRows[14].percent - 30.0) < 0.01);
  const site = buildSiteResult([sample], { siteId: 'primary', siteName: 'ND1', reference: ref, settings });
  const expSum = buildExpectedEditSummary(site);
  assert.ok(Math.abs(expSum.rows[0].peakPercent - 40.0) < 0.01, 'peakPercent reports 40% peak instead of diluted pooled rate');
});

// ---------------------------------------------------------------------------
// Test 45: v3.0 Endogenous SNP Auto-Detection & Prism Target Matrix Builder
// ---------------------------------------------------------------------------
await runTest('45. v3.0 Endogenous SNP auto-detection inside PE window & Prism target matrix', async () => {
  const ref = 'GGAAACGCCCATGCAATTAGTCTATTTCTGCTGCAAGTAAGCATGCATTTGTAGGCTTGATGCTTTTTTTCTGCTTCTCCAGCCCTGGCCTGGGTCAATCCTTGGGGCCCAGACTGAGCACGTGATGGCAGAGGAAAGGAAGCCCTGCTTCCTCCAGAGGGCGTCGCAGGACAGCTTTTCCTAGACAGGG';
  const edited = ref.replace('AGCACGTGATGGCAG', 'AGCACGGCAG');
  const assay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: edited, primeWindow: '15' }, '');
  const settings = { ...normalizeSettings({ minQ: 20, minLen: 30, minDepth: 50, signalMode: 'intended' }), assayType: 'prime', targets: assay.targets, primeModel: assay.primeModel };
  const snpRef = ref.slice(0, 130) + 'A' + ref.slice(131); // pos 131 G>A inside PE window
  const fq = [
    ...Array.from({ length: 60 }, (_, i) => `@WT${i}\n${ref}\n+\n${'I'.repeat(ref.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@SNP${i}\n${snpRef}\n+\n${'I'.repeat(ref.length)}`),
    ...Array.from({ length: 20 }, (_, i) => `@PE${i}\n${edited}\n+\n${'I'.repeat(edited.length)}`)
  ].join('\n') + '\n';
  const s1 = await analyzeSample({ sample: 'S1', files: ['s1.fq'], roles: ['single'] }, parseFastqText(fq, settings), ref, settings);
  const sLow = await analyzeSample({ sample: 'LowWell', files: ['low.fq'], roles: ['single'] }, parseFastqText(`@L1\n${edited}\n+\n${'I'.repeat(edited.length)}\n`, settings), ref, settings);
  const site = buildSiteResult([s1, sLow], { siteId: 'primary', siteName: 'HEK3', reference: ref, settings });

  const cands = detectEndogenousSnpCandidates(site);
  assert.ok(cands.some((c) => c.position === 131 && c.refBase === 'G' && c.altBase === 'A'), 'must detect pos 131 G>A endogenous SNP');

  const matAll = buildTargetMatrixData(site, (x) => x, { minDepth: 50, hideLowDepth: false });
  const matFilt = buildTargetMatrixData(site, (x) => x, { minDepth: 50, hideLowDepth: true });
  assert.equal(matAll.rows.length, 2);
  assert.equal(matFilt.rows.length, 1);
  assert.equal(matFilt.rows[0][0], 'S1');
});

// ---------------------------------------------------------------------------
// Test 46: v3.0 Multi-Site Legacy Collision Guard, Raw Site Name, ASCII CSV & Wilson Clamp
// ---------------------------------------------------------------------------
await runTest('46. v3.0 Multi-site legacy collision guard, raw siteName, ASCII scopeLabel & Wilson CI clamp', async () => {
  // Exact 0 lower bound and 100 upper bound with zero floating-point underflow
  const ci0 = wilsonCI95(0, 500);
  const ciFull = wilsonCI95(500, 500);
  assert.equal(ci0.pctLow, 0);
  assert.equal(ciFull.pctHigh, 100);

  const refA = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const refB = 'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC';
  const sA = { ...normalizeSettings({ minQ: 20, minLen: 20 }), targets: new Set([10]) };
  const sB = { ...normalizeSettings({ minQ: 20, minLen: 20 }), targets: new Set([10]) };
  const smpA = await analyzeSample({ sample: '1', files: ['1.fq'], roles: ['single'] }, parseFastqText(`@1\n${refA}\n+\n${'I'.repeat(40)}\n`, sA), refA, sA);
  const smpB = await analyzeSample({ sample: '2', files: ['2.fq'], roles: ['single'] }, parseFastqText(`@2\n${refB}\n+\n${'I'.repeat(40)}\n`, sB), refB, sB);
  const siteA = buildSiteResult([smpA], { siteId: 'a', siteName: 'AAVS1_+6bp', reference: refA, settings: sA });
  const siteB = buildSiteResult([smpB], { siteId: 'b', siteName: 'HEK3_-5bp', reference: refB, settings: sB });
  const run = { runName: 'Multi', createdAt: new Date(), sites: [siteA, siteB], qcRows: [...siteA.qcRows, ...siteB.qcRows] };

  const legSummary = buildLegacyMutationSummaryCsv(run);
  assert.ok(legSummary.includes('AAVS1_+6bp__1.fq'), 'legacyRowName must preserve raw siteName with + sign');
  const legPerPos = buildLegacyPerPositionMutationCsv(run);
  const legHdr = parseCsvLine(legPerPos.split('\n')[0]);
  assert.ok(legHdr.includes('AAVS1_+6bp:A1') && legHdr.includes('HEK3_-5bp:C1'), 'heterogeneous multi-site legacy per-pos columns must be namespaced to prevent collisions');

  // Verify ASCII scopeLabel and blank scaffold cols when hasScaffoldCheck=false
  const sumCsv = buildSampleSummaryCsv(run);
  assert.ok(!sumCsv.includes('\u2013') && !sumCsv.includes('\u00B1'), 'CSV output must use ASCII - and +/- for Windows Excel safety');
});

// ---------------------------------------------------------------------------
// Test 47: v3.0 SVG Upgrades (Prime n= & Low-Depth Dimming, Cropped Heatmap Max, Del/Ins PE Sync, +N Badge)
// ---------------------------------------------------------------------------
await runTest('47. v3.0 SVG upgrades: Prime n= & hideLowDepth, cropped heatmap max, Del/Ins PE sync & +N badge', async () => {
  const ref = 'GGAAACGCCCATGCAATTAGTCTATTTCTGCTGCAAGTAAGCATGCATTTGTAGGCTTGATGCTTTTTTTCTGCTTCTCCAGCCCTGGCCTGGGTCAATCCTTGGGGCCCAGACTGAGCACGTGATGGCAGAGGAAAGGAAGCCCTGCTTCCTCCAGAGGGCGTCGCAGGACAGCTTTTCCTAGACAGGG';
  const edited = ref.replace('AGCACGTGATGGCAG', 'AGCACGGCAG');
  const assay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: edited, primeWindow: '15' }, '');
  const settings = { ...normalizeSettings({ minQ: 20, minLen: 30, minDepth: 50, signalMode: 'intended' }), assayType: 'prime', targets: assay.targets, primeModel: assay.primeModel };

  const fqHi = Array.from({ length: 80 }, (_, i) => `@H${i}\n${i < 40 ? edited : ref}\n+\n${'I'.repeat(i < 40 ? edited.length : ref.length)}`).join('\n') + '\n';
  const fqLo = `@L1\n${edited}\n+\n${'I'.repeat(edited.length)}\n`;
  const sHi = await analyzeSample({ sample: 'HighWell', files: ['hi.fq'], roles: ['single'] }, parseFastqText(fqHi, settings), ref, settings);
  const sLo = await analyzeSample({ sample: 'LowWell', files: ['lo.fq'], roles: ['single'] }, parseFastqText(fqLo, settings), ref, settings);
  const site = buildSiteResult([sHi, sLo], { siteId: 'primary', siteName: 'HEK3_Del5', reference: ref, settings });

  const peSvgAll = buildPrimeOutcomeSummarySvg(site, { minDepth: 50, hideLowDepth: false });
  assert.ok(peSvgAll.includes('| n</text>'), 'PE SVG header must include n read-count column');
  assert.ok(peSvgAll.includes('low depth (n=1)'), 'PE SVG must visibly flag low-depth bar');
  assert.ok(!peSvgAll.includes('\u2014'), 'PE SVG must not contain em-dashes');

  const peSvgHidden = buildPrimeOutcomeSummarySvg(site, { minDepth: 50, hideLowDepth: true });
  assert.ok(!peSvgHidden.includes('>LowWell<'), 'hideLowDepth must omit <minDepth samples from PE SVG');
  assert.ok(peSvgHidden.includes('below 50x hidden'), 'PE SVG subtitle must document hidden low-depth count');

  const diSvg = buildDelInsProfileSvg(site, sHi, { fullRange: false });
  const win = assay.primeModel.windowRange;
  assert.ok(diSvg.includes(`(${win.start}-${win.end} bp)`), 'Del/Ins profile SVG must sync to primeModel.windowRange');

  const insRef = ref.slice(0, 60) + 'CATCTT' + ref.slice(60);
  const sIns = await analyzeSample({ sample: 'InsSample', files: ['ins.fq'], roles: ['single'] }, parseFastqText(`@I1\n${insRef}\n+\n${'I'.repeat(insRef.length)}\n`, { ...normalizeSettings({ minQ: 20, minLen: 30 }), targets: new Set([60]) }), ref, { ...normalizeSettings({ minQ: 20, minLen: 30 }), targets: new Set([60]) });
  const siteIns = buildSiteResult([sIns], { siteId: 'ins', siteName: 'InsSite', reference: ref, settings: { ...normalizeSettings({ minQ: 20, minLen: 30 }), targets: new Set([60]) } });
  const alleleSvg = buildAlleleReportSvg(siteIns, sIns);
  assert.ok(alleleSvg.includes('>+6</text>'), 'Allele Report SVG must display visible +6 insertion length badge');
});

// ---------------------------------------------------------------------------
// Test 48: v3.0 Cold-Audit Regression Locks (Prefilter Counterexamples, Canonical Prime Tag, 1/8 SNP Guard, Fallback SVG)
// ---------------------------------------------------------------------------
await runTest('48. v3.0 Cold-Audit locks: N-masked & periodic-sub prefilter rescue, classifyReadPrimeDetails, 1/8 SNP guard & fallback SVG', async () => {
  // 1) All 4 prefilter counterexamples MUST align with 0 false drops!
  const rng = makeRng(20261207);
  const ref120 = randomDna(rng, 120);
  const sDef = normalizeSettings({ minQ: 20, minLen: 30, minIdentity: 0.80, minCoverage: 0.70, dropN: false });
  const altBase = (b) => ({ A: 'C', C: 'G', G: 'T', T: 'A' }[b] || 'A');
  // 1a: 14 'N's every 8 bp (100% identity, 88.3% coverage)
  const arrN = ref120.split('');
  for (let i = 7; i < 120; i += 8) arrN[i] = 'N';
  const rN = await analyzeSample({ sample: 'N14', files: ['n.fq'], roles: ['single'] }, parseFastqText(`@N1\n${arrN.join('')}\n+\n${'I'.repeat(120)}\n`, sDef), ref120, sDef);
  assert.equal(rN.qc.alignedReads, 1, 'N-masked 100% identity read must NEVER be dropped by k-mer prefilter');
  // 1b: 14 periodic subs every 8 bp (88.3% identity, 0 exact 9-mers!)
  const arrP120 = ref120.split('');
  for (let i = 7; i < 120; i += 8) arrP120[i] = altBase(arrP120[i]);
  const rP120 = await analyzeSample({ sample: 'P120', files: ['p.fq'], roles: ['single'] }, parseFastqText(`@P1\n${arrP120.join('')}\n+\n${'I'.repeat(120)}\n`, sDef), ref120, sDef);
  assert.equal(rP120.qc.alignedReads, 1, '120bp read with 14 periodic subs (88.3% id) must be rescued by k=7 diagonal check');
  // 1c: 60bp read with 6 periodic subs every 9 bp (90% identity)
  const ref105 = randomDna(rng, 105);
  const sub60 = ref105.slice(10, 70).split('');
  for (let i = 8; i < 60; i += 9) sub60[i] = altBase(sub60[i]);
  const sCov50 = normalizeSettings({ minQ: 20, minLen: 30, minIdentity: 0.80, minCoverage: 0.50 });
  const rP60 = await analyzeSample({ sample: 'P60', files: ['p60.fq'], roles: ['single'] }, parseFastqText(`@P60\n${sub60.join('')}\n+\n${'I'.repeat(60)}\n`, sCov50), ref105, sCov50);
  assert.equal(rP60.qc.alignedReads, 1, '60bp read with 6 periodic subs (90% id) must not be dropped');
  // 1d: 40bp ref & read with 5 periodic subs every 7 bp (87.5% identity)
  const ref40 = randomDna(rng, 40);
  const sub40 = ref40.split('');
  for (let i = 6; i < 40; i += 7) sub40[i] = altBase(sub40[i]);
  const rP40 = await analyzeSample({ sample: 'P40', files: ['p40.fq'], roles: ['single'] }, parseFastqText(`@P40\n${sub40.join('')}\n+\n${'I'.repeat(40)}\n`, sDef), ref40, sDef);
  assert.equal(rP40.qc.alignedReads, 1, '40bp read with 5 periodic subs (87.5% id) must not be dropped');

  // 2) Canonical classifyReadPrimeDetails + 1/8 single-well SNP guard + 0-eval CSV/MD + fallback SVG
  const ref = 'GGAAACGCCCATGCAATTAGTCTATTTCTGCTGCAAGTAAGCATGCATTTGTAGGCTTGATGCTTTTTTTCTGCTTCTCCAGCCCTGGCCTGGGTCAATCCTTGGGGCCCAGACTGAGCACGTGATGGCAGAGGAAAGGAAGCCCTGCTTCCTCCAGAGGGCGTCGCAGGACAGCTTTTCCTAGACAGGG';
  const edited = ref.replace('AGCACGTGATGGCAG', 'AGCACGGCAG');
  const assay = deriveAssayFromValues(ref, { type: 'prime', primeEditedSequence: edited, primeWindow: '15' }, '');
  const peSet = { ...normalizeSettings({ minQ: 20, minLen: 30, minDepth: 500, signalMode: 'intended' }), assayType: 'prime', targets: assay.targets, primeModel: assay.primeModel };
  const sPe = await analyzeSample({ sample: 'PE1', files: ['pe1.fq'], roles: ['single'] }, parseFastqText(`@E1\n${edited}\n+\n${'I'.repeat(edited.length)}\n`, peSet), ref, peSet);
  const detail = classifyReadPrimeDetails({ items: sPe.alleles[0].edits, coveredStart: sPe.alleles[0].coveredStart, coveredEnd: sPe.alleles[0].coveredEnd, nPositions: [] }, assay.primeModel, ref.length);
  assert.equal(detail.outcome, 'pureIntended', 'classifyReadPrimeDetails must classify exact PE deletion as pureIntended');

  // 1 aberrant well out of 8 must NOT trigger plate-wide SNP detection
  const snpSeq = ref.slice(0, 130) + 'A' + ref.slice(131);
  const mkSmp = async (name, hasSnp) => {
    const lines = Array.from({ length: 40 }, (_, i) => `@${name}_${i}\n${hasSnp && i < 12 ? snpSeq : ref}\n+\n${'I'.repeat(ref.length)}`).join('\n') + '\n';
    return analyzeSample({ sample: name, files: [`${name}.fq`], roles: ['single'] }, parseFastqText(lines, peSet), ref, peSet);
  };
  const eight = await Promise.all(['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'].map((n, i) => mkSmp(n, i === 0)));
  const site8 = buildSiteResult(eight, { siteId: 'p', siteName: 'HEK3', reference: ref, settings: peSet });
  assert.equal(detectEndogenousSnpCandidates(site8, { minDepth: 20 }).length, 0, '1/8 single aberrant well must not trigger plate-wide endogenous SNP alert');

  // Fallback PE SVG when all samples < minDepth=500 & hideLowDepth=true must not falsely claim hidden
  const fallbackSvg = buildPrimeOutcomeSummarySvg(site8, { minDepth: 500, hideLowDepth: true });
  assert.ok(!fallbackSvg.includes('hidden') && fallbackSvg.includes('showing all'), 'Fallback PE SVG must show honest showing-all subtitle');

  // Dual-strand CSV alias canonicalization ('TALED' -> 'A>G+T>C')
  const csvTxt = `site_name,reference_amplicon_sequence,target_positions,expected_edit\nND1,${ref40},10-20,TALED\n`;
  const parsedCsv = parseSettingCsv(csvTxt);
  assert.equal(parsedCsv.expectedEdit, 'A>G+T>C', 'parseSettingCsv must canonicalize TALED alias to A>G+T>C');
});

console.log(`\nTest Suite Summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
