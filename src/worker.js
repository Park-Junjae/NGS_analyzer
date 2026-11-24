import {
  analyzeSample,
  baseNameOf,
  buildRefIndex,
  buildSiteResult,
  formatInt,
  formatPct,
  normalizeSettings,
  parseFileGroupWithStreamOpener,
  parseSampleRangeValues,
  releaseDpBuffers,
  routeSampleToSites,
  sampleInRange
} from './core.js';

let cancelled = false;

function yieldToEventLoop() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function openBrowserStream(file) {
  const baseStream = file.stream();
  if (/\.gz$/i.test(baseNameOf(file))) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This browser cannot decompress gzip FASTQ files. Please use uncompressed .fastq files.');
    }
    return baseStream.pipeThrough(new DecompressionStream('gzip'));
  }
  return baseStream;
}

function normalizeSiteConfig(raw) {
  const settings = normalizeSettings(raw.settings || {});
  settings.expectedSampleCount = raw.settings?.expectedSampleCount ?? null;
  settings.targets = new Set(raw.settings?.targets || []);
  settings.targetSource = raw.settings?.targetSource || '';
  settings.targetWarning = raw.settings?.targetWarning || '';
  settings.assayType = raw.settings?.assayType || 'custom';
  settings.assayDetails = raw.settings?.assayDetails || {};
  settings.spacerRegion = raw.settings?.spacerRegion || null;
  if (raw.settings?.primeModel) {
    settings.primeModel = {
      ...raw.settings.primeModel,
      intendedKeys: new Set(raw.settings.primeModel.intendedKeys || []),
      intendedPositions: new Set(raw.settings.primeModel.intendedPositions || []),
      ignorePositions: new Set(raw.settings.primeModel.ignorePositions || [])
    };
  } else {
    settings.primeModel = null;
  }
  return {
    siteId: raw.siteId,
    siteName: raw.siteName,
    reference: raw.reference,
    sampleStart: raw.sampleStart ?? null,
    sampleEnd: raw.sampleEnd ?? null,
    settings
  };
}

function sampleMatchesSiteRange(sampleName, siteConfig) {
  if (siteConfig.sampleStart == null && siteConfig.sampleEnd == null) return true;
  const range = parseSampleRangeValues(siteConfig.sampleStart ?? '', siteConfig.sampleEnd ?? '');
  return sampleInRange(sampleName, range);
}

self.onmessage = async (event) => {
  const data = event.data || {};
  if (data.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (data.type !== 'run') return;

  cancelled = false;
  const startTime = performance.now();

  try {
    const fileGroups = data.fileGroups || [];
    const allFileNames = data.allFileNames || [];
    const siteConfigs = (data.siteConfigs || []).map(normalizeSiteConfig);
    const routingMode = data.routingMode || 'all';
    const primarySettings = siteConfigs[0]?.settings || normalizeSettings({});

    const refIndexBySite = new Map();
    const siteEntries = siteConfigs.map((sc) => {
      const refIndex = buildRefIndex(sc.reference);
      refIndexBySite.set(sc.siteId, refIndex);
      return { siteId: sc.siteId, siteName: sc.siteName, refIndex };
    });

    const samplesBySite = new Map(siteConfigs.map((sc) => [sc.siteId, []]));
    let totalRecordsProcessed = 0;

    for (let gIdx = 0; gIdx < fileGroups.length; gIdx += 1) {
      if (cancelled) throw new Error('Analysis was canceled.');
      const group = fileGroups[gIdx];
      const basePct = (gIdx / Math.max(1, fileGroups.length)) * 96;

      self.postMessage({
        type: 'log',
        level: 'info',
        message: `${group.sample}: streaming ${group.files.length} file(s)...`
      });
      self.postMessage({
        type: 'progress',
        percent: 2 + basePct,
        message: `${group.sample}: reading & QC (${gIdx + 1}/${fileGroups.length})`,
        readsPerSec: totalRecordsProcessed / Math.max(0.05, (performance.now() - startTime) / 1000)
      });

      const parsedGroup = await parseFileGroupWithStreamOpener(
        group,
        allFileNames,
        primarySettings,
        openBrowserStream,
        (tickReads) => {
          const elapsedSec = Math.max(0.05, (performance.now() - startTime) / 1000);
          self.postMessage({
            type: 'progress',
            percent: Math.min(96, 2 + basePct + 2),
            message: `${group.sample}: parsed ${formatInt(tickReads)} reads...`,
            readsPerSec: (totalRecordsProcessed + tickReads) / elapsedSec
          });
        },
        {
          yieldFn: yieldToEventLoop,
          isCancelled: () => cancelled
        }
      );

      totalRecordsProcessed += parsedGroup.totalRecords || 0;

      if (parsedGroup.pairStats.joinedPairs) {
        self.postMessage({
          type: 'log',
          level: 'ok',
          message: `${group.sample}: joined ${formatInt(parsedGroup.pairStats.joinedPairs)} paired-end read(s).`
        });
      }
      (parsedGroup.warnings || []).forEach((warning) => {
        self.postMessage({ type: 'log', level: 'warn', message: `${group.sample}: ${warning}.` });
      });

      let assignedSites = siteConfigs;
      if (siteConfigs.length > 1) {
        if (routingMode === 'auto') {
          const matchedIds = new Set(routeSampleToSites(parsedGroup, siteEntries));
          assignedSites = siteConfigs.filter((sc) => matchedIds.has(sc.siteId));
          if (!assignedSites.length) {
            self.postMessage({
              type: 'log',
              level: 'warn',
              message: `${group.sample}: auto-routing found no matching amplicon reference; sample skipped.`
            });
          } else {
            self.postMessage({
              type: 'log',
              level: 'info',
              message: `${group.sample}: auto-routed to ${assignedSites.map((s) => s.siteName).join(', ')}.`
            });
          }
        } else if (routingMode === 'range') {
          assignedSites = siteConfigs.filter((sc) => sampleMatchesSiteRange(group.sample, sc));
        }
      }

      for (let sIdx = 0; sIdx < assignedSites.length; sIdx += 1) {
        if (cancelled) throw new Error('Analysis was canceled.');
        const sc = assignedSites[sIdx];
        const refIndex = refIndexBySite.get(sc.siteId);
        const siteSpan = (96 / Math.max(1, fileGroups.length)) / Math.max(1, assignedSites.length);
        const siteBasePct = 2 + basePct + sIdx * siteSpan;

        const sampleResult = await analyzeSample(
          group,
          parsedGroup,
          sc.reference,
          sc.settings,
          (fraction) => {
            const elapsedSec = Math.max(0.05, (performance.now() - startTime) / 1000);
            const pct = Math.min(98, siteBasePct + fraction * siteSpan);
            const rps = totalRecordsProcessed / elapsedSec;
            const remainingFrac = Math.max(0, 100 - pct) / Math.max(1, pct);
            const etaSec = pct > 5 ? elapsedSec * remainingFrac : null;
            self.postMessage({
              type: 'progress',
              percent: pct,
              message: `${sc.siteName} / ${group.sample}: aligning ${Math.round(fraction * 100)}%`,
              readsPerSec: rps,
              etaSec
            });
          },
          {
            refIndex,
            yieldFn: yieldToEventLoop,
            isCancelled: () => cancelled
          }
        );

        samplesBySite.get(sc.siteId).push(sampleResult);
        self.postMessage({
          type: 'log',
          level: sampleResult.warnings.length ? 'warn' : 'ok',
          message: `${sc.siteName} / ${group.sample}: ${formatInt(sampleResult.qc.passedReads)} QC-passed, ${formatInt(sampleResult.qc.alignedReads)} aligned, max ${formatPct(sampleResult.maxPercent, 1)}%`
        });
      }
      await yieldToEventLoop();
    }

    const siteResults = siteConfigs.map((sc) => buildSiteResult(samplesBySite.get(sc.siteId), sc));
    const elapsedMs = Math.round(performance.now() - startTime);
    self.postMessage({
      type: 'done',
      siteResults,
      elapsedMs,
      totalRecordsProcessed
    });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error?.message || String(error)
    });
  } finally {
    releaseDpBuffers();
  }
};
