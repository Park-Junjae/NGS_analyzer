#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ALIGNMENT_PARAMS,
  analyzeSample,
  alignRead,
  alleleHasHighlightedEdit,
  buildAlleleReportSvg,
  buildFileGroups,
  buildHtmlReport,
  buildMutationCsv,
  buildRefIndex,
  buildSampleSummaryCsv,
  buildSettingTemplateCsv,
  buildSiteResult,
  buildSubstitutionMatrix,
  buildSummaryJson,
  buildSvgFigure,
  buildTargetCsv,
  collectEdits,
  computePngCanvasSize,
  deriveAssayFromValues,
  inferReadRole,
  inferSampleName,
  mergeOverlappingReads,
  normalizeSettings,
  parseCsvLine,
  parseFastqText,
  parseFileGroupWithStreamOpener,
  parsePairedFastqIterables,
  parsePairedFastqTexts,
  parseSettingCsv,
  projectAlleleWindow,
  releaseDpBuffers,
  reverseComplement,
  routeSampleToSites,
  safeFileName,
  sampleNumberFromName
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
    const sum = pe.pureIntendedReads + pe.intendedWithUnwantedReads + pe.partialIntendedReads + pe.unwantedIndelReads + pe.unwantedSubReads + pe.uneditedReads;
    assert.equal(sum, q.alignedReads, `${label}: Prime read-level classification sum !== alignedReads`);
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
  assert.equal((html.match(/<svg /g) || []).length, 2, 'multi-site HTML report renders heatmap for every site');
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

console.log(`\nTest Suite Summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
