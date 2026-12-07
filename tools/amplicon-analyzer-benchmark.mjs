#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import {
  ALIGNMENT_PARAMS,
  ENGINE_VERSION,
  analyzeSample,
  baseNameOf,
  buildAlleleCsv,
  buildConversionCsv,
  buildHtmlReport,
  buildIndelEventsCsv,
  buildLegacyMutationSummaryCsv,
  buildLegacyPerPositionMutationCsv,
  buildMutationCsv,
  buildPrimeOutcomeSummarySvg,
  buildQcCsv,
  buildRefIndex,
  buildReport,
  buildRunResult,
  buildSampleSummaryCsv,
  buildSiteResult,
  buildSubstitutionMatrix,
  buildSummaryJson,
  buildSvgFigure,
  buildTargetCsv,
  deriveAssayFromValues,
  formatPct,
  inferReadRole,
  inferSampleName,
  inputKind,
  isFastqName,
  median,
  normalizeAssayType,
  normalizeSeq,
  normalizeSettings,
  parseFileGroupWithStreamOpener,
  parseSampleRangeValues,
  parseSettingCsv,
  releaseDpBuffers,
  routeSampleToSites,
  safeFileName,
  sampleInRange,
  sampleNumberFromName,
  serializePrimeModel
} from '../src/core.js';

function openNodeStream(filePath) {
  const fileStream = fs.createReadStream(filePath);
  if (/\.gz$/i.test(filePath)) {
    return Readable.toWeb(fileStream.pipe(zlib.createGunzip()));
  }
  return Readable.toWeb(fileStream);
}

function normalizePreferredInput(value) {
  const text = String(value || '').trim().toLowerCase();
  if (/join/.test(text)) return 'joined';
  if (/raw|fastq|fq|gz/.test(text)) return 'raw';
  return text;
}

function collectInputGroups(config, configDir, setting, autoPair = true) {
  const dataset = config.dataset || {};
  let filePaths = [];
  if (dataset.folder) {
    const folder = path.resolve(configDir, dataset.folder);
    filePaths = fs.readdirSync(folder)
      .map((name) => path.join(folder, name))
      .filter((filePath) => fs.statSync(filePath).isFile() && isFastqName(filePath));
  } else if (Array.isArray(dataset.files)) {
    filePaths = dataset.files.map((file) => path.resolve(configDir, file));
  } else if (dataset.file || config.fastq) {
    filePaths = [path.resolve(configDir, dataset.file || config.fastq)];
  } else if (setting?.files?.length && setting.baseDir) {
    filePaths = setting.files.map((file) => path.resolve(setting.baseDir, file));
  }

  const preferredKind = normalizePreferredInput(dataset.preferredInput || setting?.preferredInput || '');
  if (preferredKind === 'joined') filePaths = filePaths.filter((p) => inputKind(baseNameOf(p)) === 'joined');
  if (preferredKind === 'raw') filePaths = filePaths.filter((p) => inputKind(baseNameOf(p)) === 'raw');

  const isMultiSiteSetting = setting && setting.sites && setting.sites.length > 1;
  const rawStart = (dataset.sampleStart != null && dataset.sampleStart !== '')
    ? dataset.sampleStart
    : (!isMultiSiteSetting ? (setting?.firstSample ?? null) : null);
  const rawEnd = (dataset.sampleEnd != null && dataset.sampleEnd !== '')
    ? dataset.sampleEnd
    : (!isMultiSiteSetting ? (setting?.lastSample ?? null) : null);
  const start = rawStart == null ? null : Number(rawStart);
  const end = rawEnd == null ? null : Number(rawEnd);
  const explicitSingleSampleName = dataset.sampleName && filePaths.length === 1 ? dataset.sampleName : '';
  const allNames = filePaths.map((fp) => path.basename(fp));
  const groups = new Map();

  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) throw new Error(`FASTQ file not found: ${filePath}`);
    const base = path.basename(filePath);
    const sample = explicitSingleSampleName || inferSampleName(base, allNames, { autoPair });
    const number = sampleNumberFromName(sample);
    if (start != null && Number.isFinite(start) && (number == null || number < start)) continue;
    if (end != null && Number.isFinite(end) && (number == null || number > end)) continue;
    if (!groups.has(sample)) groups.set(sample, { sample, files: [], roles: new Set() });
    const group = groups.get(sample);
    group.files.push(filePath);
    group.roles.add(inferReadRole(base, allNames, { autoPair }));
  }

  return Array.from(groups.values()).sort((a, b) => {
    const an = sampleNumberFromName(a.sample);
    const bn = sampleNumberFromName(b.sample);
    if (an != null && bn != null && an !== bn) return an - bn;
    if (an != null && bn == null) return -1;
    if (an == null && bn != null) return 1;
    return a.sample.localeCompare(b.sample, undefined, { numeric: true, sensitivity: 'base' });
  });
}

function buildTargetRows(mutationRows, targets, expectedEdit) {
  if (!targets || !targets.size) return [];
  return mutationRows.filter((row) => targets.has(row.position)).map((row) => {
    const expectedReads = expectedEdit?.from === row.refBase && ['A', 'C', 'G', 'T'].includes(expectedEdit.to)
      ? row[expectedEdit.to]
      : 0;
    return {
      ...row,
      expectedEditReads: expectedReads,
      expectedEditPercent: row.denominator ? expectedReads / row.denominator * 100 : 0
    };
  });
}

function summarize(samples, mutationRows, targetRows, conversionRows) {
  const totalPassed = samples.reduce((sum, sample) => sum + sample.qc.passedReads, 0);
  const maxEdit = Math.max(0, ...samples.map((sample) => sample.maxPercent));
  const topPosition = mutationRows.slice().sort((a, b) => b.percent - a.percent)[0] || null;
  const topTargetPosition = targetRows.slice().sort((a, b) => b.percent - a.percent)[0] || null;
  const topConversion = conversionRows[0] || null;
  return {
    sampleCount: samples.length,
    totalPassedReads: totalPassed,
    medianDepth: median(samples.map((sample) => sample.qc.passedReads)),
    maxEditPercent: maxEdit,
    topPosition,
    topTargetPosition,
    topConversion
  };
}

function publicMutationRow(row) {
  const { nonIndelSubstitutionReads, ...rest } = row;
  return rest;
}

function toSerializableRun(run) {
  const summary = {
    ...run.summary,
    topPosition: run.summary.topPosition ? publicMutationRow(run.summary.topPosition) : null,
    topTargetPosition: run.summary.topTargetPosition ? publicMutationRow(run.summary.topTargetPosition) : null
  };
  const { targets, primeModel, ...restSettings } = run.settings;
  return {
    engineVersion: ENGINE_VERSION,
    alignmentParams: ALIGNMENT_PARAMS,
    createdAt: run.createdAt,
    runName: run.runName,
    dataset: run.dataset,
    inputFile: run.inputFile,
    referenceLength: run.reference.length,
    settings: {
      ...restSettings,
      primeModel: serializePrimeModel(primeModel)
    },
    assay: { ...run.assay, primeEditor: serializePrimeModel(primeModel) },
    summary,
    qcRows: run.qcRows,
    topMutationRows: run.mutationRows.slice().sort((a, b) => b.percent - a.percent).slice(0, 20).map(publicMutationRow),
    targetRows: run.targetRows.map(publicMutationRow),
    substitutionMatrix: run.conversionRows,
    topAlleles: run.alleleRows.slice(0, 20).map(({ edits, nPositions, ...rest }) => rest)
  };
}

function printSummary(run, resultDir) {
  const topTarget = run.summary.topTargetPosition;
  const topConversion = run.summary.topConversion;
  console.log(`Engine: Amplicon Analyzer v${ENGINE_VERSION} (Gotoh affine-gap + left-align)`);
  console.log(`Run: ${run.runName}`);
  console.log(`Results: ${resultDir}`);
  console.log(`QC-passed reads: ${run.summary.totalPassedReads}`);
  console.log(`Alignment-passed reads: ${run.samples.reduce((sum, sample) => sum + sample.qc.alignedReads, 0)}`);
  console.log(`Low-identity reads excluded: ${run.samples.reduce((sum, sample) => sum + sample.qc.lowIdentityReads, 0)}`);
  console.log(`Low-coverage reads excluded: ${run.samples.reduce((sum, sample) => sum + (sample.qc.lowCoverageReads || 0), 0)}`);
  console.log(`Unique allele sequences: ${run.samples.reduce((sum, sample) => sum + sample.qc.uniqueReads, 0)}`);
  console.log(`Mean identity: ${formatPct(run.samples[0]?.qc.meanIdentity * 100 || 0, 3)}%`);
  console.log(`Max edit: ${formatPct(run.summary.maxEditPercent, 3)}%`);
  if (topTarget) console.log(`Top target position: ${topTarget.position} ${topTarget.refBase}, ${formatPct(topTarget.percent, 3)}%`);
  if (topConversion) console.log(`Top conversion: ${topConversion.refBase}>${topConversion.altBase}, ${topConversion.reads} reads (${formatPct(topConversion.percent, 3)}% of covered base opportunities)`);
}

function uniqueCliSiteId(name, existing) {
  const base = String(name || 'site').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'site';
  let id = base;
  let counter = 2;
  const used = new Set(existing.map((s) => s.siteId));
  while (used.has(id)) {
    id = `${base}_${counter}`;
    counter += 1;
  }
  return id;
}

function buildCliSiteSpecs(config, setting) {
  const rawSites = (!config.reference && setting?.sites?.length > 1)
    ? setting.sites
    : [{
        siteName: config.siteName || setting?.site || 'Primary site',
        reference: normalizeSeq(config.reference || setting?.reference),
        targetsText: config.targetPositions || setting?.targets || '',
        assayType: (config.assay && Object.keys(config.assay).length ? config.assay.type : setting?.assayType) || 'custom',
        assayValues: (config.assay && Object.keys(config.assay).length) ? config.assay : (setting?.assayValues || {}),
        expectedEdit: config.settings?.expectedEdit || setting?.expectedEdit || '',
        signalMode: config.settings?.signalMode || setting?.signalMode || '',
        sampleStart: setting?.firstSample ?? null,
        sampleEnd: setting?.lastSample ?? null,
        expectedSampleCount: config.dataset?.expectedSampleCount ?? setting?.expectedSampleCount ?? null
      }];

  const specs = [];
  rawSites.forEach((raw, idx) => {
    const reference = normalizeSeq(raw.reference);
    if (reference.length < 20) throw new Error(`Reference amplicon sequence (${raw.siteName}) must be at least 20 bp.`);
    const assayInput = raw.assayValues || {};
    const preferManualTargets = Boolean(
      (idx === 0 && config.targetPositions) ||
      (!config.reference && raw.targetsText)
    );
    const settings = normalizeSettings({
      ...config.settings,
      signalMode: config.settings?.signalMode || raw.signalMode || '',
      expectedEdit: config.settings?.expectedEdit || assayInput.expectedEdit || raw.expectedEdit || ''
    });
    const assay = deriveAssayFromValues(reference, { ...assayInput, preferManualTargets }, raw.targetsText || '');
    settings.targets = assay.targets;
    settings.targetSource = assay.source;
    settings.targetWarning = assay.warning;
    settings.assayType = normalizeAssayType(assayInput.type || raw.assayType) || 'custom';
    settings.assayDetails = { ...assay.details, expectedEdit: settings.expectedEdit };
    settings.spacerRegion = assay.spacerRegion;
    settings.primeModel = assay.primeModel || null;
    if (settings.assayType === 'prime' && !config.settings?.signalMode && !raw.signalMode) {
      settings.signalMode = 'intended';
    }
    specs.push({
      siteId: idx === 0 ? 'primary' : uniqueCliSiteId(raw.siteName, specs),
      siteName: raw.siteName || `Site ${idx + 1}`,
      reference,
      sampleStart: raw.sampleStart ?? null,
      sampleEnd: raw.sampleEnd ?? null,
      expectedSampleCount: raw.expectedSampleCount ?? null,
      assay,
      settings
    });
  });
  return specs;
}

async function main() {
  const configPath = path.resolve(process.argv[2] || 'benchmarks/public/crispresso2_base_editor/config.json');
  const configDir = path.dirname(configPath);
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/, ''));
  const resultDir = path.resolve(configDir, config.outputs?.resultDir || 'results');
  fs.mkdirSync(resultDir, { recursive: true });

  const settingCsvPath = config.settingCsv ? path.resolve(configDir, config.settingCsv) : '';
  const setting = settingCsvPath ? { ...parseSettingCsv(fs.readFileSync(settingCsvPath, 'utf8')), baseDir: path.dirname(settingCsvPath), settingCsv: settingCsvPath } : null;
  const siteSpecs = buildCliSiteSpecs(config, setting);
  const primarySpec = siteSpecs[0];
  const primarySettings = primarySpec.settings;

  const groups = collectInputGroups(config, configDir, setting, primarySettings.autoPair);
  if (!groups.length) throw new Error('No FASTQ input files were found.');
  const expectedCount = Number(config.dataset?.expectedSampleCount || setting?.expectedSampleCount || 0);
  if (expectedCount && groups.length !== expectedCount && siteSpecs.length === 1) {
    console.warn(`Warning: expected ${expectedCount} sample group(s), found ${groups.length}.`);
  }

  const hasPerSiteRanges = siteSpecs.length > 1 && siteSpecs.some((s) => s.sampleStart != null || s.sampleEnd != null);
  const requestedRouting = config.routingMode || config.dataset?.routingMode || '';
  const routingMode = siteSpecs.length > 1
    ? (['auto', 'range', 'all'].includes(requestedRouting) ? requestedRouting : (hasPerSiteRanges ? 'range' : 'auto'))
    : 'all';
  const siteEntries = siteSpecs.map((sc) => {
    const edRef = sc.settings?.primeModel?.editedRef;
    return {
      siteId: sc.siteId,
      siteName: sc.siteName,
      refIndex: buildRefIndex(sc.reference),
      editedRefIndex: (edRef && edRef !== sc.reference) ? buildRefIndex(edRef) : null
    };
  });
  const refIndexBySite = new Map(siteEntries.map((e) => [e.siteId, e.refIndex]));
  const samplesBySite = new Map(siteSpecs.map((sc) => [sc.siteId, []]));
  const allFileNames = groups.flatMap((g) => g.files.map((fp) => path.basename(fp)));

  try {
    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index];
      const parsedGroup = await parseFileGroupWithStreamOpener(group, allFileNames, primarySettings, openNodeStream);
      let assigned = siteSpecs;
      if (siteSpecs.length > 1) {
        if (routingMode === 'range') {
          assigned = siteSpecs.filter((sc) => {
            if (sc.sampleStart == null && sc.sampleEnd == null) return true;
            return sampleInRange(group.sample, parseSampleRangeValues(sc.sampleStart ?? '', sc.sampleEnd ?? ''));
          });
        } else if (routingMode === 'auto') {
          const matchedIds = new Set(routeSampleToSites(parsedGroup, siteEntries));
          assigned = siteSpecs.filter((sc) => matchedIds.has(sc.siteId));
        }
      }
      for (const sc of assigned) {
        const sample = await analyzeSample(
          { sample: group.sample, files: group.files.map((fp) => path.basename(fp)), roles: Array.from(group.roles) },
          parsedGroup,
          sc.reference,
          sc.settings,
          null,
          { refIndex: refIndexBySite.get(sc.siteId) }
        );
        samplesBySite.get(sc.siteId).push(sample);
        console.log(`[${index + 1}/${groups.length}] ${sc.siteName} / ${group.sample}: ${sample.qc.passedReads} QC-passed, ${sample.qc.alignedReads} aligned`);
      }
    }
  } finally {
    releaseDpBuffers();
  }

  const siteResults = siteSpecs.map((sc) => buildSiteResult(samplesBySite.get(sc.siteId), sc));
  const displayedSite = siteResults[0];
  const sampleRange = parseSampleRangeValues(
    config.dataset?.sampleStart ?? (!hasPerSiteRanges ? (setting?.firstSample ?? '') : ''),
    config.dataset?.sampleEnd ?? (!hasPerSiteRanges ? (setting?.lastSample ?? '') : '')
  );
  const runBase = buildRunResult(siteResults, {
    runName: config.runName || 'Amplicon analysis run',
    routingMode,
    sampleRange
  });

  const allSamples = siteResults.flatMap((s) => s.samples);
  const conversionRows = buildSubstitutionMatrix(allSamples);
  const targetRows = siteResults.flatMap((site) => buildTargetRows(site.mutationRows, site.settings.targets, site.settings.expectedEdit));
  const summary = summarize(allSamples, runBase.mutationRows, targetRows, conversionRows);

  const run = {
    ...runBase,
    createdAt: new Date().toISOString(),
    dataset: config.dataset || {},
    inputFile: config.dataset?.folder || config.dataset?.file || setting?.settingCsv || '',
    assay: {
      targetSource: primarySpec.assay.source,
      targetWarning: primarySpec.assay.warning,
      targetPositions: Array.from(primarySpec.assay.targets).sort((a, b) => a - b),
      details: primarySpec.settings.assayDetails,
      spacerRegion: primarySpec.assay.spacerRegion,
      primeEditor: serializePrimeModel(primarySpec.assay.primeModel)
    },
    conversionRows,
    targetRows,
    summary
  };

  const indelScope = config.outputs?.indelScope === 'full' ? 'full' : 'scoped';
  fs.writeFileSync(path.join(resultDir, 'summary.json'), JSON.stringify(toSerializableRun(run), null, 2) + '\n');
  fs.writeFileSync(path.join(resultDir, 'sample_summary.csv'), buildSampleSummaryCsv(run) + '\n');
  fs.writeFileSync(path.join(resultDir, 'processed_mutation_table.csv'), buildMutationCsv(run) + '\n');
  fs.writeFileSync(path.join(resultDir, 'allele_spectrum_table.csv'), buildAlleleCsv(run) + '\n');
  fs.writeFileSync(path.join(resultDir, 'indel_events_table.csv'), buildIndelEventsCsv(run, (s) => s, indelScope) + '\n');
  fs.writeFileSync(path.join(resultDir, 'qc_read_counts.csv'), buildQcCsv(run) + '\n');
  fs.writeFileSync(path.join(resultDir, 'substitution_matrix.csv'), buildConversionCsv(run) + '\n');
  fs.writeFileSync(path.join(resultDir, 'target_window_table.csv'), buildTargetCsv(run) + '\n');
  fs.writeFileSync(path.join(resultDir, 'summary.mutations.csv'), buildLegacyMutationSummaryCsv(run) + '\n');
  fs.writeFileSync(path.join(resultDir, 'summary.nonX_per_pos.mutations.csv'), buildLegacyPerPositionMutationCsv(run) + '\n');

  const usedSvgNames = new Set();
  const allocName = (base) => {
    let name = base;
    if (usedSvgNames.has(name.toLowerCase())) {
      let c = 2;
      const stem = name.slice(0, -4);
      while (usedSvgNames.has(`${stem}_${c}.svg`.toLowerCase())) c += 1;
      name = `${stem}_${c}.svg`;
    }
    usedSvgNames.add(name.toLowerCase());
    return name;
  };
  const multiSvgNames = [];
  const primeSvgNames = [];
  siteResults.forEach((site) => {
    const svg = buildSvgFigure(site, { title: siteResults.length > 1 ? site.siteName : run.runName });
    if (svg && siteResults.length > 1) {
      const name = allocName(`amplicon_mutation_heatmap_${safeFileName(site.siteName)}.svg`);
      multiSvgNames.push(name);
      fs.writeFileSync(path.join(resultDir, name), svg + '\n');
    }
    const peSvg = buildPrimeOutcomeSummarySvg(site);
    if (peSvg) {
      const peName = allocName(siteResults.length > 1 ? `prime_editing_summary_${safeFileName(site.siteName)}.svg` : 'prime_editing_summary.svg');
      primeSvgNames.push(peName);
      fs.writeFileSync(path.join(resultDir, peName), peSvg + '\n');
    }
  });
  const mainSvg = buildSvgFigure(displayedSite, { title: run.runName });
  if (mainSvg) {
    fs.writeFileSync(path.join(resultDir, 'amplicon_mutation_heatmap.svg'), mainSvg + '\n');
  }

  const reportMd = buildReport(run, displayedSite, (s) => s, { indelScope }) + '\n';
  fs.writeFileSync(path.join(resultDir, 'run_report.md'), reportMd);
  fs.writeFileSync(path.join(resultDir, 'amplicon_run_report.md'), reportMd);
  fs.writeFileSync(path.join(resultDir, 'amplicon_run_report.html'), buildHtmlReport(run, displayedSite, { title: run.runName, indelScope }) + '\n');
  const summaryOutputs = {
    figureSvg: mainSvg ? 'amplicon_mutation_heatmap.svg' : (multiSvgNames[0] || null),
    figureSvgs: multiSvgNames.length ? multiSvgNames : (mainSvg ? ['amplicon_mutation_heatmap.svg'] : []),
    indelEventsTable: 'indel_events_table.csv',
    figurePng: null
  };
  if (primeSvgNames.length) summaryOutputs.primeSummarySvgs = primeSvgNames;
  fs.writeFileSync(
    path.join(resultDir, 'amplicon_run_summary.json'),
    buildSummaryJson(run, displayedSite, (s) => s, { indelScope, outputs: summaryOutputs })
  );

  printSummary(run, resultDir);
}

main().catch((error) => {
  console.error(error.stack || error.message || String(error));
  process.exitCode = 1;
});
