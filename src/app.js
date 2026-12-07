import {
  DEMO_REF,
  ENGINE_VERSION,
  PUBLIC_BENCHMARK,
  analyzeSample,
  baseNameOf,
  buildAlleleCsv,
  buildAlleleReportSvg,
  buildBaseCompositionSvg,
  buildConversionCsv,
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
  buildQcCsv,
  buildRefIndex,
  buildReport,
  buildRunResult,
  buildSampleSummaryCsv,
  buildSettingTemplateCsv,
  buildSiteResult,
  buildSummaryJson,
  buildSvgFigure,
  buildTargetCsv,
  clip,
  computePngCanvasSize,
  csvEncode,
  deriveAssayFromValues,
  escapeHtml,
  formatBytes,
  formatInt,
  formatPct,
  formatReadLimit,
  formatTargetSet,
  getRunSites,
  getSignalLabel,
  groupFiles,
  hasFiniteReadLimit,
  inferReadRole,
  inferSampleName,
  isFastqName,
  isHiddenSystemFile,
  normalizeAssayType,
  normalizePattern,
  normalizeReadLimit,
  normalizeSeq,
  openBrowserFastqStream,
  parseCsvLine,
  parseExpectedEdit,
  parseFileGroupWithStreamOpener,
  parseSampleRangeValues,
  parseSettingCsv,
  parseTargets,
  recomputeSampleSignal,
  releaseDpBuffers,
  routeSampleToSites,
  safeFileName,
  sampleInRange,
  sanitizeSpreadsheetFormula,
  serializeSampleRange,
  skippedGroupsForRange,
  wilsonCI95
} from './core.js';
import { buildZipBytes } from './zip.js';

const PRESETS_KEY = 'aa_presets_v2';
const AUTOSAVE_KEY = 'aa_autosave_v2';

const $ = (id) => document.getElementById(id);

const els = {
  runName: $('runName'),
  siteName: $('siteName'),
  referenceSeq: $('referenceSeq'),
  refRuler: $('refRuler'),
  settingCsvInput: $('settingCsvInput'),
  settingTemplateBtn: $('settingTemplateBtn'),
  assayType: $('assayType'),
  assayFields: $('assayFields'),
  targets: $('targets'),
  minDepth: $('minDepth'),
  siteManifest: $('siteManifest'),
  routingField: $('routingField'),
  routingMode: $('routingMode'),
  presetSelect: $('presetSelect'),
  savePresetBtn: $('savePresetBtn'),
  deletePresetBtn: $('deletePresetBtn'),
  fileInput: $('fileInput'),
  folderInput: $('folderInput'),
  fileBadge: $('fileBadge'),
  fileList: $('fileList'),
  drop: $('drop'),
  minQ: $('minQ'),
  minBaseQ: $('minBaseQ'),
  trimQ: $('trimQ'),
  minLen: $('minLen'),
  readLimit: $('readLimit'),
  minIdentity: $('minIdentity'),
  minCoverage: $('minCoverage'),
  sampleStart: $('sampleStart'),
  sampleEnd: $('sampleEnd'),
  expectedSampleCount: $('expectedSampleCount'),
  signalMode: $('signalMode'),
  expectedEdit: $('expectedEdit'),
  dropN: $('dropN'),
  autoPair: $('autoPair'),
  runBadge: $('runBadge'),
  progressBar: $('progressBar'),
  progressText: $('progressText'),
  progressStats: $('progressStats'),
  preflightBadge: $('preflightBadge'),
  preflightBody: $('preflightBody'),
  exportBadge: $('exportBadge'),
  guardrailBanner: $('guardrailBanner'),
  log: $('log'),
  figureWrap: $('figureWrap'),
  figureSubtitle: $('figureSubtitle'),
  cellInspector: $('cellInspector'),
  sitePicker: $('sitePicker'),
  siteSelect: $('siteSelect'),
  cropSelect: $('cropSelect'),
  scaleSelect: $('scaleSelect'),
  controlSelect: $('controlSelect'),
  zoomOutBtn: $('zoomOutBtn'),
  zoomInBtn: $('zoomInBtn'),
  zoomFitBtn: $('zoomFitBtn'),
  zoomResetBtn: $('zoomResetBtn'),
  zoomLabel: $('zoomLabel'),
  visiblePngBtn: $('visiblePngBtn'),
  visiblePngSideBtn: $('visiblePngSideBtn'),
  tabBody: $('tabBody'),
  publicBenchmarkBtn: $('publicBenchmarkBtn')
};

const state = {
  files: [],
  results: null,
  labels: new Map(),
  activeTab: 'overview',
  selectedSample: '',
  selectedSiteId: '',
  sortByMax: false,
  overviewSort: { key: 'sample', direction: 'asc' },
  processing: false,
  cancelRequested: false,
  activeWorker: null,
  log: [],
  lastRulerClickPos: null,
  importedExtraSites: [],
  importedPrimaryRange: null,
  mutationFilterSample: '',
  mutationTargetOnly: false,
  alleleTopN: 12,
  allelePadding: 8,
  indelScope: 'scoped',
  inspectedCell: null,
  controlSampleBySite: new Map(),
  figureView: { scale: 1, fit: false, dragging: false, dragX: 0, dragY: 0, scrollLeft: 0, scrollTop: 0 }
};

let labelRenderTimer = null;
let autosaveTimer = null;
let liveTargetTimer = null;

// ---------------------------------------------------------------------------
// Logging & Progress UI
// ---------------------------------------------------------------------------

function addLog(message, type = 'info') {
  state.log.unshift({ message, type, time: new Date() });
  state.log = state.log.slice(0, 60);
  renderLog();
}

function renderLog() {
  if (!state.log.length) {
    els.log.innerHTML = '<div class="log-row">No run activity yet.</div>';
    return;
  }
  els.log.innerHTML = state.log.map((row) => {
    const d = row.time;
    const pad = (v) => String(v).padStart(2, '0');
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return `<div class="log-row ${escapeHtml(row.type)}"><strong>${time}</strong> ${escapeHtml(row.message)}</div>`;
  }).join('');
}

function setProgress(percent, message, statsText = '') {
  els.progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  els.progressText.textContent = message;
  if (els.progressStats) els.progressStats.textContent = statsText;
}

function setRunBadge(text, kind) {
  els.runBadge.textContent = text;
  els.runBadge.className = `badge ${kind || ''}`.trim();
}

function setStep(activeStep, completedSteps) {
  const completed = new Set(completedSteps || []);
  document.querySelectorAll('.step').forEach((step) => {
    const name = step.dataset.step;
    step.classList.toggle('active', name === activeStep);
    step.classList.toggle('done', completed.has(name));
  });
}

function labelFor(sample) {
  const custom = state.labels.get(sample);
  return custom && custom.trim() ? custom.trim() : sample;
}

function primarySiteName() {
  return String(els.siteName?.value || '').trim() || 'Primary site';
}

function currentSite() {
  const run = state.results;
  if (!run) return null;
  if (!run.sites || !run.sites.length) return run;
  return run.sites.find((site) => site.siteId === state.selectedSiteId) || run.sites[0];
}

// ---------------------------------------------------------------------------
// Presets & Auto-Save (localStorage)
// ---------------------------------------------------------------------------

function loadPresetsFromStorage() {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && typeof p.name === 'string' && p.name.trim() && typeof p.reference === 'string');
  } catch {
    return [];
  }
}

function savePresetsToStorage(presets) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // ignore quota errors
  }
}

function renderPresetSelect() {
  const presets = loadPresetsFromStorage();
  const current = els.presetSelect.value;
  els.presetSelect.innerHTML = '<option value="">Saved site presets...</option>' +
    presets.map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)} (${p.reference.length} bp, ${escapeHtml(p.assayType || 'custom')})</option>`).join('');
  if (presets.some((p) => p.name === current)) els.presetSelect.value = current;
}

function captureFormSnapshot() {
  return {
    runName: els.runName.value,
    siteName: els.siteName.value,
    reference: els.referenceSeq.value,
    assayType: els.assayType.value,
    assayValues: collectAssayValuesFromUi(),
    targets: els.targets.value,
    targetsManualOverride: els.targets.dataset.manualOverride === '1',
    minDepth: els.minDepth.value,
    siteManifest: els.siteManifest.value,
    importedExtraSites: state.importedExtraSites,
    importedPrimaryRange: state.importedPrimaryRange,
    routingMode: els.routingMode.value,
    minQ: els.minQ.value,
    minBaseQ: els.minBaseQ.value,
    trimQ: els.trimQ ? els.trimQ.value : '0',
    minLen: els.minLen.value,
    readLimit: els.readLimit.value,
    minIdentity: els.minIdentity.value,
    minCoverage: els.minCoverage.value,
    sampleStart: els.sampleStart.value,
    sampleEnd: els.sampleEnd.value,
    expectedSampleCount: els.expectedSampleCount.value,
    signalMode: els.signalMode.value,
    expectedEdit: els.expectedEdit.value,
    dropN: els.dropN.checked,
    autoPair: els.autoPair.checked
  };
}

function applyFormSnapshot(snap) {
  if (!snap || typeof snap !== 'object') return;
  if (snap.runName != null) els.runName.value = snap.runName;
  if (snap.siteName != null) els.siteName.value = snap.siteName;
  if (snap.reference != null) els.referenceSeq.value = snap.reference;
  if (snap.assayType != null) els.assayType.value = snap.assayType;
  renderAssayFields();
  applyImportedAssayValues(els.assayType.value, snap.assayValues || {});
  if (snap.targets != null) els.targets.value = snap.targets;
  els.targets.dataset.manualOverride = snap.targetsManualOverride ? '1' : '';
  if (snap.minDepth != null) els.minDepth.value = snap.minDepth;
  if (snap.siteManifest != null) els.siteManifest.value = snap.siteManifest;
  state.importedExtraSites = Array.isArray(snap.importedExtraSites) ? snap.importedExtraSites : [];
  state.importedPrimaryRange = snap.importedPrimaryRange && typeof snap.importedPrimaryRange === 'object' ? snap.importedPrimaryRange : null;
  if (snap.routingMode != null) els.routingMode.value = snap.routingMode;
  if (snap.minQ != null) els.minQ.value = snap.minQ;
  if (snap.minBaseQ != null) els.minBaseQ.value = snap.minBaseQ;
  if (snap.trimQ != null && els.trimQ) els.trimQ.value = snap.trimQ;
  else if (els.trimQ) els.trimQ.value = '0';
  if (snap.minLen != null) els.minLen.value = snap.minLen;
  if (snap.readLimit != null) els.readLimit.value = snap.readLimit;
  if (snap.minIdentity != null) els.minIdentity.value = snap.minIdentity;
  if (snap.minCoverage != null) els.minCoverage.value = snap.minCoverage;
  if (snap.sampleStart != null) els.sampleStart.value = snap.sampleStart;
  if (snap.sampleEnd != null) els.sampleEnd.value = snap.sampleEnd;
  if (snap.expectedSampleCount != null) els.expectedSampleCount.value = snap.expectedSampleCount;
  if (snap.signalMode != null) els.signalMode.value = snap.signalMode;
  syncSignalModeOptions(els.assayType.value);
  if (snap.expectedEdit != null) els.expectedEdit.value = snap.expectedEdit;
  if (snap.dropN != null) els.dropN.checked = !!snap.dropN;
  if (snap.autoPair != null) els.autoPair.checked = !!snap.autoPair;
}

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(captureFormSnapshot()));
    } catch {
      // ignore storage errors
    }
  }, 250);
}

// ---------------------------------------------------------------------------
// Assay UI, Interactive Amplicon Ruler, & Multi-site Configs
// ---------------------------------------------------------------------------

function syncSignalModeOptions(assayType = els.assayType?.value) {
  if (!els.signalMode) return;
  const isPrime = assayType === 'prime';
  Array.from(els.signalMode.options || []).forEach((opt) => {
    if (opt.value === 'intended' || opt.value === 'unwanted') {
      opt.disabled = !isPrime;
    }
  });
  if (!isPrime && (els.signalMode.value === 'intended' || els.signalMode.value === 'unwanted')) {
    els.signalMode.value = 'all';
  }
}

function renderAssayFields() {
  const type = els.assayType.value;
  const value = (id, fallback) => $(id)?.value || fallback;
  if (type === 'cas') {
    els.assayFields.innerHTML = `
      <div class="inline-grid">
        <div class="field">
          <label for="casSpacer">Spacer / guide sequence</label>
          <input id="casSpacer" value="${escapeHtml(value('casSpacer', ''))}" placeholder="e.g. 20 nt guide sequence">
        </div>
        <div class="field">
          <label for="casPam">PAM pattern</label>
          <input id="casPam" value="${escapeHtml(value('casPam', 'NGG'))}" placeholder="e.g. NGG, TTTV">
        </div>
      </div>
      <div class="field">
        <label for="casWindow">Targeting window within spacer</label>
        <input id="casWindow" value="${escapeHtml(value('casWindow', '4-8'))}" placeholder="e.g. 4-8, 4-13">
      </div>
    `;
  } else if (type === 'tale') {
    els.assayFields.innerHTML = `
      <div class="field">
        <label for="taleLeft">Left TALE binding site</label>
        <input id="taleLeft" value="${escapeHtml(value('taleLeft', ''))}" placeholder="Left TALE binding sequence">
      </div>
      <div class="field">
        <label for="taleRight">Right TALE binding site</label>
        <input id="taleRight" value="${escapeHtml(value('taleRight', ''))}" placeholder="Right TALE binding sequence">
      </div>
      <div class="inline-grid">
        <div class="field">
          <label for="taleSpacer">Known spacer fallback</label>
          <input id="taleSpacer" value="${escapeHtml(value('taleSpacer', ''))}" placeholder="Optional spacer-only">
        </div>
        <div class="field">
          <label for="talePadding">Spacer padding</label>
          <input id="talePadding" type="number" min="0" step="1" value="${escapeHtml(value('talePadding', '0'))}">
        </div>
      </div>
    `;
  } else if (type === 'prime') {
    els.assayFields.innerHTML = `
      <div class="field">
        <label for="primeEditedSeq">Intended edited amplicon sequence</label>
        <textarea id="primeEditedSeq" class="compact" spellcheck="false" placeholder="Paste full amplicon after intended PE (supports large insertions &amp; deletions via dual-reference alignment)">${escapeHtml(value('primeEditedSeq', ''))}</textarea>
      </div>
      <div class="field">
        <label for="primeEdits">Intended edits (optional if edited amplicon pasted)</label>
        <input id="primeEdits" value="${escapeHtml(value('primeEdits', ''))}" placeholder="e.g. C45T, 52insATG, del61-63">
      </div>
      <div class="inline-grid">
        <div class="field">
          <label for="primeWindow">PE quantification window (&plusmn; bp)</label>
          <input id="primeWindow" type="number" min="0" max="200" step="1" value="${escapeHtml($( 'primeWindow' ) ? $('primeWindow').value : '15')}" title="0 = full amplicon; 10-20 bp ignores distant primer-end indels and distal SNPs">
        </div>
        <div class="field">
          <label for="primeIgnore">Ignore regions</label>
          <input id="primeIgnore" value="${escapeHtml(value('primeIgnore', ''))}" placeholder="e.g. 1-24, 82-110">
        </div>
      </div>
      <div class="field">
        <label for="primeScaffold">pegRNA scaffold 3&prime; tail or full 5&prime;&rarr;3&prime; scaffold (optional)</label>
        <input id="primeScaffold" value="${escapeHtml(value('primeScaffold', ''))}" placeholder="e.g. GGCACCGAGTCGGTGC (checks RT scaffold readthrough)">
      </div>
      <div id="primePreview" class="hint" style="margin-top:4px;font-weight:700;color:var(--accent);overflow-wrap:anywhere;word-break:break-word"></div>
    `;
  } else {
    els.assayFields.innerHTML = '<p class="hint">Custom mode uses Target positions directly (click bases on the ruler above).</p>';
  }
}

function collectAssayValuesFromUi() {
  const type = els.assayType.value;
  return {
    type,
    spacer: type === 'cas' ? normalizeSeq($('casSpacer')?.value || '') : '',
    pam: type === 'cas' ? normalizePattern($('casPam')?.value || '') : '',
    spacerWindow: type === 'cas' ? ($('casWindow')?.value || '4-8') : '',
    preferManualTargets: els.targets?.dataset?.manualOverride === '1',
    left: type === 'tale' ? normalizeSeq($('taleLeft')?.value || '') : '',
    right: type === 'tale' ? normalizeSeq($('taleRight')?.value || '') : '',
    taleSpacer: type === 'tale' ? normalizeSeq($('taleSpacer')?.value || '') : '',
    padding: type === 'tale' ? ($('talePadding')?.value || '0') : '0',
    primeEditedSequence: type === 'prime' ? normalizeSeq($('primeEditedSeq')?.value || '') : '',
    primeEdits: type === 'prime' ? ($('primeEdits')?.value || '') : '',
    primeIgnore: type === 'prime' ? ($('primeIgnore')?.value || '') : '',
    primeWindow: type === 'prime' ? ($('primeWindow')?.value ?? '15') : '',
    primeScaffold: type === 'prime' ? normalizeSeq($('primeScaffold')?.value || '') : ''
  };
}

function applyImportedAssayValues(assayType, values) {
  if (assayType === 'cas') {
    if ($('casSpacer')) $('casSpacer').value = values.spacer || '';
    if ($('casPam')) $('casPam').value = values.pam || '';
    if ($('casWindow')) $('casWindow').value = values.spacerWindow || '4-8';
  } else if (assayType === 'tale') {
    if ($('taleLeft')) $('taleLeft').value = values.left || '';
    if ($('taleRight')) $('taleRight').value = values.right || '';
    if ($('taleSpacer')) $('taleSpacer').value = values.taleSpacer || '';
    if ($('talePadding')) $('talePadding').value = values.padding || '0';
  } else if (assayType === 'prime') {
    if ($('primeEditedSeq')) $('primeEditedSeq').value = values.primeEditedSequence || '';
    if ($('primeEdits')) $('primeEdits').value = values.primeEdits || '';
    if ($('primeIgnore')) $('primeIgnore').value = values.primeIgnore || '';
    if ($('primeWindow')) $('primeWindow').value = values.primeWindow == null ? '15' : String(values.primeWindow).trim();
    if ($('primeScaffold')) $('primeScaffold').value = values.primeScaffold || '';
  }
}

function expectedSampleCount() {
  const raw = String(els.expectedSampleCount?.value || '').trim();
  if (!raw) return 0;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 && Number.isInteger(value) ? value : 0;
}

function getSampleNumberRange() {
  return parseSampleRangeValues(els.sampleStart?.value || '', els.sampleEnd?.value || '');
}

function getSettings(referenceOverride) {
  const reference = normalizeSeq(referenceOverride || els.referenceSeq.value);
  const assay = deriveAssayFromValues(reference, collectAssayValuesFromUi(), els.targets.value);
  return {
    minQ: Math.max(0, Number(els.minQ.value) || 0),
    minBaseQ: Math.max(0, Math.min(45, Number(els.minBaseQ?.value) || 0)),
    trimQ: Math.max(0, Math.min(40, Number(els.trimQ?.value) || 0)),
    minLen: Math.max(1, Number(els.minLen.value) || 1),
    readLimit: normalizeReadLimit(els.readLimit.value),
    minIdentity: Math.max(0, Math.min(100, Number(els.minIdentity.value) || 0)) / 100,
    minCoverage: Math.max(0, Math.min(100, Number(els.minCoverage?.value ?? 70) || 0)) / 100,
    dropN: els.dropN.checked,
    autoPair: els.autoPair ? els.autoPair.checked : true,
    minDepth: Math.max(0, Number(els.minDepth.value) || 0),
    expectedSampleCount: expectedSampleCount(),
    signalMode: els.signalMode.value,
    expectedEdit: parseExpectedEdit(els.expectedEdit.value),
    sampleRange: getSampleNumberRange(),
    assayType: els.assayType.value,
    targets: assay.targets,
    targetSource: assay.source,
    targetWarning: assay.warning,
    assayDetails: assay.details,
    spacerRegion: assay.spacerRegion,
    primeModel: assay.primeModel || null
  };
}

function uniqueSiteId(name, existing) {
  const base = String(name || 'site').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'site';
  let id = base;
  let counter = 2;
  const used = new Set(['primary', ...existing.map((site) => site.siteId)]);
  while (used.has(id)) {
    id = `${base}_${counter}`;
    counter += 1;
  }
  return id;
}

function parseSiteManifest(value, baseSettings) {
  const rows = String(value || '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  const sites = [];
  rows.forEach((line, idx) => {
    const cells = line.includes('\t') ? line.split('\t') : parseCsvLine(line);
    const siteName = (cells[0] || '').trim();
    const reference = normalizeSeq(cells[1] || '');
    const targetText = cells.slice(2).join(',').trim();
    if (/^site(_|\s)?name$/i.test(siteName)) return;
    if (!siteName || reference.length < 20) throw new Error(`Site manifest row ${idx + 1} needs a site name and >=20 bp reference.`);
    const targets = parseTargets(targetText);
    if (!targets.size) throw new Error(`Site manifest row ${idx + 1} needs target positions, e.g. 16-23.`);
    const siteId = uniqueSiteId(siteName, sites);
    sites.push({
      siteId,
      siteName,
      reference,
      sampleStart: null,
      sampleEnd: null,
      settings: {
        ...baseSettings,
        assayType: 'custom',
        targets,
        targetSource: 'site manifest target positions',
        targetWarning: '',
        signalMode: ['unwanted', 'intended'].includes(baseSettings.signalMode) ? 'all' : baseSettings.signalMode,
        assayDetails: { manifest: true },
        spacerRegion: null,
        primeModel: null
      }
    });
  });
  return sites;
}

function getSiteConfigs(primaryReference) {
  const primarySettings = getSettings(primaryReference);
  const primaryRange = getSampleNumberRange();
  const effectivePrimaryRange = (!primaryRange.active && els.routingMode?.value === 'range' && state.importedPrimaryRange)
    ? state.importedPrimaryRange
    : primaryRange;
  const primary = {
    siteId: 'primary',
    siteName: primarySiteName(),
    reference: primaryReference,
    sampleStart: effectivePrimaryRange.start ?? null,
    sampleEnd: effectivePrimaryRange.end ?? null,
    settings: primarySettings
  };

  // Use rich imported multi-site configs if siteManifest still matches imported summary text
  if (state.importedExtraSites.length) {
    const expectedManifestText = state.importedExtraSites.map((s) => [s.siteName, s.reference, s.targetsText].map((v) => csvEncode(v, false)).join(',')).join('\n');
    if (els.siteManifest.value.trim() === expectedManifestText.trim()) {
      const richExtras = [];
      state.importedExtraSites.forEach((extra) => {
        const derived = deriveAssayFromValues(extra.reference, { ...(extra.assayValues || {}), preferManualTargets: extra.hasManualTargets ?? !!extra.targetsText }, extra.targetsText);
        const siteId = uniqueSiteId(extra.siteName, richExtras);
        const fallbackSig = ['unwanted', 'intended'].includes(primarySettings.signalMode) ? 'all' : primarySettings.signalMode;
        richExtras.push({
          siteId,
          siteName: extra.siteName,
          reference: extra.reference,
          sampleStart: extra.sampleStart,
          sampleEnd: extra.sampleEnd,
          expectedSampleCount: extra.expectedSampleCount ?? null,
          settings: {
            ...primarySettings,
            expectedSampleCount: extra.expectedSampleCount ?? primarySettings.expectedSampleCount,
            assayType: extra.assayType || 'custom',
            targets: derived.targets,
            targetSource: derived.source,
            targetWarning: derived.warning,
            signalMode: extra.signalMode || (extra.assayType === 'prime' ? 'intended' : fallbackSig),
            expectedEdit: extra.expectedEdit ? parseExpectedEdit(extra.expectedEdit) : (extra.assayType === 'prime' || extra.hasExpectedEditColumn ? null : primarySettings.expectedEdit),
            assayDetails: derived.details,
            spacerRegion: derived.spacerRegion,
            primeModel: derived.primeModel || null
          }
        });
      });
      return [primary, ...richExtras];
    }
  }

  return [primary, ...parseSiteManifest(els.siteManifest.value, primarySettings)];
}

function renderRefRuler(referenceOverride = null, settingsOverride = null) {
  if (!els.refRuler) return;
  const reference = referenceOverride != null ? referenceOverride : normalizeSeq(els.referenceSeq.value);
  if (!reference.length) {
    els.refRuler.innerHTML = '<span class="hint">Enter a reference sequence to enable interactive target clicking.</span>';
    return;
  }
  const settings = settingsOverride || getSettings(reference);
  const targets = settings.targets || new Set();
  const details = settings.assayDetails || {};
  const spacerRegion = settings.spacerRegion;
  const primeModel = settings.primeModel;

  const pamSet = new Set();
  if (details.pamStart && details.pamEnd) {
    for (let p = details.pamStart; p <= details.pamEnd; p += 1) pamSet.add(p);
  }
  const taleBindSet = new Set();
  if (details.leftStart && details.leftEnd) {
    for (let p = details.leftStart; p <= details.leftEnd; p += 1) taleBindSet.add(p);
  }
  if (details.rightStart && details.rightEnd) {
    for (let p = details.rightStart; p <= details.rightEnd; p += 1) taleBindSet.add(p);
  }
  const intendedSet = primeModel ? primeModel.intendedPositions : new Set();
  const ignoreSet = primeModel ? primeModel.ignorePositions : new Set();
  const peWindowRange = primeModel ? primeModel.windowRange : null;

  let html = `
    <div class="ruler-head">
      <span><strong>${formatInt(reference.length)} bp</strong> · Click base to toggle target (Shift+click range)</span>
      <span class="ruler-legend">
        <span><i class="ruler-dot" style="background:#d60000"></i>Target</span>
        ${spacerRegion ? '<span><i class="ruler-dot" style="background:#22c55e"></i>Spacer</span>' : ''}
        ${pamSet.size ? '<span><i class="ruler-dot" style="background:#8b5cf6"></i>PAM</span>' : ''}
        ${taleBindSet.size ? '<span><i class="ruler-dot" style="background:#0ea5e9"></i>TALE</span>' : ''}
        ${peWindowRange ? `<span><i class="ruler-dot" style="background:#38bdf8"></i>PE ±${peWindowRange.pad}bp</span>` : ''}
        ${intendedSet.size ? '<span><i class="ruler-dot" style="background:#f59e0b"></i>Intended</span>' : ''}
      </span>
    </div>
    <div class="ruler-scroll"><div class="ruler-row">`;

  for (let pos = 1; pos <= reference.length; pos += 1) {
    const ch = reference[pos - 1];
    const classes = ['ruler-cell'];
    if (targets.has(pos)) classes.push('is-target');
    if (spacerRegion && pos >= spacerRegion.start && pos <= spacerRegion.end) classes.push('is-spacer');
    if (pamSet.has(pos)) classes.push('is-pam');
    if (taleBindSet.has(pos)) classes.push('is-tale');
    if (peWindowRange && pos >= peWindowRange.start && pos <= peWindowRange.end) classes.push('is-pe-window');
    if (intendedSet.has(pos)) classes.push('is-intended');
    if (ignoreSet.has(pos)) classes.push('is-ignore');
    const tick = (pos === 1 || pos % 10 === 0) ? String(pos) : '';
    html += `<span class="${classes.join(' ')}" data-ruler-pos="${pos}" title="Pos ${pos} (${ch})"><span class="ruler-tick">${tick}</span><span class="ruler-base">${escapeHtml(ch)}</span></span>`;
  }
  html += '</div></div>';
  els.refRuler.innerHTML = html;
}

function handleRulerClick(pos, shiftKey) {
  const reference = normalizeSeq(els.referenceSeq.value);
  if (!reference.length) return;
  const targets = new Set(getSettings(reference).targets);
  if (shiftKey && state.lastRulerClickPos != null) {
    const lo = Math.min(state.lastRulerClickPos, pos);
    const hi = Math.max(state.lastRulerClickPos, pos);
    const allIn = [];
    for (let p = lo; p <= hi; p += 1) allIn.push(p);
    const shouldRemove = allIn.every((p) => targets.has(p));
    allIn.forEach((p) => (shouldRemove ? targets.delete(p) : targets.add(p)));
  } else {
    if (targets.has(pos)) targets.delete(pos);
    else targets.add(pos);
  }
  state.lastRulerClickPos = pos;
  els.targets.value = formatTargetSet(targets);
  els.targets.dataset.manualOverride = targets.size ? '1' : '';
  applyLiveTargetUpdate();
}

// ---------------------------------------------------------------------------
// File Management, Drag-and-Drop (Files, Recursive Folders, & CSV)
// ---------------------------------------------------------------------------

function fileDisplayName(file) {
  return file.webkitRelativePath || file._relativePath || file.name;
}

function addFiles(fileList) {
  const incoming = Array.from(fileList || []);
  const added = [];
  let skippedHidden = 0;
  for (const file of incoming) {
    if (isHiddenSystemFile(file)) {
      skippedHidden += 1;
      continue;
    }
    if (/\.csv$/i.test(file.name)) {
      importSettingCsvFile(file);
      continue;
    }
    if (!isFastqName(file.name)) {
      addLog(`${fileDisplayName(file)} is not a supported FASTQ/CSV file.`, 'warn');
      continue;
    }
    const exists = state.files.some((old) => fileDisplayName(old) === fileDisplayName(file) && old.size === file.size);
    if (!exists) {
      state.files.push(file);
      added.push(fileDisplayName(file));
    }
  }
  if (skippedHidden) {
    addLog(`Skipped ${skippedHidden} hidden/macOS metadata file(s) (e.g. __MACOSX / ._ files).`, 'info');
  }
  if (added.length) {
    addLog(`Added ${added.length} FASTQ file(s).`, 'ok');
    setStep('files', ['setup']);
  }
  renderFiles();
  renderSummary();
}

async function collectFilesFromDataTransfer(dataTransfer) {
  const items = Array.from(dataTransfer?.items || []);
  const files = [];
  const readEntry = (entry) => new Promise((resolve) => {
    const entryName = entry.name || '';
    const fullPath = String(entry.fullPath || '').replace(/^\/+/, '');
    if (entry.isDirectory) {
      if (/^__macosx$/i.test(entryName) || (entryName.startsWith('.') && entryName !== '.' && entryName !== '..')) {
        return resolve();
      }
      const reader = entry.createReader();
      const readAll = () => {
        reader.readEntries(async (entries) => {
          if (!entries.length) return resolve();
          for (const child of entries) await readEntry(child);
          readAll();
        }, () => resolve());
      };
      readAll();
    } else if (entry.isFile) {
      entry.file((file) => {
        if (fullPath && !file.webkitRelativePath) {
          try { file._relativePath = fullPath; } catch { /* ignore */ }
        }
        files.push(file);
        resolve();
      }, () => resolve());
    } else {
      resolve();
    }
  });

  // Synchronously capture all entries and fallback files BEFORE the first await
  // (WHATWG clears DataTransfer after the synchronous drop event turn).
  const fallbackFiles = Array.from(dataTransfer?.files || []);
  const entries = items
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
    .filter(Boolean);
  if (entries.length) {
    for (const entry of entries) {
      await readEntry(entry);
    }
    return files.length ? files : fallbackFiles;
  }
  return fallbackFiles;
}

function renderFiles() {
  els.fileBadge.textContent = `${state.files.length} files`;
  if (!state.files.length) {
    els.fileList.innerHTML = '<p class="hint">No FASTQ files have been added yet.</p>';
    renderPreflight();
    return;
  }
  const allNames = state.files.map((f) => baseNameOf(f));
  const pairOpt = { autoPair: els.autoPair ? els.autoPair.checked : true };
  const maxShown = 180;
  const visibleFiles = state.files.slice(0, maxShown);
  const hiddenCount = state.files.length - visibleFiles.length;
  els.fileList.innerHTML = visibleFiles.map((file, idx) => {
    const sample = inferSampleName(file.name, allNames, pairOpt);
    const role = inferReadRole(file.name, allNames, pairOpt);
    const displayName = fileDisplayName(file);
    return `
      <div class="file-row">
        <div>
          <strong>${escapeHtml(displayName)}</strong>
          <span>${escapeHtml(sample)} - ${escapeHtml(role)} - ${formatBytes(file.size)}</span>
        </div>
        <button class="remove-file" data-remove-file="${idx}" type="button" aria-label="Remove ${escapeHtml(displayName)}">x</button>
      </div>
    `;
  }).join('') + (hiddenCount > 0 ? `<p class="hint">Showing first ${formatInt(maxShown)} files (${formatInt(hiddenCount)} more queued).</p>` : '');
  renderPreflight();
}

function renderPreflight() {
  const reference = normalizeSeq(els.referenceSeq.value);
  const sampleRange = getSampleNumberRange();
  const pairOpt = { autoPair: els.autoPair ? els.autoPair.checked : true };
  const groups = groupFiles(state.files, sampleRange, pairOpt);
  const skippedGroups = skippedGroupsForRange(state.files, sampleRange, pairOpt);
  const expectedCount = expectedSampleCount();
  const settings = getSettings(reference);
  const targetPositions = Array.from(settings.targets).sort((a, b) => a - b);
  const hasSpacerAnnotation = !!settings.spacerRegion;
  const warnings = [];
  let siteConfigs = [{ siteName: primarySiteName(), reference, settings }];

  if (reference.length < 20) warnings.push('Reference amplicon is shorter than 20 bp.');
  try {
    if (reference.length >= 20) siteConfigs = getSiteConfigs(reference);
  } catch (error) {
    warnings.push(error.message || String(error));
  }
  if (els.routingField) els.routingField.style.display = siteConfigs.length > 1 ? '' : 'none';

  if (!state.files.length) warnings.push('No FASTQ files have been added.');
  if (sampleRange.warning) warnings.push(sampleRange.warning);
  if (state.files.length && sampleRange.active && !sampleRange.warning && !groups.length) warnings.push('No sample groups match the sample number filter.');
  if (state.files.length && siteConfigs.length === 1 && expectedCount && groups.length && groups.length !== expectedCount) warnings.push(`Expected ${expectedCount} sample groups, but ${groups.length} are selected.`);
  if (groups.some((group) => group.kinds && group.kinds.has('joined') && group.kinds.has('raw'))) warnings.push('Joined FASTQ and raw FASTQ files are mixed in at least one sample group; joined takes precedence.');
  if (!targetPositions.length && !hasSpacerAnnotation) warnings.push('No target positions are currently defined.');
  if (!targetPositions.length && hasSpacerAnnotation) warnings.push('No exact target positions are defined; spacer region will be annotated.');
  if (settings.assayType !== 'prime' && ['intended', 'unwanted'].includes(settings.signalMode)) warnings.push('Heatmap signal is set to a Prime-only mode on a non-Prime assay; switch Heatmap signal to All mutations or Substitutions.');
  if (settings.targetWarning) warnings.push(settings.targetWarning);
  if (hasFiniteReadLimit(settings.readLimit)) warnings.push(`Read limit is active (${formatInt(settings.readLimit)}/sample) — frequencies reflect subset only.`);
  if (state.files.some((file) => /\.gz$/i.test(file.name)) && !('DecompressionStream' in window)) warnings.push('This browser cannot decompress FASTQ.GZ files.');

  const nameCounts = new Map();
  state.files.forEach((file) => {
    const base = baseNameOf(file);
    nameCounts.set(base, (nameCounts.get(base) || 0) + 1);
  });
  const dupBases = Array.from(nameCounts.entries()).filter(([, cnt]) => cnt > 1).map(([base]) => base);
  if (dupBases.length) {
    warnings.push(`Duplicate filename(s) across folders may merge or collide: ${dupBases.slice(0, 3).join(', ')}${dupBases.length > 3 ? ` (+${dupBases.length - 3} more)` : ''}.`);
  }

  const statusReady = reference.length >= 20 && groups.length && (targetPositions.length || hasSpacerAnnotation) && !settings.targetWarning && !sampleRange.warning && !warnings.some((item) => item.startsWith('Site manifest'));
  els.preflightBadge.textContent = statusReady ? 'ready' : 'review';
  els.preflightBadge.className = `badge ${statusReady ? 'good' : 'warn'}`;
  const sampleText = groups.length
    ? groups.slice(0, 5).map((group) => `${group.sample} (${Array.from(group.roles).join('+')})`).join('; ') + (groups.length > 5 ? `; +${groups.length - 5} more` : '')
    : 'none';

  els.preflightBody.innerHTML = `
    <div class="preflight-grid">
      <div class="preflight-row"><span>Reference / Sites</span><strong>${formatInt(reference.length)} bp · ${formatInt(siteConfigs.length)} site(s)${siteConfigs.length > 1 ? ` · routing: ${escapeHtml(els.routingMode?.value || 'auto')}` : ''}</strong></div>
      <div class="preflight-row"><span>Samples (${groups.length})</span><strong>${escapeHtml(sampleText)}</strong></div>
      <div class="preflight-row"><span>Assay inference</span><strong>${escapeHtml(settings.targetSource)}</strong></div>
      <div class="preflight-row"><span>Targets</span><strong>${escapeHtml(formatTargetSet(settings.targets) || 'none')}</strong></div>
      <div class="preflight-row"><span>QC &amp; Alignment</span><strong>meanQ≥${settings.minQ}, trimQ≥${settings.trimQ || 'off'}, baseQ≥${settings.minBaseQ || 'off'}, id≥${formatPct(settings.minIdentity * 100, 0)}%, cov≥${formatPct(settings.minCoverage * 100, 0)}%, ${formatReadLimit(settings.readLimit)}</strong></div>
      ${skippedGroups.length ? `<div class="preflight-row"><span>Filtered out</span><strong>${skippedGroups.length} sample(s) excluded by range</strong></div>` : ''}
    </div>
    ${warnings.length ? `<ul class="warning-list">${warnings.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
  `;
  const primePreviewEl = $('primePreview');
  if (primePreviewEl && els.assayType.value === 'prime') {
    const d = settings.assayDetails || {};
    if (d.previewText) {
      const dualTag = settings.primeModel?.editedRef && settings.primeModel.editedRef !== reference ? ' · Dual-Ref active' : '';
      const primaryRun = state.results?.sites?.find((s) => s.siteId === 'primary') || state.results?.sites?.[0];
      const alignedEdRef = primaryRun ? (primaryRun.settings._alignedEditedRef ?? '') : null;
      const curEdRef = settings.primeModel?.editedRef || '';
      const needsRerun = alignedEdRef != null && curEdRef !== alignedEdRef && (Math.abs(curEdRef.length - reference.length) >= 6 || (settings.primeModel?.intendedEdits?.length || 0) >= 4);
      primePreviewEl.textContent = `${d.previewText}${dualTag}${needsRerun ? ' (Re-run analysis to re-align with updated edited sequence)' : ''}`;
    } else {
      primePreviewEl.textContent = 'Paste intended edited amplicon or enter edits (e.g. 52insATG, del61-63).';
    }
  }

  renderRefRuler(reference, settings);
}

async function importSettingCsvFile(file) {
  if (!file) return;
  try {
    const parsed = parseSettingCsv(await file.text());
    els.runName.value = file.name.replace(/\.csv$/i, '').replace(/[_-]+setting$/i, '') || 'Amplicon analysis run';
    if (parsed.site) els.siteName.value = parsed.site;
    els.referenceSeq.value = parsed.reference;
    els.assayType.value = parsed.assayType || 'custom';
    if (parsed.signalMode) els.signalMode.value = parsed.signalMode;
    else if (parsed.assayType === 'prime') els.signalMode.value = 'intended';
    syncSignalModeOptions(els.assayType.value);
    renderAssayFields();
    applyImportedAssayValues(parsed.assayType, parsed.assayValues || {});
    els.targets.value = parsed.targets;
    els.targets.dataset.manualOverride = (parsed.sites?.[0]?.hasManualTargets || parsed.sites?.[0]?.targetSource?.includes('manual')) ? '1' : '';
    state.importedExtraSites = (parsed.sites || []).slice(1);
    els.siteManifest.value = parsed.siteManifest || '';
    els.expectedEdit.value = (parsed.expectedEdit && parseExpectedEdit(parsed.expectedEdit)) ? parsed.expectedEdit : '';
    els.expectedSampleCount.value = parsed.expectedSampleCount ? String(parsed.expectedSampleCount) : '';
    const expectedCount = expectedSampleCount();
    if (state.importedExtraSites.length) {
      const hasPerSiteRanges = state.importedExtraSites.some((s) => s.sampleStart != null || s.sampleEnd != null) || parsed.firstSample != null || parsed.lastSample != null;
      els.routingMode.value = hasPerSiteRanges ? 'range' : 'auto';
      state.importedPrimaryRange = hasPerSiteRanges
        ? {
            start: parsed.firstSample ?? null,
            end: parsed.lastSample ?? (parsed.firstSample != null && expectedCount ? parsed.firstSample + expectedCount - 1 : null)
          }
        : null;
      els.sampleStart.value = '';
      els.sampleEnd.value = '';
    } else {
      state.importedPrimaryRange = null;
      els.sampleStart.value = parsed.firstSample != null ? String(parsed.firstSample) : '';
      if (parsed.lastSample != null) els.sampleEnd.value = String(parsed.lastSample);
      else if (parsed.firstSample != null && expectedCount) els.sampleEnd.value = String(parsed.firstSample + expectedCount - 1);
      else els.sampleEnd.value = '';
    }
    if (state.results && normalizeSeq(parsed.reference) !== state.results.sites?.[0]?.reference) {
      state.results = null;
      state.inspectedCell = null;
      state.selectedSample = '';
      state.selectedSiteId = '';
    }
    addLog(`Imported ${parsed.format || 'setting'} CSV: ${parsed.sites?.length || 1} site(s), primary ${parsed.reference.length} bp, targets ${parsed.targets || 'none'}.`, 'ok');
    if (parsed.preferredInput) addLog(`Setting CSV preferred input hint: ${parsed.preferredInput} FASTQ.`, 'info');
    (parsed.warnings || []).forEach((warning) => addLog(warning, 'warn'));
    renderPreflight();
    renderSummary();
    renderGuardrails();
    renderFigure();
    renderTab();
    setStep('setup', []);
    scheduleAutosave();
  } catch (error) {
    addLog(error.message || String(error), 'bad');
  }
}

// ---------------------------------------------------------------------------
// Execution Engine (Web Worker + Safe In-Thread Fallback)
// ---------------------------------------------------------------------------

function openBrowserStreamFallback(file) {
  return openBrowserFastqStream(file);
}

function serializeSiteConfigsForWorker(siteConfigs) {
  return siteConfigs.map((sc) => ({
    siteId: sc.siteId,
    siteName: sc.siteName,
    reference: sc.reference,
    sampleStart: sc.sampleStart ?? null,
    sampleEnd: sc.sampleEnd ?? null,
    expectedSampleCount: sc.expectedSampleCount ?? sc.settings.expectedSampleCount ?? null,
    settings: {
      minQ: sc.settings.minQ,
      minBaseQ: sc.settings.minBaseQ,
      trimQ: sc.settings.trimQ || 0,
      minLen: sc.settings.minLen,
      readLimit: sc.settings.readLimit,
      minIdentity: sc.settings.minIdentity,
      minCoverage: sc.settings.minCoverage,
      dropN: sc.settings.dropN,
      autoPair: sc.settings.autoPair,
      minDepth: sc.settings.minDepth,
      expectedSampleCount: sc.settings.expectedSampleCount ?? null,
      signalMode: sc.settings.signalMode,
      expectedEdit: sc.settings.expectedEdit,
      assayType: sc.settings.assayType,
      targetSource: sc.settings.targetSource,
      targetWarning: sc.settings.targetWarning,
      assayDetails: sc.settings.assayDetails,
      spacerRegion: sc.settings.spacerRegion,
      targets: Array.from(sc.settings.targets || []),
      primeModel: sc.settings.primeModel ? {
        ...sc.settings.primeModel,
        intendedKeys: Array.from(sc.settings.primeModel.intendedKeys || []),
        intendedPositions: Array.from(sc.settings.primeModel.intendedPositions || []),
        ignorePositions: Array.from(sc.settings.primeModel.ignorePositions || [])
      } : null
    }
  }));
}

function rehydrateSiteResults(siteResults) {
  return siteResults.map((site) => {
    const s = { ...site.settings };
    s.targets = new Set(s.targets || []);
    if (s.primeModel) {
      s.primeModel = {
        ...s.primeModel,
        intendedKeys: new Set(s.primeModel.intendedKeys || []),
        intendedPositions: new Set(s.primeModel.intendedPositions || []),
        ignorePositions: new Set(s.primeModel.ignorePositions || [])
      };
    }
    return { ...site, settings: s };
  });
}

function runWorkerPipeline(fileGroups, allFileNames, siteConfigs, routingMode) {
  return new Promise((resolve, reject) => {
    let worker = null;
    let settled = false;
    let receivedAnyMessage = false;

    const cleanup = () => {
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
        worker = null;
      }
      state.activeWorker = null;
    };

    const settleResolve = (value) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const settleReject = (errorObj) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(errorObj);
    };

    try {
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    } catch (err) {
      reject(Object.assign(err, { workerInitFailed: true }));
      return;
    }
    state.activeWorker = worker;

    worker.onmessage = (event) => {
      receivedAnyMessage = true;
      const msg = event.data || {};
      if (msg.type === 'log') {
        addLog(msg.message, msg.level || 'info');
      } else if (msg.type === 'progress') {
        const statsParts = [];
        if (msg.readsPerSec && Number.isFinite(msg.readsPerSec)) {
          statsParts.push(`${formatInt(msg.readsPerSec)} reads/s`);
        }
        if (msg.etaSec != null && Number.isFinite(msg.etaSec)) {
          statsParts.push(`ETA ~${Math.max(1, Math.round(msg.etaSec))}s`);
        }
        setProgress(msg.percent || 0, msg.message || '', statsParts.join(' · '));
      } else if (msg.type === 'done') {
        settleResolve(rehydrateSiteResults(msg.siteResults || []));
      } else if (msg.type === 'error') {
        settleReject(new Error(msg.message || 'Worker execution failed.'));
      }
    };

    worker.onerror = (err) => {
      const errorObj = new Error(err?.message || 'Worker failed to load.');
      if (!receivedAnyMessage) errorObj.workerInitFailed = true;
      settleReject(errorObj);
    };

    worker.postMessage({
      type: 'run',
      fileGroups: fileGroups.map((g) => ({
        sample: g.sample,
        files: g.files,
        roles: Array.from(g.roles || [])
      })),
      allFileNames,
      siteConfigs: serializeSiteConfigsForWorker(siteConfigs),
      routingMode
    });
  });
}

async function runFallbackPipeline(fileGroups, allFileNames, siteConfigs, routingMode) {
  const yieldFn = () => new Promise((resolve) => setTimeout(resolve, 0));
  const primarySettings = siteConfigs[0].settings;
  const siteEntries = siteConfigs.map((sc) => ({
    siteId: sc.siteId,
    siteName: sc.siteName,
    refIndex: buildRefIndex(sc.reference),
    editedRefIndex: sc.settings?.primeModel?.editedRef && sc.settings.primeModel.editedRef !== sc.reference
      ? buildRefIndex(sc.settings.primeModel.editedRef)
      : null
  }));
  const refIndexBySite = new Map(siteEntries.map((e) => [e.siteId, e.refIndex]));
  const samplesBySite = new Map(siteConfigs.map((sc) => [sc.siteId, []]));

  try {
    for (let gIdx = 0; gIdx < fileGroups.length; gIdx += 1) {
      if (state.cancelRequested) throw new Error('Analysis was canceled.');
      const group = fileGroups[gIdx];
      const basePct = (gIdx / Math.max(1, fileGroups.length)) * 95;
      setProgress(2 + basePct, `${group.sample}: reading...`);
      addLog(`${group.sample}: streaming ${group.files.length} file(s).`, 'info');
      const parsedGroup = await parseFileGroupWithStreamOpener(
        group,
        allFileNames,
        primarySettings,
        openBrowserStreamFallback,
        null,
        { yieldFn, isCancelled: () => state.cancelRequested }
      );
      if (parsedGroup.pairStats.joinedPairs) addLog(`${group.sample}: joined ${formatInt(parsedGroup.pairStats.joinedPairs)} paired-end read(s).`, 'ok');
      parsedGroup.warnings.forEach((w) => addLog(`${group.sample}: ${w}.`, 'warn'));

      let assigned = siteConfigs;
      if (siteConfigs.length > 1) {
        if (routingMode === 'auto') {
          const ids = new Set(routeSampleToSites(parsedGroup, siteEntries));
          assigned = siteConfigs.filter((sc) => ids.has(sc.siteId));
        } else if (routingMode === 'range') {
          assigned = siteConfigs.filter((sc) => {
            if (sc.sampleStart == null && sc.sampleEnd == null) return true;
            return sampleInRange(group.sample, parseSampleRangeValues(sc.sampleStart ?? '', sc.sampleEnd ?? ''));
          });
        }
      }

      const siteSpan = (95 / Math.max(1, fileGroups.length)) / Math.max(1, assigned.length);
      for (let sIdx = 0; sIdx < assigned.length; sIdx += 1) {
        if (state.cancelRequested) throw new Error('Analysis was canceled.');
        const sc = assigned[sIdx];
        const sampleRes = await analyzeSample(
          group,
          parsedGroup,
          sc.reference,
          sc.settings,
          (fraction) => setProgress(2 + basePct + (sIdx + fraction) * siteSpan, `${sc.siteName} / ${group.sample}: ${Math.round(fraction * 100)}%`),
          { refIndex: refIndexBySite.get(sc.siteId), yieldFn, isCancelled: () => state.cancelRequested }
        );
        samplesBySite.get(sc.siteId).push(sampleRes);
        addLog(`${sc.siteName} / ${group.sample}: ${formatInt(sampleRes.qc.alignedReads)} aligned, max ${formatPct(sampleRes.maxPercent, 1)}%`, sampleRes.warnings.length ? 'warn' : 'ok');
      }
      await yieldFn();
    }
    return siteConfigs.map((sc) => buildSiteResult(samplesBySite.get(sc.siteId), sc, { includeAlleleRows: false }));
  } finally {
    releaseDpBuffers();
  }
}

async function runAnalysis() {
  if (state.processing) return;
  const reference = normalizeSeq(els.referenceSeq.value);
  if (reference.length < 20) {
    addLog('Reference amplicon sequence is too short. Enter at least 20 bases.', 'bad');
    setStep('setup', []);
    return;
  }
  if (!state.files.length) {
    addLog('No FASTQ files are available. Add files or load example data first.', 'warn');
    setStep('files', ['setup']);
    return;
  }

  let siteConfigs = [];
  try {
    siteConfigs = getSiteConfigs(reference);
  } catch (error) {
    addLog(error.message || String(error), 'bad');
    setStep('setup', []);
    return;
  }

  const primarySettings = siteConfigs[0].settings;
  const sampleRange = getSampleNumberRange();
  if (sampleRange.warning) {
    addLog(sampleRange.warning, 'bad');
    setStep('files', ['setup']);
    return;
  }
  const pairOpt = { autoPair: primarySettings.autoPair };
  const fileGroups = groupFiles(state.files, sampleRange, pairOpt);
  const skippedGroups = skippedGroupsForRange(state.files, sampleRange, pairOpt);
  if (!fileGroups.length) {
    addLog('No sample groups match the sample number filter.', 'warn');
    setStep('files', ['setup']);
    return;
  }

  state.processing = true;
  state.cancelRequested = false;
  state.results = null;
  state.inspectedCell = null;
  state.labels.clear();
  state.selectedSample = '';
  state.selectedSiteId = siteConfigs[0].siteId;
  state.controlSampleBySite.clear();
  state.sortByMax = false;
  state.overviewSort = { key: 'sample', direction: 'asc' };
  state.figureView = { scale: 1, fit: false, dragging: false, dragX: 0, dragY: 0, scrollLeft: 0, scrollTop: 0 };
  $('runBtn').disabled = true;
  $('cancelBtn').disabled = false;
  setRunBadge('running', 'info');
  setStep('process', ['setup', 'files']);
  setProgress(2, 'Initializing Web Worker...');
  addLog(`Starting Amplicon Analyzer v${ENGINE_VERSION} for ${fileGroups.length} sample(s) across ${siteConfigs.length} site(s).`, 'info');
  if (skippedGroups.length) addLog(`Sample range ${sampleRange.label}: ${fileGroups.length} selected, ${skippedGroups.length} skipped.`, 'info');
  if (primarySettings.targetWarning) addLog(primarySettings.targetWarning, 'warn');

  renderSummary();
  renderGuardrails();
  renderFigure();
  renderTab();

  const allFileNames = state.files.map((f) => baseNameOf(f));
  const routingMode = siteConfigs.length > 1 ? (els.routingMode?.value || 'auto') : 'all';
  const t0 = performance.now();

  try {
    let siteResults;
    try {
      siteResults = await runWorkerPipeline(fileGroups, allFileNames, siteConfigs, routingMode);
    } catch (workerErr) {
      if (workerErr && workerErr.workerInitFailed) {
        addLog('Web Worker unavailable in this context; running cleanly on main thread.', 'info');
        siteResults = await runFallbackPipeline(fileGroups, allFileNames, siteConfigs, routingMode);
      } else {
        throw workerErr;
      }
    }

    const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
    const run = buildRunResult(siteResults, {
      runName: els.runName.value || 'Amplicon analysis run',
      routingMode,
      sampleRange
    });
    run.sites.forEach((site) => {
      site.settings._alignedEditedRef = site.settings.primeModel?.editedRef || '';
    });
    state.results = run;
    state.selectedSiteId = run.sites[0]?.siteId || '';
    const active = currentSite();
    state.selectedSample = active?.samples[0]?.sample || '';
    syncControlsToActiveSite();
    setProgress(100, `Analysis complete in ${elapsedSec}s.`);
    setRunBadge('done', 'good');
    els.exportBadge.textContent = 'ready';
    els.exportBadge.className = 'badge good';
    setStep('results', ['setup', 'files', 'process']);
    addLog(`Analysis complete in ${elapsedSec}s.`, 'ok');
    renderSummary();
    renderGuardrails();
    renderFigure();
    renderTab();
  } catch (error) {
    const isCanceled = error?.message === 'Analysis was canceled.';
    setRunBadge(isCanceled ? 'canceled' : 'error', isCanceled ? 'warn' : 'bad');
    setProgress(0, error?.message || (isCanceled ? 'Analysis was canceled.' : 'Analysis failed.'));
    addLog(error?.message || String(error), isCanceled ? 'warn' : 'bad');
    setStep('process', ['setup', 'files']);
  } finally {
    state.processing = false;
    state.cancelRequested = false;
    state.activeWorker = null;
    $('runBtn').disabled = false;
    $('cancelBtn').disabled = true;
  }
}

// ---------------------------------------------------------------------------
// Live Re-Scoring & UI Rendering (Summary, Guardrails, Figure, Tabs)
// ---------------------------------------------------------------------------

function applyLiveTargetUpdate() {
  if (state.results) {
    const primary = state.results.sites.find((s) => s.siteId === 'primary') || state.results.sites[0];
    if (primary && normalizeSeq(els.referenceSeq.value) !== primary.reference) {
      renderPreflight();
      scheduleAutosave();
      return;
    }
    if (primary) {
      const next = getSettings(primary.reference);
      primary.settings.assayType = next.assayType;
      if (currentSite()?.siteId === primary.siteId) {
        primary.settings.signalMode = next.signalMode;
      }
      primary.settings.targets = next.targets;
      primary.settings.targetSource = next.targetSource;
      primary.settings.targetWarning = next.targetWarning;
      primary.settings.minDepth = next.minDepth;
      primary.settings.assayDetails = next.assayDetails;
      primary.settings.spacerRegion = next.spacerRegion;
      primary.settings.primeModel = next.primeModel;
      primary.samples.forEach((sample) => recomputeSampleSignal(sample, primary.settings));
      primary.maxPercent = Math.max(0, ...primary.samples.map((s) => s.maxPercent));
      syncRunDerivedRows();
    }
    renderPreflight();
    renderSummary();
    renderGuardrails();
    renderFigure();
    renderTab();
  } else {
    renderPreflight();
  }
  scheduleAutosave();
}

function onLiveTargetUpdate() {
  renderPreflight();
  clearTimeout(liveTargetTimer);
  if (!state.results) {
    scheduleAutosave();
    return;
  }
  liveTargetTimer = setTimeout(applyLiveTargetUpdate, 100);
}

function syncRunDerivedRows() {
  const run = state.results;
  if (!run) return;
  run.sites.forEach((site) => {
    site.mutationRows = site.samples.flatMap((sample) => sample.positionRows.map((row) => ({ ...row, site: site.siteName, siteId: site.siteId, sample: sample.sample, label: labelFor(sample.sample) })));
    site.alleleRows = [];
    site.qcRows = site.samples.map((sample) => ({ site: site.siteName, siteId: site.siteId, sample: sample.sample, label: labelFor(sample.sample), ...sample.qc, files: sample.files.join('; '), warnings: sample.warnings.join('; ') }));
  });
  run.samples = currentSite()?.samples || [];
  run.mutationRows = run.sites.flatMap((site) => site.mutationRows);
  run.alleleRows = [];
  run.qcRows = run.sites.flatMap((site) => site.qcRows);
}

function currentControlSample(site = currentSite()) {
  if (!site || !site.samples || !site.samples.length) return '';
  const selected = state.controlSampleBySite.get(site.siteId) || '';
  return site.samples.some((s) => s.sample === selected) ? selected : '';
}

function syncControlSelect() {
  if (!els.controlSelect) return;
  const site = currentSite();
  if (!site || !site.samples || !site.samples.length) {
    els.controlSelect.innerHTML = '<option value="">Bg: Raw</option>';
    els.controlSelect.value = '';
    els.controlSelect.disabled = true;
    return;
  }
  const activeCtrl = currentControlSample(site);
  els.controlSelect.disabled = false;
  els.controlSelect.innerHTML = [
    '<option value="">Bg: Raw</option>',
    ...site.samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${s.sample === activeCtrl ? 'selected' : ''}>Bg: -${escapeHtml(labelFor(s.sample))}</option>`)
  ].join('');
  els.controlSelect.value = activeCtrl;
}

function syncControlsToActiveSite() {
  const site = currentSite();
  if (site) {
    syncSignalModeOptions(site.settings.assayType);
    els.signalMode.value = site.settings.signalMode || 'all';
    syncSignalModeOptions(site.settings.assayType);
    els.expectedEdit.value = site.settings.expectedEdit?.label || '';
  }
  syncControlSelect();
}

function syncSiteSelect() {
  if (!els.siteSelect) return;
  const run = state.results;
  if (!run || !run.sites || run.sites.length <= 1) {
    if (els.sitePicker) els.sitePicker.style.display = 'none';
    els.siteSelect.style.display = 'none';
    els.siteSelect.innerHTML = '';
    return;
  }
  if (els.sitePicker) els.sitePicker.style.display = '';
  els.siteSelect.style.display = '';
  els.siteSelect.innerHTML = run.sites.map((site) => `<option value="${escapeHtml(site.siteId)}" ${site.siteId === currentSite().siteId ? 'selected' : ''}>${escapeHtml(site.siteName)}</option>`).join('');
}

function renderSummary() {
  const run = state.results;
  syncSiteSelect();
  if (!run) {
    const pairOpt = { autoPair: els.autoPair ? els.autoPair.checked : true };
    $('metricSamples').textContent = state.files.length ? String(groupFiles(state.files, getSampleNumberRange(), pairOpt).length) : '0';
    $('metricSamplesHint').textContent = 'FASTQ sample groups';
    $('metricPassed').textContent = '0';
    $('metricDepth').textContent = '0';
    $('metricMax').textContent = '0.0';
    $('metricWarn').textContent = '0';
    return;
  }
  const site = currentSite();
  const aligned = site.samples.reduce((sum, sample) => sum + sample.qc.alignedReads, 0);
  const depths = site.samples.map((sample) => sample.qc.alignedReads).sort((a, b) => a - b);
  const warnings = site.samples.reduce((sum, sample) => sum + sample.warnings.length, 0);
  $('metricSamples').textContent = `${formatInt(site.samples.length)} sample${site.samples.length === 1 ? '' : 's'}`;
  $('metricSamplesHint').textContent = run.sites.length > 1 ? `${formatInt(run.sites.length)} sites in run` : 'selected site';
  $('metricPassed').textContent = formatInt(aligned);
  $('metricDepth').textContent = formatInt(depths.length ? depths[Math.floor(depths.length / 2)] : 0);
  $('metricMax').textContent = formatPct(Math.max(0, ...site.samples.map((sample) => sample.maxPercent)), 1);
  $('metricWarn').textContent = String(warnings);
}

function renderGuardrails() {
  const site = currentSite();
  if (!site || !site.samples.length) {
    els.guardrailBanner.classList.remove('show');
    els.guardrailBanner.innerHTML = '';
    return;
  }
  const alerts = [];
  const limitedSamples = site.samples.filter((s) => s.qc.readLimitReached);
  if (limitedSamples.length) {
    alerts.push(`Read limit was reached in ${limitedSamples.length} sample(s) — reported read depths and rare alleles reflect a subset.`);
  }
  const lowDepthSamples = site.samples.filter((s) => s.qc.alignedReads < (site.settings.minDepth || 0));
  if (lowDepthSamples.length) {
    alerts.push(`${lowDepthSamples.length} sample(s) have aligned depth below ${site.settings.minDepth} reads (shaded gray in heatmap).`);
  }
  const highDropSamples = site.samples.filter((s) => s.qc.passedReads > 0 && (s.qc.lowIdentityReads + (s.qc.lowCoverageReads || 0)) / s.qc.passedReads > 0.10);
  if (highDropSamples.length) {
    const multiNote = (state.results?.sites?.length || 1) > 1
      ? ' (normal for multiplexed pools containing co-amplified reads from other loci; verify reference if single-locus)'
      : ' — verify reference amplicon sequence or adapter trimming';
    alerts.push(`>10% of QC-passed reads failed identity/coverage in ${highDropSamples.length} sample(s)${multiNote}.`);
  }
  const zeroEvalPe = site.samples.filter((s) => s.qc.primeSummary && s.qc.alignedReads > 0 && (s.qc.primeSummary.evaluableReads ?? s.qc.alignedReads) === 0);
  if (zeroEvalPe.length) {
    alerts.push(`0 evaluable Prime reads in ${zeroEvalPe.length} sample(s) (aligned reads do not span all intended edit loci).`);
  } else {
    const highUncovPe = site.samples.filter((s) => s.qc.primeSummary && (s.qc.primeSummary.uncoveredPct || 0) > 10);
    if (highUncovPe.length) {
      alerts.push(`>10% uncovered Prime reads in ${highUncovPe.length} sample(s) — reads end inside intended edit site(s).`);
    }
  }
  const poorJoinSamples = site.samples.filter((s) => s.qc.pairedReads > 0 && (s.qc.joinedPairs / s.qc.pairedReads) < 0.70);
  if (poorJoinSamples.length) {
    alerts.push(`<70% paired-end overlap merge rate in ${poorJoinSamples.length} sample(s) — check amplicon size vs read length.`);
  }

  if (!alerts.length) {
    els.guardrailBanner.classList.remove('show');
    els.guardrailBanner.innerHTML = '';
    return;
  }
  els.guardrailBanner.classList.add('show');
  els.guardrailBanner.innerHTML = `<strong>Reliability &amp; QC Guardrails</strong><ul>${alerts.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>`;
}

function renderFigure() {
  syncSiteSelect();
  syncControlSelect();
  const site = currentSite();
  const activeCtrl = currentControlSample(site);
  const svg = site ? buildSvgFigure(site, {
    labelFor,
    sortByMax: state.sortByMax,
    cropMode: els.cropSelect?.value || 'full',
    scaleMax: Number(els.scaleSelect?.value ?? 50),
    controlSample: activeCtrl || undefined
  }) : '';

  if (!svg) {
    const emptyTitle = state.results && site && !site.samples.length
      ? `No samples were routed to "${escapeHtml(site.siteName)}"`
      : 'Load FASTQ files to generate the figure';
    const emptyDesc = state.results && site && !site.samples.length
      ? 'Select another site in the dropdown above or change the multi-site routing mode and re-run.'
      : 'Confirm the reference sequence, add FASTQ files, then click Run analysis.';
    els.figureWrap.innerHTML = `
      <div class="empty">
        <strong>${emptyTitle}</strong>
        <p>${emptyDesc}</p>
      </div>
    `;
    els.figureSubtitle.textContent = state.results ? `${site?.siteName || 'Selected site'} — 0 routed samples.` : 'Add FASTQ files or load example data to generate a figure.';
    if (!state.results) {
      els.exportBadge.textContent = 'waiting';
      els.exportBadge.className = 'badge';
    }
    els.cellInspector.classList.remove('show');
    updateFigureToolbar(false);
    return;
  }

  els.figureWrap.innerHTML = `<div class="figure-stage"><div class="figure-canvas" id="figureCanvas">${svg}</div></div>`;
  applyFigureView();
  els.exportBadge.textContent = 'ready';
  els.exportBadge.className = 'badge good';
  els.figureSubtitle.textContent = `${site.siteName} - ${getSignalLabel(site.settings.signalMode)} - ${site.samples.length} samples - ${site.reference.length} bp reference - ${site.settings.targetSource}${activeCtrl ? ` - Bg subtracted: ${labelFor(activeCtrl)}` : ''}`;
  updateFigureToolbar(true);
  renderCellInspector();
}

function renderCellInspector() {
  const info = state.inspectedCell;
  const site = currentSite();
  if (!info || !site) {
    els.cellInspector.classList.remove('show');
    els.cellInspector.innerHTML = '';
    return;
  }
  const sample = site.samples.find((s) => s.sample === info.sample);
  const row = sample?.positionRows[info.pos - 1];
  if (!sample || !row) {
    els.cellInspector.classList.remove('show');
    return;
  }
  const refCnt = row.refReads != null ? row.refReads : Math.max(0, row.denominator - row.substitutionReads - row.deletionReads);
  const ci = wilsonCI95(row.displayReads, row.denominator);
  const obsBase = (b) => (row.refBase === b ? refCnt : (row[b] || 0));
  const activeCtrl = currentControlSample(site);
  const ctrlSample = activeCtrl ? site.samples.find((s) => s.sample === activeCtrl) : null;
  const ctrlRow = ctrlSample?.positionRows[info.pos - 1] || null;
  const deltaHtml = ctrlRow
    ? (() => {
      const delta = row.percent - ctrlRow.percent;
      return ` · Δ vs ${escapeHtml(labelFor(activeCtrl))}: <strong>${delta >= 0 ? '+' : ''}${formatPct(delta, 2)}%</strong>`;
    })()
    : '';
  const delPct = row.denominator ? (row.deletionReads / row.denominator) * 100 : 0;
  const insPct = row.denominator ? (row.insertionReads / row.denominator) * 100 : 0;
  els.cellInspector.classList.add('show');
  els.cellInspector.innerHTML = `
    <div>
      <strong>${escapeHtml(labelFor(sample.sample))}</strong> · Pos <strong>${row.position}</strong> (${escapeHtml(row.refBase)}) ·
      Signal (${escapeHtml(getSignalLabel(site.settings.signalMode))}): <strong>${formatPct(row.percent, 2)}%</strong> (${formatInt(row.displayReads)}/${formatInt(row.denominator)}, 95% CI: [${formatPct(ci.pctLow, 2)}–${formatPct(ci.pctHigh, 2)}%])${deltaHtml} ·
      Base calls: A:${formatInt(obsBase('A'))} C:${formatInt(obsBase('C'))} G:${formatInt(obsBase('G'))} T:${formatInt(obsBase('T'))}${row.N ? ` N:${formatInt(row.N)}` : ''} · Del: <strong>${formatPct(delPct, 2)}%</strong> (${formatInt(row.deletionReads)}) · Ins: <strong>${formatPct(insPct, 2)}%</strong> (${formatInt(row.insertionReads)})
    </div>
    <div class="btns">
      <button class="btn sm" id="inspectAlleleBtn" type="button">Inspect alleles</button>
      <button class="btn sm" id="inspectChartsBtn" type="button">View charts</button>
    </div>
  `;
  const jumpAllele = $('inspectAlleleBtn');
  if (jumpAllele) {
    jumpAllele.onclick = () => {
      state.selectedSample = sample.sample;
      state.activeTab = 'alleles';
      renderTab();
    };
  }
  const jumpCharts = $('inspectChartsBtn');
  if (jumpCharts) {
    jumpCharts.onclick = () => {
      state.selectedSample = sample.sample;
      state.activeTab = 'charts';
      renderTab();
    };
  }
}

function currentFigureSize() {
  const svg = els.figureWrap.querySelector('.figure-canvas svg');
  if (!svg) return { width: 0, height: 0 };
  return { width: Number(svg.getAttribute('width')) || 0, height: Number(svg.getAttribute('height')) || 0 };
}

function clampFigureScale(value) {
  return Math.max(0.15, Math.min(6, Number(value) || 1));
}

function applyFigureView(options = {}) {
  const canvas = els.figureWrap.querySelector('.figure-canvas');
  const size = currentFigureSize();
  if (!canvas || !size.width || !size.height) return;
  if (state.figureView.fit) {
    const available = Math.max(260, els.figureWrap.clientWidth - 28);
    state.figureView.scale = clampFigureScale(available / size.width);
  } else {
    state.figureView.scale = clampFigureScale(state.figureView.scale);
  }
  canvas.style.width = `${Math.max(1, Math.round(size.width * state.figureView.scale))}px`;
  canvas.style.minHeight = `${Math.max(1, Math.round(size.height * state.figureView.scale))}px`;
  if (options.resetScroll) {
    els.figureWrap.scrollLeft = 0;
    els.figureWrap.scrollTop = 0;
  }
  updateFigureToolbar(true);
}

function updateFigureToolbar(hasFigure = !!state.results) {
  const disabled = !hasFigure;
  [els.zoomOutBtn, els.zoomInBtn, els.zoomFitBtn, els.zoomResetBtn, els.visiblePngBtn, els.visiblePngSideBtn].forEach((button) => {
    if (button) button.disabled = disabled;
  });
  if (els.zoomLabel) els.zoomLabel.textContent = disabled ? '--' : `${Math.round(state.figureView.scale * 100)}%`;
}

function setFigureScale(nextScale, anchorEvent) {
  if (!state.results) return;
  const oldScale = state.figureView.scale || 1;
  const rect = els.figureWrap.getBoundingClientRect();
  const anchorX = anchorEvent ? anchorEvent.clientX - rect.left : els.figureWrap.clientWidth / 2;
  const anchorY = anchorEvent ? anchorEvent.clientY - rect.top : els.figureWrap.clientHeight / 2;
  const beforeX = els.figureWrap.scrollLeft + anchorX;
  const beforeY = els.figureWrap.scrollTop + anchorY;
  state.figureView.fit = false;
  state.figureView.scale = clampFigureScale(nextScale);
  applyFigureView();
  const ratio = state.figureView.scale / oldScale;
  els.figureWrap.scrollLeft = beforeX * ratio - anchorX;
  els.figureWrap.scrollTop = beforeY * ratio - anchorY;
}

// ---------------------------------------------------------------------------
// Tabs (Overview, QC, Processed table, Allele spectrum, Charts, Samples, Export)
// ---------------------------------------------------------------------------

function copyTsv(header, rows, buttonEl) {
  const safeCell = (v) => (typeof v === 'number' || typeof v === 'boolean' || v == null)
    ? String(v ?? '')
    : sanitizeSpreadsheetFormula(String(v).replace(/[\t\r\n]+/g, ' '));
  const tsv = [header.map(safeCell).join('\t'), ...rows.map((r) => r.map(safeCell).join('\t'))].join('\n');
  navigator.clipboard?.writeText(tsv).then(() => {
    const old = buttonEl?.textContent;
    if (buttonEl) {
      buttonEl.textContent = 'Copied!';
      setTimeout(() => { buttonEl.textContent = old; }, 1200);
    }
    addLog('Table copied as TSV (ready to paste into Excel / Prism).', 'ok');
  }).catch(() => addLog('Clipboard copy failed.', 'warn'));
}

function renderTab() {
  document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === state.activeTab));
  if (!state.results) {
    els.tabBody.innerHTML = `
      <div class="empty">
        <strong>No results yet</strong>
        <p>Load example data or add FASTQ files, then run the analysis.</p>
      </div>
    `;
    return;
  }
  if (state.activeTab === 'overview') renderOverviewTab();
  else if (state.activeTab === 'qc') renderQcTab();
  else if (state.activeTab === 'mutation') renderMutationTab();
  else if (state.activeTab === 'alleles') renderAlleleTab();
  else if (state.activeTab === 'charts') renderChartsTab();
  else if (state.activeTab === 'samples') renderSamplesTab();
  else renderExportTab();
}

function overviewSortValue(sample, key) {
  if (key === 'sample') return labelFor(sample.sample);
  if (key === 'passedReads') return sample.qc.passedReads;
  if (key === 'alignedReads') return sample.qc.alignedReads;
  if (key === 'uniqueReads') return sample.qc.uniqueReads;
  if (key === 'meanQuality') return sample.qc.meanQuality;
  if (key === 'meanIdentity') return sample.qc.meanIdentity;
  if (key === 'maxPercent') return sample.maxPercent;
  if (key === 'warnings') return sample.warnings.length;
  return labelFor(sample.sample);
}

function getOverviewSortedSamples(site) {
  const sort = state.overviewSort || { key: 'sample', direction: 'asc' };
  const direction = sort.direction === 'desc' ? -1 : 1;
  return site.samples.slice().sort((a, b) => {
    const av = overviewSortValue(a, sort.key);
    const bv = overviewSortValue(b, sort.key);
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * direction;
    return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * direction;
  });
}

function overviewTh(key, label) {
  const active = state.overviewSort && state.overviewSort.key === key;
  const icon = active ? (state.overviewSort.direction === 'asc' ? '▲' : '▼') : '';
  return `<th><button class="sort-head" data-overview-sort="${escapeHtml(key)}" type="button">${escapeHtml(label)}<span>${escapeHtml(icon)}</span></button></th>`;
}

function renderOverviewTab() {
  const run = state.results;
  const site = currentSite();
  const settings = site.settings;
  const activeCtrl = currentControlSample(site);
  const expectedSummary = buildExpectedEditSummary(site, labelFor);
  const beSamples = site.samples.filter((s) => s.qc.baseEditPurity);
  const peSamples = site.samples.filter((s) => s.qc.primeSummary);
  const peHasScaffold = peSamples.some((s) => s.qc.primeSummary?.hasScaffoldCheck);
  const peFirstWin = peSamples[0]?.qc?.primeSummary?.windowRange || null;
  const peWinTag = peFirstWin
    ? `Window ${peFirstWin.start}–${peFirstWin.end} bp (±${peFirstWin.pad} bp)`
    : 'Full amplicon';

  const peRowsHtml = peSamples.map((s) => {
    const pe = s.qc.primeSummary;
    const ratioTxt = pe.editToIndelRatio != null
      ? `${pe.editToIndelRatio >= 100 ? '>99' : pe.editToIndelRatio.toFixed(1)}x`
      : (pe.pureIntendedReads > 0 ? '∞' : '--');
    const partialTotalPct = (pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0);
    const partialTotalReads = (pe.partialIntendedReads || 0) + (pe.partialIntendedWithUnwantedReads || 0);
    const anyUnwIndelPct = pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct ?? 0;
    const anyUnwIndelReads = pe.anyUnwantedIndelReads ?? pe.unwantedIndelReads ?? 0;
    return `
      <tr>
        <td><strong>${escapeHtml(labelFor(s.sample))}</strong></td>
        <td><strong>${formatPct(pe.pureIntendedPct, 2)}%</strong> <span class="mono">(${formatPct(pe.pureIntendedCiLow, 1)}–${formatPct(pe.pureIntendedCiHigh, 1)}%, ${formatInt(pe.pureIntendedReads)})</span></td>
        <td>${formatPct(pe.intendedWithUnwantedPct, 2)}% <span class="mono">(${formatInt(pe.intendedWithUnwantedReads)})</span></td>
        <td>${formatPct(partialTotalPct, 2)}% <span class="mono">(${formatInt(partialTotalReads)})</span></td>
        <td>${formatPct(pe.unwantedIndelPct, 2)}% <span class="mono">(${formatInt(pe.unwantedIndelReads)})</span></td>
        <td><strong>${formatPct(anyUnwIndelPct, 2)}%</strong> <span class="mono">(${formatInt(anyUnwIndelReads)})</span></td>
        <td>${formatPct(pe.unwantedSubPct, 2)}% <span class="mono">(${formatInt(pe.unwantedSubReads)})</span></td>
        <td><strong>${formatPct(pe.pePurityPct, 1)}%</strong> <span class="mono">(${ratioTxt})</span></td>
        ${peHasScaffold ? `<td>${formatPct(pe.scaffoldIncorpPct || 0, 2)}% <span class="mono">(${formatInt(pe.scaffoldIncorpReads || 0)})</span></td>` : ''}
        <td>${formatPct(pe.uneditedPct, 2)}% <span class="mono">(${formatInt(pe.uneditedReads)})</span></td>
        <td><span class="mono">${formatInt(pe.uncoveredReads || 0)} / ${formatInt(pe.evaluableReads ?? pe.alignedReads)}</span></td>
      </tr>
    `;
  }).join('');

  const indelSamples = site.samples.filter((s) => s.qc.indelSummary);
  const overviewHasScoped = indelSamples.some((s) => s.qc.indelSummary?.hasScopedWindow);
  const indelScopeKey = (state.indelScope === 'full' || !overviewHasScoped) ? 'full' : 'scoped';
  const indelScopeLabel = indelScopeKey === 'full'
    ? 'Full amplicon'
    : (indelSamples[0]?.qc?.indelSummary?.scopeLabel || 'Scoped window');
  const indelRowsHtml = indelSamples.map((s) => {
    const ind = s.qc.indelSummary[indelScopeKey] || s.qc.indelSummary.full;
    const diRatio = ind.delToInsRatio != null
      ? `${ind.delToInsRatio >= 100 ? '>99' : ind.delToInsRatio.toFixed(2)}`
      : (ind.anyDeletionReads > 0 ? '∞' : '--');
    return `
      <tr>
        <td><strong>${escapeHtml(labelFor(s.sample))}</strong></td>
        <td>${formatPct(ind.pureDeletionPct, 2)}% <span class="mono">(${formatInt(ind.pureDeletionReads)})</span></td>
        <td>${formatPct(ind.pureInsertionPct, 2)}% <span class="mono">(${formatInt(ind.pureInsertionReads)})</span></td>
        <td>${formatPct(ind.complexDelInsPct, 2)}% <span class="mono">(${formatInt(ind.complexDelInsReads)})</span></td>
        <td><strong>${formatPct(ind.anyDeletionPct, 2)}%</strong> <span class="mono">(${formatInt(ind.anyDeletionReads)})</span></td>
        <td><strong>${formatPct(ind.anyInsertionPct, 2)}%</strong> <span class="mono">(${formatInt(ind.anyInsertionReads)})</span></td>
        <td><strong>${formatPct(ind.anyIndelPct, 2)}%</strong> <span class="mono">(${formatInt(ind.anyIndelReads)})</span></td>
        <td>${formatPct(ind.frameshiftOfIndelPct, 1)}% <span class="mono">(${formatInt(ind.frameshiftReads)})</span></td>
        <td><span class="mono">${diRatio}</span></td>
      </tr>
    `;
  }).join('');

  const expectedRowsHtml = expectedSummary ? expectedSummary.rows.map((row) => {
    const ci = wilsonCI95(row.expectedReads, row.denominator);
    return `
    <tr>
      <td>${escapeHtml(row.sample)}</td>
      <td>${formatInt(row.expectedReads)}</td>
      <td>${formatInt(row.denominator)}</td>
      <td>${formatPct(row.percent, 3)}% <span class="mono">(${formatPct(ci.pctLow, 2)}–${formatPct(ci.pctHigh, 2)}%)</span></td>
      <td>${escapeHtml(row.topPosition ? `${row.topPosition.position} ${row.topPosition.refBase}, ${formatPct(row.topPosition.expectedEditPercent, 3)}%` : 'none')}</td>
    </tr>
  `;
  }).join('') : '';

  const bePurityRowsHtml = beSamples.map((s) => {
    const be = s.qc.baseEditPurity;
    return `
      <tr>
        <td><strong>${escapeHtml(labelFor(s.sample))}</strong></td>
        <td><span class="mono">${escapeHtml(be.label)}</span></td>
        <td>${formatPct(be.expectedPurePct, 2)}% <span class="mono">(${formatInt(be.expectedPureReads)})</span></td>
        <td>${formatPct(be.expectedWithByproductPct, 2)}% <span class="mono">(${formatInt(be.expectedWithByproductReads)})</span></td>
        <td>${formatPct(be.byproductOnlyPct, 2)}% <span class="mono">(${formatInt(be.byproductOnlyReads)})</span></td>
        <td>${formatPct(be.uneditedScopePct, 2)}% <span class="mono">(${formatInt(be.uneditedScopeReads)})</span></td>
        <td><strong>${formatPct(be.productPurityPct, 2)}%</strong></td>
      </tr>
    `;
  }).join('');

  const siteRowsHtml = run.sites.length > 1 ? run.sites.map((item) => {
    const passed = item.samples.reduce((sum, s) => sum + s.qc.passedReads, 0);
    const aligned = item.samples.reduce((sum, s) => sum + s.qc.alignedReads, 0);
    const warnings = item.samples.reduce((sum, s) => sum + s.warnings.length, 0);
    return `
      <tr>
        <td><strong>${escapeHtml(item.siteName)}</strong></td>
        <td>${formatInt(item.reference.length)} bp</td>
        <td>${formatInt(item.samples.length)}</td>
        <td>${formatInt(passed)}</td>
        <td>${formatInt(aligned)}</td>
        <td>${formatPct(item.maxPercent, 2)}%</td>
        <td>${warnings ? `<span class="badge warn">${warnings} warning(s)</span>` : '<span class="badge good">OK</span>'}</td>
      </tr>
    `;
  }).join('') : '';

  const sortedSamples = getOverviewSortedSamples(site);
  const maxDepthVal = Math.max(1, ...site.samples.map((s) => s.qc.alignedReads));
  const sampleRowsHtml = sortedSamples.map((sample) => {
    const warnBadge = sample.warnings.length ? `<span class="badge warn">${escapeHtml(sample.warnings.join(', '))}</span>` : '<span class="badge good">OK</span>';
    return `
      <tr>
        <td><strong>${escapeHtml(labelFor(sample.sample))}</strong><br><span class="mono">${escapeHtml(sample.files.join(', '))}</span></td>
        <td>${formatInt(sample.qc.passedReads)}</td>
        <td>${formatInt(sample.qc.alignedReads)}<div class="bar"><i style="width:${Math.min(100, sample.qc.alignedReads / maxDepthVal * 100)}%"></i></div></td>
        <td>${formatInt(sample.qc.uniqueReads)}</td>
        <td>${formatPct(sample.qc.meanQuality, 1)}</td>
        <td>${formatPct(sample.qc.meanIdentity * 100, 1)}%</td>
        <td>${formatPct(sample.maxPercent, 2)}%</td>
        <td>${warnBadge}</td>
      </tr>
    `;
  }).join('');

  els.tabBody.innerHTML = `
    <div class="quality-grid">
      <div class="mini"><span>Displayed site</span><strong>${escapeHtml(site.siteName)}</strong></div>
      <div class="mini"><span>Reference length</span><strong>${formatInt(site.reference.length)} bp</strong></div>
      <div class="mini"><span>Signal</span><strong>${escapeHtml(getSignalLabel(settings.signalMode))}</strong></div>
      <div class="mini"><span>Target positions</span><strong>${escapeHtml(formatTargetSet(settings.targets) || 'none')}</strong></div>
      <div class="mini"><span>Target source</span><strong>${escapeHtml(settings.targetSource)}</strong></div>
      ${activeCtrl ? `<div class="mini"><span>Heatmap background</span><strong>-${escapeHtml(labelFor(activeCtrl))}</strong></div>` : ''}
    </div>

    ${peSamples.length ? `
    <div class="section-toolbar">
      <h3>Prime Editing Read-Level Classification <span class="badge info">${escapeHtml(peWinTag)}</span></h3>
      <button class="btn sm" id="copyPeBtn" type="button">Copy for Excel / Prism</button>
    </div>
    <div class="table-scroll" style="margin-bottom:12px">
      <table>
        <thead><tr><th>sample</th><th>pure intended PE (95% CI)</th><th>intended + unwanted</th><th>partial</th><th>unwanted indel only</th><th>any unwanted indel</th><th>unwanted sub</th><th>PE purity (Edit:Indel)</th>${peHasScaffold ? '<th>scaffold incorp</th>' : ''}<th>unedited WT</th><th>uncovered / eval</th></tr></thead>
        <tbody>${peRowsHtml}</tbody>
      </table>
    </div>` : ''}

    ${indelSamples.length ? `
    <div class="section-toolbar">
      <h3>Insertion &amp; Deletion Read-Level Breakdown <span class="badge info">${escapeHtml(indelScopeLabel)}</span></h3>
      <div class="btns">
        <select id="overviewIndelScope" class="toolbar-select" aria-label="Indel breakdown scope">
          <option value="scoped" ${indelScopeKey === 'scoped' ? 'selected' : ''} ${overviewHasScoped ? '' : 'disabled'}>${overviewHasScoped ? 'Target / PE window' : 'Target / PE window (none)'}</option>
          <option value="full" ${indelScopeKey === 'full' ? 'selected' : ''}>Full amplicon</option>
        </select>
        <button class="btn sm" id="copyIndelBreakdownBtn" type="button">Copy for Excel / Prism</button>
      </div>
    </div>
    <div class="table-scroll" style="margin-bottom:12px">
      <table>
        <thead><tr><th>sample</th><th>pure del</th><th>pure ins</th><th>del + ins</th><th>any del</th><th>any ins</th><th>total indel</th><th>frameshift (% indels)</th><th>del:ins</th></tr></thead>
        <tbody>${indelRowsHtml}</tbody>
      </table>
    </div>` : ''}

    ${siteRowsHtml ? `
    <div class="section-toolbar"><h3>Multi-Site Summary</h3></div>
    <div class="table-scroll" style="margin-bottom:12px">
      <table>
        <thead><tr><th>site</th><th>reference</th><th>samples</th><th>QC-passed</th><th>aligned</th><th>max per-base edit</th><th>status</th></tr></thead>
        <tbody>${siteRowsHtml}</tbody>
      </table>
    </div>` : ''}

    ${expectedSummary ? `
    <div class="section-toolbar">
      <h3>Expected Edit Summary (${escapeHtml(expectedSummary.label)})</h3>
      <button class="btn sm" id="copyExpectedBtn" type="button">Copy for Excel / Prism</button>
    </div>
    <div class="table-scroll" style="margin-bottom:12px">
      <table>
        <thead><tr><th>sample</th><th>expected reads</th><th>covered target reads</th><th>current-target rate (Wilson 95% CI)</th><th>top expected position</th></tr></thead>
        <tbody>${expectedRowsHtml}</tbody>
      </table>
    </div>` : ''}

    ${beSamples.length ? `
    <div class="section-toolbar">
      <h3>Base Editing Read-Level Product Purity</h3>
      <button class="btn sm" id="copyBePurityBtn" type="button">Copy for Excel / Prism</button>
    </div>
    <div class="table-scroll" style="margin-bottom:12px">
      <table>
        <thead><tr><th>sample</th><th>edit</th><th>pure expected</th><th>expected + byproduct</th><th>byproduct only</th><th>unedited</th><th>product purity</th></tr></thead>
        <tbody>${bePurityRowsHtml}</tbody>
      </table>
    </div>` : ''}

    <div class="section-toolbar">
      <h3>Sample Overview</h3>
      <button class="btn sm" id="copyOverviewBtn" type="button">Copy for Excel / Prism</button>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr>${overviewTh('sample', 'sample')}${overviewTh('passedReads', 'QC-passed')}${overviewTh('alignedReads', 'aligned')}${overviewTh('uniqueReads', 'unique alleles')}${overviewTh('meanQuality', 'mean Q')}${overviewTh('meanIdentity', 'mean identity')}${overviewTh('maxPercent', 'max edit %')}${overviewTh('warnings', 'status')}</tr></thead>
        <tbody>${sampleRowsHtml}</tbody>
      </table>
    </div>
  `;

  if ($('copyPeBtn')) {
    $('copyPeBtn').onclick = () => {
      const headers = ['sample', 'pure_intended_pct', 'ci95_low_pct', 'ci95_high_pct', 'pure_intended_reads', 'intended_with_unwanted_pct', 'partial_pct', 'unwanted_indel_only_pct', 'unwanted_indel_only_reads', 'any_unwanted_indel_pct', 'any_unwanted_indel_reads', 'unwanted_sub_pct', 'pe_purity_vs_indel_pct', 'edit_to_indel_ratio'];
      if (peHasScaffold) headers.push('scaffold_incorp_pct', 'scaffold_incorp_reads');
      headers.push('unedited_wt_pct', 'uncovered_reads', 'evaluable_reads');
      copyTsv(
        headers,
        peSamples.map((s) => {
          const pe = s.qc.primeSummary;
          const partialPct = (pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0);
          const row = [
            labelFor(s.sample),
            pe.pureIntendedPct.toFixed(3),
            (pe.pureIntendedCiLow ?? 0).toFixed(3),
            (pe.pureIntendedCiHigh ?? 0).toFixed(3),
            pe.pureIntendedReads,
            pe.intendedWithUnwantedPct.toFixed(3),
            partialPct.toFixed(3),
            (pe.unwantedIndelPct ?? 0).toFixed(3),
            pe.unwantedIndelReads ?? 0,
            (pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct ?? 0).toFixed(3),
            pe.anyUnwantedIndelReads ?? pe.unwantedIndelReads ?? 0,
            (pe.unwantedSubPct ?? 0).toFixed(3),
            (pe.pePurityPct ?? 0).toFixed(2),
            pe.editToIndelRatio != null ? pe.editToIndelRatio.toFixed(3) : ''
          ];
          if (peHasScaffold) row.push((pe.scaffoldIncorpPct ?? 0).toFixed(3), pe.scaffoldIncorpReads ?? 0);
          row.push(pe.uneditedPct.toFixed(3), pe.uncoveredReads || 0, pe.evaluableReads ?? pe.alignedReads);
          return row;
        }),
        $('copyPeBtn')
      );
    };
  }
  if ($('overviewIndelScope')) {
    $('overviewIndelScope').onchange = (e) => {
      state.indelScope = e.target.value === 'full' ? 'full' : 'scoped';
      renderOverviewTab();
    };
  }
  if ($('copyIndelBreakdownBtn') && indelSamples.length) {
    $('copyIndelBreakdownBtn').onclick = () => copyTsv(
      ['sample', 'scope', 'pure_del_pct', 'pure_del_reads', 'pure_ins_pct', 'pure_ins_reads', 'del_ins_pct', 'any_del_pct', 'any_ins_pct', 'total_indel_pct', 'frameshift_of_indel_pct', 'del_to_ins_ratio'],
      indelSamples.map((s) => {
        const ind = s.qc.indelSummary[indelScopeKey] || s.qc.indelSummary.full;
        return [
          labelFor(s.sample),
          indelScopeLabel,
          ind.pureDeletionPct.toFixed(3),
          ind.pureDeletionReads,
          ind.pureInsertionPct.toFixed(3),
          ind.pureInsertionReads,
          ind.complexDelInsPct.toFixed(3),
          ind.anyDeletionPct.toFixed(3),
          ind.anyInsertionPct.toFixed(3),
          ind.anyIndelPct.toFixed(3),
          ind.frameshiftOfIndelPct.toFixed(2),
          ind.delToInsRatio != null ? ind.delToInsRatio.toFixed(3) : ''
        ];
      }),
      $('copyIndelBreakdownBtn')
    );
  }
  if ($('copyExpectedBtn') && expectedSummary) {
    $('copyExpectedBtn').onclick = () => copyTsv(
      ['sample', 'expected_reads', 'covered_target_reads', 'target_rate_pct', 'ci95_low_pct', 'ci95_high_pct', 'top_position'],
      expectedSummary.rows.map((r) => {
        const ci = wilsonCI95(r.expectedReads, r.denominator);
        return [r.sample, r.expectedReads, r.denominator, r.percent.toFixed(4), ci.pctLow.toFixed(4), ci.pctHigh.toFixed(4), r.topPosition ? `${r.topPosition.position}${r.topPosition.refBase}:${r.topPosition.expectedEditPercent.toFixed(3)}%` : ''];
      }),
      $('copyExpectedBtn')
    );
  }
  if ($('copyBePurityBtn') && beSamples.length) {
    $('copyBePurityBtn').onclick = () => copyTsv(
      ['sample', 'edit', 'pure_expected_pct', 'pure_expected_reads', 'expected_with_byproduct_pct', 'byproduct_only_pct', 'unedited_pct', 'product_purity_pct'],
      beSamples.map((s) => {
        const be = s.qc.baseEditPurity;
        return [labelFor(s.sample), be.label, be.expectedPurePct.toFixed(3), be.expectedPureReads, be.expectedWithByproductPct.toFixed(3), be.byproductOnlyPct.toFixed(3), be.uneditedScopePct.toFixed(3), be.productPurityPct.toFixed(3)];
      }),
      $('copyBePurityBtn')
    );
  }
  if ($('copyOverviewBtn')) {
    $('copyOverviewBtn').onclick = () => copyTsv(
      ['sample', 'qc_passed', 'aligned', 'unique_alleles', 'mean_q', 'mean_identity_pct', 'max_edit_pct', 'warnings'],
      sortedSamples.map((s) => [labelFor(s.sample), s.qc.passedReads, s.qc.alignedReads, s.qc.uniqueReads, s.qc.meanQuality.toFixed(2), (s.qc.meanIdentity * 100).toFixed(2), s.maxPercent.toFixed(3), s.warnings.join('; ') || 'OK']),
      $('copyOverviewBtn')
    );
  }
}

function renderQcTab() {
  const site = currentSite();
  const rows = site.samples.map((sample) => `
    <tr>
      <td><strong>${escapeHtml(labelFor(sample.sample))}</strong></td>
      <td>${formatInt(sample.qc.estimatedRecords)}</td>
      <td>${formatInt(sample.qc.parsedRecords)}</td>
      <td>${formatInt(sample.qc.passedReads)}</td>
      <td>${formatInt(sample.qc.alignedReads)}</td>
      <td>${formatInt(sample.qc.lowIdentityReads)}</td>
      <td>${formatInt(sample.qc.lowCoverageReads || 0)}</td>
      <td>${formatInt(sample.qc.droppedQuality)}</td>
      <td>${formatInt(sample.qc.droppedShort)}</td>
      <td>${formatInt(sample.qc.droppedN)}</td>
      <td>${formatInt(sample.qc.maskedBases || 0)}</td>
      <td>${formatInt(sample.qc.trimmedBases || 0)}</td>
      <td>${formatInt(sample.qc.malformedRecords)}</td>
      <td>${formatInt(sample.qc.pairedReads || 0)}</td>
      <td>${formatInt(sample.qc.joinedPairs || 0)}</td>
      <td>${formatInt(sample.qc.unjoinedPairs || 0)}</td>
      <td>${formatInt(sample.qc.unpairedReads || 0)}</td>
      <td>${formatInt(sample.qc.noIndelReads)}</td>
      <td>${formatInt(sample.qc.frameshiftIndelReads || 0)}</td>
      <td>${sample.qc.readLimitReached ? '<span class="badge warn">limited</span>' : '<span class="badge good">full</span>'}</td>
    </tr>
  `).join('');
  els.tabBody.innerHTML = `
    <div class="section-toolbar">
      <h3>QC &amp; Read Accounting</h3>
      <button class="btn sm" id="copyQcBtn" type="button">Copy for Excel / Prism</button>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr><th>sample</th><th>estimated</th><th>parsed</th><th>QC-passed</th><th>aligned</th><th>low id</th><th>low cov</th><th>low Q</th><th>short</th><th>N drop</th><th>N mask</th><th>trimmed</th><th>malformed</th><th>paired</th><th>joined</th><th>unjoined</th><th>unpaired</th><th>no-indel</th><th>frameshift</th><th>limit</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
  if ($('copyQcBtn')) {
    $('copyQcBtn').onclick = () => copyTsv(
      ['sample', 'estimated', 'parsed', 'passed', 'aligned', 'low_id', 'low_cov', 'low_q', 'short', 'n_drop', 'n_mask', 'trimmed_bases', 'malformed', 'paired', 'joined', 'unjoined', 'unpaired', 'no_indel', 'frameshift'],
      site.samples.map((s) => [labelFor(s.sample), s.qc.estimatedRecords, s.qc.parsedRecords, s.qc.passedReads, s.qc.alignedReads, s.qc.lowIdentityReads, s.qc.lowCoverageReads || 0, s.qc.droppedQuality, s.qc.droppedShort, s.qc.droppedN, s.qc.maskedBases || 0, s.qc.trimmedBases || 0, s.qc.malformedRecords, s.qc.pairedReads || 0, s.qc.joinedPairs || 0, s.qc.unjoinedPairs || 0, s.qc.unpairedReads || 0, s.qc.noIndelReads, s.qc.frameshiftIndelReads || 0]),
      $('copyQcBtn')
    );
  }
}

function renderMutationTab() {
  const site = currentSite();
  if (state.mutationFilterSample && !site.samples.some((s) => s.sample === state.mutationFilterSample)) {
    state.mutationFilterSample = '';
  }
  const sampleOptions = ['<option value="">All samples</option>', ...site.samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${state.mutationFilterSample === s.sample ? 'selected' : ''}>${escapeHtml(labelFor(s.sample))}</option>`)].join('');
  const targets = site.settings.targets || new Set();
  const filtered = site.mutationRows.filter((row) => {
    if (state.mutationFilterSample && row.sample !== state.mutationFilterSample) return false;
    if (state.mutationTargetOnly && targets.size && !targets.has(row.position)) return false;
    return true;
  });

  const isPrimeSite = Boolean(site.settings.primeModel);
  const rows = filtered.slice(0, 1200).map((row) => `
    <tr>
      <td>${escapeHtml(labelFor(row.sample))}</td>
      <td>${row.position}</td>
      <td>${escapeHtml(row.refBase)}</td>
      <td>${formatInt(row.substitutionReads)}</td>
      <td>${formatInt(row.deletionReads)}</td>
      <td>${formatInt(row.insertionReads)}</td>
      ${isPrimeSite ? `<td>${formatInt(row.intendedEditReads || 0)}</td><td>${formatInt(row.unwantedEditReads || 0)}</td><td>${row.ignoredRegion ? 'yes' : ''}</td>` : ''}
      <td>${formatInt(row.displayReads)}</td>
      <td>${formatInt(row.denominator)}</td>
      <td>${formatPct(row.percent, 3)}%</td>
      <td>${formatPct(row.expectedEditPercent || 0, 3)}%</td>
    </tr>
  `).join('');

  els.tabBody.innerHTML = `
    <div class="section-toolbar">
      <div class="btns">
        <select id="mutSampleFilter" class="toolbar-select">${sampleOptions}</select>
        <label class="check-field" style="margin:0"><input id="mutTargetOnly" type="checkbox" ${state.mutationTargetOnly ? 'checked' : ''}> Target positions only</label>
      </div>
      <span class="hint" style="margin:0">Showing ${Math.min(filtered.length, 1200)} of ${formatInt(filtered.length)} rows</span>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr><th>sample</th><th>pos</th><th>ref</th><th>sub</th><th>del</th><th>ins</th>${isPrimeSite ? '<th>intended</th><th>unwanted</th><th>ignored</th>' : ''}<th>signal</th><th>denom</th><th>%</th><th>expected %</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
  $('mutSampleFilter').onchange = (e) => { state.mutationFilterSample = e.target.value; renderMutationTab(); };
  $('mutTargetOnly').onchange = (e) => { state.mutationTargetOnly = e.target.checked; renderMutationTab(); };
}

function renderAlleleTab() {
  const site = currentSite();
  const samples = site.samples;
  if (!state.selectedSample || !samples.some((s) => s.sample === state.selectedSample)) {
    state.selectedSample = samples[0] ? samples[0].sample : '';
  }
  const current = samples.find((s) => s.sample === state.selectedSample);
  const options = samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${s.sample === state.selectedSample ? 'selected' : ''}>${escapeHtml(labelFor(s.sample))}</option>`).join('');
  const previewSvg = current ? buildAlleleReportSvg(site, current, { labelFor, topN: state.alleleTopN, padding: state.allelePadding }) : '';

  const rows = current ? current.alleles.slice(0, 120).map((row) => `
    <tr>
      <td class="mono">${escapeHtml(clip(row.sequence, 90))}</td>
      <td>${formatInt(row.nReads)}<div class="bar"><i style="width:${Math.min(100, row.ratio * 100)}%"></i></div></td>
      <td>${formatPct(row.ratio * 100, 2)}%</td>
      <td>${escapeHtml(row.orientation)}</td>
      <td>${formatPct(row.identity * 100, 1)}%</td>
      <td class="mono">${escapeHtml(row.editSignature)}</td>
    </tr>
  `).join('') : '';

  els.tabBody.innerHTML = `
    <div class="section-toolbar">
      <div class="btns">
        <select id="alleleSampleSelect" class="toolbar-select">${options}</select>
        <select id="alleleTopNSelect" class="toolbar-select">
          <option value="12" ${state.alleleTopN === 12 ? 'selected' : ''}>Top 12 alleles</option>
          <option value="20" ${state.alleleTopN === 20 ? 'selected' : ''}>Top 20 alleles</option>
          <option value="30" ${state.alleleTopN === 30 ? 'selected' : ''}>Top 30 alleles</option>
        </select>
        <select id="allelePadSelect" class="toolbar-select">
          <option value="8" ${state.allelePadding === 8 ? 'selected' : ''}>Pad ±8 bp</option>
          <option value="15" ${state.allelePadding === 15 ? 'selected' : ''}>Pad ±15 bp</option>
        </select>
      </div>
      <div class="btns">
        <button class="btn sm green" id="alleleReportSampleBtn" type="button">Report SVG</button>
        <button class="btn sm green" id="alleleReportPngBtn" type="button">Report PNG</button>
        <button class="btn sm" id="alleleCsvSampleBtn" type="button">Sample CSV</button>
      </div>
    </div>
    ${previewSvg ? `<div class="svg-preview-box">${previewSvg}</div>` : ''}
    <div class="table-scroll">
      <table>
        <thead><tr><th>read sequence</th><th>n reads</th><th>ratio</th><th>orientation</th><th>identity</th><th>edit signature</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  $('alleleSampleSelect').onchange = (e) => { state.selectedSample = e.target.value; renderAlleleTab(); };
  $('alleleTopNSelect').onchange = (e) => { state.alleleTopN = Number(e.target.value) || 12; renderAlleleTab(); };
  $('allelePadSelect').onchange = (e) => { state.allelePadding = Number(e.target.value) || 8; renderAlleleTab(); };
  $('alleleReportSampleBtn').onclick = () => {
    if (previewSvg && current) download(`allele_report_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.svg`, previewSvg, 'image/svg+xml;charset=utf-8');
  };
  $('alleleReportPngBtn').onclick = () => {
    if (previewSvg && current) exportSvgStringAsPng(previewSvg, `allele_report_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.png`);
  };
  $('alleleCsvSampleBtn').onclick = () => {
    if (!current) return;
    const singleRun = { alleleRows: current.alleles.map((a) => ({ ...a, site: site.siteName })) };
    download(`allele_spectrum_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.csv`, buildAlleleCsv(singleRun, labelFor), 'text/csv;charset=utf-8');
  };
}

function renderChartsTab() {
  const site = currentSite();
  const samples = site.samples;
  if (!state.selectedSample || !samples.some((s) => s.sample === state.selectedSample)) {
    state.selectedSample = samples[0] ? samples[0].sample : '';
  }
  const current = samples.find((s) => s.sample === state.selectedSample);
  const chartsHasScoped = Boolean(current?.qc?.indelSummary?.hasScopedWindow);
  const scopeKey = (state.indelScope === 'full' || !chartsHasScoped) ? 'full' : 'scoped';
  const options = samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${s.sample === state.selectedSample ? 'selected' : ''}>${escapeHtml(labelFor(s.sample))}</option>`).join('');
  const peSummarySvg = buildPrimeOutcomeSummarySvg(site, { labelFor });
  const delInsSvg = current ? buildDelInsProfileSvg(site, current, { labelFor, fullRange: scopeKey === 'full' }) : '';
  const baseCompSvg = current ? buildBaseCompositionSvg(site, current, { labelFor }) : '';
  const indelSvg = current ? buildIndelDistributionSvg(site, current, { labelFor, scope: scopeKey }) : '';

  const indBucket = current?.qc?.indelSummary ? (current.qc.indelSummary[scopeKey] || current.qc.indelSummary.full) : null;
  const indScopeName = scopeKey === 'full' ? 'Full amplicon' : (current?.qc?.indelSummary?.scopeLabel || 'Scoped window');
  const renderEventRows = (events, emptyMsg) => (events && events.length
    ? events.map((ev) => `<tr><td class="mono"><strong>${escapeHtml(ev.label)}</strong>${ev.isIntended ? ' <span class="badge good">Intended</span>' : ''}</td><td>${ev.type === 'deletion' ? `-${ev.length}` : `+${ev.length}`} bp</td><td>${formatInt(ev.reads)}</td><td><strong>${formatPct(ev.pct, 2)}%</strong></td></tr>`).join('')
    : `<tr><td colspan="4" class="hint">${emptyMsg}</td></tr>`);

  els.tabBody.innerHTML = `
    ${peSummarySvg ? `
    <div class="section-toolbar">
      <h3>Prime Editing Efficiency Summary</h3>
      <div class="btns">
        <button class="btn sm green" id="peSummarySvgBtn" type="button">PE Summary SVG</button>
        <button class="btn sm green" id="peSummaryPngBtn" type="button">PE Summary PNG</button>
      </div>
    </div>
    <div class="svg-preview-box">${peSummarySvg}</div>` : ''}
    <div class="section-toolbar">
      <div class="btns">
        <select id="chartsSampleSelect" class="toolbar-select">${options}</select>
        <select id="chartsIndelScope" class="toolbar-select" aria-label="Indel chart scope">
          <option value="scoped" ${scopeKey === 'scoped' ? 'selected' : ''} ${chartsHasScoped ? '' : 'disabled'}>${chartsHasScoped ? 'Indels: Target / PE window' : 'Indels: Target / PE window (none)'}</option>
          <option value="full" ${scopeKey === 'full' ? 'selected' : ''}>Indels: Full amplicon</option>
        </select>
      </div>
      <div class="btns">
        <button class="btn sm green" id="delInsSvgBtn" type="button">Del/Ins SVG</button>
        <button class="btn sm green" id="delInsPngBtn" type="button">Del/Ins PNG</button>
        <button class="btn sm green" id="baseCompSvgBtn" type="button">Base Comp SVG</button>
        <button class="btn sm green" id="baseCompPngBtn" type="button">Base Comp PNG</button>
        <button class="btn sm green" id="indelSvgBtn" type="button">Indel Dist SVG</button>
        <button class="btn sm green" id="indelPngBtn" type="button">Indel Dist PNG</button>
      </div>
    </div>
    <div class="svg-preview-box">${delInsSvg || '<p class="hint">No deletion/insertion profile data available.</p>'}</div>
    <div class="svg-preview-box">${baseCompSvg || '<p class="hint">No position data available.</p>'}</div>
    <div class="svg-preview-box">${indelSvg || '<p class="hint">No indel distribution data available.</p>'}</div>
    ${indBucket ? `
    <div class="section-toolbar" style="margin-top:12px">
      <h3>Top Deletion &amp; Insertion Events — ${escapeHtml(labelFor(current.sample))} <span class="badge info">${escapeHtml(indScopeName)}</span></h3>
      <button class="btn sm" id="copyIndelEventsBtn" type="button">Copy for Excel / Prism</button>
    </div>
    <div class="inline-grid">
      <div class="table-scroll">
        <table>
          <thead><tr><th>top deletions</th><th>size</th><th>reads</th><th>% aligned</th></tr></thead>
          <tbody>${renderEventRows(indBucket.topDeletions, 'No deletions in scope.')}</tbody>
        </table>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr><th>top insertions</th><th>size</th><th>reads</th><th>% aligned</th></tr></thead>
          <tbody>${renderEventRows(indBucket.topInsertions, 'No insertions in scope.')}</tbody>
        </table>
      </div>
    </div>` : ''}
  `;

  if ($('peSummarySvgBtn')) {
    $('peSummarySvgBtn').onclick = () => peSummarySvg && download(`prime_editing_summary_${safeFileName(site.siteName)}.svg`, peSummarySvg, 'image/svg+xml;charset=utf-8');
  }
  if ($('peSummaryPngBtn')) {
    $('peSummaryPngBtn').onclick = () => peSummarySvg && exportSvgStringAsPng(peSummarySvg, `prime_editing_summary_${safeFileName(site.siteName)}.png`);
  }
  $('chartsSampleSelect').onchange = (e) => { state.selectedSample = e.target.value; renderChartsTab(); };
  $('chartsIndelScope').onchange = (e) => { state.indelScope = e.target.value === 'full' ? 'full' : 'scoped'; renderChartsTab(); };
  $('delInsSvgBtn').onclick = () => current && delInsSvg && download(`del_ins_profile_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.svg`, delInsSvg, 'image/svg+xml;charset=utf-8');
  $('delInsPngBtn').onclick = () => current && delInsSvg && exportSvgStringAsPng(delInsSvg, `del_ins_profile_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.png`);
  $('baseCompSvgBtn').onclick = () => current && baseCompSvg && download(`base_composition_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.svg`, baseCompSvg, 'image/svg+xml;charset=utf-8');
  $('baseCompPngBtn').onclick = () => current && baseCompSvg && exportSvgStringAsPng(baseCompSvg, `base_composition_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.png`);
  $('indelSvgBtn').onclick = () => current && indelSvg && download(`indel_distribution_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.svg`, indelSvg, 'image/svg+xml;charset=utf-8');
  $('indelPngBtn').onclick = () => current && indelSvg && exportSvgStringAsPng(indelSvg, `indel_distribution_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.png`);
  if ($('copyIndelEventsBtn') && indBucket) {
    $('copyIndelEventsBtn').onclick = () => {
      const combined = [...(indBucket.topDeletions || []), ...(indBucket.topInsertions || [])].sort((a, b) => b.reads - a.reads);
      copyTsv(
        ['sample', 'scope', 'type', 'event', 'position', 'end_position', 'length_bp', 'sequence', 'is_intended', 'reads', 'pct_of_aligned'],
        combined.map((ev) => [labelFor(current.sample), indScopeName, ev.type, ev.label, ev.position, ev.endPosition, ev.length, ev.sequence, ev.isIntended ? 'yes' : 'no', ev.reads, ev.pct.toFixed(4)]),
        $('copyIndelEventsBtn')
      );
    };
  }
}

function renderSamplesTab() {
  const site = currentSite();
  const rows = site.samples.map((sample) => `
    <div class="sample-editor">
      <div>
        <strong>${escapeHtml(sample.sample)}</strong>
        <small>${formatInt(sample.qc.alignedReads)} aligned reads · max ${formatPct(sample.maxPercent, 1)}%</small>
      </div>
      <input data-label-sample="${escapeHtml(sample.sample)}" value="${escapeHtml(labelFor(sample.sample))}" aria-label="Label for ${escapeHtml(sample.sample)}">
    </div>
  `).join('');
  els.tabBody.innerHTML = `
    <div class="batch-rename-box">
      <div class="section-toolbar" style="margin:0">
        <h3>Batch Rename from Excel / Text (1 label per line, in sample order)</h3>
        <button class="btn sm primary" id="applyBatchLabelsBtn" type="button">Apply labels</button>
      </div>
      <textarea id="batchLabelInput" placeholder="Paste column of sample labels (one per line matching ${site.samples.length} sample(s))..."></textarea>
    </div>
    <div class="sample-list">${rows}</div>
  `;
  $('applyBatchLabelsBtn').onclick = () => {
    const lines = String($('batchLabelInput').value || '').split(/\r?\n/).map((l) => l.trim());
    let applied = 0;
    site.samples.forEach((sample, idx) => {
      if (idx < lines.length && lines[idx]) {
        state.labels.set(sample.sample, lines[idx]);
        applied += 1;
      }
    });
    if (applied) {
      syncRunDerivedRows();
      renderSummary();
      renderFigure();
      renderSamplesTab();
      addLog(`Applied ${applied} batch sample label(s).`, 'ok');
    }
  };
}

function renderExportTab() {
  const hasPe = Boolean(currentSite()?.samples?.some((s) => s.qc.primeSummary));
  els.tabBody.innerHTML = `
    <div class="export-section">
      <h3>Complete Bundle</h3>
      <div class="export-grid">
        <button class="btn primary" data-export="zip" type="button">Download All (.zip)</button>
        <button class="btn" data-export="sample-summary" type="button">Sample summary CSV</button>
        <button class="btn" data-export="setting-template" type="button">Setting CSV template</button>
      </div>
    </div>
    <div class="export-section">
      <h3>Figure Exports</h3>
      <div class="export-grid">
        <button class="btn green" data-export="svg" type="button">Full heatmap SVG</button>
        <button class="btn green" data-export="png" type="button">Full heatmap PNG</button>
        <button class="btn green" data-export="visible-png" type="button">Visible viewport PNG</button>
        ${hasPe ? '<button class="btn green" data-export="prime-svg" type="button">Prime efficiency SVG</button>' : ''}
      </div>
    </div>
    <div class="export-section">
      <h3>Processed Data &amp; Reports</h3>
      <div class="export-grid">
        <button class="btn" data-export="mutation" type="button">Position-level CSV</button>
        <button class="btn" data-export="target" type="button">Target-window CSV</button>
        <button class="btn" data-export="conversion" type="button">Substitution matrix</button>
        <button class="btn" data-export="allele" type="button">Allele-spectrum CSV</button>
        <button class="btn" data-export="indel-events" type="button">Indel events CSV</button>
        <button class="btn" data-export="legacy-summary" type="button">summary.mutations.csv</button>
        <button class="btn" data-export="legacy-per-pos" type="button">summary.nonX_per_pos.mutations.csv</button>
        <button class="btn" data-export="qc" type="button">QC CSV</button>
        <button class="btn" data-export="summary-json" type="button">Summary JSON</button>
        <button class="btn" data-export="report" type="button">Methods + QC (.md)</button>
        <button class="btn" data-export="html-report" type="button">HTML report</button>
      </div>
    </div>
    <p class="hint">ZIP archive packages all processed tables, indel events, per-site heatmaps, Prime efficiency SVGs (when active), JSON summary, and Markdown/HTML reports in one download.</p>
  `;
}

// ---------------------------------------------------------------------------
// Downloads & ZIP Packaging
// ---------------------------------------------------------------------------

function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportSvgStringAsPng(svg, filename, fallbackWidth = 1200, fallbackHeight = 800) {
  const match = svg.match(/<svg[^>]*width="(\d+)"[^>]*height="(\d+)"/);
  const width = match ? Number(match[1]) : fallbackWidth;
  const height = match ? Number(match[2]) : fallbackHeight;
  const target = computePngCanvasSize(width, height, 2);
  const image = new Image();
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      addLog('PNG export failed (canvas unavailable). Export SVG instead.', 'warn');
      return;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((png) => {
      if (png) download(filename, png, 'image/png');
      else addLog('PNG export failed (canvas size exceeded browser limits). Export SVG instead.', 'warn');
      URL.revokeObjectURL(url);
    }, 'image/png');
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    addLog('PNG conversion failed. Export SVG if needed.', 'bad');
  };
  image.src = url;
}

function requireResults() {
  if (state.results) return true;
  addLog('No results are available for export. Run the analysis first.', 'warn');
  return false;
}

function exportVisiblePng() {
  if (!requireResults()) return;
  const svgElement = els.figureWrap.querySelector('.figure-canvas svg');
  const site = currentSite();
  const svg = site ? buildSvgFigure(site, {
    labelFor,
    sortByMax: state.sortByMax,
    cropMode: els.cropSelect?.value || 'full',
    scaleMax: Number(els.scaleSelect?.value ?? 50),
    controlSample: currentControlSample(site) || undefined
  }) : '';
  if (!svgElement || !svg) return;
  const naturalWidth = Number(svgElement.getAttribute('width')) || 1200;
  const naturalHeight = Number(svgElement.getAttribute('height')) || 800;
  const wrapRect = els.figureWrap.getBoundingClientRect();
  const svgRect = svgElement.getBoundingClientRect();
  const left = Math.max(wrapRect.left, svgRect.left);
  const top = Math.max(wrapRect.top, svgRect.top);
  const right = Math.min(wrapRect.right, svgRect.right);
  const bottom = Math.min(wrapRect.bottom, svgRect.bottom);
  const visibleW = Math.max(0, right - left);
  const visibleH = Math.max(0, bottom - top);
  if (!visibleW || !visibleH || !svgRect.width || !svgRect.height) {
    addLog('No visible heatmap area is available to save.', 'warn');
    return;
  }
  const sx = Math.max(0, Math.min(naturalWidth - 1, (left - svgRect.left) / svgRect.width * naturalWidth));
  const sy = Math.max(0, Math.min(naturalHeight - 1, (top - svgRect.top) / svgRect.height * naturalHeight));
  const sw = Math.max(1, Math.min(naturalWidth - sx, visibleW / svgRect.width * naturalWidth));
  const sh = Math.max(1, Math.min(naturalHeight - sy, visibleH / svgRect.height * naturalHeight));
  const target = computePngCanvasSize(sw, sh, 2);
  const image = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      addLog('Visible PNG export failed (canvas unavailable). Export SVG instead.', 'warn');
      return;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((png) => {
      if (png) download('amplicon_mutation_heatmap_visible.png', png, 'image/png');
      else addLog('Visible PNG export failed. Export SVG instead.', 'warn');
      URL.revokeObjectURL(url);
    }, 'image/png');
    setStep('export', ['setup', 'files', 'process', 'results']);
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    addLog('Visible PNG conversion failed. Export SVG if needed.', 'bad');
  };
  image.src = url;
}

function buildAllResultsZipEntries(run) {
  const active = currentSite();
  const figOpts = {
    labelFor,
    sortByMax: state.sortByMax,
    cropMode: 'full',
    scaleMax: Number(els.scaleSelect?.value ?? 50)
  };
  const sites = getRunSites(run);
  const usedSvgNames = new Set();
  const svgEntries = [];
  const primeSvgNames = [];
  const allocSvgName = (baseName) => {
    let fileName = baseName;
    if (usedSvgNames.has(fileName.toLowerCase())) {
      let c = 2;
      const stem = fileName.slice(0, -4);
      while (usedSvgNames.has(`${stem}_${c}.svg`.toLowerCase())) c += 1;
      fileName = `${stem}_${c}.svg`;
    }
    usedSvgNames.add(fileName.toLowerCase());
    return fileName;
  };
  sites.forEach((site) => {
    const svg = buildSvgFigure(site, { ...figOpts, controlSample: currentControlSample(site) || undefined });
    if (svg) {
      const fileName = allocSvgName(sites.length > 1 ? `amplicon_mutation_heatmap_${safeFileName(site.siteName)}.svg` : 'amplicon_mutation_heatmap.svg');
      svgEntries.push({ name: fileName, data: svg });
    }
    const peSvg = buildPrimeOutcomeSummarySvg(site, { labelFor });
    if (peSvg) {
      const peFileName = allocSvgName(sites.length > 1 ? `prime_editing_summary_${safeFileName(site.siteName)}.svg` : 'prime_editing_summary.svg');
      primeSvgNames.push(peFileName);
      svgEntries.push({ name: peFileName, data: peSvg });
    }
  });
  const figureSvgs = svgEntries.filter((e) => !primeSvgNames.includes(e.name)).map((e) => e.name);
  const summaryOutputs = {
    figureSvg: figureSvgs[0] || 'amplicon_mutation_heatmap.svg',
    figureSvgs,
    indelEventsTable: 'indel_events_table.csv',
    figurePng: null
  };
  if (primeSvgNames.length) summaryOutputs.primeSummarySvgs = primeSvgNames;
  const entries = [
    { name: 'sample_summary.csv', data: buildSampleSummaryCsv(run, labelFor) },
    { name: 'processed_mutation_table.csv', data: buildMutationCsv(run, labelFor) },
    { name: 'target_window_table.csv', data: buildTargetCsv(run, labelFor) },
    { name: 'substitution_matrix.csv', data: buildConversionCsv(run, labelFor) },
    { name: 'allele_spectrum_table.csv', data: buildAlleleCsv(run, labelFor) },
    { name: 'indel_events_table.csv', data: buildIndelEventsCsv(run, labelFor, state.indelScope) },
    { name: 'summary.mutations.csv', data: buildLegacyMutationSummaryCsv(run) },
    { name: 'summary.nonX_per_pos.mutations.csv', data: buildLegacyPerPositionMutationCsv(run) },
    { name: 'qc_read_counts.csv', data: buildQcCsv(run, labelFor) },
    { name: 'amplicon_run_summary.json', data: buildSummaryJson(run, active, labelFor, { outputs: summaryOutputs, indelScope: state.indelScope }) },
    { name: 'amplicon_run_report.md', data: buildReport(run, active, labelFor, { indelScope: state.indelScope }) },
    { name: 'amplicon_run_report.html', data: buildHtmlReport(run, active, { ...figOpts, controlSample: currentControlSample(active) || undefined, indelScope: state.indelScope }) },
    ...svgEntries
  ];
  return entries;
}

function exportByKind(kind) {
  if (kind === 'setting-template') {
    download('amplicon_analyzer_setting_template.csv', buildSettingTemplateCsv(), 'text/csv;charset=utf-8');
    addLog('Setting CSV template downloaded.', 'ok');
    return;
  }
  if (!requireResults()) return;
  const run = state.results;
  const active = currentSite();
  const figOpts = {
    labelFor,
    sortByMax: state.sortByMax,
    cropMode: els.cropSelect?.value || 'full',
    scaleMax: Number(els.scaleSelect?.value ?? 50),
    controlSample: currentControlSample(active) || undefined
  };
  const fullFigOpts = { ...figOpts, cropMode: 'full' };

  if (kind === 'zip') {
    const zipBytes = buildZipBytes(buildAllResultsZipEntries(run));
    const zipName = `${safeFileName(run.runName || 'amplicon_results')}_bundle.zip`;
    download(zipName, new Blob([zipBytes], { type: 'application/zip' }), 'application/zip');
    addLog(`Downloaded complete bundle: ${zipName} (${formatBytes(zipBytes.length)}).`, 'ok');
  } else if (kind === 'svg') {
    const svg = buildSvgFigure(active, fullFigOpts);
    if (svg) download('amplicon_mutation_heatmap.svg', svg, 'image/svg+xml;charset=utf-8');
  } else if (kind === 'png') {
    const svg = buildSvgFigure(active, fullFigOpts);
    if (svg) exportSvgStringAsPng(svg, 'amplicon_mutation_heatmap.png');
  } else if (kind === 'visible-png') {
    exportVisiblePng();
  } else if (kind === 'prime-svg') {
    const svg = buildPrimeOutcomeSummarySvg(active, { labelFor });
    if (svg) download(`prime_editing_summary_${safeFileName(active.siteName)}.svg`, svg, 'image/svg+xml;charset=utf-8');
  } else if (kind === 'sample-summary') {
    download('sample_summary.csv', buildSampleSummaryCsv(run, labelFor), 'text/csv;charset=utf-8');
  } else if (kind === 'mutation') {
    download('processed_mutation_table.csv', buildMutationCsv(run, labelFor), 'text/csv;charset=utf-8');
  } else if (kind === 'target') {
    download('target_window_table.csv', buildTargetCsv(run, labelFor), 'text/csv;charset=utf-8');
  } else if (kind === 'conversion') {
    download('substitution_matrix.csv', buildConversionCsv(run, labelFor), 'text/csv;charset=utf-8');
  } else if (kind === 'allele') {
    download('allele_spectrum_table.csv', buildAlleleCsv(run, labelFor), 'text/csv;charset=utf-8');
  } else if (kind === 'indel-events') {
    download('indel_events_table.csv', buildIndelEventsCsv(run, labelFor, state.indelScope), 'text/csv;charset=utf-8');
  } else if (kind === 'legacy-summary') {
    download('summary.mutations.csv', buildLegacyMutationSummaryCsv(run), 'text/csv;charset=utf-8');
  } else if (kind === 'legacy-per-pos') {
    download('summary.nonX_per_pos.mutations.csv', buildLegacyPerPositionMutationCsv(run), 'text/csv;charset=utf-8');
  } else if (kind === 'qc') {
    download('qc_read_counts.csv', buildQcCsv(run, labelFor), 'text/csv;charset=utf-8');
  } else if (kind === 'summary-json') {
    download('amplicon_run_summary.json', buildSummaryJson(run, active, labelFor, { indelScope: state.indelScope }), 'application/json;charset=utf-8');
  } else if (kind === 'report') {
    download('amplicon_run_report.md', buildReport(run, active, labelFor, { indelScope: state.indelScope }), 'text/markdown;charset=utf-8');
  } else if (kind === 'html-report') {
    download('amplicon_run_report.html', buildHtmlReport(run, active, { ...figOpts, indelScope: state.indelScope }), 'text/html;charset=utf-8');
  }
  setStep('export', ['setup', 'files', 'process', 'results']);
}

// ---------------------------------------------------------------------------
// Demo, Benchmark, Reset & Event Binding
// ---------------------------------------------------------------------------

function pseudoRandom(seed) {
  const x = Math.sin(seed * 999.123) * 10000;
  return x - Math.floor(x);
}

function replaceAt(value, idx, char) {
  return value.slice(0, idx) + char + value.slice(idx + 1);
}

function makeDemoFastq(sample) {
  const lines = [];
  for (let i = 0; i < sample.reads; i += 1) {
    let seq = DEMO_REF;
    if (pseudoRandom(i + sample.name.length * 17) < sample.edit16) seq = replaceAt(seq, 15, seq[15] === 'A' ? 'G' : 'A');
    if (pseudoRandom(i * 3 + sample.name.length * 29) < sample.edit19) seq = replaceAt(seq, 18, seq[18] === 'C' ? 'T' : 'C');
    if (pseudoRandom(i * 7 + sample.name.length * 11) < sample.indel) seq = seq.slice(0, 22) + seq.slice(23);
    if (pseudoRandom(i * 13 + 5) < 0.025) seq = replaceAt(seq, 34, seq[34] === 'G' ? 'A' : 'G');
    lines.push(`@${sample.name.replace(/\W/g, '_')}_${i}`, seq, '+', 'I'.repeat(seq.length));
  }
  return lines.join('\n') + '\n';
}

function loadDemo() {
  if (state.processing) return;
  const samples = [
    { name: 'control_R1.fastq', edit16: 0.01, edit19: 0.01, indel: 0.005, reads: 260 },
    { name: 'sample_A_R1.fastq', edit16: 0.42, edit19: 0.23, indel: 0.07, reads: 320 },
    { name: 'sample_B_R1.fastq', edit16: 0.66, edit19: 0.48, indel: 0.12, reads: 320 },
    { name: 'sample_C_R1.fastq', edit16: 0.21, edit19: 0.52, indel: 0.05, reads: 300 }
  ];
  state.files = samples.map((s) => new File([makeDemoFastq(s)], s.name, { type: 'text/plain' }));
  state.results = null;
  state.importedExtraSites = [];
  state.importedPrimaryRange = null;
  state.labels.clear();
  state.controlSampleBySite.clear();
  els.runName.value = 'Demo base editing run';
  els.siteName.value = 'Primary site';
  els.referenceSeq.value = DEMO_REF;
  els.targets.value = '16,19,35';
  els.targets.dataset.manualOverride = '';
  els.siteManifest.value = '';
  els.minDepth.value = '100';
  els.minQ.value = '20';
  els.minBaseQ.value = '0';
  if (els.trimQ) els.trimQ.value = '0';
  els.minLen.value = '30';
  els.readLimit.value = '';
  els.minIdentity.value = '80';
  els.minCoverage.value = '70';
  els.sampleStart.value = '';
  els.sampleEnd.value = '';
  els.expectedSampleCount.value = '4';
  els.signalMode.value = 'all';
  els.expectedEdit.value = '';
  els.assayType.value = 'custom';
  syncSignalModeOptions('custom');
  renderAssayFields();
  renderFiles();
  renderSummary();
  renderGuardrails();
  renderFigure();
  renderTab();
  addLog('Example FASTQ data loaded. Click Run analysis to generate the figure.', 'ok');
  setStep('files', ['setup']);
}

async function loadPublicBenchmark() {
  if (state.processing) return;
  try {
    els.publicBenchmarkBtn.disabled = true;
    addLog('Loading EMX1 public benchmark FASTQ fixture...', 'info');
    const response = await fetch(PUBLIC_BENCHMARK.fastqPath);
    if (!response.ok) throw new Error(`Could not load ${PUBLIC_BENCHMARK.fastqPath}.`);
    const buffer = await response.arrayBuffer();
    const header = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
    if (header.length < 2 || header[0] !== 0x1f || header[1] !== 0x8b) {
      throw new Error('Public benchmark FASTQ response is not a valid gzip archive.');
    }
    state.files = [new File([buffer], 'emx1_base_editor.fastq.gz', { type: 'application/gzip' })];
    state.results = null;
    state.importedExtraSites = [];
    state.importedPrimaryRange = null;
    state.labels.clear();
    state.controlSampleBySite.clear();
    els.runName.value = PUBLIC_BENCHMARK.name;
    els.siteName.value = 'EMX1';
    els.referenceSeq.value = PUBLIC_BENCHMARK.reference;
    els.targets.value = '135-144';
    els.targets.dataset.manualOverride = '';
    els.siteManifest.value = '';
    els.minDepth.value = '100';
    els.minQ.value = '20';
    els.minBaseQ.value = '0';
    if (els.trimQ) els.trimQ.value = '0';
    els.minLen.value = '30';
    els.readLimit.value = '25000';
    els.minIdentity.value = '80';
    els.minCoverage.value = '70';
    els.sampleStart.value = '';
    els.sampleEnd.value = '';
    els.expectedSampleCount.value = '1';
    els.signalMode.value = 'substitution';
    els.expectedEdit.value = PUBLIC_BENCHMARK.expectedEdit;
    els.assayType.value = 'cas';
    syncSignalModeOptions('cas');
    renderAssayFields();
    $('casSpacer').value = PUBLIC_BENCHMARK.spacer;
    $('casPam').value = PUBLIC_BENCHMARK.pam;
    $('casWindow').value = PUBLIC_BENCHMARK.spacerWindow;
    els.dropN.checked = true;
    els.autoPair.checked = true;
    renderFiles();
    renderSummary();
    renderGuardrails();
    renderFigure();
    renderTab();
    addLog('Benchmark loaded (25,000 EMX1 reads). Click Run analysis.', 'ok');
    setStep('files', ['setup']);
  } catch (error) {
    addLog(error.message || String(error), 'bad');
  } finally {
    els.publicBenchmarkBtn.disabled = false;
  }
}

function clearRun() {
  if (state.processing) return;
  clearTimeout(liveTargetTimer);
  clearTimeout(labelRenderTimer);
  clearTimeout(autosaveTimer);
  state.files = [];
  state.results = null;
  state.importedExtraSites = [];
  state.importedPrimaryRange = null;
  state.labels.clear();
  state.controlSampleBySite.clear();
  state.selectedSample = '';
  state.selectedSiteId = '';
  state.inspectedCell = null;
  state.sortByMax = false;
  state.indelScope = 'scoped';
  state.lastRulerClickPos = null;
  state.mutationFilterSample = '';
  state.mutationTargetOnly = false;
  state.figureView = { scale: 1, fit: false, dragging: false, dragX: 0, dragY: 0, scrollLeft: 0, scrollTop: 0 };
  state.log = [];
  els.runName.value = 'Amplicon analysis run';
  els.siteName.value = 'Primary site';
  els.referenceSeq.value = DEMO_REF;
  els.targets.value = '16,19';
  els.targets.dataset.manualOverride = '';
  els.siteManifest.value = '';
  if (els.presetSelect) els.presetSelect.value = '';
  if (els.routingMode) els.routingMode.value = 'auto';
  if (els.cropSelect) els.cropSelect.value = 'full';
  if (els.scaleSelect) els.scaleSelect.value = '50';
  els.minDepth.value = '100';
  els.minQ.value = '20';
  els.minBaseQ.value = '0';
  if (els.trimQ) els.trimQ.value = '0';
  els.minLen.value = '30';
  els.readLimit.value = '';
  els.minIdentity.value = '80';
  els.minCoverage.value = '70';
  els.sampleStart.value = '';
  els.sampleEnd.value = '';
  els.expectedSampleCount.value = '';
  els.signalMode.value = 'all';
  els.expectedEdit.value = '';
  els.assayType.value = 'custom';
  els.dropN.checked = true;
  els.autoPair.checked = true;
  syncSignalModeOptions('custom');
  renderAssayFields();
  syncControlSelect();
  setRunBadge('ready', '');
  setProgress(0, 'Add FASTQ files, then run the analysis.');
  setStep('setup', []);
  renderFiles();
  renderSummary();
  renderGuardrails();
  renderFigure();
  renderTab();
  renderLog();
  try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ }
}

function copySettings() {
  const settings = getSettings(normalizeSeq(els.referenceSeq.value));
  const text = JSON.stringify({
    engineVersion: ENGINE_VERSION,
    runName: els.runName.value,
    siteName: primarySiteName(),
    referenceLength: normalizeSeq(els.referenceSeq.value).length,
    assayType: settings.assayType,
    targetSource: settings.targetSource,
    targetPositions: Array.from(settings.targets).sort((a, b) => a - b),
    minQ: settings.minQ,
    minBaseQ: settings.minBaseQ,
    trimQ: settings.trimQ,
    minLen: settings.minLen,
    readLimit: hasFiniteReadLimit(settings.readLimit) ? settings.readLimit : 'all',
    minIdentity: settings.minIdentity,
    minCoverage: settings.minCoverage,
    autoPair: settings.autoPair,
    signalMode: settings.signalMode,
    expectedEdit: settings.expectedEdit,
    primeWindow: settings.primeModel ? (settings.primeModel.windowPad || 0) : null,
    primeScaffold: settings.primeModel ? (settings.primeModel.scaffoldSeq || '') : ''
  }, null, 2);
  navigator.clipboard?.writeText(text).then(() => addLog('Settings JSON copied to clipboard.', 'ok')).catch(() => addLog('Clipboard copy failed.', 'warn'));
}

function bindEvents() {
  $('pickBtn').onclick = () => els.fileInput.click();
  $('folderBtn').onclick = () => els.folderInput.click();
  $('clearFilesBtn').onclick = () => {
    if (state.processing) return;
    state.files = [];
    renderFiles();
    renderSummary();
  };
  $('settingCsvBtn').onclick = () => els.settingCsvInput.click();
  els.settingTemplateBtn.onclick = () => exportByKind('setting-template');
  els.settingCsvInput.onchange = async (e) => {
    const f = e.target.files?.[0];
    if (f) await importSettingCsvFile(f);
    e.target.value = '';
  };

  els.fileInput.onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
  els.folderInput.onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
  $('demoBtn').onclick = loadDemo;
  $('publicBenchmarkBtn').onclick = loadPublicBenchmark;
  $('clearBtn').onclick = clearRun;
  $('runBtn').onclick = runAnalysis;
  $('cancelBtn').onclick = () => {
    state.cancelRequested = true;
    if (state.activeWorker) state.activeWorker.postMessage({ type: 'cancel' });
    addLog('Cancellation requested...', 'warn');
  };

  // Presets
  els.savePresetBtn.onclick = () => {
    const name = prompt('Preset name:', els.siteName.value || 'My Amplicon Site');
    if (!name || !name.trim()) return;
    const clean = name.trim();
    const presets = loadPresetsFromStorage().filter((p) => p.name !== clean);
    presets.push({ name: clean, ...captureFormSnapshot() });
    savePresetsToStorage(presets);
    renderPresetSelect();
    els.presetSelect.value = clean;
    addLog(`Saved site preset "${clean}".`, 'ok');
  };
  els.deletePresetBtn.onclick = () => {
    const name = els.presetSelect.value;
    if (!name) return;
    const presets = loadPresetsFromStorage().filter((p) => p.name !== name);
    savePresetsToStorage(presets);
    renderPresetSelect();
    addLog(`Deleted preset "${name}".`, 'info');
  };
  els.presetSelect.onchange = () => {
    const name = els.presetSelect.value;
    if (!name) return;
    const preset = loadPresetsFromStorage().find((p) => p.name === name);
    if (preset) {
      applyFormSnapshot(preset);
      if (state.results && normalizeSeq(els.referenceSeq.value) !== state.results.sites?.[0]?.reference) {
        state.results = null;
        state.inspectedCell = null;
        state.selectedSample = '';
        state.selectedSiteId = '';
      }
      renderFiles();
      renderSummary();
      renderGuardrails();
      renderFigure();
      renderTab();
      scheduleAutosave();
      addLog(`Loaded preset "${name}".`, 'ok');
    }
  };

  // Interactive ruler
  els.refRuler.addEventListener('click', (event) => {
    const cell = event.target.closest('[data-ruler-pos]');
    if (!cell) return;
    const pos = Number(cell.dataset.rulerPos);
    if (pos) handleRulerClick(pos, event.shiftKey);
  });

  // Heatmap toolbar & Cell inspector click
  $('sortBtn').onclick = () => { state.sortByMax = !state.sortByMax; renderFigure(); };
  els.cropSelect.onchange = renderFigure;
  els.scaleSelect.onchange = renderFigure;
  if (els.controlSelect) {
    els.controlSelect.onchange = () => {
      const site = currentSite();
      if (site) {
        if (els.controlSelect.value) state.controlSampleBySite.set(site.siteId, els.controlSelect.value);
        else state.controlSampleBySite.delete(site.siteId);
      }
      renderFigure();
      renderTab();
    };
  }
  els.zoomOutBtn.onclick = () => setFigureScale(state.figureView.scale / 1.25);
  els.zoomInBtn.onclick = () => setFigureScale(state.figureView.scale * 1.25);
  els.zoomFitBtn.onclick = () => { state.figureView.fit = true; applyFigureView({ resetScroll: true }); };
  els.zoomResetBtn.onclick = () => { state.figureView.fit = false; state.figureView.scale = 1; applyFigureView({ resetScroll: true }); };
  $('copySettingsBtn').onclick = copySettings;

  els.figureWrap.addEventListener('click', (event) => {
    const rect = event.target.closest('.heat-cell');
    if (!rect) return;
    const sample = rect.dataset.sample;
    const pos = Number(rect.dataset.pos);
    if (sample && pos) {
      state.inspectedCell = { sample, pos };
      renderCellInspector();
    }
  });

  // Exports
  $('zipBtn').onclick = () => exportByKind('zip');
  $('svgBtn').onclick = () => exportByKind('svg');
  $('pngBtn').onclick = () => exportByKind('png');
  els.visiblePngBtn.onclick = () => exportByKind('visible-png');
  els.visiblePngSideBtn.onclick = () => exportByKind('visible-png');
  $('sampleSummaryCsvBtn').onclick = () => exportByKind('sample-summary');
  $('mutationCsvBtn').onclick = () => exportByKind('mutation');
  $('targetCsvBtn').onclick = () => exportByKind('target');
  $('conversionCsvBtn').onclick = () => exportByKind('conversion');
  $('alleleCsvBtn').onclick = () => exportByKind('allele');
  if ($('indelEventsCsvBtn')) $('indelEventsCsvBtn').onclick = () => exportByKind('indel-events');
  $('legacySummaryCsvBtn').onclick = () => exportByKind('legacy-summary');
  $('legacyPerPosCsvBtn').onclick = () => exportByKind('legacy-per-pos');
  $('qcCsvBtn').onclick = () => exportByKind('qc');
  $('summaryJsonBtn').onclick = () => exportByKind('summary-json');
  $('reportBtn').onclick = () => exportByKind('report');
  $('htmlReportBtn').onclick = () => exportByKind('html-report');

  // Form changes -> live updates + autosave
  els.siteSelect.onchange = (e) => {
    state.selectedSiteId = e.target.value;
    const site = currentSite();
    state.selectedSample = site?.samples[0]?.sample || '';
    state.mutationFilterSample = '';
    state.inspectedCell = null;
    syncControlsToActiveSite();
    renderSummary();
    renderGuardrails();
    renderFigure();
    renderTab();
  };

  els.signalMode.onchange = () => {
    if (state.results) {
      const site = currentSite();
      if (site) {
        site.settings.signalMode = els.signalMode.value;
        site.samples.forEach((sample) => recomputeSampleSignal(sample, site.settings));
        site.maxPercent = Math.max(0, ...site.samples.map((s) => s.maxPercent));
        syncRunDerivedRows();
      }
    }
    renderPreflight();
    renderSummary();
    renderFigure();
    renderTab();
    scheduleAutosave();
  };

  els.expectedEdit.onchange = () => {
    if (state.results) {
      const site = currentSite();
      if (site) {
        site.settings.expectedEdit = parseExpectedEdit(els.expectedEdit.value);
        site.samples.forEach((sample) => recomputeSampleSignal(sample, site.settings));
        syncRunDerivedRows();
      }
    }
    renderPreflight();
    renderFigure();
    renderTab();
    scheduleAutosave();
  };

  els.assayType.onchange = () => {
    els.targets.dataset.manualOverride = '';
    if (['cas', 'tale', 'prime'].includes(els.assayType.value)) els.targets.value = '';
    syncSignalModeOptions(els.assayType.value);
    if (els.assayType.value === 'prime' && !['intended', 'unwanted'].includes(els.signalMode.value)) {
      els.signalMode.value = 'intended';
    }
    renderAssayFields();
    onLiveTargetUpdate();
  };
  const onAssayFieldChange = (e) => {
    if (e.target && ['casSpacer', 'casPam', 'casWindow', 'taleLeft', 'taleRight', 'taleSpacer', 'talePadding', 'primeEditedSeq', 'primeEdits'].includes(e.target.id)) {
      els.targets.dataset.manualOverride = '';
      if (['cas', 'tale', 'prime'].includes(els.assayType.value)) els.targets.value = '';
    }
    onLiveTargetUpdate();
  };
  els.assayFields.addEventListener('input', onAssayFieldChange);
  els.assayFields.addEventListener('change', onAssayFieldChange);
  els.referenceSeq.oninput = onLiveTargetUpdate;
  els.targets.oninput = () => {
    els.targets.dataset.manualOverride = els.targets.value.trim() ? '1' : '';
    onLiveTargetUpdate();
  };
  els.minDepth.oninput = onLiveTargetUpdate;

  els.siteName.oninput = () => {
    renderPreflight();
    if (state.results) {
      const primary = state.results.sites.find((s) => s.siteId === 'primary') || state.results.sites[0];
      if (primary) {
        primary.siteName = primarySiteName();
        syncRunDerivedRows();
        syncSiteSelect();
        renderFigure();
        renderTab();
      }
    }
    scheduleAutosave();
  };

  els.siteManifest.oninput = () => { renderPreflight(); scheduleAutosave(); };
  els.routingMode.onchange = scheduleAutosave;
  els.runName.oninput = scheduleAutosave;
  els.autoPair.onchange = () => { renderFiles(); renderSummary(); scheduleAutosave(); };
  [els.minQ, els.minBaseQ, els.trimQ, els.minLen, els.readLimit, els.minIdentity, els.minCoverage, els.sampleStart, els.sampleEnd, els.expectedSampleCount, els.dropN].filter(Boolean).forEach((c) => {
    const onParamChange = () => {
      if (c === els.sampleStart || c === els.sampleEnd) state.importedPrimaryRange = null;
      renderPreflight();
      scheduleAutosave();
    };
    c.oninput = onParamChange;
    c.onchange = onParamChange;
  });

  // Drag & Drop (recursive folders + files + setting CSV)
  ['dragenter', 'dragover'].forEach((name) => {
    els.drop.addEventListener(name, (e) => { e.preventDefault(); els.drop.classList.add('drag'); });
  });
  ['dragleave', 'drop'].forEach((name) => {
    els.drop.addEventListener(name, (e) => { e.preventDefault(); els.drop.classList.remove('drag'); });
  });
  els.drop.addEventListener('drop', async (e) => {
    const files = await collectFilesFromDataTransfer(e.dataTransfer);
    addFiles(files);
  });
  els.drop.addEventListener('click', () => els.fileInput.click());
  els.drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') els.fileInput.click(); });

  els.fileList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-file]');
    if (!btn) return;
    state.files.splice(Number(btn.dataset.removeFile), 1);
    renderFiles();
    renderSummary();
  });

  // Tabs & Debounced Label Renaming
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.onclick = () => { state.activeTab = tab.dataset.tab; renderTab(); };
  });
  els.tabBody.addEventListener('input', (e) => {
    const sample = e.target.dataset ? e.target.dataset.labelSample : '';
    if (!sample) return;
    state.labels.set(sample, e.target.value);
    clearTimeout(labelRenderTimer);
    labelRenderTimer = setTimeout(() => {
      syncRunDerivedRows();
      renderFigure();
    }, 180);
  });
  els.tabBody.addEventListener('click', (e) => {
    const sortBtn = e.target.closest('[data-overview-sort]');
    if (sortBtn) {
      const key = sortBtn.dataset.overviewSort;
      const cur = state.overviewSort || {};
      state.overviewSort = { key, direction: cur.key === key && cur.direction === 'asc' ? 'desc' : 'asc' };
      renderOverviewTab();
      return;
    }
    const expBtn = e.target.closest('[data-export]');
    if (expBtn) exportByKind(expBtn.dataset.export);
  });

  // Zoom / Pan on heatmap
  els.figureWrap.addEventListener('wheel', (e) => {
    if (!state.results || !e.ctrlKey) return;
    e.preventDefault();
    setFigureScale(state.figureView.scale * (e.deltaY < 0 ? 1.12 : 0.89), e);
  }, { passive: false });
  els.figureWrap.addEventListener('pointerdown', (e) => {
    if (!state.results || e.button !== 0 || !e.target.closest('.figure-canvas')) return;
    if (e.target.closest('.heat-cell')) return; // keep cell click responsive
    state.figureView.dragging = true;
    state.figureView.dragX = e.clientX;
    state.figureView.dragY = e.clientY;
    state.figureView.scrollLeft = els.figureWrap.scrollLeft;
    state.figureView.scrollTop = els.figureWrap.scrollTop;
    els.figureWrap.classList.add('dragging');
    els.figureWrap.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  els.figureWrap.addEventListener('pointermove', (e) => {
    if (!state.figureView.dragging) return;
    els.figureWrap.scrollLeft = state.figureView.scrollLeft - (e.clientX - state.figureView.dragX);
    els.figureWrap.scrollTop = state.figureView.scrollTop - (e.clientY - state.figureView.dragY);
  });
  const endPan = (e) => {
    if (!state.figureView.dragging) return;
    state.figureView.dragging = false;
    els.figureWrap.classList.remove('dragging');
    if (e?.pointerId != null) els.figureWrap.releasePointerCapture?.(e.pointerId);
  };
  els.figureWrap.addEventListener('pointerup', endPan);
  els.figureWrap.addEventListener('pointercancel', endPan);
}

function init() {
  els.referenceSeq.value = DEMO_REF;
  renderAssayFields();
  renderPresetSelect();
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) applyFormSnapshot(JSON.parse(saved));
  } catch {
    // ignore storage read error
  }
  syncSignalModeOptions(els.assayType.value);
  bindEvents();
  renderFiles();
  renderSummary();
  renderGuardrails();
  renderFigure();
  renderTab();
  renderLog();
}

init();
