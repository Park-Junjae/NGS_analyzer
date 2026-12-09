import {
  DEMO_REF,
  ENGINE_VERSION,
  PUBLIC_BENCHMARK,
  alleleReportRange,
  analyzeSample,
  baseNameOf,
  buildAlleleCsv,
  buildAlleleReportSvg,
  buildBaseCompositionSvg,
  buildConversionCsv,
  buildDelInsProfileSvg,
  buildExpectedEditSummary,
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
  buildTargetMatrixData,
  classifyReadPrimeDetails,
  clip,
  computePngCanvasSize,
  csvEncode,
  deriveAssayFromValues,
  detectEndogenousSnpCandidates,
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
  projectAlleleWindow,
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
const AUTOSAVE_KEY = 'aa_autosave_v3';
const SPCAS9_WT_SCAFFOLD = 'GTTTTAGAGCTAGAAATAGCAAGTTAAAATAAGGCTAGTCCGTTATCAACTTGAAAAAGTGGCACCGAGTCGGTGC';
const SPCAS9_FE_SCAFFOLD = 'GTTTAAGAGCTATGCTGGAAACAGCATAGCAAGTTTAAATAAGGCTAGTCCGTTATCAACTTGAAAAAGTGGCACCGAGTCGGTGC';
const PRIME_DEMO_REF = 'GGAAACGCCCATGCAATTAGTCTATTTCTGCTGCAAGTAAGCATGCATTTGTAGGCTTGATGCTTTTTTTCTGCTTCTCCAGCCCTGGCCTGGGTCAATCCTTGGGGCCCAGACTGAGCACGTGATGGCAGAGGAAAGGAAGCCCTGCTTCCTCCAGAGGGCGTCGCAGGACAGCTTTTCCTAGACAGGG';

const $ = (id) => document.getElementById(id);

const els = {
  exampleSelect: $('exampleSelect'),
  resetBtn: $('resetBtn'),
  topZipBtn: $('topZipBtn'),
  stageDrop: $('stageDrop'),
  mobSetupBtn: $('mobSetupBtn'),
  mobResultsBtn: $('mobResultsBtn'),
  setupRail: $('setupRail'),
  workspaceMain: $('workspaceMain'),
  assaySegment: $('assaySegment'),
  assayType: $('assayType'),
  assayFields: $('assayFields'),
  expectedEditField: $('expectedEditField'),
  targetsField: $('targetsField'),
  runName: $('runName'),
  siteName: $('siteName'),
  referenceSeq: $('referenceSeq'),
  refRuler: $('refRuler'),
  refRulerExpanded: $('refRulerExpanded'),
  rulerModal: $('rulerModal'),
  settingCsvInput: $('settingCsvInput'),
  settingTemplateBtn: $('settingTemplateBtn'),
  targets: $('targets'),
  minDepth: $('minDepth'),
  siteManifest: $('siteManifest'),
  routingField: $('routingField'),
  routingMode: $('routingMode'),
  multiSiteAccordion: $('multiSiteAccordion'),
  multiSiteMeta: $('multiSiteMeta'),
  advSummaryMeta: $('advSummaryMeta'),
  presetSelect: $('presetSelect'),
  savePresetBtn: $('savePresetBtn'),
  deletePresetBtn: $('deletePresetBtn'),
  fileInput: $('fileInput'),
  folderInput: $('folderInput'),
  fileBadge: $('fileBadge'),
  fileSummaryBar: $('fileSummaryBar'),
  fileSummaryText: $('fileSummaryText'),
  toggleFileListBtn: $('toggleFileListBtn'),
  clearFilesBtn: $('clearFilesBtn'),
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
  preflightDrawer: $('preflightDrawer'),
  preflightTrigger: $('preflightTrigger'),
  preflightDot: $('preflightDot'),
  preflightStatusLabel: $('preflightStatusLabel'),
  preflightShortText: $('preflightShortText'),
  preflightBody: $('preflightBody'),
  progressWrap: $('progressWrap'),
  progressBar: $('progressBar'),
  progressText: $('progressText'),
  progressStats: $('progressStats'),
  runBtn: $('runBtn'),
  cancelBtn: $('cancelBtn'),
  log: $('log'),
  welcomeStage: $('welcomeStage'),
  resultsContainer: $('resultsContainer'),
  diagnosticStack: $('diagnosticStack'),
  heatmapTitle: $('heatmapTitle'),
  figureSubtitle: $('figureSubtitle'),
  siteSelect: $('siteSelect'),
  cropSegment: $('cropSegment'),
  cropSelect: $('cropSelect'),
  scaleSelect: $('scaleSelect'),
  controlSelect: $('controlSelect'),
  zoomOutBtn: $('zoomOutBtn'),
  zoomInBtn: $('zoomInBtn'),
  zoomFitBtn: $('zoomFitBtn'),
  zoomResetBtn: $('zoomResetBtn'),
  zoomLabel: $('zoomLabel'),
  visiblePngBtn: $('visiblePngBtn'),
  sortBtn: $('sortBtn'),
  copySettingsBtn: $('copySettingsBtn'),
  figureWrap: $('figureWrap'),
  bgVisualStrip: $('bgVisualStrip'),
  cellInspector: $('cellInspector'),
  tabBody: $('tabBody')
};

const state = {
  mobilePane: 'setup',
  fileListOpen: false,
  drawerOpen: false,
  files: [],
  results: null,
  labels: new Map(),
  activeTab: 'overview',
  selectedSample: '',
  selectedSiteId: '',
  sortByMax: false,
  overviewSort: { key: 'sample', direction: 'asc' },
  searchQuery: '',
  hideLowDepth: false,
  pinnedControlBySite: new Map(),
  primeChartSortByPure: true,
  primeChartMaxRows: 24,
  processing: false,
  cancelRequested: false,
  activeWorker: null,
  lastRunSec: '',
  log: [],
  lastRulerClickPos: null,
  importedExtraSites: [],
  importedPrimaryRange: null,
  importedSpacerWindow: '',
  mutationFilterSample: '',
  mutationTargetOnly: false,
  alleleTopN: 12,
  allelePadding: 8,
  indelScope: 'scoped',
  inspectedCell: null,
  controlSampleBySite: new Map(),
  figureView: { scale: 1, fit: true, dragging: false, dragX: 0, dragY: 0, scrollLeft: 0, scrollTop: 0 }
};

let labelRenderTimer = null;
let autosaveTimer = null;
let liveTargetTimer = null;

// ---------------------------------------------------------------------------
// Direct English UI Copy
// ---------------------------------------------------------------------------

const COPY = {
  sitesCount: (n) => `${n} site${Number(String(n).replace(/,/g, '')) === 1 ? '' : 's'}`,
  samplesCount: (n) => `${n} sample${Number(String(n).replace(/,/g, '')) === 1 ? '' : 's'}`,
  doneIn: (sec) => `${sec}s`,
  refBp: (bp) => `${bp} bp ref`,
  noMatchFilter: 'No samples match current filter.',
  qcAlertLimit: (n) => `Read limit active on ${n} sample${n === 1 ? '' : 's'}.`,
  qcAlertLowDepth: (n, d) => `${n} sample${n === 1 ? '' : 's'} below ${d}x depth.`,
  qcAlertDropSingle: (n) => `>10% reads failed alignment in ${n} sample${n === 1 ? '' : 's'}.`,
  qcAlertZeroPe: (n) => `0 evaluable Prime reads in ${n} sample${n === 1 ? '' : 's'}.`,
  qcAlertUncovPe: (n) => `>10% uncovered Prime reads in ${n} sample${n === 1 ? '' : 's'}.`,
  qcAlertJoin: (n) => `<70% paired-end merge rate in ${n} sample${n === 1 ? '' : 's'}.`,
  presetsPlaceholder: 'Presets',
  rulerHint: 'Click base to toggle target (Shift+click range)',
  casSpacer: 'Spacer sequence',
  casSpacerPh: '20 nt guide sequence',
  casPam: 'PAM pattern',
  taleLeft: 'Left TALE site',
  taleLeftPh: 'Left TALE binding sequence',
  taleRight: 'Right TALE site',
  taleRightPh: 'Right TALE binding sequence',
  taleSpacer: 'Spacer fallback',
  talePadding: 'Spacer padding (bp)',
  primeEditedSeq: 'Intended edited sequence',
  primeEditedPh: 'Paste edited amplicon or local sequence',
  primeEdits: 'Intended edits',
  primeEditsPh: 'e.g. C45T, 52insATG, del61-63',
  primeWindow: 'PE window (+/- bp)',
  primeIgnore: 'Ignore positions',
  primeIgnorePh: 'e.g. 131 or 1-24',
  primeScaffold: 'pegRNA scaffold',
  primeScaffoldPh: 'Checks RT scaffold incorporation',
  scafSpCas9: 'SpCas9 WT',
  scafFE: 'SpCas9 FE',
  scafClear: 'Clear',
  exportMenu: 'Export',
  filesQueued: (n, g) => `${n} file${n === 1 ? '' : 's'} · ${g} sample${g === 1 ? '' : 's'}`,
  showFileList: 'Show list',
  hideFileList: 'Hide list',
  advDefault: 'Defaults',
  advModified: (n) => `${n} modified`,
  preflightReady: 'Ready',
  preflightReview: 'Check',
  preflightEmpty: 'No files loaded',
  runBtn: 'Run analysis',
  runningBtn: 'Running...',
  noLogYet: 'No activity yet.',
  kpiTopPrime: 'Top Pure PE %',
  kpiTopTarget: 'Top Target Edit %',
  kpiMaxEdit: 'Max Edit %',
  kpiPassOf: (pass, total, d) => `${pass}/${total} >=${d}x`,
  kpiAllDepth: (d) => `depth >=${d}x`,
  kpiNoPassDepth: 'below depth cutoff',
  qcChecksTitle: 'Notes',
  secPeClass: 'Prime editing classification',
  secIndelBreak: 'Insertion & deletion breakdown',
  secExpectedEdit: 'Expected base edit summary',
  secBePurity: 'Base editing product purity',
  secMultiSite: 'Multi-site summary',
  secSampleOverview: 'Sample overview',
  secPeChart: 'Prime editing efficiency',
  secTopIndelEvents: 'Top deletion & insertion events',
  secQcAccounting: 'QC & read accounting',
  bgRaw: 'Bg: Raw',
  toggleSortMax: 'Sort by max edit',
  tabAlleles: 'Alleles',
  tabCharts: 'Charts',
  searchSamplesPh: 'Filter samples...',
  hideLowDepth: (d) => `Hide <${d}x`,
  copyTargetMatrix: 'Copy Target Matrix (Prism)',
  pinControlLabel: 'Pin control:',
  pinNone: 'None',
  copyExcel: 'Copy for Excel / Prism',
  copied: 'Copied',
  snpDetectedTitle: 'Endogenous SNP candidate in PE window',
  snpMaskBtn: (pos) => `Mask pos ${pos}`,
  snpMaskedLog: (pos) => `Masked pos ${pos} and re-scored live.`,
  depthLow: (d) => `Low (<${d}x)`,
  depthOk: 'OK',
  sortSample: 'Sample order',
  sortPurePe: 'Pure PE %',
  showTop24: 'Top 24',
  showTop48: 'Top 48',
  showAll: 'All samples',
  scopeWindow: 'Target / PE window',
  scopeFull: 'Full amplicon',
  batchRenameTitle: 'Batch rename from Excel or plate map',
  batchRenameHint: 'Paste "SampleID [TAB] Label" (2 columns) or one label per line.',
  batchRenamePh: '1\tWT_Rep1\n2\tPE_Rep1',
  applyLabels: 'Apply labels',
  resetLabels: 'Reset labels',
  labelsKeptNotice: 'Labels persist across re-runs of the same samples.',
  expGroupQuick: 'Quick export',
  expGroupFigures: 'Figures',
  expGroupTables: 'Data tables & reports',
  expGroupLegacy: 'Legacy substitution-only CSVs',
  expLegacyWarn: 'Counts non-indel substitutions only (0% on PE indels; C/G only in summary.mutations.csv). Use sample_summary.csv for Prime Editing, ABE, or TALED.'
};

function t(key, ...args) {
  const entry = COPY[key] ?? key;
  return typeof entry === 'function' ? entry(...args) : entry;
}

function setMobilePane(pane) {
  state.mobilePane = pane === 'results' ? 'results' : 'setup';
  const showSetup = state.mobilePane === 'setup';
  els.setupRail.classList.toggle('mobile-hidden', !showSetup);
  els.workspaceMain.classList.toggle('mobile-hidden', showSetup);
  els.mobSetupBtn.classList.toggle('active', showSetup);
  els.mobSetupBtn.setAttribute('aria-selected', showSetup ? 'true' : 'false');
  els.mobResultsBtn.classList.toggle('active', !showSetup);
  els.mobResultsBtn.setAttribute('aria-selected', !showSetup ? 'true' : 'false');
  if (!showSetup && state.results) {
    requestAnimationFrame(() => applyFigureView());
  }
}

// ---------------------------------------------------------------------------
// Logging, Progress & Drawer UI
// ---------------------------------------------------------------------------

function addLog(message, type = 'info') {
  state.log.unshift({ message, type, time: new Date() });
  state.log = state.log.slice(0, 60);
  renderLog();
}

function renderLog() {
  if (!els.log) return;
  if (!state.log.length) {
    els.log.innerHTML = `<div class="log-row">${escapeHtml(t('noLogYet'))}</div>`;
    return;
  }
  els.log.innerHTML = state.log.map((row) => {
    const d = row.time;
    const pad = (v) => String(v).padStart(2, '0');
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return `<div class="log-row ${escapeHtml(row.type)}"><strong>${time}</strong> ${escapeHtml(row.message)}</div>`;
  }).join('');
}

function setProgress(percent, message, statsText = '', show = true) {
  if (els.progressWrap) els.progressWrap.style.display = show ? 'grid' : 'none';
  if (els.progressBar) els.progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  if (els.progressText) els.progressText.textContent = message;
  if (els.progressStats) els.progressStats.textContent = statsText;
}

function setDrawerOpen(open) {
  state.drawerOpen = !!open;
  els.preflightDrawer.classList.toggle('open', state.drawerOpen);
  els.preflightTrigger.setAttribute('aria-expanded', state.drawerOpen ? 'true' : 'false');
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
// Presets & Auto-Save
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
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(presets)); } catch { /* ignore */ }
}

function renderPresetSelect() {
  if (!els.presetSelect) return;
  const presets = loadPresetsFromStorage();
  const current = els.presetSelect.value;
  els.presetSelect.innerHTML = `<option value="">${escapeHtml(t('presetsPlaceholder'))}</option>` +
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
  if (snap.assayType != null) setAssayTypeUi(snap.assayType, { skipRender: true });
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
  if (snap.expectedEdit != null) els.expectedEdit.value = snap.expectedEdit;
  if (snap.signalMode != null) els.signalMode.value = snap.signalMode;
  syncSignalModeOptions(els.assayType.value);
  syncAssayChrome();
  if (snap.dropN != null) els.dropN.checked = !!snap.dropN;
  if (snap.autoPair != null) els.autoPair.checked = !!snap.autoPair;
  updateAdvSummaryMeta();
}

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(captureFormSnapshot())); } catch { /* ignore */ }
  }, 250);
}

function updateAdvSummaryMeta() {
  if (!els.advSummaryMeta) return;
  let mods = 0;
  if (String(els.minDepth.value) !== '100') mods += 1;
  if (String(els.minQ.value) !== '20') mods += 1;
  if (String(els.minIdentity.value) !== '80') mods += 1;
  if (String(els.minCoverage.value) !== '70') mods += 1;
  if (String(els.minBaseQ.value) !== '0') mods += 1;
  if (String(els.trimQ.value) !== '0') mods += 1;
  if (String(els.minLen.value) !== '30') mods += 1;
  if (String(els.readLimit.value).trim()) mods += 1;
  if (String(els.sampleStart.value).trim() || String(els.sampleEnd.value).trim()) mods += 1;
  if (!els.dropN.checked) mods += 1;
  if (!els.autoPair.checked) mods += 1;
  els.advSummaryMeta.textContent = mods ? t('advModified', mods) : t('advDefault');
  els.advSummaryMeta.classList.toggle('modified', mods > 0);
}

// ---------------------------------------------------------------------------
// Assay UI, Segmented Controls & Interactive Ruler
// ---------------------------------------------------------------------------

function setAssayTypeUi(type, options = {}) {
  const valid = ['custom', 'cas', 'tale', 'prime'].includes(type) ? type : 'custom';
  els.assayType.value = valid;
  document.querySelectorAll('#assaySegment [data-assay]').forEach((btn) => {
    const active = btn.dataset.assay === valid;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
  syncAssayChrome();
  if (!options.skipRender) {
    renderAssayFields();
  }
}

function syncAssayChrome() {
  const type = els.assayType.value;
  const isPrime = type === 'prime';
  if (els.expectedEditField) els.expectedEditField.style.display = isPrime ? 'none' : '';
  if (els.targetsField) {
    const hasManual = els.targets.dataset.manualOverride === '1' && Boolean(els.targets.value.trim());
    els.targetsField.style.display = (isPrime && !hasManual) ? 'none' : '';
  }
}

function setCropModeUi(mode) {
  const valid = ['full', 'target20', 'target10'].includes(mode) ? mode : 'full';
  els.cropSelect.value = valid;
  document.querySelectorAll('#cropSegment [data-crop]').forEach((btn) => {
    const active = btn.dataset.crop === valid;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

function syncSignalModeOptions(assayType = els.assayType?.value) {
  if (!els.signalMode) return;
  const isPrime = assayType === 'prime';
  const hasExpected = Boolean(parseExpectedEdit(els.expectedEdit?.value || ''));
  Array.from(els.signalMode.options || []).forEach((opt) => {
    if (opt.value === 'intended' || opt.value === 'unwanted') {
      opt.disabled = !isPrime;
    } else if (opt.value === 'expected') {
      opt.disabled = isPrime || !hasExpected;
    }
  });
  if (!isPrime && (els.signalMode.value === 'intended' || els.signalMode.value === 'unwanted')) {
    els.signalMode.value = 'all';
  }
  if ((isPrime || !hasExpected) && els.signalMode.value === 'expected') {
    els.signalMode.value = isPrime ? 'intended' : 'all';
  }
}

function renderAssayFields() {
  const type = els.assayType.value;
  const value = (id, fallback) => $(id)?.value ?? fallback;
  const opt = ' <span class="opt-tag">(optional)</span>';
  if (type === 'cas') {
    els.assayFields.innerHTML = `
      <div class="field">
        <label for="casSpacer">${escapeHtml(t('casSpacer'))}${opt}</label>
        <input id="casSpacer" value="${escapeHtml(value('casSpacer', ''))}" placeholder="${escapeHtml(t('casSpacerPh'))}">
      </div>
      <div class="field">
        <label for="casPam">${escapeHtml(t('casPam'))}${opt}</label>
        <input id="casPam" value="${escapeHtml(value('casPam', 'NGG'))}" placeholder="NGG, TTTV">
      </div>
    `;
  } else if (type === 'tale') {
    els.assayFields.innerHTML = `
      <div class="field">
        <label for="taleLeft">${escapeHtml(t('taleLeft'))}${opt}</label>
        <input id="taleLeft" value="${escapeHtml(value('taleLeft', ''))}" placeholder="${escapeHtml(t('taleLeftPh'))}">
      </div>
      <div class="field">
        <label for="taleRight">${escapeHtml(t('taleRight'))}${opt}</label>
        <input id="taleRight" value="${escapeHtml(value('taleRight', ''))}" placeholder="${escapeHtml(t('taleRightPh'))}">
      </div>
      <div class="inline-2">
        <div class="field">
          <label for="taleSpacer">${escapeHtml(t('taleSpacer'))}${opt}</label>
          <input id="taleSpacer" value="${escapeHtml(value('taleSpacer', ''))}" placeholder="Spacer-only">
        </div>
        <div class="field">
          <label for="talePadding">${escapeHtml(t('talePadding'))}${opt}</label>
          <input id="talePadding" type="number" min="0" step="1" value="${escapeHtml(value('talePadding', '0'))}">
        </div>
      </div>
    `;
  } else if (type === 'prime') {
    els.assayFields.innerHTML = `
      <div class="field">
        <label for="primeEditedSeq">${escapeHtml(t('primeEditedSeq'))}${opt}</label>
        <textarea id="primeEditedSeq" class="short" spellcheck="false" placeholder="${escapeHtml(t('primeEditedPh'))}">${escapeHtml(value('primeEditedSeq', ''))}</textarea>
      </div>
      <div class="field">
        <label for="primeEdits">${escapeHtml(t('primeEdits'))}${opt}</label>
        <input id="primeEdits" value="${escapeHtml(value('primeEdits', ''))}" placeholder="${escapeHtml(t('primeEditsPh'))}">
      </div>
      <div class="inline-2">
        <div class="field">
          <label for="primeWindow">${escapeHtml(t('primeWindow'))}${opt}</label>
          <input id="primeWindow" type="number" min="0" max="200" step="1" value="${escapeHtml($('primeWindow') ? $('primeWindow').value : '15')}">
        </div>
        <div class="field">
          <label for="primeIgnore">${escapeHtml(t('primeIgnore'))}${opt}</label>
          <input id="primeIgnore" value="${escapeHtml(value('primeIgnore', ''))}" placeholder="${escapeHtml(t('primeIgnorePh'))}">
        </div>
      </div>
      <div class="field">
        <label for="primeScaffold">${escapeHtml(t('primeScaffold'))}${opt}</label>
        <input id="primeScaffold" value="${escapeHtml(value('primeScaffold', ''))}" placeholder="${escapeHtml(t('primeScaffoldPh'))}">
        <div class="quick-chips">
          <button class="chip-action" type="button" data-scaffold-preset="wt">${escapeHtml(t('scafSpCas9'))}</button>
          <button class="chip-action" type="button" data-scaffold-preset="fe">${escapeHtml(t('scafFE'))}</button>
          <button class="chip-action" type="button" data-scaffold-preset="clear">${escapeHtml(t('scafClear'))}</button>
        </div>
      </div>
      <p id="primePreview" class="hint accent"></p>
    `;
  } else {
    els.assayFields.innerHTML = '';
  }
  els.assayFields.style.display = els.assayFields.innerHTML ? '' : 'none';
}

function collectAssayValuesFromUi() {
  const type = els.assayType.value;
  const casSpacer = type === 'cas' ? normalizeSeq($('casSpacer')?.value || '') : '';
  return {
    type,
    spacer: casSpacer,
    pam: type === 'cas' ? normalizePattern($('casPam')?.value || '') : '',
    spacerWindow: type === 'cas' ? (state.importedSpacerWindow || (casSpacer ? `1-${casSpacer.length}` : '')) : '',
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
    state.importedSpacerWindow = values.spacerWindow || '';
  } else if (assayType === 'tale') {
    state.importedSpacerWindow = '';
    if ($('taleLeft')) $('taleLeft').value = values.left || '';
    if ($('taleRight')) $('taleRight').value = values.right || '';
    if ($('taleSpacer')) $('taleSpacer').value = values.taleSpacer || '';
    if ($('talePadding')) $('talePadding').value = values.padding || '0';
  } else if (assayType === 'prime') {
    state.importedSpacerWindow = '';
    if ($('primeEditedSeq')) $('primeEditedSeq').value = values.primeEditedSequence || '';
    if ($('primeEdits')) $('primeEdits').value = values.primeEdits || '';
    if ($('primeIgnore')) $('primeIgnore').value = values.primeIgnore || '';
    if ($('primeWindow')) $('primeWindow').value = values.primeWindow == null ? '15' : String(values.primeWindow).trim();
    if ($('primeScaffold')) $('primeScaffold').value = values.primeScaffold || '';
  } else {
    state.importedSpacerWindow = '';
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
    expectedEdit: els.assayType.value === 'prime' ? null : parseExpectedEdit(els.expectedEdit.value),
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

function buildRulerHtml(reference, settings) {
  if (reference.length < 20) return '';
  const targets = settings.targets || new Set();
  const details = settings.assayDetails || {};
  const spacerRegion = settings.spacerRegion;
  const primeModel = settings.primeModel;
  const isTale = settings.assayType === 'tale' && spacerRegion;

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
      <span><strong>${formatInt(reference.length)} bp</strong> · ${escapeHtml(t('rulerHint'))}</span>
      <span class="ruler-legend">
        <span><i class="ruler-dot" style="background:#b42318"></i>Target</span>
        ${spacerRegion ? '<span><i class="ruler-dot" style="background:#157347"></i>Spacer</span>' : ''}
        ${pamSet.size ? '<span><i class="ruler-dot" style="background:#6d28d9"></i>PAM</span>' : ''}
        ${taleBindSet.size ? '<span><i class="ruler-dot" style="background:#0c5c78"></i>TALE</span>' : ''}
        ${peWindowRange ? `<span><i class="ruler-dot" style="background:#38bdf8"></i>PE ±${peWindowRange.pad}bp</span>` : ''}
        ${intendedSet.size ? '<span><i class="ruler-dot" style="background:#d97706"></i>Intended</span>' : ''}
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
    const spIdx = (isTale && pos >= spacerRegion.start && pos <= spacerRegion.end) ? (pos - spacerRegion.start + 1) : '';
    const spTick = spIdx ? `<span class="ruler-subtick">${spIdx}</span>` : (isTale ? '<span class="ruler-subtick"></span>' : '');
    const titleStr = spIdx ? `Pos ${pos} (${ch}), Spacer ${spIdx}` : `Pos ${pos} (${ch})`;
    html += `<span class="${classes.join(' ')}" data-ruler-pos="${pos}" tabindex="0" role="button" aria-pressed="${targets.has(pos) ? 'true' : 'false'}" title="${escapeHtml(titleStr)}"><span class="ruler-tick">${tick}</span><span class="ruler-base">${escapeHtml(ch)}</span>${spTick}</span>`;
  }
  html += '</div></div>';
  return html;
}

function renderRefRuler(referenceOverride = null, settingsOverride = null) {
  const activePos = document.activeElement?.dataset?.rulerPos || null;
  const activeContainer = activePos
    ? (els.refRulerExpanded?.contains(document.activeElement) ? els.refRulerExpanded
      : (els.refRuler?.contains(document.activeElement) ? els.refRuler : null))
    : null;
  const reference = referenceOverride != null ? referenceOverride : normalizeSeq(els.referenceSeq.value);
  const settings = settingsOverride || getSettings(reference);
  const html = buildRulerHtml(reference, settings);
  const hasRuler = Boolean(html);
  if (els.refRuler) {
    els.refRuler.classList.toggle('empty', !hasRuler);
    els.refRuler.innerHTML = html;
  }
  const expandBtn = $('expandRulerBtn');
  if (expandBtn) expandBtn.style.display = hasRuler ? '' : 'none';
  if (els.refRulerExpanded && els.rulerModal?.classList.contains('open')) {
    els.refRulerExpanded.innerHTML = html;
  }
  if (activeContainer && activePos) {
    activeContainer.querySelector(`[data-ruler-pos="${CSS.escape(activePos)}"]`)?.focus({ preventScroll: true });
  }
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
  syncAssayChrome();
  applyLiveTargetUpdate();
}

// ---------------------------------------------------------------------------
// File Management & Recursive Drag-and-Drop
// ---------------------------------------------------------------------------

function fileDisplayName(file) {
  return file.webkitRelativePath || file._relativePath || file.name;
}

function addFiles(fileList) {
  if (state.processing) return;
  const incoming = Array.from(fileList || []);
  const added = [];
  let skippedHidden = 0;
  for (const file of incoming) {
    if (isHiddenSystemFile(file)) { skippedHidden += 1; continue; }
    if (/\.csv$/i.test(file.name)) { importSettingCsvFile(file); continue; }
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
  if (skippedHidden) addLog(`Skipped ${skippedHidden} hidden/macOS metadata file(s).`, 'info');
  if (added.length) addLog(`Added ${added.length} FASTQ file(s).`, 'ok');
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

  const fallbackFiles = Array.from(dataTransfer?.files || []);
  const entries = items
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
    .filter(Boolean);
  if (entries.length) {
    for (const entry of entries) await readEntry(entry);
    return files.length ? files : fallbackFiles;
  }
  return fallbackFiles;
}

function renderFiles() {
  const pairOpt = { autoPair: els.autoPair ? els.autoPair.checked : true };
  const groups = groupFiles(state.files, getSampleNumberRange(), pairOpt);
  els.fileBadge.textContent = `${state.files.length} file${state.files.length === 1 ? '' : 's'}`;
  els.clearFilesBtn.style.display = state.files.length ? '' : 'none';

  if (!state.files.length) {
    els.fileSummaryBar.style.display = 'none';
    els.fileList.classList.add('collapsed');
    els.fileList.innerHTML = '';
    renderPreflight();
    return;
  }

  els.fileSummaryBar.style.display = 'flex';
  els.fileSummaryText.textContent = t('filesQueued', state.files.length, groups.length);
  els.toggleFileListBtn.textContent = state.fileListOpen ? t('hideFileList') : t('showFileList');
  els.fileList.classList.toggle('collapsed', !state.fileListOpen);

  if (state.fileListOpen) {
    const allNames = state.files.map((f) => baseNameOf(f));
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
            <span>${escapeHtml(sample)} · ${escapeHtml(role)} · ${formatBytes(file.size)}</span>
          </div>
          <button class="remove-file" data-remove-file="${idx}" type="button" aria-label="Remove ${escapeHtml(displayName)}">×</button>
        </div>
      `;
    }).join('') + (hiddenCount > 0 ? `<p class="hint">Showing first ${formatInt(maxShown)} files (${formatInt(hiddenCount)} more queued).</p>` : '');
  }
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

  const refTyped = String(els.referenceSeq.value || '').trim().length > 0;
  if ((refTyped || state.files.length) && reference.length < 20) warnings.push('Reference sequence must be at least 20 bp.');
  try {
    if (reference.length >= 20) siteConfigs = getSiteConfigs(reference);
  } catch (error) {
    warnings.push(error.message || String(error));
  }
  if (els.multiSiteMeta) {
    els.multiSiteMeta.textContent = t('sitesCount', siteConfigs.length);
    els.multiSiteMeta.classList.toggle('modified', siteConfigs.length > 1);
  }
  if (els.routingField) els.routingField.style.display = siteConfigs.length > 1 ? '' : 'none';

  if (sampleRange.warning) warnings.push(sampleRange.warning);
  if (state.files.length && sampleRange.active && !sampleRange.warning && !groups.length) warnings.push('No sample groups match the sample number filter.');
  if (state.files.length && siteConfigs.length === 1 && expectedCount && groups.length && groups.length !== expectedCount) warnings.push(`Expected ${expectedCount} samples, found ${groups.length}.`);
  if (groups.some((group) => group.kinds && group.kinds.has('joined') && group.kinds.has('raw'))) warnings.push('Joined and raw FASTQ files mixed; joined takes precedence.');
  if (settings.assayType !== 'prime' && ['intended', 'unwanted'].includes(settings.signalMode)) warnings.push('Switch heatmap signal to a non-Prime mode.');
  const hasRealTargetWarn = Boolean(settings.targetWarning && !/no spacer\/guide sequence|no binding site or spacer sequence/i.test(settings.targetWarning));
  if (state.files.length && hasRealTargetWarn) warnings.push(settings.targetWarning);
  if (hasFiniteReadLimit(settings.readLimit)) warnings.push(`Read limit active (${formatInt(settings.readLimit)}/sample).`);
  if (state.files.some((file) => /\.gz$/i.test(file.name)) && !('DecompressionStream' in window)) warnings.push('Browser cannot decompress .gz files.');

  const statusReady = reference.length >= 20 && groups.length > 0 && !hasRealTargetWarn && !sampleRange.warning && !warnings.some((item) => item.startsWith('Site manifest'));
  const isIdle = !state.files.length && warnings.length === 0;
  els.preflightDot.className = `status-dot ${statusReady ? 'good' : (isIdle ? 'idle' : 'warn')}`;
  els.preflightStatusLabel.textContent = statusReady ? t('preflightReady') : (isIdle ? '' : t('preflightReview'));
  const timingSuffix = state.lastRunSec ? ` · ${t('doneIn', state.lastRunSec)}` : '';
  els.preflightShortText.textContent = statusReady
    ? `${t('samplesCount', formatInt(groups.length))} · ${formatInt(reference.length)} bp${siteConfigs.length > 1 ? ` · ${t('sitesCount', siteConfigs.length)}` : ''}${timingSuffix}`
    : (isIdle ? (reference.length >= 20 ? `${formatInt(reference.length)} bp · No files loaded` : t('preflightEmpty')) : warnings[0]);

  const sampleText = groups.length
    ? groups.slice(0, 5).map((group) => `${group.sample} (${Array.from(group.roles).join('+')})`).join(', ') + (groups.length > 5 ? `, +${groups.length - 5} more` : '')
    : 'none';

  els.preflightBody.innerHTML = `
    <div class="preflight-rows">
      <div class="preflight-item"><span>Reference / Sites</span><strong>${formatInt(reference.length)} bp · ${formatInt(siteConfigs.length)} site(s)</strong></div>
      <div class="preflight-item"><span>Samples (${groups.length})</span><strong>${escapeHtml(sampleText)}</strong></div>
      <div class="preflight-item"><span>Assay</span><strong>${escapeHtml(settings.targetSource)}</strong></div>
      <div class="preflight-item"><span>Targets</span><strong>${escapeHtml(formatTargetSet(settings.targets) || 'none')}</strong></div>
      <div class="preflight-item"><span>QC &amp; Align</span><strong>Q>=${settings.minQ}, id>=${formatPct(settings.minIdentity * 100, 0)}%, cov>=${formatPct(settings.minCoverage * 100, 0)}%, ${formatReadLimit(settings.readLimit)}</strong></div>
      ${skippedGroups.length ? `<div class="preflight-item"><span>Excluded by range</span><strong>${skippedGroups.length} sample(s)</strong></div>` : ''}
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
      primePreviewEl.textContent = `${d.previewText}${dualTag}${needsRerun ? ' (Re-run to re-align with updated edited sequence)' : ''}`;
    } else {
      primePreviewEl.textContent = t('primeEditedPh');
    }
  }

  renderRefRuler(reference, settings);
}

async function importSettingCsvFile(file) {
  if (state.processing || !file) return;
  try {
    const parsed = parseSettingCsv(await file.text());
    els.runName.value = file.name.replace(/\.csv$/i, '').replace(/[_-]+setting$/i, '') || 'Amplicon analysis run';
    if (parsed.site) els.siteName.value = parsed.site;
    els.referenceSeq.value = parsed.reference;
    setAssayTypeUi(parsed.assayType || 'custom', { skipRender: true });
    const parsedExp = parseExpectedEdit(parsed.expectedEdit);
    els.expectedEdit.value = parsedExp ? parsedExp.label : '';
    if (parsed.signalMode) els.signalMode.value = parsed.signalMode;
    else if (parsed.assayType === 'prime') els.signalMode.value = 'intended';
    syncSignalModeOptions(els.assayType.value);
    renderAssayFields();
    applyImportedAssayValues(parsed.assayType, parsed.assayValues || {});
    els.targets.value = parsed.targets;
    els.targets.dataset.manualOverride = (parsed.sites?.[0]?.hasManualTargets || parsed.sites?.[0]?.targetSource?.includes('manual')) ? '1' : '';
    syncAssayChrome();
    state.importedExtraSites = (parsed.sites || []).slice(1);
    els.siteManifest.value = parsed.siteManifest || '';
    els.expectedSampleCount.value = parsed.expectedSampleCount ? String(parsed.expectedSampleCount) : '';
    const expectedCount = expectedSampleCount();
    if (state.importedExtraSites.length) {
      if (els.multiSiteAccordion) els.multiSiteAccordion.open = true;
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
    addLog(`Imported ${parsed.format || 'setting'} CSV: ${parsed.sites?.length || 1} site(s), ${parsed.reference.length} bp.`, 'ok');
    (parsed.warnings || []).forEach((warning) => addLog(warning, 'warn'));
    updateAdvSummaryMeta();
    renderPreflight();
    renderSummary();
    renderDiagnostics();
    renderFigure();
    renderTab();
    scheduleAutosave();
  } catch (error) {
    addLog(error.message || String(error), 'bad');
  }
}

// ---------------------------------------------------------------------------
// Execution Engine (Web Worker + Safe In-Thread Fallback)
// ---------------------------------------------------------------------------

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

    const settleResolve = (value) => { if (settled) return; settled = true; cleanup(); resolve(value); };
    const settleReject = (err) => { if (settled) return; settled = true; cleanup(); reject(err); };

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
        if (msg.readsPerSec && Number.isFinite(msg.readsPerSec)) statsParts.push(`${formatInt(msg.readsPerSec)} reads/s`);
        if (msg.etaSec != null && Number.isFinite(msg.etaSec)) statsParts.push(`ETA ~${Math.max(1, Math.round(msg.etaSec))}s`);
        setProgress(msg.percent || 0, msg.message || '', statsParts.join(' · '), true);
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
      fileGroups: fileGroups.map((g) => ({ sample: g.sample, files: g.files, roles: Array.from(g.roles || []) })),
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
      setProgress(2 + basePct, `${group.sample}: reading...`, '', true);
      const parsedGroup = await parseFileGroupWithStreamOpener(
        group, allFileNames, primarySettings, openBrowserFastqStream, null,
        { yieldFn, isCancelled: () => state.cancelRequested }
      );
      if (parsedGroup.pairStats.joinedPairs) addLog(`${group.sample}: joined ${formatInt(parsedGroup.pairStats.joinedPairs)} pairs.`, 'ok');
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
          group, parsedGroup, sc.reference, sc.settings,
          (fraction) => setProgress(2 + basePct + (sIdx + fraction) * siteSpan, `${sc.siteName} / ${group.sample}: ${Math.round(fraction * 100)}%`, '', true),
          { refIndex: refIndexBySite.get(sc.siteId), yieldFn, isCancelled: () => state.cancelRequested }
        );
        samplesBySite.get(sc.siteId).push(sampleRes);
      }
      await yieldFn();
    }
    return siteConfigs.map((sc) => buildSiteResult(samplesBySite.get(sc.siteId), sc, undefined, { includeAlleleRows: false }));
  } finally {
    releaseDpBuffers();
  }
}

async function runAnalysis() {
  if (state.processing) return;
  const reference = normalizeSeq(els.referenceSeq.value);
  if (reference.length < 20) {
    addLog('Reference amplicon sequence is shorter than 20 bp.', 'bad');
    setDrawerOpen(true);
    return;
  }
  if (!state.files.length) {
    addLog('Add FASTQ files or select an example dataset first.', 'warn');
    setDrawerOpen(true);
    return;
  }

  let siteConfigs = [];
  try {
    siteConfigs = getSiteConfigs(reference);
  } catch (error) {
    addLog(error.message || String(error), 'bad');
    setDrawerOpen(true);
    return;
  }

  const primarySettings = siteConfigs[0].settings;
  const sampleRange = getSampleNumberRange();
  if (sampleRange.warning) {
    addLog(sampleRange.warning, 'bad');
    setDrawerOpen(true);
    return;
  }
  const pairOpt = { autoPair: primarySettings.autoPair };
  const fileGroups = groupFiles(state.files, sampleRange, pairOpt);
  if (!fileGroups.length) {
    addLog('No sample groups match the sample number filter.', 'warn');
    setDrawerOpen(true);
    return;
  }

  const prevSampleIds = new Set((state.results?.sites || []).flatMap((s) => (s.samples || []).map((sm) => sm.sample)));
  state.processing = true;
  state.cancelRequested = false;
  state.results = null;
  state.inspectedCell = null;
  // Preserve custom labels across re-runs for matching sample IDs; clear stale filters when sample set changes
  const incomingSampleIds = new Set(fileGroups.map((g) => g.sample));
  let sampleSetChanged = prevSampleIds.size > 0 && (
    prevSampleIds.size !== incomingSampleIds.size ||
    Array.from(prevSampleIds).some((id) => !incomingSampleIds.has(id))
  );
  for (const key of Array.from(state.labels.keys())) {
    if (!incomingSampleIds.has(key)) {
      state.labels.delete(key);
      sampleSetChanged = true;
    }
  }
  if (sampleSetChanged) {
    state.searchQuery = '';
    state.hideLowDepth = false;
    state.pinnedControlBySite.clear();
  }
  state.lastRunSec = '';
  state.selectedSample = '';
  state.selectedSiteId = siteConfigs[0].siteId;
  state.sortByMax = false;
  state.overviewSort = { key: 'sample', direction: 'asc' };
  state.figureView = { scale: 1, fit: true, dragging: false, dragX: 0, dragY: 0, scrollLeft: 0, scrollTop: 0 };

  els.runBtn.disabled = true;
  els.runBtn.textContent = t('runningBtn');
  els.cancelBtn.style.display = '';
  els.cancelBtn.disabled = false;
  els.topZipBtn.disabled = true;
  if (els.resetBtn) els.resetBtn.disabled = true;
  if (els.exampleSelect) els.exampleSelect.disabled = true;
  setDrawerOpen(false);
  setProgress(3, 'Initializing Web Worker...', '', true);
  addLog(`Running Amplicon Analyzer v${ENGINE_VERSION} (${fileGroups.length} sample(s), ${siteConfigs.length} site(s)).`, 'info');

  const allFileNames = state.files.map((f) => baseNameOf(f));
  const routingMode = siteConfigs.length > 1 ? (els.routingMode?.value || 'auto') : 'all';
  const t0 = performance.now();

  try {
    let siteResults;
    try {
      siteResults = await runWorkerPipeline(fileGroups, allFileNames, siteConfigs, routingMode);
    } catch (workerErr) {
      if (workerErr && workerErr.workerInitFailed) {
        addLog('Web Worker unavailable; falling back to main thread.', 'info');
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

    // Smart default window crop: center targets (+/-20 bp) on long >80 bp amplicons, Full on short amplicons
    const hasScopeAnchor = (active?.settings?.targets?.size || 0) > 0 || Boolean(active?.settings?.spacerRegion);
    setCropModeUi(active && active.reference.length > 80 && hasScopeAnchor ? 'target20' : 'full');
    state.figureView.fit = true;

    state.lastRunSec = elapsedSec;
    setProgress(100, '', '', false);
    els.topZipBtn.disabled = false;
    addLog(`Analysis complete in ${elapsedSec}s.`, 'ok');
    renderPreflight();
    renderSummary();
    renderDiagnostics();
    renderTab();
    renderFigure();
    if (window.innerWidth <= 1080) setMobilePane('results');
  } catch (error) {
    const isCanceled = error?.message === 'Analysis was canceled.';
    setProgress(0, error?.message || 'Analysis failed.', '', true);
    addLog(error?.message || String(error), isCanceled ? 'warn' : 'bad');
    setDrawerOpen(true);
  } finally {
    state.processing = false;
    state.cancelRequested = false;
    state.activeWorker = null;
    els.runBtn.disabled = false;
    els.runBtn.textContent = t('runBtn');
    els.cancelBtn.style.display = 'none';
    els.cancelBtn.disabled = true;
    if (els.resetBtn) els.resetBtn.disabled = false;
    if (els.exampleSelect) els.exampleSelect.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Live Re-Scoring & Workspace Rendering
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
      primary.settings.expectedEdit = next.expectedEdit;
      primary.settings.assayDetails = next.assayDetails;
      primary.settings.spacerRegion = next.spacerRegion;
      primary.settings.primeModel = next.primeModel;
      primary.samples.forEach((sample) => recomputeSampleSignal(sample, primary.settings));
      primary.maxPercent = Math.max(0, ...primary.samples.map((s) => s.maxPercent));
      syncRunDerivedRows();
    }
    renderPreflight();
    renderSummary();
    renderDiagnostics();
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
  if (!state.results) { scheduleAutosave(); return; }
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
    els.controlSelect.innerHTML = `<option value="">${escapeHtml(t('bgRaw'))}</option>`;
    els.controlSelect.value = '';
    els.controlSelect.disabled = true;
    if (els.bgVisualStrip) els.bgVisualStrip.classList.remove('show');
    return;
  }
  const activeCtrl = currentControlSample(site);
  els.controlSelect.disabled = false;
  els.controlSelect.innerHTML = [
    `<option value="">${escapeHtml(t('bgRaw'))}</option>`,
    ...site.samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${s.sample === activeCtrl ? 'selected' : ''}>Bg: -${escapeHtml(labelFor(s.sample))}</option>`)
  ].join('');
  els.controlSelect.value = activeCtrl;
  if (els.bgVisualStrip) els.bgVisualStrip.classList.toggle('show', Boolean(activeCtrl));
}

function syncControlsToActiveSite() {
  const site = currentSite();
  if (site) {
    els.expectedEdit.value = site.settings.expectedEdit?.label || '';
    syncSignalModeOptions(site.settings.assayType);
    els.signalMode.value = site.settings.signalMode || 'all';
    syncSignalModeOptions(site.settings.assayType);
  }
  syncControlSelect();
}

function syncSiteSelect() {
  if (!els.siteSelect) return;
  const run = state.results;
  if (!run || !run.sites || run.sites.length <= 1) {
    els.siteSelect.style.display = 'none';
    els.siteSelect.innerHTML = '';
    return;
  }
  els.siteSelect.style.display = '';
  els.siteSelect.innerHTML = run.sites.map((site) => `<option value="${escapeHtml(site.siteId)}" ${site.siteId === currentSite().siteId ? 'selected' : ''}>${escapeHtml(site.siteName)}</option>`).join('');
}

function renderSummary() {
  const run = state.results;
  syncSiteSelect();
  const hasResults = Boolean(run);
  if (els.welcomeStage) els.welcomeStage.style.display = hasResults ? 'none' : 'grid';
  if (els.resultsContainer) els.resultsContainer.style.display = hasResults ? 'grid' : 'none';
  if (els.topZipBtn) els.topZipBtn.disabled = !hasResults;
  if (!run) return;

  const site = currentSite();
  const minDepth = Number(site.settings.minDepth) || 0;
  const alignedTotal = site.samples.reduce((sum, s) => sum + s.qc.alignedReads, 0);
  const depths = site.samples.map((s) => s.qc.alignedReads).sort((a, b) => a - b);
  const medianDepth = depths.length ? depths[Math.floor(depths.length / 2)] : 0;
  const passDepth = site.samples.filter((s) => s.qc.alignedReads >= minDepth);
  const isPrime = site.samples.some((s) => s.qc.primeSummary);
  const targets = site.settings.targets || new Set();

  $('metricSamples').textContent = formatInt(site.samples.length);
  $('metricSamplesHint').textContent = minDepth > 0
    ? t('kpiPassOf', passDepth.length, site.samples.length, formatInt(minDepth))
    : (run.sites.length > 1 ? t('sitesCount', run.sites.length) : site.siteName);

  $('metricPassed').textContent = formatInt(alignedTotal);
  $('metricPassedHint').textContent = t('refBp', formatInt(site.reference.length));

  $('metricDepth').textContent = `${formatInt(medianDepth)}x`;
  $('metricDepthHint').textContent = minDepth > 0
    ? (medianDepth >= minDepth ? 'above cutoff' : `below ${formatInt(minDepth)}x`)
    : 'median aligned';

  const evalPool = passDepth.length ? passDepth : site.samples;
  if (isPrime) {
    $('metricMaxLabel').textContent = t('kpiTopPrime');
    const topPe = Math.max(0, ...evalPool.map((s) => s.qc.primeSummary?.pureIntendedPct || 0));
    $('metricMax').textContent = `${formatPct(topPe, 1)}%`;
    $('metricMaxHint').textContent = passDepth.length ? t('kpiAllDepth', formatInt(minDepth)) : t('kpiNoPassDepth');
  } else if (targets.size) {
    $('metricMaxLabel').textContent = t('kpiTopTarget');
    const topTarget = Math.max(0, ...evalPool.flatMap((s) => s.positionRows.filter((r) => targets.has(r.position)).map((r) => r.percent)));
    $('metricMax').textContent = `${formatPct(topTarget, 1)}%`;
    $('metricMaxHint').textContent = passDepth.length ? t('kpiAllDepth', formatInt(minDepth)) : t('kpiNoPassDepth');
  } else {
    $('metricMaxLabel').textContent = t('kpiMaxEdit');
    const topAny = Math.max(0, ...evalPool.map((s) => s.maxPercent));
    $('metricMax').textContent = `${formatPct(topAny, 1)}%`;
    $('metricMaxHint').textContent = getSignalLabel(site.settings.signalMode);
  }
}

function renderDiagnostics() {
  const site = currentSite();
  if (!site || !site.samples.length) {
    els.diagnosticStack.innerHTML = '';
    return;
  }
  const alerts = [];
  const minDepth = Number(site.settings.minDepth) || 0;
  const limitedSamples = site.samples.filter((s) => s.qc.readLimitReached);
  if (limitedSamples.length) alerts.push(t('qcAlertLimit', limitedSamples.length));
  const lowDepthSamples = site.samples.filter((s) => s.qc.alignedReads < minDepth);
  if (lowDepthSamples.length && minDepth > 0) alerts.push(t('qcAlertLowDepth', lowDepthSamples.length, formatInt(minDepth)));
  const isMultiSite = (state.results?.sites?.length || 1) > 1;
  if (!isMultiSite) {
    const highDropSamples = site.samples.filter((s) => s.qc.passedReads > 0 && (s.qc.lowIdentityReads + (s.qc.lowCoverageReads || 0)) / s.qc.passedReads > 0.10);
    if (highDropSamples.length) alerts.push(t('qcAlertDropSingle', highDropSamples.length));
  }
  const zeroEvalPe = site.samples.filter((s) => s.qc.primeSummary && s.qc.alignedReads > 0 && (s.qc.primeSummary.evaluableReads ?? s.qc.alignedReads) === 0);
  if (zeroEvalPe.length) {
    alerts.push(t('qcAlertZeroPe', zeroEvalPe.length));
  } else {
    const highUncovPe = site.samples.filter((s) => s.qc.primeSummary && (s.qc.primeSummary.uncoveredPct || 0) > 10);
    if (highUncovPe.length) alerts.push(t('qcAlertUncovPe', highUncovPe.length));
  }
  const poorJoinSamples = site.samples.filter((s) => s.qc.pairedReads > 0 && (s.qc.joinedPairs / s.qc.pairedReads) < 0.70);
  if (poorJoinSamples.length) alerts.push(t('qcAlertJoin', poorJoinSamples.length));

  // Candidate Endogenous SNP Auto-Detection in Prime mode
  const isPrimary = site.siteId === 'primary' || state.results.sites.length === 1;
  const snpCandidates = isPrimary ? detectEndogenousSnpCandidates(site) : [];

  let html = '';
  if (snpCandidates.length) {
    const desc = snpCandidates.map((c) => `Pos ${c.position} (${c.refBase}>${c.altBase}, ${formatPct(c.maxPct, 1)}%)`).join(', ');
    const btns = snpCandidates.map((c) => `<button class="btn compact" type="button" data-mask-pos="${c.position}">${escapeHtml(t('snpMaskBtn', c.position))}</button>`).join('');
    html += `
      <div class="callout info">
        <div>
          <strong>${escapeHtml(t('snpDetectedTitle'))}:</strong> ${escapeHtml(desc)}
        </div>
        <div class="callout-actions">${btns}</div>
      </div>
    `;
  }
  if (alerts.length) {
    html += `
      <div class="callout warn">
        <div>
          <strong>${escapeHtml(t('qcChecksTitle'))}</strong>
          <ul>${alerts.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
        </div>
      </div>
    `;
  }
  els.diagnosticStack.innerHTML = html;
}

function maskEndogenousPosition(pos) {
  const ignoreEl = $('primeIgnore');
  if (!ignoreEl) return;
  const existing = String(ignoreEl.value || '').split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
  if (!existing.includes(String(pos))) existing.push(String(pos));
  ignoreEl.value = existing.join(', ');
  addLog(t('snpMaskedLog', pos), 'ok');
  applyLiveTargetUpdate();
}

// ---------------------------------------------------------------------------
// Mutation Heatmap & Cell Inspector
// ---------------------------------------------------------------------------

function currentFigureOptions(overrideCrop = null) {
  const site = currentSite();
  return {
    labelFor,
    sortByMax: state.sortByMax,
    cropMode: overrideCrop || els.cropSelect?.value || 'full',
    scaleMax: Number(els.scaleSelect?.value ?? 50),
    controlSample: currentControlSample(site) || undefined,
    hideLowDepth: state.hideLowDepth
  };
}

function renderFigure() {
  syncSiteSelect();
  syncControlSelect();
  const site = currentSite();
  if (!site) {
    els.figureWrap.innerHTML = '';
    els.cellInspector.classList.remove('show');
    updateFigureToolbar(false);
    return;
  }

  const activeCtrl = currentControlSample(site);
  const svg = buildSvgFigure(site, currentFigureOptions());
  if (!svg) {
    els.figureWrap.innerHTML = `<div class="empty-state"><strong>No samples routed to "${escapeHtml(site.siteName)}"</strong><p>Select another site or adjust multi-site routing.</p></div>`;
    els.figureSubtitle.textContent = `${site.siteName} · 0 samples`;
    els.cellInspector.classList.remove('show');
    updateFigureToolbar(false);
    return;
  }

  els.figureWrap.innerHTML = `<div class="figure-stage"><div class="figure-canvas" id="figureCanvas">${svg}</div></div>`;
  applyFigureView();
  els.heatmapTitle.textContent = `${site.siteName}`;
  els.figureSubtitle.textContent = `${getSignalLabel(site.settings.signalMode)} · ${t('samplesCount', site.samples.length)} · ${site.reference.length} bp${activeCtrl ? ` · Bg -${labelFor(activeCtrl)}` : ''}`;
  if (els.sortBtn) {
    els.sortBtn.textContent = `${state.sortByMax ? '✓ ' : ''}${t('toggleSortMax')}`;
  }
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
  const hasCov = row.denominator > 0;
  const ci = hasCov ? wilsonCI95(row.displayReads, row.denominator) : null;
  const pctDisplay = hasCov ? `${formatPct(row.percent, 2)}%` : 'N/A';
  const ciDisplay = hasCov ? `95% CI ${formatPct(ci.pctLow, 2)}-${formatPct(ci.pctHigh, 2)}%` : '95% CI N/A';
  const obsBase = (b) => (row.refBase === b ? refCnt : (row[b] || 0));
  const activeCtrl = currentControlSample(site);
  const ctrlSample = activeCtrl ? site.samples.find((s) => s.sample === activeCtrl) : null;
  const ctrlRow = ctrlSample?.positionRows[info.pos - 1] || null;
  const deltaHtml = (ctrlRow && hasCov && ctrlRow.denominator > 0)
    ? (() => {
      const delta = row.percent - ctrlRow.percent;
      return ` · Δ vs ${escapeHtml(labelFor(activeCtrl))}: <strong>${delta >= 0 ? '+' : ''}${formatPct(delta, 2)}%</strong>`;
    })()
    : '';
  const delPct = hasCov ? `${formatPct((row.deletionReads / row.denominator) * 100, 2)}%` : 'N/A';
  const insPct = hasCov ? `${formatPct((row.insertionReads / row.denominator) * 100, 2)}%` : 'N/A';
  els.cellInspector.classList.add('show');
  els.cellInspector.innerHTML = `
    <div>
      <strong>${escapeHtml(labelFor(sample.sample))}</strong> · Pos <strong>${row.position}</strong> (${escapeHtml(row.refBase)}) ·
      <strong>${pctDisplay}</strong> (${formatInt(row.displayReads)}/${formatInt(row.denominator)}, ${ciDisplay})${deltaHtml} ·
      A:${formatInt(obsBase('A'))} C:${formatInt(obsBase('C'))} G:${formatInt(obsBase('G'))} T:${formatInt(obsBase('T'))}${row.N ? ` N:${formatInt(row.N)}` : ''} ·
      Del ${delPct} (${formatInt(row.deletionReads)}) · Ins ${insPct} (${formatInt(row.insertionReads)})
    </div>
    <div class="filter-group">
      <button class="btn compact" id="inspectAlleleBtn" type="button">${escapeHtml(t('tabAlleles'))}</button>
      <button class="btn compact" id="inspectChartsBtn" type="button">${escapeHtml(t('tabCharts'))}</button>
    </div>
  `;
  $('inspectAlleleBtn').onclick = () => { state.selectedSample = sample.sample; state.activeTab = 'alleles'; renderTab(); };
  $('inspectChartsBtn').onclick = () => { state.selectedSample = sample.sample; state.activeTab = 'charts'; renderTab(); };
}

function currentFigureSize() {
  const svg = els.figureWrap.querySelector('.figure-canvas svg');
  if (!svg) return { width: 0, height: 0 };
  return { width: Number(svg.getAttribute('width')) || 0, height: Number(svg.getAttribute('height')) || 0 };
}

function clampFigureScale(value) { return Math.max(0.15, Math.min(6, Number(value) || 1)); }

function applyFigureView(options = {}) {
  const canvas = els.figureWrap.querySelector('.figure-canvas');
  const size = currentFigureSize();
  if (!canvas || !size.width || !size.height) return;
  if (state.figureView.fit) {
    const available = Math.max(260, els.figureWrap.clientWidth - 48);
    const rawScale = available / size.width;
    const minReadable = window.innerWidth < 640 ? 0.65 : 0.15;
    state.figureView.scale = clampFigureScale(Math.max(minReadable, Math.min(1.15, rawScale)));
  } else {
    state.figureView.scale = clampFigureScale(state.figureView.scale);
  }
  const scaledW = Math.max(1, Math.round(size.width * state.figureView.scale));
  const scaledH = Math.max(1, Math.round(size.height * state.figureView.scale));
  canvas.style.width = `${scaledW}px`;
  canvas.style.minHeight = `${scaledH}px`;
  const svg = canvas.querySelector('svg');
  if (svg) {
    svg.style.width = `${scaledW}px`;
    svg.style.height = `${scaledH}px`;
  }
  if (options.resetScroll) {
    els.figureWrap.scrollLeft = 0;
    els.figureWrap.scrollTop = 0;
  }
  updateFigureToolbar(true);
}

function updateFigureToolbar(hasFigure = !!state.results) {
  const disabled = !hasFigure;
  [els.zoomOutBtn, els.zoomInBtn, els.zoomFitBtn, els.zoomResetBtn, els.visiblePngBtn].forEach((b) => {
    if (b) b.disabled = disabled;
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
// Tabs (Overview, QC, Positions, Alleles, Charts, Samples, Export)
// ---------------------------------------------------------------------------

function copyTsv(header, rows, buttonEl) {
  const safeCell = (v) => (typeof v === 'number' || typeof v === 'boolean' || v == null)
    ? String(v ?? '')
    : sanitizeSpreadsheetFormula(String(v).replace(/[\t\r\n]+/g, ' '));
  const tsv = [header.map(safeCell).join('\t'), ...rows.map((r) => r.map(safeCell).join('\t'))].join('\n');
  navigator.clipboard?.writeText(tsv).then(() => {
    if (buttonEl) {
      const labelNode = buttonEl.querySelector('strong') || buttonEl;
      if (!labelNode.dataset.origLabel) labelNode.dataset.origLabel = labelNode.textContent;
      clearTimeout(labelNode._copyTimer);
      labelNode.textContent = t('copied');
      labelNode._copyTimer = setTimeout(() => {
        labelNode.textContent = labelNode.dataset.origLabel;
        delete labelNode.dataset.origLabel;
      }, 1200);
    }
    addLog('Copied TSV to clipboard (ready for Excel / GraphPad Prism).', 'ok');
  }).catch(() => addLog('Clipboard copy failed.', 'warn'));
}

function depthStatusPill(aligned, minDepth) {
  const lowCut = Number(minDepth) || 0;
  if (lowCut > 0 && aligned < lowCut) return `<span class="status-pill bad">${escapeHtml(t('depthLow', formatInt(lowCut)))}</span>`;
  return `<span class="status-pill good">${escapeHtml(t('depthOk'))}</span>`;
}

function filterAndOrderSamples(site, samplesList) {
  const q = String(state.searchQuery || '').trim().toLowerCase();
  const minDepth = Number(site.settings.minDepth) || 0;
  const pinned = state.pinnedControlBySite.get(site.siteId) || '';
  let list = samplesList.filter((s) => {
    if (state.hideLowDepth && minDepth > 0 && (s.qc?.alignedReads || 0) < minDepth && s.sample !== pinned) return false;
    if (q) {
      const hay = `${s.sample} ${labelFor(s.sample)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (pinned && list.some((s) => s.sample === pinned)) {
    const pinRow = list.find((s) => s.sample === pinned);
    list = [pinRow, ...list.filter((s) => s.sample !== pinned)];
  }
  return list;
}

function renderTab() {
  document.querySelectorAll('.tab-btn').forEach((tab) => {
    const active = tab.dataset.tab === state.activeTab;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  if (!state.results) {
    els.tabBody.innerHTML = '';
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
  const sorted = site.samples.slice().sort((a, b) => {
    const av = overviewSortValue(a, sort.key);
    const bv = overviewSortValue(b, sort.key);
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * direction;
    return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * direction;
  });
  return filterAndOrderSamples(site, sorted);
}

function overviewTh(key, label, isNum = false) {
  const active = state.overviewSort && state.overviewSort.key === key;
  const icon = active ? (state.overviewSort.direction === 'asc' ? '▲' : '▼') : '';
  return `<th class="${isNum ? 'num' : ''}"><button class="sort-head" data-overview-sort="${escapeHtml(key)}" type="button">${escapeHtml(label)}<span>${escapeHtml(icon)}</span></button></th>`;
}

function renderOverviewTab() {
  const site = currentSite();
  const minDepth = Number(site.settings.minDepth) || 0;
  const pinned = state.pinnedControlBySite.get(site.siteId) || '';
  const pinOptions = [
    `<option value="">${escapeHtml(t('pinNone'))}</option>`,
    ...site.samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${s.sample === pinned ? 'selected' : ''}>${escapeHtml(labelFor(s.sample))}</option>`)
  ].join('');
  const hideDisabled = minDepth <= 0 ? 'disabled' : '';
  const hideChecked = minDepth > 0 && state.hideLowDepth ? 'checked' : '';

  els.tabBody.innerHTML = `
    <div class="filter-bar">
      <div class="filter-group">
        <input id="overviewSearch" class="search-input" type="search" aria-label="${escapeHtml(t('searchSamplesPh'))}" value="${escapeHtml(state.searchQuery)}" placeholder="${escapeHtml(t('searchSamplesPh'))}">
        <label class="check-row"><input id="hideLowDepthCheck" type="checkbox" ${hideChecked} ${hideDisabled}><span>${escapeHtml(t('hideLowDepth', formatInt(minDepth || 100)))}</span></label>
        <label class="filter-group" style="gap:6px;font-size:13px;color:var(--ink-secondary)">
          <span>${escapeHtml(t('pinControlLabel'))}</span>
          <select id="pinControlSelect" class="ctrl-select" aria-label="${escapeHtml(t('pinControlLabel'))}">${pinOptions}</select>
        </label>
      </div>
      <button class="btn compact primary" id="copyTargetMatrixBtn" type="button">${escapeHtml(t('copyTargetMatrix'))}</button>
    </div>
    <div id="overviewTables" style="display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0"></div>
  `;

  // Update ONLY #overviewTables on typing so Hangul/CJK IME composition & focus are never disrupted!
  $('overviewSearch').oninput = (e) => {
    state.searchQuery = e.target.value;
    renderOverviewTables();
  };
  $('hideLowDepthCheck').onchange = (e) => {
    state.hideLowDepth = e.target.checked;
    renderFigure();
    renderOverviewTables();
  };
  $('pinControlSelect').onchange = (e) => {
    if (e.target.value) state.pinnedControlBySite.set(site.siteId, e.target.value);
    else state.pinnedControlBySite.delete(site.siteId);
    renderOverviewTables();
  };
  $('copyTargetMatrixBtn').onclick = () => {
    const mat = buildTargetMatrixData(site, labelFor, {
      minDepth,
      hideLowDepth: minDepth > 0 && state.hideLowDepth,
      useExpected: Boolean(site.settings.expectedEdit && site.settings.signalMode === 'expected')
    });
    copyTsv(mat.header, mat.rows, $('copyTargetMatrixBtn'));
  };

  renderOverviewTables();
}

function renderOverviewTables() {
  const container = $('overviewTables');
  if (!container) return;
  const run = state.results;
  const site = currentSite();
  const minDepth = Number(site.settings.minDepth) || 0;
  const pinned = state.pinnedControlBySite.get(site.siteId) || '';
  const visibleSamples = filterAndOrderSamples(site, site.samples);

  const expectedSummary = buildExpectedEditSummary(site, labelFor);
  const beSamples = visibleSamples.filter((s) => s.qc.baseEditPurity);
  const peSamples = visibleSamples.filter((s) => s.qc.primeSummary);
  const indelSamples = visibleSamples.filter((s) => s.qc.indelSummary);
  const isPrimeMode = peSamples.length > 0;

  const peHasScaffold = peSamples.some((s) => s.qc.primeSummary?.hasScaffoldCheck);
  const peFirstWin = peSamples[0]?.qc?.primeSummary?.windowRange || null;
  const peWinTag = peFirstWin ? `Window ${peFirstWin.start}-${peFirstWin.end} bp (+/-${peFirstWin.pad} bp)` : 'Full amplicon';

  const peSectionHtml = peSamples.length ? (() => {
    const peRowsHtml = peSamples.map((s) => {
      const pe = s.qc.primeSummary;
      const isLow = minDepth > 0 && s.qc.alignedReads < minDepth;
      const isPinned = s.sample === pinned;
      const noEval = (pe.evaluableReads || 0) === 0;
      const ciTxt = !noEval && pe.pureIntendedCiLow != null
        ? `${formatPct(pe.pureIntendedCiLow, 1)}-${formatPct(pe.pureIntendedCiHigh, 1)}%`
        : 'N/A';
      const ratioTxt = noEval ? 'N/A'
        : (pe.editToIndelRatio != null ? `${pe.editToIndelRatio >= 100 ? '>99' : pe.editToIndelRatio.toFixed(1)}x` : (pe.pureIntendedReads > 0 ? 'Inf' : '--'));
      const partialPct = (pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0);
      const partialReads = (pe.partialIntendedReads || 0) + (pe.partialIntendedWithUnwantedReads || 0);
      const anyUnwIndelPct = pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct ?? 0;
      const anyUnwIndelReads = pe.anyUnwantedIndelReads ?? pe.unwantedIndelReads ?? 0;
      const fmtPePct = (v, d = 2) => (noEval ? 'N/A' : `${formatPct(v, d)}%`);
      return `
        <tr class="${isLow ? 'low-depth-row' : ''} ${isPinned ? 'pinned-row' : ''}">
          <td class="sticky-col"><strong>${escapeHtml(labelFor(s.sample))}</strong>${isPinned ? ' <span class="status-pill info">Pin</span>' : ''}</td>
          <td class="num">${formatInt(pe.evaluableReads ?? pe.alignedReads)} ${depthStatusPill(s.qc.alignedReads, minDepth)}</td>
          <td class="num"><strong>${fmtPePct(pe.pureIntendedPct)}</strong> <span class="sub-val">(${ciTxt}, ${formatInt(pe.pureIntendedReads)})</span></td>
          <td class="num">${fmtPePct(pe.intendedWithUnwantedPct)} <span class="sub-val">(${formatInt(pe.intendedWithUnwantedReads)})</span></td>
          <td class="num">${fmtPePct(partialPct)} <span class="sub-val">(${formatInt(partialReads)})</span></td>
          <td class="num"><strong>${fmtPePct(anyUnwIndelPct)}</strong> <span class="sub-val">(${formatInt(anyUnwIndelReads)})</span></td>
          <td class="num">${fmtPePct(pe.unwantedSubPct)} <span class="sub-val">(${formatInt(pe.unwantedSubReads)})</span></td>
          <td class="num"><strong>${fmtPePct(pe.pePurityPct, 1)}</strong> <span class="sub-val">(${ratioTxt})</span></td>
          ${peHasScaffold ? `<td class="num">${fmtPePct(pe.scaffoldIncorpPct || 0)} <span class="sub-val">(${formatInt(pe.scaffoldIncorpReads || 0)})</span></td>` : ''}
          <td class="num">${fmtPePct(pe.uneditedPct)} <span class="sub-val">(${formatInt(pe.uneditedReads)})</span></td>
        </tr>
      `;
    }).join('');
    return `
      <div>
        <div class="section-toolbar">
          <h3>${escapeHtml(t('secPeClass'))} <span class="scope-note">${escapeHtml(peWinTag)}</span></h3>
          <button class="btn compact" id="copyPeBtn" type="button">${escapeHtml(t('copyExcel'))}</button>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr>
              <th class="sticky-col">Sample</th>
              <th class="num">Eval reads</th>
              <th class="num">Pure intended PE (95% CI)</th>
              <th class="num">PE + unwanted</th>
              <th class="num">Partial</th>
              <th class="num">Any unw indel</th>
              <th class="num">Unw sub</th>
              <th class="num">PE purity (Edit:Indel)</th>
              ${peHasScaffold ? '<th class="num">Scaffold</th>' : ''}
              <th class="num">Unedited WT</th>
            </tr></thead>
            <tbody>${peRowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  })() : '';

  const overviewHasScoped = indelSamples.some((s) => s.qc.indelSummary?.hasScopedWindow);
  const indelScopeKey = (state.indelScope === 'full' || !overviewHasScoped) ? 'full' : 'scoped';
  const indelScopeLabel = indelScopeKey === 'full' ? t('scopeFull') : (indelSamples[0]?.qc?.indelSummary?.scopeLabel || t('scopeWindow'));
  const indelSectionHtml = indelSamples.length ? (() => {
    const indelRowsHtml = indelSamples.map((s) => {
      const ind = s.qc.indelSummary[indelScopeKey] || s.qc.indelSummary.full;
      const isLow = minDepth > 0 && s.qc.alignedReads < minDepth;
      const diRatio = ind.delToInsRatio != null ? `${ind.delToInsRatio >= 100 ? '>99' : ind.delToInsRatio.toFixed(2)}` : (ind.anyDeletionReads > 0 ? 'Inf' : '--');
      return `
        <tr class="${isLow ? 'low-depth-row' : ''}">
          <td class="sticky-col"><strong>${escapeHtml(labelFor(s.sample))}</strong></td>
          <td class="num">${formatPct(ind.pureDeletionPct, 2)}% <span class="sub-val">(${formatInt(ind.pureDeletionReads)})</span></td>
          <td class="num">${formatPct(ind.pureInsertionPct, 2)}% <span class="sub-val">(${formatInt(ind.pureInsertionReads)})</span></td>
          <td class="num">${formatPct(ind.complexDelInsPct, 2)}% <span class="sub-val">(${formatInt(ind.complexDelInsReads)})</span></td>
          <td class="num"><strong>${formatPct(ind.anyDeletionPct, 2)}%</strong> <span class="sub-val">(${formatInt(ind.anyDeletionReads)})</span></td>
          <td class="num"><strong>${formatPct(ind.anyInsertionPct, 2)}%</strong> <span class="sub-val">(${formatInt(ind.anyInsertionReads)})</span></td>
          <td class="num"><strong>${formatPct(ind.anyIndelPct, 2)}%</strong> <span class="sub-val">(${formatInt(ind.anyIndelReads)})</span></td>
          <td class="num">${formatPct(ind.frameshiftOfIndelPct, 1)}%</td>
          <td class="num">${diRatio}</td>
        </tr>
      `;
    }).join('');
    return `
      <div>
        <div class="section-toolbar">
          <h3>${escapeHtml(t('secIndelBreak'))} <span class="scope-note">${escapeHtml(indelScopeLabel)}</span></h3>
          <div class="filter-group">
            <div class="segmented" role="radiogroup" aria-label="Indel scope">
              <button class="seg-opt ${indelScopeKey === 'scoped' ? 'active' : ''}" type="button" role="radio" aria-checked="${indelScopeKey === 'scoped' ? 'true' : 'false'}" data-indel-scope="scoped" ${overviewHasScoped ? '' : 'disabled'}>${escapeHtml(t('scopeWindow'))}</button>
              <button class="seg-opt ${indelScopeKey === 'full' ? 'active' : ''}" type="button" role="radio" aria-checked="${indelScopeKey === 'full' ? 'true' : 'false'}" data-indel-scope="full">${escapeHtml(t('scopeFull'))}</button>
            </div>
            <button class="btn compact" id="copyIndelBreakdownBtn" type="button">${escapeHtml(t('copyExcel'))}</button>
          </div>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr>
              <th class="sticky-col">Sample</th>
              <th class="num">Pure del</th>
              <th class="num">Pure ins</th>
              <th class="num">Del + ins</th>
              <th class="num">Any del</th>
              <th class="num">Any ins</th>
              <th class="num">Total indel</th>
              <th class="num">Frameshift</th>
              <th class="num">Del:Ins</th>
            </tr></thead>
            <tbody>${indelRowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  })() : '';

  const visibleIdSet = new Set(visibleSamples.map((s) => s.sample));
  const expectedSectionHtml = expectedSummary ? (() => {
    const filteredExpRows = expectedSummary.rows.filter((r) => visibleIdSet.has(r.rawSample));
    const orderedExpRows = pinned && filteredExpRows.some((r) => r.rawSample === pinned)
      ? [filteredExpRows.find((r) => r.rawSample === pinned), ...filteredExpRows.filter((r) => r.rawSample !== pinned)]
      : filteredExpRows;
    const rowsHtml = orderedExpRows.map((row) => {
      const ciHtml = row.denominator > 0
        ? (() => { const ci = wilsonCI95(row.expectedReads, row.denominator); return `${formatPct(row.percent, 2)}% <span class="sub-val">(${formatPct(ci.pctLow, 1)}-${formatPct(ci.pctHigh, 1)}%)</span>`; })()
        : 'N/A';
      const isLow = minDepth > 0 && row.alignedReads < minDepth;
      const isPinned = row.rawSample === pinned;
      return `
        <tr class="${isLow ? 'low-depth-row' : ''} ${isPinned ? 'pinned-row' : ''}">
          <td class="sticky-col"><strong>${escapeHtml(row.sample)}</strong>${isPinned ? ' <span class="status-pill info">Pin</span>' : ''}</td>
          <td class="num"><strong>${formatPct(row.peakPercent, 2)}%</strong> <span class="sub-val">${escapeHtml(row.topPosition ? `(pos ${row.topPosition.position} ${row.topPosition.refBase})` : '')}</span></td>
          <td class="num">${ciHtml}</td>
          <td class="num">${formatInt(row.expectedReads)} / ${formatInt(row.denominator)}</td>
        </tr>
      `;
    }).join('');
    return `
      <div>
        <div class="section-toolbar">
          <h3>${escapeHtml(t('secExpectedEdit'))} <span class="scope-note">${escapeHtml(expectedSummary.label)}${expectedSummary.dual ? ' (dual-strand)' : ''}</span></h3>
          <button class="btn compact" id="copyExpectedBtn" type="button">${escapeHtml(t('copyExcel'))}</button>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr>
              <th class="sticky-col">Sample</th>
              <th class="num">Peak target edit %</th>
              <th class="num">Pooled target window % (95% CI)</th>
              <th class="num">Expected / covered bases</th>
            </tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  })() : '';

  const beSectionHtml = beSamples.length ? (() => {
    const beRowsHtml = beSamples.map((s) => {
      const be = s.qc.baseEditPurity;
      const isLow = minDepth > 0 && s.qc.alignedReads < minDepth;
      return `
        <tr class="${isLow ? 'low-depth-row' : ''}">
          <td class="sticky-col"><strong>${escapeHtml(labelFor(s.sample))}</strong></td>
          <td class="num"><strong>${formatPct(be.expectedPurePct, 2)}%</strong> <span class="sub-val">(${formatInt(be.expectedPureReads)})</span></td>
          <td class="num">${formatPct(be.expectedWithByproductPct, 2)}% <span class="sub-val">(${formatInt(be.expectedWithByproductReads)})</span></td>
          <td class="num">${formatPct(be.byproductOnlyPct, 2)}% <span class="sub-val">(${formatInt(be.byproductOnlyReads)})</span></td>
          <td class="num">${formatPct(be.uneditedScopePct, 2)}%</td>
          <td class="num"><strong>${formatPct(be.productPurityPct, 1)}%</strong></td>
        </tr>
      `;
    }).join('');
    return `
      <div>
        <div class="section-toolbar">
          <h3>${escapeHtml(t('secBePurity'))} <span class="scope-note">${escapeHtml(beSamples[0].qc.baseEditPurity.label)}</span></h3>
          <button class="btn compact" id="copyBePurityBtn" type="button">${escapeHtml(t('copyExcel'))}</button>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr>
              <th class="sticky-col">Sample</th>
              <th class="num">Pure expected</th>
              <th class="num">Expected + byproduct</th>
              <th class="num">Byproduct only</th>
              <th class="num">Unedited</th>
              <th class="num">Product purity</th>
            </tr></thead>
            <tbody>${beRowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  })() : '';

  const multiSiteHtml = run.sites.length > 1 ? (() => {
    const siteRows = run.sites.map((item) => {
      const passed = item.samples.reduce((sum, s) => sum + s.qc.passedReads, 0);
      const aligned = item.samples.reduce((sum, s) => sum + s.qc.alignedReads, 0);
      const warns = item.samples.reduce((sum, s) => sum + s.warnings.length, 0);
      return `
        <tr>
          <td class="sticky-col"><strong>${escapeHtml(item.siteName)}</strong></td>
          <td class="num">${formatInt(item.reference.length)} bp</td>
          <td class="num">${formatInt(item.samples.length)}</td>
          <td class="num">${formatInt(passed)}</td>
          <td class="num">${formatInt(aligned)}</td>
          <td class="num">${formatPct(item.maxPercent, 2)}%</td>
          <td>${warns ? `<span class="status-pill warn">${warns} alert(s)</span>` : '<span class="status-pill good">OK</span>'}</td>
        </tr>
      `;
    }).join('');
    return `
      <div>
        <div class="section-toolbar"><h3>${escapeHtml(t('secMultiSite'))}</h3></div>
        <div class="table-scroll">
          <table>
            <thead><tr><th class="sticky-col">Site</th><th class="num">Ref</th><th class="num">Samples</th><th class="num">QC-passed</th><th class="num">Aligned</th><th class="num">Max edit</th><th>Status</th></tr></thead>
            <tbody>${siteRows}</tbody>
          </table>
        </div>
      </div>
    `;
  })() : '';

  const sortedSamples = getOverviewSortedSamples(site);
  const maxDepthVal = Math.max(1, ...site.samples.map((s) => s.qc.alignedReads));
  const sampleRowsHtml = sortedSamples.map((sample) => {
    const isLow = minDepth > 0 && sample.qc.alignedReads < minDepth;
    const isPinned = sample.sample === pinned;
    const statusHtml = sample.warnings.length
      ? `<span class="status-pill warn">${escapeHtml(sample.warnings[0])}${sample.warnings.length > 1 ? ` (+${sample.warnings.length - 1})` : ''}</span>`
      : depthStatusPill(sample.qc.alignedReads, minDepth);
    return `
      <tr class="${isLow ? 'low-depth-row' : ''} ${isPinned ? 'pinned-row' : ''}">
        <td class="sticky-col"><strong>${escapeHtml(labelFor(sample.sample))}</strong>${isPinned ? ' <span class="status-pill info">Pin</span>' : ''}</td>
        <td class="num">${formatInt(sample.qc.passedReads)}</td>
        <td class="num">${formatInt(sample.qc.alignedReads)}<div class="depth-bar" style="margin-left:auto"><i style="width:${Math.min(100, sample.qc.alignedReads / maxDepthVal * 100)}%"></i></div></td>
        <td class="num">${formatInt(sample.qc.uniqueReads)}</td>
        <td class="num">${formatPct(sample.qc.meanQuality, 1)}</td>
        <td class="num">${formatPct(sample.qc.meanIdentity * 100, 1)}%</td>
        <td class="num"><strong>${formatPct(sample.maxPercent, 2)}%</strong></td>
        <td>${statusHtml}</td>
      </tr>
    `;
  }).join('');

  const sampleOverviewHtml = `
    <div>
      <div class="section-toolbar">
        <h3>${escapeHtml(t('secSampleOverview'))} <span class="scope-note">${visibleSamples.length} / ${site.samples.length}</span></h3>
        <button class="btn compact" id="copyOverviewBtn" type="button">${escapeHtml(t('copyExcel'))}</button>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr>
            <th class="sticky-col"><button class="sort-head" data-overview-sort="sample" type="button">Sample<span>${state.overviewSort.key === 'sample' ? (state.overviewSort.direction === 'asc' ? '▲' : '▼') : ''}</span></button></th>
            ${overviewTh('passedReads', 'QC-passed', true)}
            ${overviewTh('alignedReads', 'Aligned', true)}
            ${overviewTh('uniqueReads', 'Alleles', true)}
            ${overviewTh('meanQuality', 'Mean Q', true)}
            ${overviewTh('meanIdentity', 'Identity', true)}
            ${overviewTh('maxPercent', 'Max edit', true)}
            ${overviewTh('warnings', 'Status', false)}
          </tr></thead>
          <tbody>${sampleRowsHtml || `<tr><td colspan="8" class="hint">${escapeHtml(t('noMatchFilter'))}</td></tr>`}</tbody>
        </table>
      </div>
    </div>
  `;

  const bodySections = isPrimeMode
    ? [peSectionHtml, indelSectionHtml, multiSiteHtml, sampleOverviewHtml]
    : [expectedSectionHtml, beSectionHtml, multiSiteHtml, sampleOverviewHtml, indelSectionHtml];

  container.innerHTML = bodySections.filter(Boolean).join('');

  if ($('copyPeBtn')) {
    $('copyPeBtn').onclick = () => {
      const headers = ['sample', 'evaluable_reads', 'pure_intended_pct', 'ci95_low_pct', 'ci95_high_pct', 'pure_intended_reads', 'intended_with_unwanted_pct', 'partial_pct', 'any_unwanted_indel_pct', 'unwanted_sub_pct', 'pe_purity_pct', 'edit_to_indel_ratio'];
      if (peHasScaffold) headers.push('scaffold_incorp_pct', 'scaffold_incorp_reads');
      headers.push('unedited_wt_pct');
      copyTsv(headers, peSamples.map((s) => {
        const pe = s.qc.primeSummary;
        const noEval = (pe.evaluableReads || 0) === 0;
        const partialPct = (pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0);
        const row = [
          labelFor(s.sample), pe.evaluableReads ?? pe.alignedReads,
          noEval ? '' : pe.pureIntendedPct.toFixed(3),
          !noEval && pe.pureIntendedCiLow != null ? pe.pureIntendedCiLow.toFixed(3) : '',
          !noEval && pe.pureIntendedCiHigh != null ? pe.pureIntendedCiHigh.toFixed(3) : '',
          pe.pureIntendedReads, noEval ? '' : pe.intendedWithUnwantedPct.toFixed(3), noEval ? '' : partialPct.toFixed(3),
          noEval ? '' : (pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct ?? 0).toFixed(3), noEval ? '' : (pe.unwantedSubPct ?? 0).toFixed(3),
          noEval ? '' : (pe.pePurityPct ?? 0).toFixed(2), !noEval && pe.editToIndelRatio != null ? pe.editToIndelRatio.toFixed(3) : ''
        ];
        if (peHasScaffold) row.push(noEval ? '' : (pe.scaffoldIncorpPct ?? 0).toFixed(3), pe.scaffoldIncorpReads ?? 0);
        row.push(noEval ? '' : pe.uneditedPct.toFixed(3));
        return row;
      }), $('copyPeBtn'));
    };
  }
  if ($('copyIndelBreakdownBtn') && indelSamples.length) {
    $('copyIndelBreakdownBtn').onclick = () => copyTsv(
      ['sample', 'scope', 'pure_del_pct', 'pure_ins_pct', 'del_ins_pct', 'any_del_pct', 'any_ins_pct', 'total_indel_pct', 'frameshift_pct', 'del_to_ins_ratio'],
      indelSamples.map((s) => {
        const ind = s.qc.indelSummary[indelScopeKey] || s.qc.indelSummary.full;
        return [labelFor(s.sample), indelScopeLabel, ind.pureDeletionPct.toFixed(3), ind.pureInsertionPct.toFixed(3), ind.complexDelInsPct.toFixed(3), ind.anyDeletionPct.toFixed(3), ind.anyInsertionPct.toFixed(3), ind.anyIndelPct.toFixed(3), ind.frameshiftOfIndelPct.toFixed(2), ind.delToInsRatio != null ? ind.delToInsRatio.toFixed(3) : ''];
      }), $('copyIndelBreakdownBtn')
    );
  }
  if ($('copyExpectedBtn') && expectedSummary) {
    $('copyExpectedBtn').onclick = () => copyTsv(
      ['sample', 'peak_target_pct', 'top_position', 'pooled_target_pct', 'ci95_low_pct', 'ci95_high_pct', 'expected_reads', 'covered_target_reads'],
      expectedSummary.rows.filter((r) => visibleIdSet.has(r.rawSample)).map((r) => {
        const ci = r.denominator > 0 ? wilsonCI95(r.expectedReads, r.denominator) : null;
        return [r.sample, r.peakPercent.toFixed(3), r.topPosition ? `${r.topPosition.position}${r.topPosition.refBase}` : '', r.denominator > 0 ? r.percent.toFixed(3) : '', ci ? ci.pctLow.toFixed(3) : '', ci ? ci.pctHigh.toFixed(3) : '', r.expectedReads, r.denominator];
      }), $('copyExpectedBtn')
    );
  }
  if ($('copyBePurityBtn') && beSamples.length) {
    $('copyBePurityBtn').onclick = () => copyTsv(
      ['sample', 'edit', 'pure_expected_pct', 'expected_with_byproduct_pct', 'byproduct_only_pct', 'unedited_pct', 'product_purity_pct'],
      beSamples.map((s) => {
        const be = s.qc.baseEditPurity;
        return [labelFor(s.sample), be.label, be.expectedPurePct.toFixed(3), be.expectedWithByproductPct.toFixed(3), be.byproductOnlyPct.toFixed(3), be.uneditedScopePct.toFixed(3), be.productPurityPct.toFixed(2)];
      }), $('copyBePurityBtn')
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
  const minDepth = Number(site.settings.minDepth) || 0;
  const list = filterAndOrderSamples(site, site.samples);
  const rows = list.map((sample) => `
    <tr class="${minDepth > 0 && sample.qc.alignedReads < minDepth ? 'low-depth-row' : ''}">
      <td class="sticky-col"><strong>${escapeHtml(labelFor(sample.sample))}</strong></td>
      <td>${depthStatusPill(sample.qc.alignedReads, minDepth)}</td>
      <td class="num">${formatInt(sample.qc.parsedRecords)}</td>
      <td class="num">${formatInt(sample.qc.passedReads)}</td>
      <td class="num"><strong>${formatInt(sample.qc.alignedReads)}</strong></td>
      <td class="num">${formatInt(sample.qc.lowIdentityReads)}</td>
      <td class="num">${formatInt(sample.qc.lowCoverageReads || 0)}</td>
      <td class="num">${formatInt(sample.qc.droppedQuality)}</td>
      <td class="num">${formatInt(sample.qc.droppedShort)}</td>
      <td class="num">${formatInt(sample.qc.droppedN)}</td>
      <td class="num">${formatInt(sample.qc.pairedReads || 0)}</td>
      <td class="num">${formatInt(sample.qc.joinedPairs || 0)}</td>
      <td class="num">${formatInt(sample.qc.noIndelReads)}</td>
      <td class="num">${formatInt(sample.qc.frameshiftIndelReads || 0)}</td>
      <td>${sample.qc.readLimitReached ? '<span class="status-pill warn">Limited</span>' : '<span class="status-pill good">Full</span>'}</td>
    </tr>
  `).join('');
  els.tabBody.innerHTML = `
    <div>
      <div class="section-toolbar">
        <h3>${escapeHtml(t('secQcAccounting'))} <span class="scope-note">${list.length} / ${site.samples.length}</span></h3>
        <button class="btn compact" id="copyQcBtn" type="button">${escapeHtml(t('copyExcel'))}</button>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr>
            <th class="sticky-col">Sample</th><th>Depth</th><th class="num">Parsed</th><th class="num">QC-passed</th><th class="num">Aligned</th>
            <th class="num">Low id</th><th class="num">Low cov</th><th class="num">Low Q</th><th class="num">Short</th><th class="num">N drop</th>
            <th class="num">Paired</th><th class="num">Joined</th><th class="num">No-indel</th><th class="num">Frameshift</th><th>Limit</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
  $('copyQcBtn').onclick = () => copyTsv(
    ['sample', 'parsed', 'passed', 'aligned', 'low_id', 'low_cov', 'low_q', 'short', 'n_drop', 'paired', 'joined', 'no_indel', 'frameshift'],
    list.map((s) => [labelFor(s.sample), s.qc.parsedRecords, s.qc.passedReads, s.qc.alignedReads, s.qc.lowIdentityReads, s.qc.lowCoverageReads || 0, s.qc.droppedQuality, s.qc.droppedShort, s.qc.droppedN, s.qc.pairedReads || 0, s.qc.joinedPairs || 0, s.qc.noIndelReads, s.qc.frameshiftIndelReads || 0]),
    $('copyQcBtn')
  );
}

function renderMutationTab() {
  const site = currentSite();
  if (state.mutationFilterSample && !site.samples.some((s) => s.sample === state.mutationFilterSample)) state.mutationFilterSample = '';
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
      <td class="sticky-col"><strong>${escapeHtml(labelFor(row.sample))}</strong></td>
      <td class="num">${row.position}</td>
      <td class="dna-mono">${escapeHtml(row.refBase)}</td>
      <td class="num">${formatInt(row.substitutionReads)}</td>
      <td class="num">${formatInt(row.deletionReads)}</td>
      <td class="num">${formatInt(row.insertionReads)}</td>
      ${isPrimeSite ? `<td class="num">${formatInt(row.intendedEditReads || 0)}</td><td class="num">${formatInt(row.unwantedEditReads || 0)}</td>` : ''}
      <td class="num">${formatInt(row.displayReads)}</td>
      <td class="num">${formatInt(row.denominator)}</td>
      <td class="num"><strong>${formatPct(row.percent, 2)}%</strong></td>
    </tr>
  `).join('');
  els.tabBody.innerHTML = `
    <div>
      <div class="section-toolbar">
        <div class="filter-group">
          <select id="mutSampleFilter" class="ctrl-select" aria-label="Filter positions by sample">${sampleOptions}</select>
          <label class="check-row"><input id="mutTargetOnly" type="checkbox" ${state.mutationTargetOnly ? 'checked' : ''}><span>Target positions only</span></label>
        </div>
        <span class="scope-note">Showing ${Math.min(filtered.length, 1200)} of ${formatInt(filtered.length)} rows</span>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr>
            <th class="sticky-col">Sample</th><th class="num">Pos</th><th>Ref</th><th class="num">Sub</th><th class="num">Del</th><th class="num">Ins</th>
            ${isPrimeSite ? '<th class="num">Intended</th><th class="num">Unwanted</th>' : ''}
            <th class="num">Signal</th><th class="num">Denom</th><th class="num">%</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
  $('mutSampleFilter').onchange = (e) => { state.mutationFilterSample = e.target.value; renderMutationTab(); };
  $('mutTargetOnly').onchange = (e) => { state.mutationTargetOnly = e.target.checked; renderMutationTab(); };
}

function classifyAlleleTag(allele, site) {
  const pm = site.settings.primeModel;
  if (pm && pm.intendedEdits && pm.intendedEdits.length) {
    const details = classifyReadPrimeDetails(
      { items: allele.edits || [], coveredStart: allele.coveredStart, coveredEnd: allele.coveredEnd, nPositions: allele.nPositions || [] },
      pm,
      site.reference.length
    );
    const out = details ? details.outcome : 'unedited';
    if (out === 'pureIntended') return '<span class="status-pill good">Pure PE</span>';
    if (out === 'intendedWithUnwanted') return '<span class="status-pill warn">PE + Unw</span>';
    if (out === 'partialIntended' || out === 'partialIntendedWithUnwanted') return '<span class="status-pill violet">Partial</span>';
    if (out === 'unwantedIndel') return '<span class="status-pill bad">Unw Indel</span>';
    if (out === 'unwantedSub') return '<span class="status-pill muted">Unw Sub</span>';
    if (out === 'uncovered') return '<span class="status-pill muted">Uncovered</span>';
    return '<span class="status-pill muted">WT</span>';
  }
  if (!allele.edits || !allele.edits.length) return '<span class="status-pill muted">WT</span>';
  if (allele.hasIndel) return '<span class="status-pill warn">Indel</span>';
  return '<span class="status-pill info">Sub</span>';
}

function buildHtmlAlleleStrip(allele, site, range) {
  const targets = site.settings.targets || new Set();
  const cells = projectAlleleWindow(allele, site.reference, range);
  let out = '<span class="allele-strip">';
  cells.forEach((cell, idx) => {
    if (idx === 0 && cell.insertionBefore) {
      const insTxt = cell.insertionBefore.length <= 10 ? `+${cell.insertionBefore}` : `+${cell.insertionBefore.length}bp`;
      out += `<span class="ab-ins" title="ins${range.start - 1}:${escapeHtml(cell.insertionBefore)}">${escapeHtml(insTxt)}</span>`;
    }
    const isUncov = cell.status === 'uncovered' || cell.displayBase === ' ';
    const cls = cell.status === 'sub' ? 'ab-sub' : cell.status === 'del' ? 'ab-del' : cell.status === 'n' ? 'ab-n' : isUncov ? 'ab-uncov' : 'ab-wt';
    const tgtCls = targets.has(cell.pos) ? ' ab-target' : '';
    const ch = cell.displayBase === ' ' ? '·' : cell.displayBase;
    out += `<span class="${cls}${tgtCls}" title="Pos ${cell.pos} (Ref ${escapeHtml(cell.refBase)})">${escapeHtml(ch)}</span>`;
    if (cell.insertionAfter) {
      const insTxt = cell.insertionAfter.length <= 10 ? `+${cell.insertionAfter}` : `+${cell.insertionAfter.length}bp`;
      out += `<span class="ab-ins" title="ins${cell.pos}:${escapeHtml(cell.insertionAfter)}">${escapeHtml(insTxt)}</span>`;
    }
  });
  out += '</span>';
  return out;
}

function renderAlleleTab() {
  const site = currentSite();
  const samples = site.samples;
  if (!state.selectedSample || !samples.some((s) => s.sample === state.selectedSample)) {
    state.selectedSample = samples[0] ? samples[0].sample : '';
  }
  const current = samples.find((s) => s.sample === state.selectedSample);
  const options = samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${s.sample === state.selectedSample ? 'selected' : ''}>${escapeHtml(labelFor(s.sample))} (${formatInt(s.qc.alignedReads)}x)</option>`).join('');
  const previewSvg = current ? buildAlleleReportSvg(site, current, { labelFor, topN: state.alleleTopN, padding: state.allelePadding }) : '';
  const range = alleleReportRange(site, state.allelePadding);

  const rows = current ? current.alleles.slice(0, 100).map((row) => `
    <tr>
      <td>${classifyAlleleTag(row, site)}</td>
      <td>${buildHtmlAlleleStrip(row, site, range)}</td>
      <td class="num"><strong>${formatPct(row.ratio * 100, 2)}%</strong></td>
      <td class="num">${formatInt(row.nReads)}</td>
      <td class="dna-mono">${escapeHtml(clip(row.editSignature || 'WT', 48))}</td>
    </tr>
  `).join('') : '';

  els.tabBody.innerHTML = `
    <div>
      <div class="section-toolbar">
        <div class="filter-group">
          <select id="alleleSampleSelect" class="ctrl-select" aria-label="Select sample for allele spectrum">${options}</select>
          <select id="alleleTopNSelect" class="ctrl-select" aria-label="Maximum alleles shown">
            <option value="12" ${state.alleleTopN === 12 ? 'selected' : ''}>Top 12 alleles</option>
            <option value="20" ${state.alleleTopN === 20 ? 'selected' : ''}>Top 20 alleles</option>
            <option value="30" ${state.alleleTopN === 30 ? 'selected' : ''}>Top 30 alleles</option>
          </select>
          <select id="allelePadSelect" class="ctrl-select" aria-label="Allele window padding">
            <option value="8" ${state.allelePadding === 8 ? 'selected' : ''}>Window ±8 bp</option>
            <option value="15" ${state.allelePadding === 15 ? 'selected' : ''}>Window ±15 bp</option>
          </select>
        </div>
        <details class="menu">
          <summary class="btn compact">${escapeHtml(t('exportMenu'))}</summary>
          <div class="menu-panel">
            <button class="menu-item" id="alleleReportSampleBtn" type="button">Allele report SVG</button>
            <button class="menu-item" id="alleleReportPngBtn" type="button">Allele report PNG</button>
            <button class="menu-item" id="alleleCsvSampleBtn" type="button">Sample alleles CSV</button>
          </div>
        </details>
      </div>
      ${previewSvg ? `<div class="svg-preview-box" style="margin-bottom:12px">${previewSvg}</div>` : ''}
      <div class="table-scroll">
        <table>
          <thead><tr><th>Outcome</th><th>Aligned window (${range.start}-${range.end} bp)</th><th class="num">%</th><th class="num">Reads</th><th>Edits</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;

  $('alleleSampleSelect').onchange = (e) => { state.selectedSample = e.target.value; renderAlleleTab(); };
  $('alleleTopNSelect').onchange = (e) => { state.alleleTopN = Number(e.target.value) || 12; renderAlleleTab(); };
  $('allelePadSelect').onchange = (e) => { state.allelePadding = Number(e.target.value) || 8; renderAlleleTab(); };
  $('alleleReportSampleBtn').onclick = () => current && previewSvg && download(`allele_report_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.svg`, previewSvg, 'image/svg+xml;charset=utf-8');
  $('alleleReportPngBtn').onclick = () => current && previewSvg && exportSvgStringAsPng(previewSvg, `allele_report_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.png`);
  $('alleleCsvSampleBtn').onclick = () => {
    if (!current) return;
    const singleRun = { alleleRows: current.alleles.map((a) => ({ ...a, site: site.siteName })) };
    download(`allele_spectrum_${safeFileName(site.siteName)}_${safeFileName(labelFor(current.sample))}.csv`, buildAlleleCsv(singleRun, labelFor), 'text/csv;charset=utf-8');
  };
}

function renderChartsTab() {
  const site = currentSite();
  const samples = site.samples;
  const minDepth = Number(site.settings.minDepth) || 0;
  if (!state.selectedSample || !samples.some((s) => s.sample === state.selectedSample)) {
    state.selectedSample = samples[0] ? samples[0].sample : '';
  }
  const current = samples.find((s) => s.sample === state.selectedSample);
  const chartsHasScoped = Boolean(current?.qc?.indelSummary?.hasScopedWindow);
  const scopeKey = (state.indelScope === 'full' || !chartsHasScoped) ? 'full' : 'scoped';
  const options = samples.map((s) => `<option value="${escapeHtml(s.sample)}" ${s.sample === state.selectedSample ? 'selected' : ''}>${escapeHtml(labelFor(s.sample))} (${formatInt(s.qc.alignedReads)}x)</option>`).join('');

  const peSummarySvg = buildPrimeOutcomeSummarySvg(site, {
    labelFor,
    minDepth,
    hideLowDepth: state.hideLowDepth,
    sortByPure: state.primeChartSortByPure,
    maxRows: state.primeChartMaxRows
  });
  const delInsSvg = current ? buildDelInsProfileSvg(site, current, { labelFor, fullRange: scopeKey === 'full' }) : '';
  const baseCompSvg = current ? buildBaseCompositionSvg(site, current, { labelFor }) : '';
  const indelSvg = current ? buildIndelDistributionSvg(site, current, { labelFor, scope: scopeKey }) : '';

  const indBucket = current?.qc?.indelSummary ? (current.qc.indelSummary[scopeKey] || current.qc.indelSummary.full) : null;
  const indScopeName = scopeKey === 'full' ? t('scopeFull') : (current?.qc?.indelSummary?.scopeLabel || t('scopeWindow'));
  const renderEventRows = (events, emptyMsg) => (events && events.length
    ? events.map((ev) => `<tr><td class="dna-mono"><strong>${escapeHtml(ev.label)}</strong>${ev.isIntended ? ' <span class="status-pill good">Intended</span>' : ''}</td><td class="num">${ev.type === 'deletion' ? `-${ev.length}` : `+${ev.length}`} bp</td><td class="num">${formatInt(ev.reads)}</td><td class="num"><strong>${formatPct(ev.pct, 2)}%</strong></td></tr>`).join('')
    : `<tr><td colspan="4" class="hint">${emptyMsg}</td></tr>`);

  els.tabBody.innerHTML = `
    ${peSummarySvg ? `
    <div>
      <div class="section-toolbar">
        <h3>${escapeHtml(t('secPeChart'))}</h3>
        <div class="filter-group">
          <div class="segmented" role="radiogroup" aria-label="Sort PE chart">
            <button class="seg-opt ${!state.primeChartSortByPure ? 'active' : ''}" type="button" role="radio" aria-checked="${!state.primeChartSortByPure ? 'true' : 'false'}" data-pe-sort="sample">${escapeHtml(t('sortSample'))}</button>
            <button class="seg-opt ${state.primeChartSortByPure ? 'active' : ''}" type="button" role="radio" aria-checked="${state.primeChartSortByPure ? 'true' : 'false'}" data-pe-sort="pure">${escapeHtml(t('sortPurePe'))}</button>
          </div>
          <label class="check-row"><input id="chartsHideLowCheck" type="checkbox" ${minDepth > 0 && state.hideLowDepth ? 'checked' : ''} ${minDepth <= 0 ? 'disabled' : ''}><span>${escapeHtml(t('hideLowDepth', formatInt(minDepth || 100)))}</span></label>
          <select id="peMaxRowsSelect" class="ctrl-select" aria-label="Rows shown">
            <option value="24" ${state.primeChartMaxRows === 24 ? 'selected' : ''}>${escapeHtml(t('showTop24'))}</option>
            <option value="48" ${state.primeChartMaxRows === 48 ? 'selected' : ''}>${escapeHtml(t('showTop48'))}</option>
            <option value="0" ${state.primeChartMaxRows === 0 ? 'selected' : ''}>${escapeHtml(t('showAll'))}</option>
          </select>
          <details class="menu">
            <summary class="btn compact">${escapeHtml(t('exportMenu'))}</summary>
            <div class="menu-panel">
              <button class="menu-item" id="peSummarySvgBtn" type="button">PE summary SVG</button>
              <button class="menu-item" id="peSummaryPngBtn" type="button">PE summary PNG</button>
            </div>
          </details>
        </div>
      </div>
      <div class="svg-preview-box">${peSummarySvg}</div>
    </div>` : ''}

    <div>
      <div class="section-toolbar">
        <div class="filter-group">
          <select id="chartsSampleSelect" class="ctrl-select" aria-label="Select sample for charts">${options}</select>
          <div class="segmented" role="radiogroup" aria-label="Indel chart scope">
            <button class="seg-opt ${scopeKey === 'scoped' ? 'active' : ''}" type="button" role="radio" aria-checked="${scopeKey === 'scoped' ? 'true' : 'false'}" data-chart-scope="scoped" ${chartsHasScoped ? '' : 'disabled'}>${escapeHtml(t('scopeWindow'))}</button>
            <button class="seg-opt ${scopeKey === 'full' ? 'active' : ''}" type="button" role="radio" aria-checked="${scopeKey === 'full' ? 'true' : 'false'}" data-chart-scope="full">${escapeHtml(t('scopeFull'))}</button>
          </div>
        </div>
        <details class="menu">
          <summary class="btn compact">${escapeHtml(t('exportMenu'))}</summary>
          <div class="menu-panel">
            <button class="menu-item" id="delInsSvgBtn" type="button">Del/Ins profile SVG</button>
            <button class="menu-item" id="delInsPngBtn" type="button">Del/Ins profile PNG</button>
            <div class="menu-divider"></div>
            <button class="menu-item" id="baseCompSvgBtn" type="button">Base composition SVG</button>
            <button class="menu-item" id="baseCompPngBtn" type="button">Base composition PNG</button>
            <div class="menu-divider"></div>
            <button class="menu-item" id="indelSvgBtn" type="button">Indel distribution SVG</button>
            <button class="menu-item" id="indelPngBtn" type="button">Indel distribution PNG</button>
          </div>
        </details>
      </div>
      <div style="display:grid;gap:12px">
        <div class="svg-preview-box">${delInsSvg || '<p class="hint">No deletion/insertion profile data.</p>'}</div>
        <div class="svg-preview-box">${baseCompSvg || '<p class="hint">No position data.</p>'}</div>
        <div class="svg-preview-box">${indelSvg || '<p class="hint">No indel distribution data.</p>'}</div>
      </div>
    </div>

    ${indBucket ? `
    <div>
      <div class="section-toolbar">
        <h3>${escapeHtml(t('secTopIndelEvents'))} <span class="scope-note">${escapeHtml(labelFor(current.sample))} · ${escapeHtml(indScopeName)}</span></h3>
        <button class="btn compact" id="copyIndelEventsBtn" type="button">${escapeHtml(t('copyExcel'))}</button>
      </div>
      <div class="inline-2">
        <div class="table-scroll">
          <table>
            <thead><tr><th>Top deletions</th><th class="num">Size</th><th class="num">Reads</th><th class="num">%</th></tr></thead>
            <tbody>${renderEventRows(indBucket.topDeletions, 'No deletions in scope.')}</tbody>
          </table>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Top insertions</th><th class="num">Size</th><th class="num">Reads</th><th class="num">%</th></tr></thead>
            <tbody>${renderEventRows(indBucket.topInsertions, 'No insertions in scope.')}</tbody>
          </table>
        </div>
      </div>
    </div>` : ''}
  `;

  if ($('peSummarySvgBtn')) $('peSummarySvgBtn').onclick = () => peSummarySvg && download(`prime_editing_summary_${safeFileName(site.siteName)}.svg`, peSummarySvg, 'image/svg+xml;charset=utf-8');
  if ($('peSummaryPngBtn')) $('peSummaryPngBtn').onclick = () => peSummarySvg && exportSvgStringAsPng(peSummarySvg, `prime_editing_summary_${safeFileName(site.siteName)}.png`);
  if ($('chartsHideLowCheck')) $('chartsHideLowCheck').onchange = (e) => { state.hideLowDepth = e.target.checked; renderFigure(); renderChartsTab(); };
  if ($('peMaxRowsSelect')) $('peMaxRowsSelect').onchange = (e) => { state.primeChartMaxRows = Number(e.target.value) || 0; renderChartsTab(); };
  $('chartsSampleSelect').onchange = (e) => { state.selectedSample = e.target.value; renderChartsTab(); };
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

function parseBatchRenameText(rawText, samples) {
  const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const sampleById = new Map(samples.map((s) => [s.sample.toLowerCase(), s.sample]));
  const hasTabMap = lines.some((l) => l.includes('\t'));
  const mapping = new Map();
  if (hasTabMap) {
    for (const line of lines) {
      const [idRaw, ...rest] = line.split('\t');
      const id = String(idRaw || '').trim().toLowerCase();
      const lbl = rest.join(' ').trim();
      if (id && lbl && sampleById.has(id)) {
        mapping.set(sampleById.get(id), lbl);
      }
    }
    return { mode: 'map', mapping };
  }
  samples.forEach((sample, idx) => {
    if (idx < lines.length && lines[idx]) mapping.set(sample.sample, lines[idx]);
  });
  return { mode: 'order', mapping };
}

function renderSamplesTab() {
  const site = currentSite();
  const rows = site.samples.map((sample) => `
    <div class="sample-editor">
      <div>
        <strong>${escapeHtml(sample.sample)}</strong>
        <small>${formatInt(sample.qc.alignedReads)} aligned · max ${formatPct(sample.maxPercent, 1)}%</small>
      </div>
      <input data-label-sample="${escapeHtml(sample.sample)}" value="${escapeHtml(labelFor(sample.sample))}" aria-label="Label for ${escapeHtml(sample.sample)}">
    </div>
  `).join('');
  els.tabBody.innerHTML = `
    <div class="batch-rename-box">
      <div class="section-toolbar" style="margin:0">
        <h3>${escapeHtml(t('batchRenameTitle'))}</h3>
        <div class="filter-group">
          <button class="btn compact primary" id="applyBatchLabelsBtn" type="button">${escapeHtml(t('applyLabels'))}</button>
          <button class="btn compact subtle" id="resetLabelsBtn" type="button">${escapeHtml(t('resetLabels'))}</button>
        </div>
      </div>
      <p class="hint">${escapeHtml(t('batchRenameHint'))} ${escapeHtml(t('labelsKeptNotice'))}</p>
      <textarea id="batchLabelInput" placeholder="${escapeHtml(t('batchRenamePh'))}"></textarea>
      <p class="hint accent" id="batchPreviewHint"></p>
    </div>
    <div class="sample-list">${rows}</div>
  `;
  const inputEl = $('batchLabelInput');
  const previewEl = $('batchPreviewHint');
  inputEl.oninput = () => {
    const res = parseBatchRenameText(inputEl.value, site.samples);
    previewEl.textContent = res.mapping.size
      ? `Preview: ${res.mapping.size} / ${site.samples.length} sample(s) matched (${res.mode === 'map' ? 'SampleID->Label map' : 'line order'}).`
      : '';
  };
  $('applyBatchLabelsBtn').onclick = () => {
    const res = parseBatchRenameText(inputEl.value, site.samples);
    if (res.mapping.size) {
      for (const [k, v] of res.mapping.entries()) state.labels.set(k, v);
      syncRunDerivedRows();
      renderSummary();
      renderFigure();
      renderSamplesTab();
      addLog(`Applied ${res.mapping.size} sample label(s).`, 'ok');
    }
  };
  $('resetLabelsBtn').onclick = () => {
    site.samples.forEach((s) => state.labels.delete(s.sample));
    syncRunDerivedRows();
    renderSummary();
    renderFigure();
    renderSamplesTab();
    addLog('Restored original sample IDs.', 'info');
  };
}

function renderExportTab() {
  const hasPe = Boolean(currentSite()?.samples?.some((s) => s.qc.primeSummary));
  els.tabBody.innerHTML = `
    <div class="export-group">
      <h3>${escapeHtml(t('expGroupQuick'))}</h3>
      <div class="export-grid">
        <button class="export-card-btn primary" data-export="zip" type="button">
          <strong>Download All (.zip)</strong>
          <span>Excel-safe UTF-8 CSVs, SVGs, JSON &amp; HTML report</span>
        </button>
        <button class="export-card-btn" data-export="sample-summary" type="button">
          <strong>sample_summary.csv</strong>
          <span>1 row per sample (BE, PE, indels, Wilson 95% CI)</span>
        </button>
        <button class="export-card-btn" id="exportCopyMatrixBtn" type="button">
          <strong>${escapeHtml(t('copyTargetMatrix'))}</strong>
          <span>Sample x target position % table to clipboard</span>
        </button>
      </div>
    </div>

    <div class="export-group">
      <h3>${escapeHtml(t('expGroupFigures'))}</h3>
      <div class="export-grid">
        <button class="export-card-btn" data-export="current-svg" type="button"><strong>Heatmap SVG (current view)</strong><span>Honors active window crop &amp; Bg control</span></button>
        <button class="export-card-btn" data-export="current-png" type="button"><strong>Heatmap PNG (current view)</strong><span>High-DPI crisp PNG of current view</span></button>
        <button class="export-card-btn" data-export="svg" type="button"><strong>Full-amplicon Heatmap SVG</strong><span>Complete reference sequence vector</span></button>
        ${hasPe ? '<button class="export-card-btn" data-export="prime-svg" type="button"><strong>Prime Efficiency SVG</strong><span>Stacked pure PE / indel / sub summary with n</span></button>' : ''}
        <button class="export-card-btn" data-export="html-report" type="button"><strong>Interactive HTML Report</strong><span>Self-contained single-file shareable report</span></button>
      </div>
    </div>

    <div class="export-group">
      <h3>${escapeHtml(t('expGroupTables'))}</h3>
      <div class="export-grid">
        <button class="export-card-btn" data-export="mutation" type="button"><strong>processed_mutation_table.csv</strong><span>Per-sample per-position base &amp; indel counts</span></button>
        <button class="export-card-btn" data-export="target" type="button"><strong>target_window_table.csv</strong><span>Target-position filtered rows</span></button>
        <button class="export-card-btn" data-export="conversion" type="button"><strong>substitution_matrix.csv</strong><span>All 12 base-to-base conversion rates</span></button>
        <button class="export-card-btn" data-export="allele" type="button"><strong>allele_spectrum_table.csv</strong><span>Unique aligned alleles &amp; edit signatures</span></button>
        <button class="export-card-btn" data-export="indel-events" type="button"><strong>indel_events_table.csv</strong><span>Top deletion &amp; insertion events</span></button>
        <button class="export-card-btn" data-export="qc" type="button"><strong>qc_read_counts.csv</strong><span>Full read accounting &amp; PE join stats</span></button>
        <button class="export-card-btn" data-export="summary-json" type="button"><strong>amplicon_run_summary.json</strong><span>Machine-readable reproducibility ledger</span></button>
        <button class="export-card-btn" data-export="report" type="button"><strong>Methods + QC (.md)</strong><span>Markdown methods &amp; summary</span></button>
        <button class="export-card-btn" data-export="setting-template" type="button"><strong>Setting CSV template</strong><span>Multi-site assay configuration template</span></button>
      </div>
    </div>

    <details class="accordion">
      <summary><span class="acc-title">${escapeHtml(t('expGroupLegacy'))}</span></summary>
      <div class="acc-body">
        <div class="callout warn"><div>${escapeHtml(t('expLegacyWarn'))}</div></div>
        <div class="export-grid">
          <button class="export-card-btn" data-export="legacy-summary" type="button"><strong>summary.mutations.csv</strong><span>C/G non-indel substitutions only</span></button>
          <button class="export-card-btn" data-export="legacy-per-pos" type="button"><strong>summary.nonX_per_pos.mutations.csv</strong><span>Non-indel per-position substitution counts</span></button>
        </div>
      </div>
    </details>
  `;
  if ($('exportCopyMatrixBtn')) {
    $('exportCopyMatrixBtn').onclick = () => {
      const site = currentSite();
      const minDepth = Number(site.settings.minDepth) || 0;
      const mat = buildTargetMatrixData(site, labelFor, {
        minDepth,
        hideLowDepth: minDepth > 0 && state.hideLowDepth,
        useExpected: Boolean(site.settings.expectedEdit && site.settings.signalMode === 'expected')
      });
      copyTsv(mat.header, mat.rows, $('exportCopyMatrixBtn'));
    };
  }
}

// ---------------------------------------------------------------------------
// Downloads, UTF-8 BOM Excel Safety & ZIP Packaging
// ---------------------------------------------------------------------------

function withCsvBom(name, data) {
  if (typeof data === 'string' && /\.csv$/i.test(name) && !data.startsWith('\uFEFF')) {
    return '\uFEFF' + data;
  }
  return data;
}

function download(name, data, type) {
  const payload = withCsvBom(name, data);
  const blob = payload instanceof Blob ? payload : new Blob([payload], { type: type || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportSvgStringAsPng(svg, filename) {
  if (!svg) return;
  const widthMatch = svg.match(/width="(\d+(?:\.\d+)?)"/);
  const heightMatch = svg.match(/height="(\d+(?:\.\d+)?)"/);
  const target = computePngCanvasSize(widthMatch ? Number(widthMatch[1]) : 1200, heightMatch ? Number(heightMatch[1]) : 500, 2);
  const image = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) { URL.revokeObjectURL(url); addLog('PNG export failed (canvas unavailable).', 'warn'); return; }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((png) => {
      if (png) download(filename, png, 'image/png');
      else addLog('PNG conversion failed.', 'warn');
      URL.revokeObjectURL(url);
    }, 'image/png');
  };
  image.onerror = () => { URL.revokeObjectURL(url); addLog('PNG conversion failed.', 'bad'); };
  image.src = url;
}

function exportVisiblePng() {
  const site = currentSite();
  if (!site) return;
  const svgEl = els.figureWrap.querySelector('.figure-canvas svg');
  const svg = buildSvgFigure(site, currentFigureOptions());
  if (!svgEl || !svg) return;
  const wrapRect = els.figureWrap.getBoundingClientRect();
  const svgRect = svgEl.getBoundingClientRect();
  const naturalWidth = Number(svgEl.getAttribute('width')) || svgRect.width;
  const naturalHeight = Number(svgEl.getAttribute('height')) || svgRect.height;
  const left = Math.max(wrapRect.left, svgRect.left);
  const top = Math.max(wrapRect.top, svgRect.top);
  const right = Math.min(wrapRect.right, svgRect.right);
  const bottom = Math.min(wrapRect.bottom, svgRect.bottom);
  const visibleW = Math.max(0, right - left);
  const visibleH = Math.max(0, bottom - top);
  if (!visibleW || !visibleH || !svgRect.width || !svgRect.height) return;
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
    if (!ctx) { URL.revokeObjectURL(url); return; }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((png) => {
      if (png) download('amplicon_mutation_heatmap_visible.png', png, 'image/png');
      URL.revokeObjectURL(url);
    }, 'image/png');
  };
  image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
}

function buildAllResultsZipEntries(run) {
  const active = currentSite();
  const figOpts = {
    labelFor,
    sortByMax: state.sortByMax,
    cropMode: 'full',
    scaleMax: Number(els.scaleSelect?.value ?? 50),
    hideLowDepth: state.hideLowDepth
  };
  const sites = getRunSites(run);
  const usedNames = new Set();
  const svgEntries = [];
  const primeSvgNames = [];
  const allocName = (baseName) => {
    let fileName = baseName;
    if (usedNames.has(fileName.toLowerCase())) {
      let c = 2;
      const dot = fileName.lastIndexOf('.');
      const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
      const ext = dot > 0 ? fileName.slice(dot) : '';
      while (usedNames.has(`${stem}_${c}${ext}`.toLowerCase())) c += 1;
      fileName = `${stem}_${c}${ext}`;
    }
    usedNames.add(fileName.toLowerCase());
    return fileName;
  };

  sites.forEach((site) => {
    const svg = buildSvgFigure(site, { ...figOpts, controlSample: currentControlSample(site) || undefined });
    if (svg) {
      svgEntries.push({ name: allocName(sites.length > 1 ? `amplicon_mutation_heatmap_${safeFileName(site.siteName)}.svg` : 'amplicon_mutation_heatmap.svg'), data: svg });
    }
    const peSvg = buildPrimeOutcomeSummarySvg(site, { labelFor, minDepth: site.settings.minDepth, hideLowDepth: state.hideLowDepth });
    if (peSvg) {
      const peFileName = allocName(sites.length > 1 ? `prime_editing_summary_${safeFileName(site.siteName)}.svg` : 'prime_editing_summary.svg');
      primeSvgNames.push(peFileName);
      svgEntries.push({ name: peFileName, data: peSvg });
    }
  });

  const perSiteLegacyEntries = [];
  if (sites.length > 1 && new Set(sites.map((s) => s.reference)).size > 1) {
    sites.forEach((site) => {
      perSiteLegacyEntries.push({
        name: allocName(`summary.nonX_per_pos.mutations_${safeFileName(site.siteName)}.csv`),
        data: withCsvBom('x.csv', buildLegacyPerPositionMutationCsv({ sites: [site] }))
      });
    });
  }

  const figureSvgs = svgEntries.filter((e) => !primeSvgNames.includes(e.name)).map((e) => e.name);
  const summaryOutputs = {
    figureSvg: figureSvgs[0] || null,
    figureSvgs,
    indelEventsTable: 'indel_events_table.csv',
    figurePng: null
  };
  if (primeSvgNames.length) summaryOutputs.primeSummarySvgs = primeSvgNames;
  if (perSiteLegacyEntries.length) summaryOutputs.legacyPerPositionBySite = perSiteLegacyEntries.map((e) => e.name);

  const rawEntries = [
    { name: 'sample_summary.csv', data: buildSampleSummaryCsv(run, labelFor) },
    { name: 'processed_mutation_table.csv', data: buildMutationCsv(run, labelFor) },
    { name: 'target_window_table.csv', data: buildTargetCsv(run, labelFor) },
    { name: 'substitution_matrix.csv', data: buildConversionCsv(run, labelFor) },
    { name: 'allele_spectrum_table.csv', data: buildAlleleCsv(run, labelFor) },
    { name: 'indel_events_table.csv', data: buildIndelEventsCsv(run, labelFor, state.indelScope) },
    { name: 'summary.mutations.csv', data: buildLegacyMutationSummaryCsv(run) },
    { name: 'summary.nonX_per_pos.mutations.csv', data: buildLegacyPerPositionMutationCsv(run) },
    ...perSiteLegacyEntries,
    { name: 'qc_read_counts.csv', data: buildQcCsv(run, labelFor) },
    { name: 'amplicon_run_summary.json', data: buildSummaryJson(run, active, labelFor, { outputs: summaryOutputs, indelScope: state.indelScope }) },
    { name: 'amplicon_run_report.md', data: buildReport(run, active, labelFor, { indelScope: state.indelScope }) },
    { name: 'amplicon_run_report.html', data: buildHtmlReport(run, active, { ...figOpts, controlSample: currentControlSample(active) || undefined, indelScope: state.indelScope }) },
    ...svgEntries
  ];
  return rawEntries.map((entry) => ({ name: entry.name, data: withCsvBom(entry.name, entry.data) }));
}

function exportByKind(kind) {
  if (kind === 'setting-template') {
    download('amplicon_analyzer_setting_template.csv', buildSettingTemplateCsv(), 'text/csv;charset=utf-8');
    addLog('Setting CSV template downloaded.', 'ok');
    return;
  }
  if (!state.results) {
    addLog('Run an analysis first before exporting.', 'warn');
    return;
  }
  const run = state.results;
  const active = currentSite();
  const curFigOpts = currentFigureOptions();
  const fullFigOpts = currentFigureOptions('full');

  if (kind === 'zip') {
    const zipBytes = buildZipBytes(buildAllResultsZipEntries(run));
    const zipName = `${safeFileName(run.runName || 'amplicon_results')}_bundle.zip`;
    download(zipName, new Blob([zipBytes], { type: 'application/zip' }), 'application/zip');
    addLog(`Downloaded ${zipName} (${formatBytes(zipBytes.length)}).`, 'ok');
  } else if (kind === 'current-svg') {
    const svg = buildSvgFigure(active, curFigOpts);
    if (svg) download('amplicon_mutation_heatmap_view.svg', svg, 'image/svg+xml;charset=utf-8');
  } else if (kind === 'current-png') {
    const svg = buildSvgFigure(active, curFigOpts);
    if (svg) exportSvgStringAsPng(svg, 'amplicon_mutation_heatmap_view.png');
  } else if (kind === 'svg' || kind === 'full-svg') {
    const svg = buildSvgFigure(active, fullFigOpts);
    if (svg) download('amplicon_mutation_heatmap.svg', svg, 'image/svg+xml;charset=utf-8');
  } else if (kind === 'png' || kind === 'full-png') {
    const svg = buildSvgFigure(active, fullFigOpts);
    if (svg) exportSvgStringAsPng(svg, 'amplicon_mutation_heatmap.png');
  } else if (kind === 'visible-png') {
    exportVisiblePng();
  } else if (kind === 'prime-svg') {
    const svg = buildPrimeOutcomeSummarySvg(active, { labelFor, minDepth: active.settings.minDepth, hideLowDepth: state.hideLowDepth, sortByPure: state.primeChartSortByPure, maxRows: state.primeChartMaxRows });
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
    download('amplicon_run_report.html', buildHtmlReport(run, active, { ...fullFigOpts, indelScope: state.indelScope }), 'text/html;charset=utf-8');
  }
}

// ---------------------------------------------------------------------------
// Examples (Base Edit Demo, Prime Indel Demo, EMX1 Benchmark) & Reset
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

function makePrimeDemoFastq(sample, ref, edited) {
  const lines = [];
  const delIdx = ref.indexOf('AGCACGTGATGGCAG') + 6; // 0-based index 121 (pos 122-126 = TGATG)
  const scafIns = 'CATCTTGCACCGAGTCGGTGC';
  for (let i = 0; i < sample.reads; i += 1) {
    const r = pseudoRandom(i * 19 + sample.seed);
    let seq = ref;
    let snpIdx = 130; // pos 131 (G) in WT
    if (r < sample.pureRate) {
      seq = edited;
      snpIdx = 125; // shifted -5 bp
    } else if (r < sample.pureRate + sample.scafRate) {
      seq = ref.slice(0, delIdx) + scafIns + ref.slice(delIdx + 5);
      snpIdx = 130 + (scafIns.length - 5); // shifted +16 bp
    } else if (r < sample.pureRate + sample.scafRate + sample.unwDelRate) {
      seq = ref.slice(0, delIdx - 2) + ref.slice(delIdx + 8);
      snpIdx = 130 - 10; // shifted -10 bp
    }
    // Simulate endogenous heterozygous SNP ~20% at WT pos 131 (G>A) inside PE window
    if (pseudoRandom(i * 31 + sample.seed + 7) < 0.21 && snpIdx >= 0 && snpIdx < seq.length && seq[snpIdx] === 'G') {
      seq = replaceAt(seq, snpIdx, 'A');
    }
    lines.push(`@${sample.name}_${i}`, seq, '+', 'I'.repeat(seq.length));
  }
  return lines.join('\n') + '\n';
}

function loadDemo({ autoRun = false } = {}) {
  if (state.processing) return;
  const samples = [
    { name: 'control_R1.fastq', edit16: 0.01, edit19: 0.01, indel: 0.005, reads: 260 },
    { name: 'sample_A_R1.fastq', edit16: 0.42, edit19: 0.23, indel: 0.07, reads: 320 },
    { name: 'sample_B_R1.fastq', edit16: 0.66, edit19: 0.48, indel: 0.12, reads: 320 },
    { name: 'sample_C_R1.fastq', edit16: 0.21, edit19: 0.52, indel: 0.05, reads: 300 }
  ];
  state.files = samples.map((s) => new File([makeDemoFastq(s)], s.name, { type: 'text/plain' }));
  state.results = null;
  state.searchQuery = '';
  state.hideLowDepth = false;
  state.pinnedControlBySite.clear();
  state.lastRunSec = '';
  state.importedExtraSites = [];
  state.importedPrimaryRange = null;
  state.importedSpacerWindow = '';
  state.controlSampleBySite.clear();
  els.runName.value = 'Demo base editing run';
  els.siteName.value = 'Primary site';
  els.referenceSeq.value = DEMO_REF;
  els.targets.value = '16,19,35';
  els.targets.dataset.manualOverride = '';
  els.siteManifest.value = '';
  els.minDepth.value = '100';
  els.readLimit.value = '';
  els.expectedEdit.value = '';
  setAssayTypeUi('custom');
  els.signalMode.value = 'all';
  syncSignalModeOptions('custom');
  updateAdvSummaryMeta();
  renderFiles();
  renderSummary();
  renderDiagnostics();
  renderFigure();
  renderTab();
  addLog('Base editing demo loaded (4 samples).', 'ok');
  if (autoRun) runAnalysis();
}

function loadPrimeDemo({ autoRun = false } = {}) {
  if (state.processing) return;
  const edited = PRIME_DEMO_REF.replace('AGCACGTGATGGCAG', 'AGCACGGCAG');
  const specs = [
    { name: 'HEK3_WT_Ctrl.fastq', pureRate: 0.0, scafRate: 0.0, unwDelRate: 0.01, reads: 400, seed: 11 },
    { name: 'HEK3_PE2_Rep1.fastq', pureRate: 0.28, scafRate: 0.03, unwDelRate: 0.02, reads: 450, seed: 23 },
    { name: 'HEK3_PEmax_MSH6SB.fastq', pureRate: 0.54, scafRate: 0.04, unwDelRate: 0.03, reads: 500, seed: 37 },
    { name: 'HEK3_LowDepth_Well.fastq', pureRate: 0.80, scafRate: 0.0, unwDelRate: 0.0, reads: 25, seed: 51 }
  ];
  state.files = specs.map((s) => new File([makePrimeDemoFastq(s, PRIME_DEMO_REF, edited)], s.name, { type: 'text/plain' }));
  state.results = null;
  state.searchQuery = '';
  state.hideLowDepth = false;
  state.pinnedControlBySite.clear();
  state.lastRunSec = '';
  state.importedExtraSites = [];
  state.importedPrimaryRange = null;
  state.importedSpacerWindow = '';
  state.controlSampleBySite.clear();
  els.runName.value = 'HEK3 -5bp Prime Editing Demo';
  els.siteName.value = 'HEK3_Del5';
  els.referenceSeq.value = PRIME_DEMO_REF;
  els.targets.value = '';
  els.targets.dataset.manualOverride = '';
  els.siteManifest.value = '';
  els.minDepth.value = '100';
  els.readLimit.value = '';
  setAssayTypeUi('prime');
  $('primeEditedSeq').value = edited;
  $('primeWindow').value = '15';
  $('primeIgnore').value = '';
  $('primeScaffold').value = SPCAS9_WT_SCAFFOLD;
  els.signalMode.value = 'intended';
  syncSignalModeOptions('prime');
  updateAdvSummaryMeta();
  renderFiles();
  renderSummary();
  renderDiagnostics();
  renderFigure();
  renderTab();
  addLog('Prime Editing -5 bp demo loaded (includes endogenous SNP & low-depth well).', 'ok');
  if (autoRun) runAnalysis();
}

async function loadPublicBenchmark({ autoRun = false } = {}) {
  if (state.processing) return;
  try {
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
    state.searchQuery = '';
    state.hideLowDepth = false;
    state.lastRunSec = '';
    state.importedExtraSites = [];
    state.importedPrimaryRange = null;
    state.controlSampleBySite.clear();
    state.pinnedControlBySite.clear();
    els.runName.value = PUBLIC_BENCHMARK.name;
    els.siteName.value = 'EMX1';
    els.referenceSeq.value = PUBLIC_BENCHMARK.reference;
    els.targets.value = '135-144';
    els.targets.dataset.manualOverride = '';
    els.siteManifest.value = '';
    els.minDepth.value = '100';
    els.readLimit.value = '25000';
    els.expectedEdit.value = PUBLIC_BENCHMARK.expectedEdit;
    setAssayTypeUi('cas');
    $('casSpacer').value = PUBLIC_BENCHMARK.spacer;
    $('casPam').value = PUBLIC_BENCHMARK.pam;
    state.importedSpacerWindow = PUBLIC_BENCHMARK.spacerWindow;
    els.signalMode.value = 'substitution';
    syncSignalModeOptions('cas');
    updateAdvSummaryMeta();
    renderFiles();
    renderSummary();
    renderDiagnostics();
    renderFigure();
    renderTab();
    addLog('EMX1 benchmark loaded (25,000 reads).', 'ok');
    if (autoRun) runAnalysis();
  } catch (error) {
    addLog(error.message || String(error), 'bad');
  }
}

function clearRun() {
  if (state.processing) return;
  clearTimeout(liveTargetTimer);
  clearTimeout(labelRenderTimer);
  clearTimeout(autosaveTimer);
  state.files = [];
  state.fileListOpen = false;
  state.results = null;
  state.activeTab = 'overview';
  state.overviewSort = { key: 'sample', direction: 'asc' };
  state.searchQuery = '';
  state.hideLowDepth = false;
  state.primeChartSortByPure = true;
  state.primeChartMaxRows = 24;
  state.alleleTopN = 12;
  state.allelePadding = 8;
  state.lastRunSec = '';
  state.importedExtraSites = [];
  state.importedPrimaryRange = null;
  state.importedSpacerWindow = '';
  state.labels.clear();
  state.controlSampleBySite.clear();
  state.pinnedControlBySite.clear();
  state.selectedSample = '';
  state.selectedSiteId = '';
  state.inspectedCell = null;
  state.sortByMax = false;
  state.indelScope = 'scoped';
  state.lastRulerClickPos = null;
  state.mutationFilterSample = '';
  state.mutationTargetOnly = false;
  state.figureView = { scale: 1, fit: true, dragging: false, dragX: 0, dragY: 0, scrollLeft: 0, scrollTop: 0 };
  state.log = [];
  if (els.rulerModal) els.rulerModal.classList.remove('open');
  els.runName.value = 'Amplicon analysis';
  els.siteName.value = 'Primary site';
  els.referenceSeq.value = '';
  els.targets.value = '';
  els.targets.dataset.manualOverride = '';
  els.siteManifest.value = '';
  if (els.presetSelect) els.presetSelect.value = '';
  if (els.routingMode) els.routingMode.value = 'auto';
  setCropModeUi('target20');
  if (els.scaleSelect) els.scaleSelect.value = '50';
  els.minDepth.value = '100';
  els.minQ.value = '20';
  els.minBaseQ.value = '0';
  els.trimQ.value = '0';
  els.minLen.value = '30';
  els.readLimit.value = '';
  els.minIdentity.value = '80';
  els.minCoverage.value = '70';
  els.sampleStart.value = '';
  els.sampleEnd.value = '';
  els.expectedSampleCount.value = '';
  els.expectedEdit.value = '';
  setAssayTypeUi('custom');
  els.signalMode.value = 'all';
  els.dropN.checked = true;
  els.autoPair.checked = true;
  syncSignalModeOptions('custom');
  setProgress(0, '', '', false);
  setDrawerOpen(false);
  updateAdvSummaryMeta();
  renderFiles();
  renderSummary();
  renderDiagnostics();
  renderFigure();
  renderTab();
  renderLog();
  if (window.innerWidth <= 1080) setMobilePane('setup');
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

// ---------------------------------------------------------------------------
// Event Binding & Initialization
// ---------------------------------------------------------------------------

function closeAllMenus(exceptEl = null) {
  document.querySelectorAll('details.menu[open]').forEach((m) => {
    if (m !== exceptEl) m.open = false;
  });
}

function bindEvents() {
  // Topbar examples selector, Reset & ZIP
  els.exampleSelect.onchange = () => {
    const val = els.exampleSelect.value;
    els.exampleSelect.value = '';
    if (val === 'base') loadDemo({ autoRun: true });
    else if (val === 'prime') loadPrimeDemo({ autoRun: true });
    else if (val === 'benchmark') loadPublicBenchmark({ autoRun: true });
  };
  if (els.resetBtn) els.resetBtn.onclick = clearRun;
  els.topZipBtn.onclick = () => exportByKind('zip');

  // Opening canvas actions
  $('stagePickBtn')?.addEventListener('click', (e) => { e.stopPropagation(); els.fileInput.click(); });
  $('stageFolderBtn')?.addEventListener('click', (e) => { e.stopPropagation(); els.folderInput.click(); });
  $('stageCsvBtn')?.addEventListener('click', (e) => { e.stopPropagation(); els.settingCsvInput.click(); });
  $('welcomeBaseDemoBtn').onclick = () => loadDemo({ autoRun: true });
  $('welcomePrimeDemoBtn').onclick = () => loadPrimeDemo({ autoRun: true });
  $('welcomeBenchmarkBtn').onclick = () => loadPublicBenchmark({ autoRun: true });

  // Mobile switcher
  els.mobSetupBtn.onclick = () => setMobilePane('setup');
  els.mobResultsBtn.onclick = () => setMobilePane('results');

  // Assay segmented control
  els.assaySegment.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-assay]');
    if (!btn) return;
    const nextType = btn.dataset.assay;
    if (nextType === els.assayType.value) return;
    state.importedSpacerWindow = '';
    els.targets.dataset.manualOverride = '';
    if (['cas', 'tale', 'prime'].includes(nextType)) els.targets.value = '';
    setAssayTypeUi(nextType);
    syncSignalModeOptions(nextType);
    if (nextType === 'prime' && !['intended', 'unwanted'].includes(els.signalMode.value)) {
      els.signalMode.value = 'intended';
    }
    onLiveTargetUpdate();
  });

  // Sync hidden #assayType change (for external scripts / automation)
  els.assayType.onchange = () => {
    const nextType = els.assayType.value;
    els.targets.dataset.manualOverride = '';
    if (['cas', 'tale', 'prime'].includes(nextType)) els.targets.value = '';
    setAssayTypeUi(nextType);
    syncSignalModeOptions(nextType);
    if (nextType === 'prime' && !['intended', 'unwanted'].includes(els.signalMode.value)) {
      els.signalMode.value = 'intended';
    }
    onLiveTargetUpdate();
  };

  // Expanded Ruler modal with keyboard focus move, trap, and restore
  const closeRulerModal = () => {
    if (!els.rulerModal.classList.contains('open')) return;
    els.rulerModal.classList.remove('open');
    $('expandRulerBtn')?.focus();
  };
  $('expandRulerBtn').onclick = () => {
    els.rulerModal.classList.add('open');
    renderRefRuler();
    $('closeRulerModalBtn')?.focus();
  };
  $('closeRulerModalBtn').onclick = closeRulerModal;
  els.rulerModal.addEventListener('click', (e) => {
    if (e.target === els.rulerModal) closeRulerModal();
    const cell = e.target.closest('[data-ruler-pos]');
    if (cell) handleRulerClick(Number(cell.dataset.rulerPos), e.shiftKey);
  });
  els.rulerModal.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const focusables = Array.from(els.rulerModal.querySelectorAll('button, [tabindex="0"]'));
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const cell = e.target.closest('[data-ruler-pos]');
      if (cell) { e.preventDefault(); handleRulerClick(Number(cell.dataset.rulerPos), e.shiftKey); }
    }
  });

  // File actions & collapsible list
  $('pickBtn').onclick = () => els.fileInput.click();
  $('folderBtn').onclick = () => els.folderInput.click();
  $('settingCsvBtn').onclick = () => els.settingCsvInput.click();
  els.settingTemplateBtn.onclick = () => exportByKind('setting-template');
  els.clearFilesBtn.onclick = () => {
    if (state.processing) return;
    state.files = [];
    renderFiles();
    renderSummary();
  };
  els.toggleFileListBtn.onclick = () => {
    state.fileListOpen = !state.fileListOpen;
    renderFiles();
  };
  els.settingCsvInput.onchange = async (e) => {
    const f = e.target.files?.[0];
    if (f) await importSettingCsvFile(f);
    e.target.value = '';
  };
  els.fileInput.onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
  els.folderInput.onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };

  // Preflight drawer & Run/Cancel
  els.preflightTrigger.onclick = () => setDrawerOpen(!state.drawerOpen);
  $('closeDrawerBtn').onclick = () => setDrawerOpen(false);
  els.runBtn.onclick = runAnalysis;
  els.cancelBtn.onclick = () => {
    state.cancelRequested = true;
    if (state.activeWorker) state.activeWorker.postMessage({ type: 'cancel' });
    addLog('Cancellation requested...', 'warn');
  };

  // Global keyboard shortcuts (Ctrl/Cmd+Enter runs; Esc closes modals/menus/drawer)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runAnalysis();
    } else if (e.key === 'Escape') {
      const hadModal = els.rulerModal.classList.contains('open');
      const hadDrawer = state.drawerOpen;
      els.rulerModal.classList.remove('open');
      setDrawerOpen(false);
      closeAllMenus();
      if (hadModal) $('expandRulerBtn')?.focus();
      else if (hadDrawer) els.preflightTrigger?.focus();
    }
  });

  // Click-outside closes open menus
  document.addEventListener('click', (e) => {
    const openMenu = e.target.closest('details.menu');
    closeAllMenus(openMenu);
    if (state.drawerOpen && !e.target.closest('#preflightDrawer') && !e.target.closest('#preflightTrigger')) {
      setDrawerOpen(false);
    }
  });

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
    addLog(`Saved preset "${clean}".`, 'ok');
  };
  els.deletePresetBtn.onclick = () => {
    const name = els.presetSelect.value;
    if (!name) return;
    savePresetsToStorage(loadPresetsFromStorage().filter((p) => p.name !== name));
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
      }
      renderFiles();
      renderSummary();
      renderDiagnostics();
      renderFigure();
      renderTab();
      scheduleAutosave();
      addLog(`Loaded preset "${name}".`, 'ok');
    }
  };

  // Interactive ruler clicks & keyboard activation
  els.refRuler.addEventListener('click', (event) => {
    const cell = event.target.closest('[data-ruler-pos]');
    if (cell) handleRulerClick(Number(cell.dataset.rulerPos), event.shiftKey);
  });
  els.refRuler.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const cell = event.target.closest('[data-ruler-pos]');
    if (cell) {
      event.preventDefault();
      handleRulerClick(Number(cell.dataset.rulerPos), event.shiftKey);
    }
  });

  // Assay field changes + 1-click pegRNA scaffold presets
  els.assayFields.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-scaffold-preset]');
    if (!btn) return;
    const scafEl = $('primeScaffold');
    if (!scafEl) return;
    const kind = btn.dataset.scaffoldPreset;
    if (kind === 'wt') scafEl.value = SPCAS9_WT_SCAFFOLD;
    else if (kind === 'fe') scafEl.value = SPCAS9_FE_SCAFFOLD;
    else scafEl.value = '';
    onLiveTargetUpdate();
  });

  const onAssayFieldChange = (e) => {
    // Only auto-clear targets for Cas/Prime edits (never wipe manual TALE targets unexpectedly!)
    if (e.target && ['casSpacer', 'casPam'].includes(e.target.id)) {
      state.importedSpacerWindow = '';
    }
    if (e.target && ['casSpacer', 'casPam', 'primeEditedSeq', 'primeEdits'].includes(e.target.id)) {
      els.targets.dataset.manualOverride = '';
      els.targets.value = '';
      syncAssayChrome();
    }
    onLiveTargetUpdate();
  };
  els.assayFields.addEventListener('input', onAssayFieldChange);
  els.assayFields.addEventListener('change', onAssayFieldChange);
  els.referenceSeq.oninput = onLiveTargetUpdate;
  els.targets.oninput = () => {
    els.targets.dataset.manualOverride = els.targets.value.trim() ? '1' : '';
    syncAssayChrome();
    onLiveTargetUpdate();
  };
  els.minDepth.oninput = () => { updateAdvSummaryMeta(); onLiveTargetUpdate(); };

  // Diagnostic 1-click SNP masking
  els.diagnosticStack.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mask-pos]');
    if (btn) maskEndogenousPosition(Number(btn.dataset.maskPos));
  });

  // Heatmap toolbar controls
  els.cropSegment.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-crop]');
    if (!btn) return;
    setCropModeUi(btn.dataset.crop);
    renderFigure();
  });
  els.cropSelect.onchange = () => { setCropModeUi(els.cropSelect.value); renderFigure(); };
  els.scaleSelect.onchange = renderFigure;
  els.controlSelect.onchange = () => {
    const site = currentSite();
    if (site) {
      if (els.controlSelect.value) state.controlSampleBySite.set(site.siteId, els.controlSelect.value);
      else state.controlSampleBySite.delete(site.siteId);
    }
    renderFigure();
    renderTab();
  };
  els.zoomOutBtn.onclick = () => setFigureScale(state.figureView.scale / 1.25);
  els.zoomInBtn.onclick = () => setFigureScale(state.figureView.scale * 1.25);
  els.zoomFitBtn.onclick = () => { state.figureView.fit = true; applyFigureView({ resetScroll: true }); };
  els.zoomResetBtn.onclick = () => { state.figureView.fit = false; state.figureView.scale = 1; applyFigureView({ resetScroll: true }); };
  els.visiblePngBtn.onclick = () => { closeAllMenus(); exportByKind('visible-png'); };
  els.sortBtn.onclick = () => { state.sortByMax = !state.sortByMax; closeAllMenus(); renderFigure(); };
  els.copySettingsBtn.onclick = () => { closeAllMenus(); copySettings(); };

  $('heatmapExportMenu').addEventListener('click', (e) => {
    const item = e.target.closest('[data-heatmap-action]');
    if (!item) return;
    closeAllMenus();
    exportByKind(item.dataset.heatmapAction);
  });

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

  // Site / Signal / Expected edit changes
  els.siteSelect.onchange = (e) => {
    state.selectedSiteId = e.target.value;
    const site = currentSite();
    state.selectedSample = site?.samples[0]?.sample || '';
    state.mutationFilterSample = '';
    state.inspectedCell = null;
    syncControlsToActiveSite();
    renderSummary();
    renderDiagnostics();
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
    const site = currentSite();
    syncSignalModeOptions(site?.settings?.assayType || els.assayType.value);
    if (state.results && site) {
      site.settings.expectedEdit = parseExpectedEdit(els.expectedEdit.value);
      site.settings.signalMode = els.signalMode.value;
      site.samples.forEach((sample) => recomputeSampleSignal(sample, site.settings));
      site.maxPercent = Math.max(0, ...site.samples.map((s) => s.maxPercent));
      syncRunDerivedRows();
    }
    renderPreflight();
    renderSummary();
    renderFigure();
    renderTab();
    scheduleAutosave();
  };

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
  els.autoPair.onchange = () => { updateAdvSummaryMeta(); renderFiles(); renderSummary(); scheduleAutosave(); };
  [els.minQ, els.minBaseQ, els.trimQ, els.minLen, els.readLimit, els.minIdentity, els.minCoverage, els.sampleStart, els.sampleEnd, els.expectedSampleCount, els.dropN].filter(Boolean).forEach((c) => {
    const onParamChange = () => {
      if (c === els.sampleStart || c === els.sampleEnd) state.importedPrimaryRange = null;
      updateAdvSummaryMeta();
      renderPreflight();
      scheduleAutosave();
    };
    c.oninput = onParamChange;
    c.onchange = onParamChange;
  });

  // Dropzones (rail + main opening canvas)
  const bindDropTarget = (targetEl) => {
    if (!targetEl) return;
    ['dragenter', 'dragover'].forEach((name) => targetEl.addEventListener(name, (e) => { e.preventDefault(); targetEl.classList.add('drag'); }));
    targetEl.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && targetEl.contains(e.relatedTarget)) return;
      targetEl.classList.remove('drag');
    });
    targetEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      targetEl.classList.remove('drag');
      addFiles(await collectFilesFromDataTransfer(e.dataTransfer));
    });
    targetEl.addEventListener('click', (e) => { if (!e.target.closest('button')) els.fileInput.click(); });
    if (targetEl.getAttribute('role') === 'button') {
      targetEl.addEventListener('keydown', (e) => {
        if (e.target !== targetEl) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
      });
    }
  };
  bindDropTarget(els.drop);
  bindDropTarget(els.stageDrop);

  els.fileList.addEventListener('click', (e) => {
    if (state.processing) return;
    const btn = e.target.closest('[data-remove-file]');
    if (!btn) return;
    state.files.splice(Number(btn.dataset.removeFile), 1);
    renderFiles();
    renderSummary();
  });

  // Tabs + Arrow-key navigation
  const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
  tabBtns.forEach((tab, idx) => {
    tab.onclick = () => { state.activeTab = tab.dataset.tab; renderTab(); };
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = tabBtns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabBtns.length) % tabBtns.length];
      next.focus();
      state.activeTab = next.dataset.tab;
      renderTab();
    });
  });

  // Delegated tabBody events
  els.tabBody.addEventListener('input', (e) => {
    const sample = e.target.dataset ? e.target.dataset.labelSample : '';
    if (!sample) return;
    state.labels.set(sample, e.target.value);
    clearTimeout(labelRenderTimer);
    labelRenderTimer = setTimeout(() => { syncRunDerivedRows(); renderFigure(); }, 180);
  });

  els.tabBody.addEventListener('click', (e) => {
    const sortBtn = e.target.closest('[data-overview-sort]');
    if (sortBtn) {
      const key = sortBtn.dataset.overviewSort;
      const cur = state.overviewSort || {};
      state.overviewSort = { key, direction: cur.key === key && cur.direction === 'asc' ? 'desc' : 'asc' };
      renderOverviewTables();
      return;
    }
    const indelScopeBtn = e.target.closest('[data-indel-scope]');
    if (indelScopeBtn && !indelScopeBtn.disabled) {
      state.indelScope = indelScopeBtn.dataset.indelScope === 'full' ? 'full' : 'scoped';
      renderOverviewTables();
      return;
    }
    const chartScopeBtn = e.target.closest('[data-chart-scope]');
    if (chartScopeBtn && !chartScopeBtn.disabled) {
      state.indelScope = chartScopeBtn.dataset.chartScope === 'full' ? 'full' : 'scoped';
      renderChartsTab();
      return;
    }
    const peSortBtn = e.target.closest('[data-pe-sort]');
    if (peSortBtn) {
      state.primeChartSortByPure = peSortBtn.dataset.peSort === 'pure';
      renderChartsTab();
      return;
    }
    const expBtn = e.target.closest('[data-export]');
    if (expBtn) {
      closeAllMenus();
      exportByKind(expBtn.dataset.export);
    }
  });

  // Heatmap Zoom / Pan
  els.figureWrap.addEventListener('wheel', (e) => {
    if (!state.results || !e.ctrlKey) return;
    e.preventDefault();
    setFigureScale(state.figureView.scale * (e.deltaY < 0 ? 1.12 : 0.89), e);
  }, { passive: false });
  els.figureWrap.addEventListener('pointerdown', (e) => {
    if (!state.results || e.button !== 0 || !e.target.closest('.figure-canvas')) return;
    if (e.target.closest('.heat-cell')) return;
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
  window.addEventListener('resize', () => {
    if (state.results && state.figureView.fit) applyFigureView();
  });
  if (typeof ResizeObserver !== 'undefined' && els.figureWrap) {
    new ResizeObserver(() => {
      if (state.results && state.figureView.fit) applyFigureView();
    }).observe(els.figureWrap);
  }
}

function init() {
  els.referenceSeq.value = '';
  els.targets.value = '';
  setAssayTypeUi('custom');
  renderPresetSelect();
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) applyFormSnapshot(JSON.parse(saved));
  } catch { /* ignore */ }
  syncSignalModeOptions(els.assayType.value);
  bindEvents();
  setMobilePane('setup');
  renderFiles();
  updateAdvSummaryMeta();
  renderSummary();
  renderDiagnostics();
  renderFigure();
  renderTab();
  renderLog();
}

init();
