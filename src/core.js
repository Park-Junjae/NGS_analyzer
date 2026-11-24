// Single-source bioinformatics core for Amplicon Analyzer (v2.0.0)
// Shared identically across Browser Main Thread, Web Worker, and Node.js CLI/Tests.

export const ENGINE_VERSION = '2.0.0';
export const BASES = ['A', 'C', 'G', 'T', 'N'];
export const READ_LIMIT_ALL = Number.MAX_SAFE_INTEGER;

export const ALIGNMENT_PARAMS = Object.freeze({
  match: 2,
  mismatch: -2,
  gapOpen: -6,   // Cost of a 1-bp gap
  gapExtend: -1, // Additional cost per extra gap base (length k gap cost = -6 + (k-1)*(-1))
  neutralN: 0,
  kmerSize: 7
});

export const DEMO_REF = 'TGGTAGTTGGAGCTGGTGGCGTAGGCAAGAGTGCCTTGACGATCTGACCGTTACCG';
export const PUBLIC_BENCHMARK = Object.freeze({
  name: 'CRISPResso2 EMX1 Base Editor Public FASTQ Benchmark',
  reference: 'GGCCCCAGTGGCTGCTCTGGGGGCCTCCTGAGTTTCTCATCTGTGCCCCTCCCTCCCTGGCCCAGGTGAAGGTGTGGTTCCAGAACCGGAGGACAAAGTACAAACGGCAGAAGCTGGAGGAGGAAGGGCCTGAGTCCGAGCAGAAGAAGAAGGGCTCCCATCACATCAACCGGTGGCGCATTGCCACGAAGCAGGCCAATGGGGAGGACATCGATGTCACCTCCAATGACTAGGGTGG',
  spacer: 'GAGTCCGAGCAGAAGAAGAA',
  pam: 'NGG',
  spacerWindow: '4-13',
  expectedEdit: 'C>T',
  fastqPath: 'benchmarks/public/crispresso2_base_editor/raw/base_editor.fastq.gz'
});

export const SETTING_ALIASES = {
  siteName: ['site_name', 'site', 'site_id', 'name', 'amplicon_name'],
  reference: ['reference_amplicon_sequence', 'reference_amplicon', 'reference', 'ref_seq', 'refseq', 'amplicon_sequence', 'amplicon', 'aseq'],
  targetPositions: ['target_positions', 'targeting_window', 'target_window', 'targets', 'manual_targets', 'editing_window', 'user_region'],
  assayType: ['assay_type', 'assay', 'system', 'nuclease_type'],
  spacer: ['spacer_sequence', 'spacer', 'guide_sequence', 'guide', 'grna', 'sgrna', 'protospacer'],
  pam: ['pam_sequence', 'pam', 'pam_pattern'],
  spacerWindow: ['spacer_window', 'guide_window', 'cas_window', 'editing_window_in_spacer'],
  taleLeft: ['tale_left_sequence', 'left_tale_sequence', 'left_binding_site', 'tale_left', 'left_binding'],
  taleRight: ['tale_right_sequence', 'right_tale_sequence', 'right_binding_site', 'tale_right', 'right_binding'],
  taleSpacer: ['tale_spacer_sequence', 'tale_spacer', 'talen_spacer', 'known_spacer_sequence'],
  talePadding: ['tale_padding', 'window_padding', 'padding'],
  primeEditedSequence: ['prime_edited_amplicon_sequence', 'edited_amplicon_sequence', 'intended_edited_amplicon', 'intended_amplicon_sequence', 'edited_reference'],
  primeEdits: ['prime_intended_edits', 'intended_edits', 'intended_edit_list', 'peg_edit', 'prime_edit'],
  primeIgnore: ['prime_ignore_regions', 'ignore_regions', 'unwanted_ignore_regions', 'pbs_rtt_regions', 'rt_pbs_regions'],
  expectedEdit: ['expected_edit', 'base_edit', 'conversion'],
  sampleStart: ['sample_start', 'first_sample_number', 'first_sample', 'start_sample'],
  sampleEnd: ['sample_end', 'last_sample_number', 'last_sample', 'end_sample'],
  expectedSampleCount: ['expected_sample_count', 'sample_count', 'plate_size'],
  preferredInput: ['preferred_input', 'input_type'],
  signalMode: ['signal_mode', 'edit_signal', 'heatmap_signal']
};

const FASTQ_EXT_RE = /\.(fastq|fq|fastjoin|fastqjoin|fqjoin|join|txt)(\.gz)?$/i;
const JOINED_EXT_RE = /\.(fastjoin|fastqjoin|fqjoin|join|txt)(\.gz)?$/i;
const RAW_EXT_RE = /\.(fastq|fq)(\.gz)?$/i;

// ---------------------------------------------------------------------------
// Formatting & basic string helpers
// ---------------------------------------------------------------------------

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
}

export function normalizeSeq(value) {
  return String(value || '').toUpperCase().replace(/[^ACGTN]/g, '');
}

export function normalizePattern(value) {
  return String(value || '').toUpperCase().replace(/[^ACGTRYSWKMBDHVN]/g, 'N');
}

export function reverseComplement(sequence) {
  const map = { A: 'T', C: 'G', G: 'C', T: 'A', N: 'N' };
  let out = '';
  for (let i = sequence.length - 1; i >= 0; i -= 1) out += map[sequence[i]] || 'N';
  return out;
}

export function reverseComplementPattern(pattern) {
  const map = { A: 'T', C: 'G', G: 'C', T: 'A', R: 'Y', Y: 'R', S: 'S', W: 'W', K: 'M', M: 'K', B: 'V', V: 'B', D: 'H', H: 'D', N: 'N' };
  return String(pattern || '').split('').reverse().map((base) => map[base] || 'N').join('');
}

export function formatInt(value) {
  return Math.round(Number(value) || 0).toLocaleString();
}

export function formatPct(value, digits = 1) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : '0.0';
}

export function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = Number(bytes) || 0;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(idx ? 1 : 0)} ${units[idx]}`;
}

export function formatTimestamp(date, withSeconds = true) {
  const pad = (value) => String(value).padStart(2, '0');
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return String(date || '');
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}${withSeconds ? `:${pad(d.getSeconds())}` : ''}`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${time}`;
}

export function clip(value, size) {
  const text = String(value == null ? '' : value);
  return text.length > size ? `${text.slice(0, Math.max(1, size - 3))}...` : text;
}

export function safeFileName(value) {
  return String(value || 'sample')
    .trim()
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .replace(/^_+|_+$/g, '') || 'sample';
}

export function normalizeReadLimit(value) {
  const text = String(value ?? '').trim().toLowerCase().replace(/,/g, '');
  if (!text || text === '0' || text === 'all' || text === 'unlimited') return READ_LIMIT_ALL;
  const limit = Number(text);
  return Number.isFinite(limit) && limit > 0 ? Math.max(1, Math.floor(limit)) : READ_LIMIT_ALL;
}

export function hasFiniteReadLimit(value) {
  return Number.isFinite(value) && value < READ_LIMIT_ALL / 2;
}

export function formatReadLimit(value) {
  return hasFiniteReadLimit(value) ? `${formatInt(value)} reads/sample` : 'all reads';
}

export function normalizeFraction(value, fallback = 0.8) {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n > 1 ? n / 100 : n));
}

export function normalizeSettings(raw = {}) {
  return {
    minQ: Math.max(0, Number(raw.minQ ?? 20) || 0),
    minBaseQ: Math.max(0, Math.min(45, Number(raw.minBaseQ ?? 0) || 0)),
    minLen: Math.max(1, Number(raw.minLen ?? 30) || 1),
    readLimit: normalizeReadLimit(raw.readLimit),
    minIdentity: normalizeFraction(raw.minIdentity ?? 0.8, 0.8),
    minCoverage: normalizeFraction(raw.minCoverage ?? 0.25, 0.25),
    dropN: raw.dropN !== false,
    autoPair: raw.autoPair !== false,
    minDepth: Math.max(0, Number(raw.minDepth ?? 0) || 0),
    signalMode: ['all', 'substitution', 'indel', 'unwanted', 'intended'].includes(raw.signalMode) ? raw.signalMode : 'all',
    expectedEdit: raw.expectedEdit && typeof raw.expectedEdit === 'object'
      ? (raw.expectedEdit.from && raw.expectedEdit.to ? { from: raw.expectedEdit.from, to: raw.expectedEdit.to, label: `${raw.expectedEdit.from}>${raw.expectedEdit.to}` } : null)
      : parseExpectedEdit(raw.expectedEdit)
  };
}

// ---------------------------------------------------------------------------
// File grouping, smart pairing, & sample numbering
// ---------------------------------------------------------------------------

export function isFastqName(name) {
  return FASTQ_EXT_RE.test(baseNameOf(name));
}

export function inputKind(name) {
  const base = baseNameOf(name);
  if (JOINED_EXT_RE.test(base)) return 'joined';
  if (RAW_EXT_RE.test(base)) return 'raw';
  return 'unknown';
}

export function baseNameOf(fileOrPath) {
  const raw = typeof fileOrPath === 'string'
    ? fileOrPath
    : (fileOrPath?.name || fileOrPath?.webkitRelativePath || '');
  const parts = String(raw).split(/[/\\]/);
  return parts[parts.length - 1] || '';
}

function stripFastqExtension(name) {
  return baseNameOf(name).replace(FASTQ_EXT_RE, '');
}

function parseBarePairCandidate(name) {
  if (inputKind(name) !== 'raw') return null;
  const stem = stripFastqExtension(name);
  const m = stem.match(/^(.+?)([_\-.])([12])(?:_001)?$/);
  if (!m || !m[1]) return null;
  // Avoid matching Illumina _L001 or _S1 directly as _1
  if (/[_\-.](?:L00|S)$/i.test(m[1])) return null;
  return { prefix: m[1], sep: m[2], mate: m[3], had001: /_001$/i.test(stem) };
}

function bareMateContextMatches(name, allNames) {
  const parsed = parseBarePairCandidate(name);
  if (!parsed || !Array.isArray(allNames) || !allNames.length) return false;
  const { prefix, sep, mate } = parsed;
  const otherMate = mate === '1' ? '2' : '1';
  let hasOtherMate = false;
  let hasHigherSibling = false;

  for (const otherName of allNames) {
    if (inputKind(otherName) !== 'raw') continue;
    const otherStem = stripFastqExtension(otherName);
    if (!otherStem.startsWith(prefix + sep)) continue;
    const suffix = otherStem.slice(prefix.length + sep.length).replace(/_001$/i, '');
    if (suffix === otherMate) hasOtherMate = true;
    else if (/^\d+$/.test(suffix) && Number(suffix) >= 3) hasHigherSibling = true;
  }
  return hasOtherMate && !hasHigherSibling;
}

export function inferReadRole(name, allNames = [], options = {}) {
  if (options && options.autoPair === false) return 'single';
  const base = baseNameOf(name);
  if (inputKind(base) === 'joined') return 'single';
  const stem = stripFastqExtension(base);

  if (/(^|[_\-.])R1([_\-.]|$)/i.test(stem) || /_R1_001$/i.test(stem)) return 'R1';
  if (/(^|[_\-.])R2([_\-.]|$)/i.test(stem) || /_R2_001$/i.test(stem)) return 'R2';

  const bare = parseBarePairCandidate(base);
  if (bare && bareMateContextMatches(base, allNames)) {
    return bare.mate === '1' ? 'R1' : 'R2';
  }
  return 'single';
}

export function inferSampleName(name, allNames = [], options = {}) {
  let stem = stripFastqExtension(name);
  const autoPair = !options || options.autoPair !== false;

  if (autoPair) {
    stem = stem
      .replace(/_S\d+_L\d{3}_R[12](?:_001)?$/i, '')
      .replace(/_S\d+_L\d{3}$/i, '')
      .replace(/_R[12]_001$/i, '')
      .replace(/[_\-.]R[12]$/i, '')
      .replace(/(^|[_\-.])R[12](?=[_\-.]|$)/gi, '$1')
      .replace(/^[_\-.]+|[_\-.]+$/g, '');
    const bare = parseBarePairCandidate(name);
    if (bare && bareMateContextMatches(name, allNames)) {
      stem = bare.prefix;
    }
  } else {
    stem = stem.replace(/_S\d+_L\d{3}$/i, '');
  }

  return stem.replace(/[_\-.]{2,}/g, '_').replace(/\s+/g, '_') || 'sample';
}

function isLikelyDateToken(digits) {
  if (digits.length === 8 && /^(19|20)\d{6}$/.test(digits)) return true;
  if (digits.length === 6 && /^2[0-9](0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(digits)) return true;
  return false;
}

export function sampleNumberFromName(value) {
  const text = String(value || '').trim();
  if (!text) return null;

  // 1. Pure integer
  if (/^\d+$/.test(text)) return isLikelyDateToken(text) ? null : Number(text);

  // 2. Explicit sample/well/no/idx/S token (skip dates)
  const explicitMatches = Array.from(text.matchAll(/(?:^|[_\-.])(?:sample|smp|well|no|num|idx|id|s)[_\-.]?(\d{1,5})(?=[_\-.]|$)/ig));
  for (const m of explicitMatches) {
    if (!isLikelyDateToken(m[1])) return Number(m[1]);
  }

  // 3. Standalone delimiter-bounded 1-4 digit tokens (avoids ND1 / Cox3 gene digits & dates)
  const delimitedTokens = Array.from(text.matchAll(/(?:^|[_\-.])(\d{1,4})(?=[_\-.]|$)/g)).map((m) => m[1]);
  for (let i = delimitedTokens.length - 1; i >= 0; i -= 1) {
    if (!isLikelyDateToken(delimitedTokens[i])) return Number(delimitedTokens[i]);
  }

  // 4. Last 1-4 digit token ignoring 6-8 digit dates
  const allDigitMatches = Array.from(text.matchAll(/\d+/g)).map((m) => m[0]);
  for (let i = allDigitMatches.length - 1; i >= 0; i -= 1) {
    const tok = allDigitMatches[i];
    if (tok.length <= 4 && !isLikelyDateToken(tok)) return Number(tok);
  }

  // 5. Fallback non-date token
  const nonDate = allDigitMatches.find((tok) => !isLikelyDateToken(tok));
  return nonDate != null ? Number(nonDate) : null;
}

export function parseSampleRangeValues(startRaw, endRaw) {
  const s = String(startRaw ?? '').trim();
  const e = String(endRaw ?? '').trim();
  const hasStart = s !== '';
  const hasEnd = e !== '';
  const start = hasStart ? Number(s) : null;
  const end = hasEnd ? Number(e) : null;
  const invalid = (hasStart && (!Number.isFinite(start) || start < 0 || !Number.isInteger(start))) ||
    (hasEnd && (!Number.isFinite(end) || end < 0 || !Number.isInteger(end)));
  const warning = invalid
    ? 'Sample number filter needs non-negative whole numbers.'
    : (hasStart && hasEnd && start > end ? 'Sample number filter start is greater than end.' : '');
  return {
    active: hasStart || hasEnd,
    start,
    end,
    warning,
    label: hasStart && hasEnd ? `${start}-${end}` : hasStart ? `${start}+` : hasEnd ? `<=${end}` : 'all'
  };
}

export function sampleInRange(sample, range) {
  if (!range || !range.active || range.warning) return true;
  const sampleNumber = sampleNumberFromName(sample);
  if (sampleNumber == null) return false;
  if (range.start != null && sampleNumber < range.start) return false;
  if (range.end != null && sampleNumber > range.end) return false;
  return true;
}

export function compareSampleGroups(a, b) {
  const an = sampleNumberFromName(a.sample);
  const bn = sampleNumberFromName(b.sample);
  if (an != null && bn != null && an !== bn) return an - bn;
  if (an != null && bn == null) return -1;
  if (an == null && bn != null) return 1;
  return a.sample.localeCompare(b.sample, undefined, { numeric: true, sensitivity: 'base' });
}

export function buildFileGroups(files, options = {}) {
  const list = Array.from(files || []);
  const allNames = list.map((file) => baseNameOf(file));
  const groups = new Map();
  for (const file of list) {
    const name = baseNameOf(file);
    const sample = inferSampleName(name, allNames, options);
    const role = inferReadRole(name, allNames, options);
    const kind = inputKind(name);
    if (!groups.has(sample)) {
      groups.set(sample, { sample, files: [], roles: new Set(), kinds: new Set() });
    }
    const group = groups.get(sample);
    group.files.push(file);
    group.roles.add(role);
    group.kinds.add(kind);
  }
  return Array.from(groups.values()).sort(compareSampleGroups);
}

export function groupFiles(files, range, options = {}) {
  const groups = buildFileGroups(files, options);
  if (!range || !range.active || range.warning) return groups;
  return groups.filter((group) => sampleInRange(group.sample, range));
}

export function skippedGroupsForRange(files, range, options = {}) {
  const groups = buildFileGroups(files, options);
  if (!range || !range.active || range.warning) return [];
  return groups.filter((group) => !sampleInRange(group.sample, range));
}

// ---------------------------------------------------------------------------
// Setting CSV parser & Assay target derivation
// ---------------------------------------------------------------------------

export function parseCsvLine(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

export function sanitizeSpreadsheetFormula(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function csvEncode(value, formulaSafe = true) {
  if (value == null || value === '') return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  let text = String(value);
  if (formulaSafe && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(header, rows, formulaSafe = true) {
  return [
    header.map((v) => csvEncode(v, formulaSafe)).join(','),
    ...rows.map((row) => row.map((v) => csvEncode(v, formulaSafe)).join(','))
  ].join('\n');
}

export function spreadsheetText(value) {
  return `="${String(value == null ? '' : value).replace(/"/g, '""')}"`;
}

export function unwrapSpreadsheetText(value) {
  const text = String(value == null ? '' : value).trim();
  const match = text.match(/^=\s*"((?:[^"]|"")*)"\s*$/);
  return match ? match[1].replace(/""/g, '"').trim() : text;
}

export function normalizeSettingKey(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function hasAnyHeader(headerSet, aliases) {
  return aliases.some((alias) => headerSet.has(normalizeSettingKey(alias)));
}

function getSettingCell(row, header, aliases) {
  for (const alias of aliases) {
    const idx = header.indexOf(normalizeSettingKey(alias));
    if (idx !== -1) return unwrapSpreadsheetText(row[idx]);
  }
  return '';
}

export function normalizeAssayType(value) {
  const key = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return '';
  if (['prime', 'primeeditor', 'pe', 'pegrna', 'peg'].includes(key)) return 'prime';
  if (['cas', 'crispr', 'crisprcas', 'cas9', 'cas12', 'baseeditor'].includes(key)) return 'cas';
  if (['tale', 'talen', 'taleen'].includes(key)) return 'tale';
  if (['custom', 'manual', 'window'].includes(key)) return 'custom';
  return '';
}

export function inferAssayType(values) {
  if (values.type) return values.type;
  if (values.primeEditedSequence || values.primeEdits || values.primeIgnore) return 'prime';
  if (values.pam) return 'cas';
  if (values.left || values.right || values.taleSpacer || values.spacer) return 'tale';
  return 'custom';
}

export function parseOptionalWholeNumber(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) && Number.isInteger(number) && number >= 0 ? number : null;
}

export function parseTargets(value) {
  const targets = new Set();
  const MAX_RANGE_SPAN = 50000;
  String(value || '').split(/[,\s;]+/).filter(Boolean).forEach((part) => {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const start = Math.max(1, Number(range[1]));
      const end = Math.max(1, Number(range[2]));
      const lo = Math.min(start, end);
      const hi = Math.min(Math.max(start, end), lo + MAX_RANGE_SPAN - 1);
      for (let pos = lo; pos <= hi; pos += 1) targets.add(pos);
    } else {
      const pos = Number(part.replace(/\D/g, ''));
      if (pos >= 1 && Number.isFinite(pos) && pos <= 1000000) targets.add(pos);
    }
  });
  return targets;
}

export function formatTargetSet(targets) {
  const arr = Array.from(targets || []).sort((a, b) => a - b);
  if (!arr.length) return '';
  const ranges = [];
  let start = arr[0];
  let prev = arr[0];
  for (let i = 1; i <= arr.length; i += 1) {
    const value = arr[i];
    if (value === prev + 1) {
      prev = value;
      continue;
    }
    ranges.push(start === prev ? String(start) : `${start}-${prev}`);
    start = value;
    prev = value;
  }
  return ranges.join(',');
}

export function parseExpectedEdit(value) {
  const match = String(value || '').toUpperCase().match(/^([ACGT])>([ACGT])$/);
  if (!match || match[1] === match[2]) return null;
  return { from: match[1], to: match[2], label: `${match[1]}>${match[2]}` };
}

export function parseSettingCsv(text) {
  const rows = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(parseCsvLine).filter((row) => row.some(Boolean));
  if (rows.some((row) => String(row[0] || '').trim() === 'run_align_mutations')) return parseRowBasedSettingRows(rows);
  return parseModernSettingRows(rows);
}

function parseRowBasedSettingRows(rows) {
  const args = new Map();
  const opts = new Map();
  let runRow = null;
  rows.forEach((row) => {
    const kind = String(row[0] || '').trim();
    const key = String(row[1] || '').trim();
    if (kind === 'arg' && key) args.set(key, row[2] || '');
    if (kind === 'opts' && key) opts.set(key, row[2] || '');
    if (kind === 'run_align_mutations') runRow = row;
  });
  if (!runRow) throw new Error('Setting CSV does not contain a run_align_mutations row.');
  const optsKey = runRow[1] || '';
  const referenceKey = runRow[2] || Array.from(args.keys()).find((key) => /^aseq/i.test(key));
  const siteKey = runRow[3] || Array.from(args.keys()).find((key) => /^site/i.test(key));
  const reference = normalizeSeq(args.get(referenceKey));
  const site = normalizeSeq(args.get(siteKey));
  if (reference.length < 20) throw new Error(`Setting CSV reference ${referenceKey || ''} is missing or too short.`);
  if (!site) throw new Error(`Setting CSV site sequence ${siteKey || ''} is missing.`);
  const siteIndex = reference.indexOf(site);
  if (siteIndex < 0) throw new Error('Setting CSV site sequence was not found in the reference amplicon.');
  const optionText = opts.get(optsKey) || '';
  const lengthMatch = optionText.match(/--user_region_length\s+(\d+)/i);
  const offsetMatch = optionText.match(/--user_region_beg_offset\s+(\d+)/i);
  const siteStart = siteIndex + 1;
  let targetStart = siteStart;
  let targetEnd = siteStart + site.length - 1;
  let targetSource = `site sequence ${siteKey}`;
  if (lengthMatch && offsetMatch) {
    const regionLength = Number(lengthMatch[1]);
    const beginOffset = Number(offsetMatch[1]);
    targetStart = Math.max(1, siteStart - beginOffset);
    targetEnd = Math.min(reference.length, targetStart + regionLength - 1);
    targetSource = `${optsKey || 'opts'} user region (${regionLength} bp, begin offset ${beginOffset})`;
  }
  const files = runRow.slice(4).map((value) => value.trim()).filter((value) => isFastqName(value));
  const numbers = files.map(sampleNumberFromName).filter((value) => value != null).sort((a, b) => a - b);
  const targetsText = `${targetStart}-${targetEnd}`;
  const singleSite = {
    siteName: siteKey || 'Primary site',
    reference,
    targetsText,
    targetSource,
    warning: '',
    assayType: 'custom',
    assayValues: { type: 'custom' },
    expectedEdit: '',
    sampleStart: numbers.length ? numbers[0] : null,
    sampleEnd: null,
    expectedSampleCount: null,
    preferredInput: '',
    signalMode: ''
  };
  return {
    format: 'row-based',
    reference,
    site: siteKey || site,
    siteStart,
    siteEnd: siteStart + site.length - 1,
    targets: targetsText,
    targetSource,
    assayType: 'custom',
    assayValues: {},
    expectedEdit: '',
    firstSample: singleSite.sampleStart,
    lastSample: null,
    expectedSampleCount: null,
    preferredInput: '',
    listedSampleCount: numbers.length,
    files,
    sites: [singleSite],
    siteManifest: '',
    warnings: []
  };
}

function parseModernSettingRows(rows) {
  if (!rows.length) throw new Error('Setting CSV is empty.');
  const header = rows[0].map(normalizeSettingKey);
  const headerSet = new Set(header);
  if (!hasAnyHeader(headerSet, SETTING_ALIASES.reference)) {
    throw new Error('Setting CSV needs a reference_amplicon_sequence column. Use Download template for the supported format.');
  }
  const sites = rows.slice(1)
    .map((row, idx) => parseModernSettingRow(row, header, idx))
    .filter((site) => site && site.reference);
  if (!sites.length) throw new Error('Setting CSV has no usable site rows.');
  const first = sites[0];
  return {
    format: 'modern',
    reference: first.reference,
    site: first.siteName,
    siteStart: null,
    siteEnd: null,
    targets: first.targetsText,
    targetSource: first.targetSource,
    assayType: first.assayType,
    assayValues: first.assayValues,
    expectedEdit: first.expectedEdit,
    firstSample: first.sampleStart,
    lastSample: first.sampleEnd,
    expectedSampleCount: first.expectedSampleCount,
    preferredInput: first.preferredInput,
    signalMode: first.signalMode,
    listedSampleCount: 0,
    files: [],
    sites,
    siteManifest: sites.slice(1).map((site) => [site.siteName, site.reference, site.targetsText].map((v) => csvEncode(v, false)).join(',')).join('\n'),
    warnings: sites.flatMap((site) => site.warning ? [`${site.siteName}: ${site.warning}`] : [])
  };
}

function parseModernSettingRow(row, header, index) {
  const get = (key) => getSettingCell(row, header, SETTING_ALIASES[key]);
  const reference = normalizeSeq(get('reference'));
  if (!reference) return null;
  if (reference.length < 20) throw new Error(`Setting CSV row ${index + 2} reference is shorter than 20 bp.`);
  const rawSpacer = normalizeSeq(get('spacer'));
  const values = {
    type: normalizeAssayType(get('assayType')),
    spacer: rawSpacer,
    pam: normalizePattern(get('pam')),
    spacerWindow: get('spacerWindow').trim(),
    left: normalizeSeq(get('taleLeft')),
    right: normalizeSeq(get('taleRight')),
    taleSpacer: normalizeSeq(get('taleSpacer')),
    padding: get('talePadding').trim(),
    primeEditedSequence: normalizeSeq(get('primeEditedSequence')),
    primeEdits: get('primeEdits').trim(),
    primeIgnore: get('primeIgnore').trim()
  };
  values.type = inferAssayType(values);
  if (values.type === 'cas') {
    values.spacer = rawSpacer || values.spacer;
    values.taleSpacer = '';
  } else if (values.type === 'tale') {
    values.taleSpacer = values.taleSpacer || rawSpacer;
    values.spacer = '';
  }
  const manualTargets = get('targetPositions').trim();
  const derived = deriveAssayFromValues(reference, { ...values, preferManualTargets: !!manualTargets }, manualTargets);
  const targetsText = formatTargetSet(derived.targets) || manualTargets;
  const rawSignal = get('signalMode').trim().toLowerCase();
  const signalMode = ['all', 'substitution', 'indel', 'unwanted', 'intended'].includes(rawSignal) ? rawSignal : '';
  return {
    siteName: get('siteName').trim() || `Site ${index + 1}`,
    reference,
    targetsText,
    targetSource: derived.source,
    warning: derived.warning,
    assayType: values.type,
    assayValues: values,
    expectedEdit: get('expectedEdit').trim().toUpperCase(),
    sampleStart: parseOptionalWholeNumber(get('sampleStart')),
    sampleEnd: parseOptionalWholeNumber(get('sampleEnd')),
    expectedSampleCount: parseOptionalWholeNumber(get('expectedSampleCount')),
    preferredInput: get('preferredInput').trim().toLowerCase(),
    signalMode
  };
}

// ---------------------------------------------------------------------------
// Assay target derivation & Prime Editor model
// ---------------------------------------------------------------------------

export function positionsFromRange(start, end, length) {
  const targets = new Set();
  const first = Math.max(1, Math.min(start, end));
  const last = Math.min(length, Math.max(start, end));
  for (let pos = first; pos <= last; pos += 1) targets.add(pos);
  return targets;
}

export function matchIupac(sequence, pattern) {
  const map = {
    A: 'A', C: 'C', G: 'G', T: 'T', N: 'ACGT',
    R: 'AG', Y: 'CT', S: 'GC', W: 'AT', K: 'GT', M: 'AC',
    B: 'CGT', D: 'AGT', H: 'ACT', V: 'ACG'
  };
  if (sequence.length !== pattern.length) return false;
  for (let i = 0; i < pattern.length; i += 1) {
    const allowed = map[pattern[i]] || pattern[i];
    if (!allowed.includes(sequence[i])) return false;
  }
  return true;
}

function isFivePrimePam(pamPattern) {
  return /^(T{2,}|YT{2,})/i.test(normalizePattern(pamPattern));
}

function scorePam(reference, startZero, spacerLength, pamPattern, orientation) {
  if (!pamPattern) return { matched: true, score: 0, pamStart: null, pamEnd: null };
  const pamLength = pamPattern.length;
  const fivePrime = isFivePrimePam(pamPattern);
  const checkDownstream = (orientation === 'forward' && !fivePrime) || (orientation === 'reverse' && fivePrime);
  const s0 = checkDownstream ? (startZero + spacerLength) : (startZero - pamLength);
  const inBounds = s0 >= 0 && s0 + pamLength <= reference.length;
  const pamSeq = inBounds ? reference.slice(s0, s0 + pamLength) : '';
  const pattern = orientation === 'forward' ? pamPattern : reverseComplementPattern(pamPattern);
  const matched = inBounds && pamSeq.length === pamLength && matchIupac(pamSeq, pattern);
  return {
    matched,
    score: matched ? 100 : -8,
    pamStart: inBounds ? s0 + 1 : null,
    pamEnd: inBounds ? s0 + pamLength : null
  };
}

function collectSpacerCandidates(candidates, reference, query, pamPattern, orientation) {
  if (!query) return;
  let start = reference.indexOf(query);
  while (start !== -1) {
    const oneBasedStart = start + 1;
    const pamInfo = scorePam(reference, start, query.length, pamPattern, orientation);
    candidates.push({
      start: oneBasedStart,
      end: oneBasedStart + query.length - 1,
      orientation,
      pamMatched: pamInfo.matched,
      pamStart: pamInfo.pamStart,
      pamEnd: pamInfo.pamEnd,
      score: query.length + pamInfo.score
    });
    start = reference.indexOf(query, start + 1);
  }
}

export function findSpacerInReference(reference, spacer, pamPattern) {
  const candidates = [];
  collectSpacerCandidates(candidates, reference, spacer, pamPattern, 'forward');
  collectSpacerCandidates(candidates, reference, reverseComplement(spacer), pamPattern, 'reverse');
  candidates.sort((a, b) => b.score - a.score || Math.abs(reference.length / 2 - (a.start + a.end) / 2) - Math.abs(reference.length / 2 - (b.start + b.end) / 2));
  return candidates[0] || null;
}

export function findSequenceEitherStrand(reference, sequence) {
  if (!sequence) return null;
  const direct = reference.indexOf(sequence);
  if (direct !== -1) return { start: direct + 1, end: direct + sequence.length, orientation: 'forward' };
  const rc = reverseComplement(sequence);
  const reverse = reference.indexOf(rc);
  if (reverse !== -1) return { start: reverse + 1, end: reverse + rc.length, orientation: 'reverse' };
  return null;
}

function allOccurrences(reference, query) {
  const positions = [];
  let start = reference.indexOf(query);
  while (start !== -1) {
    positions.push(start + 1);
    start = reference.indexOf(query, start + 1);
  }
  return positions;
}

export function findTalePair(reference, left, right) {
  const leftVariants = Array.from(new Set([left, reverseComplement(left)].filter(Boolean)));
  const rightVariants = Array.from(new Set([right, reverseComplement(right)].filter(Boolean)));
  const candidates = [];
  leftVariants.forEach((leftSeq) => {
    rightVariants.forEach((rightSeq) => {
      const leftSites = allOccurrences(reference, leftSeq);
      const rightSites = allOccurrences(reference, rightSeq);
      leftSites.forEach((leftStart) => {
        rightSites.forEach((rightStart) => {
          const leftEnd = leftStart + leftSeq.length - 1;
          const rightEnd = rightStart + rightSeq.length - 1;
          if (leftEnd < rightStart) {
            const s = leftEnd + 1;
            const e = rightStart - 1;
            if (e >= s) {
              const spacerLength = e - s + 1;
              const rangeScore = spacerLength >= 8 && spacerLength <= 30 ? 100 : 0;
              candidates.push({
                start: Math.max(1, s),
                end: Math.min(reference.length, e),
                spacerLength,
                leftStart,
                leftEnd,
                rightStart,
                rightEnd,
                score: rangeScore + Math.max(0, 40 - Math.abs(18 - spacerLength))
              });
            }
          } else if (rightEnd < leftStart) {
            const s = rightEnd + 1;
            const e = leftStart - 1;
            if (e >= s) {
              const spacerLength = e - s + 1;
              const rangeScore = spacerLength >= 8 && spacerLength <= 30 ? 100 : 0;
              candidates.push({
                start: Math.max(1, s),
                end: Math.min(reference.length, e),
                spacerLength,
                leftStart: rightStart,
                leftEnd: rightEnd,
                rightStart: leftStart,
                rightEnd: leftEnd,
                score: rangeScore + Math.max(0, 40 - Math.abs(18 - spacerLength))
              });
            }
          }
        });
      });
    });
  });
  candidates.sort((a, b) => b.score - a.score || Math.abs(18 - a.spacerLength) - Math.abs(18 - b.spacerLength));
  return candidates[0] || null;
}

export function editKey(edit) {
  if (!edit || !edit.type || !edit.position) return '';
  if (edit.type === 'substitution') return `substitution:${edit.position}:${edit.ref || ''}>${edit.alt || ''}`;
  if (edit.type === 'deletion') {
    const endPos = edit.endPosition && edit.endPosition >= edit.position ? edit.endPosition : edit.position;
    return `deletion:${edit.position}:${endPos}`;
  }
  if (edit.type === 'insertion') {
    return `insertion:${edit.position}:${edit.alt || ''}`;
  }
  return `${edit.type}:${edit.position}:${edit.ref || ''}>${edit.alt || ''}`;
}

export function formatEditLabel(edit) {
  if (!edit) return '';
  if (edit.type === 'substitution') return `${edit.ref}${edit.position}${edit.alt}`;
  if (edit.type === 'deletion') {
    const endPos = edit.endPosition && edit.endPosition > edit.position ? edit.endPosition : edit.position;
    if (endPos > edit.position) return `del${edit.position}-${endPos}`;
    return `del${edit.position}${edit.ref && edit.ref !== 'N' ? edit.ref : ''}`;
  }
  if (edit.type === 'insertion') return `${edit.position}ins${edit.alt}`;
  return editKey(edit);
}

export function parsePrimeEditToken(reference, token) {
  const text = String(token || '').toUpperCase().replace(/\s+/g, '');
  // C45T or C45>T
  let match = text.match(/^([ACGT])(\d+)>?([ACGT])$/);
  if (match) {
    const pos = Number(match[2]);
    if (pos < 1) return null;
    return [{ type: 'substitution', position: pos, endPosition: pos, ref: match[1], alt: match[3], length: 1 }];
  }
  // 45:C>T or 45C>T
  match = text.match(/^(\d+):?([ACGT])>([ACGT])$/);
  if (match) {
    const pos = Number(match[1]);
    if (pos < 1) return null;
    return [{ type: 'substitution', position: pos, endPosition: pos, ref: match[2], alt: match[3], length: 1 }];
  }
  // Range deletion: del61-63 or 61-63del
  match = text.match(/^DEL(\d+)-(\d+)$/) || text.match(/^(\d+)-(\d+)DEL$/);
  if (match) {
    const s = Number(match[1]);
    const e = Number(match[2]);
    if (s < 1 || e < 1) return null;
    const start = Math.min(s, e);
    const end = Math.max(s, e);
    const refSlice = reference.slice(Math.max(0, start - 1), end) || 'N'.repeat(end - start + 1);
    return [{ type: 'deletion', position: start, endPosition: end, ref: refSlice, alt: '-', length: end - start + 1 }];
  }
  // Single deletion: del61, del61C, 61del, 61delC
  match = text.match(/^DEL(\d+)([ACGT]+)?$/) || text.match(/^(\d+)DEL([ACGT]+)?$/);
  if (match) {
    const start = Number(match[1]);
    if (start < 1) return null;
    const bases = match[2] || '';
    const length = bases.length > 1 ? bases.length : 1;
    const end = start + length - 1;
    const refSlice = bases || reference.slice(Math.max(0, start - 1), end) || 'N';
    return [{ type: 'deletion', position: start, endPosition: end, ref: refSlice, alt: '-', length }];
  }
  // Insertion: 52_53insATG, 52insATG, ins52ATG (multi-base preserved as ONE canonical event!)
  match = text.match(/^(\d+)_\d+INS([ACGT]+)$/) || text.match(/^INS(\d+)([ACGT]+)$/) || text.match(/^(\d+)INS([ACGT]+)$/);
  if (match) {
    const position = Number(match[1]);
    if (position < 1) return null;
    const alt = match[2];
    return [{ type: 'insertion', position, endPosition: position, ref: '+', alt, length: alt.length }];
  }
  return null;
}

export function parsePrimeEditList(reference, value) {
  const edits = [];
  const warnings = [];
  const tokens = String(value || '').split(/[,\s;]+/).map((token) => token.trim()).filter(Boolean);
  tokens.forEach((token) => {
    const parsed = parsePrimeEditToken(reference, token);
    if (parsed) edits.push(...parsed);
    else warnings.push(`Prime editor mode: could not parse intended edit "${token}".`);
  });
  return { edits, warnings };
}

function canonicalizeManualPrimeEdit(reference, edit) {
  if (!reference || !edit) return { edit, warning: '' };
  if (edit.type === 'substitution') {
    if (edit.position >= 1 && edit.position <= reference.length && reference[edit.position - 1] !== edit.ref) {
      return {
        edit,
        warning: `Prime editor mode: intended substitution ${formatEditLabel(edit)} has reference base ${reference[edit.position - 1]} at pos ${edit.position}.`
      };
    }
    return { edit, warning: '' };
  }
  if (edit.type === 'deletion' && edit.position >= 1 && edit.endPosition <= reference.length) {
    const delLen = edit.endPosition - edit.position + 1;
    const rawRead = reference.slice(0, edit.position - 1) + '-'.repeat(delLen) + reference.slice(edit.endPosition);
    const norm = leftAlignStrings(reference, rawRead);
    const collected = collectEdits({ alignedRef: norm.alignedRef, alignedRead: norm.alignedRead, refStartOffset: 0 });
    if (collected.items.length === 1 && collected.items[0].type === 'deletion') {
      return { edit: collected.items[0], warning: '' };
    }
    return { edit, warning: '' };
  }
  if (edit.type === 'insertion' && edit.position >= 1 && edit.position < reference.length) {
    const rawRef = reference.slice(0, edit.position) + '-'.repeat(edit.alt.length) + reference.slice(edit.position);
    const rawRead = reference.slice(0, edit.position) + edit.alt + reference.slice(edit.position);
    const norm = leftAlignStrings(rawRef, rawRead);
    const collected = collectEdits({ alignedRef: norm.alignedRef, alignedRead: norm.alignedRead, refStartOffset: 0 });
    if (collected.items.length === 1 && collected.items[0].type === 'insertion') {
      return { edit: collected.items[0], warning: '' };
    }
    return { edit, warning: '' };
  }
  return { edit, warning: '' };
}

export function buildPrimeModel(reference, values) {
  const intendedEdits = [];
  const warnings = [];
  const editedSequence = normalizeSeq(values.primeEditedSequence || '');
  if (editedSequence) {
    if (editedSequence.length < 20) {
      warnings.push('Prime editor mode: intended edited amplicon is shorter than 20 bp and was ignored.');
    } else {
      const alignment = alignRead(reference, editedSequence);
      const edits = collectEdits(alignment).items;
      intendedEdits.push(...edits);
      if (alignment.orientation === 'reverse') {
        warnings.push('Prime editor mode: intended edited amplicon matched the reverse-complement strand and was aligned accordingly.');
      }
      if (alignment.identity < 0.7) {
        warnings.push('Prime editor mode: intended edited amplicon aligns poorly to the reference; check the sequence.');
      }
    }
  }
  const parsedManual = parsePrimeEditList(reference, values.primeEdits || '');
  for (const rawEdit of parsedManual.edits) {
    const { edit, warning } = canonicalizeManualPrimeEdit(reference, rawEdit);
    intendedEdits.push(edit);
    if (warning) warnings.push(warning);
  }
  warnings.push(...parsedManual.warnings);

  const deduped = [];
  const seen = new Set();
  for (const edit of intendedEdits) {
    const key = editKey(edit);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(edit);
  }

  const ignorePositions = parseTargets(values.primeIgnore || '');
  if (!deduped.length) {
    warnings.push('Prime editor mode: no intended edits were defined; unwanted signal will count all non-ignored edits.');
  }
  const intendedPositions = new Set();
  for (const edit of deduped) {
    const start = edit.position || 0;
    const end = edit.endPosition && edit.endPosition >= start ? edit.endPosition : start;
    if (!start) continue;
    for (let p = start; p <= end; p += 1) intendedPositions.add(p);
  }
  return {
    intendedEdits: deduped,
    intendedKeys: new Set(deduped.map(editKey)),
    intendedPositions,
    ignorePositions,
    ignoreText: values.primeIgnore || '',
    editedSequenceLength: editedSequence.length,
    warnings
  };
}

export function classifyEdit(edit, primeModel) {
  if (!primeModel) return 'unwanted';
  if (primeModel.intendedKeys && primeModel.intendedKeys.has(editKey(edit))) return 'intended';
  const start = edit.position || 0;
  const end = edit.endPosition && edit.endPosition >= start ? edit.endPosition : start;
  if (primeModel.ignorePositions && primeModel.ignorePositions.size) {
    let allIgnored = true;
    for (let p = start; p <= end; p += 1) {
      if (!primeModel.ignorePositions.has(p)) {
        allIgnored = false;
        break;
      }
    }
    if (allIgnored) return 'ignored';
  }
  return 'unwanted';
}

export function deriveAssayFromValues(reference, values, manualTargetText) {
  const assayValues = values || {};
  const manual = parseTargets(manualTargetText);
  const fallback = (warning) => ({
    targets: manual,
    source: manual.size ? 'manual / fallback target positions' : 'no target positions',
    warning,
    details: {},
    spacerRegion: null,
    primeModel: null
  });
  const assayType = normalizeAssayType(assayValues.type) || 'custom';

  if (assayType === 'prime') {
    const primeModel = buildPrimeModel(reference, assayValues);
    const targets = manual.size ? manual : new Set(primeModel.intendedPositions);
    const warning = primeModel.warnings.join(' ');
    return {
      targets,
      source: `Prime editor - ${primeModel.intendedEdits.length ? `${primeModel.intendedEdits.length} intended edit(s)` : 'no intended edits'}${primeModel.ignorePositions.size ? ` - ${primeModel.ignorePositions.size} ignored position(s)` : ''}`,
      warning,
      details: {
        intendedEditCount: primeModel.intendedEdits.length,
        intendedEdits: primeModel.intendedEdits.map(formatEditLabel),
        ignoreRegions: primeModel.ignoreText,
        editedAmpliconLength: primeModel.editedSequenceLength || 0
      },
      spacerRegion: null,
      primeModel
    };
  }

  if (assayType === 'cas') {
    const spacer = normalizeSeq(assayValues.spacer || '');
    const pamPattern = normalizePattern(assayValues.pam || '');
    const windowText = assayValues.spacerWindow || '4-8';
    const spacerWindow = parseTargets(windowText);
    if (!spacer) return fallback('Cas mode: no spacer/guide sequence was provided, so manual target positions are used.');
    const match = findSpacerInReference(reference, spacer, pamPattern);
    if (!match) return fallback('Cas mode: spacer was not found in the reference, so manual target positions are used.');
    const relativePositions = spacerWindow.size ? spacerWindow : parseTargets(`1-${spacer.length}`);
    const spacerTargets = new Set();
    relativePositions.forEach((pos) => {
      if (pos < 1 || pos > spacer.length) return;
      const refPosition = match.orientation === 'forward'
        ? match.start + pos - 1
        : match.start + spacer.length - pos;
      if (refPosition >= 1 && refPosition <= reference.length) spacerTargets.add(refPosition);
    });
    const useManual = !!(assayValues.preferManualTargets && manual.size);
    const targets = useManual ? manual : spacerTargets;
    return {
      targets,
      source: `Cas ${match.orientation} spacer match - PAM ${pamPattern ? (match.pamMatched ? 'matched' : 'not confirmed') : 'not specified'} - ${useManual ? `manual target override (${manual.size} bp)` : `spacer window ${windowText}`}`,
      warning: match.pamMatched ? '' : 'Cas mode: spacer was found, but the PAM pattern was not confirmed.',
      details: {
        spacer,
        pamPattern,
        spacerWindow: windowText,
        orientation: match.orientation,
        spacerStart: match.start,
        spacerEnd: match.end,
        pamStart: match.pamStart,
        pamEnd: match.pamEnd
      },
      spacerRegion: { start: match.start, end: match.end, label: 'Spacer' },
      primeModel: null
    };
  }

  if (assayType === 'tale') {
    const left = normalizeSeq(assayValues.left || assayValues.taleLeft || '');
    const right = normalizeSeq(assayValues.right || assayValues.taleRight || '');
    const spacer = normalizeSeq(assayValues.taleSpacer || assayValues.spacer || '');
    const padding = Math.max(0, Number(assayValues.padding ?? assayValues.talePadding) || 0);
    if (left && right) {
      const match = findTalePair(reference, left, right);
      if (match) {
        const paddedStart = Math.max(1, match.start - padding);
        const paddedEnd = Math.min(reference.length, match.end + padding);
        const targets = manual.size ? manual : positionsFromRange(paddedStart, paddedEnd, reference.length);
        return {
          targets,
          source: `TALE/TALEN binding sites matched - spacer ${match.spacerLength} bp${padding ? ` - padding ${padding} bp` : ''}`,
          warning: '',
          details: {
            left,
            right,
            spacerLength: match.spacerLength,
            padding,
            spacerStart: match.start,
            spacerEnd: match.end,
            paddedStart,
            paddedEnd,
            leftStart: match.leftStart,
            leftEnd: match.leftEnd,
            rightStart: match.rightStart,
            rightEnd: match.rightEnd
          },
          spacerRegion: { start: match.start, end: match.end, label: 'Spacer' },
          primeModel: null
        };
      }
      return fallback('TALE/TALEN mode: left/right binding sites were not found in the reference, so manual target positions are used.');
    }
    if (spacer) {
      const match = findSequenceEitherStrand(reference, spacer);
      if (match) {
        const paddedStart = Math.max(1, match.start - padding);
        const paddedEnd = Math.min(reference.length, match.end + padding);
        const targets = manual.size ? manual : positionsFromRange(paddedStart, paddedEnd, reference.length);
        return {
          targets,
          source: `TALE spacer-only ${match.orientation} match${padding ? ` - padding ${padding} bp` : ''}`,
          warning: 'TALE/TALEN mode: the spacer annotation was inferred from spacer-only matching. Left/right binding sites are recommended when available.',
          details: { spacer, orientation: match.orientation, padding, spacerStart: match.start, spacerEnd: match.end, paddedStart, paddedEnd },
          spacerRegion: { start: match.start, end: match.end, label: 'Spacer' },
          primeModel: null
        };
      }
      return fallback('TALE/TALEN mode: spacer sequence was not found in the reference, so manual target positions are used.');
    }
    return fallback('TALE/TALEN mode: no binding site or spacer sequence was provided, so manual target positions are used.');
  }

  return fallback('');
}

// ---------------------------------------------------------------------------
// FASTQ & Paired-End Parsing (Streaming & Sync)
// ---------------------------------------------------------------------------

export function qScore(char) {
  return Math.max(0, String(char || '!').charCodeAt(0) - 33);
}

export function qChar(score) {
  return String.fromCharCode(Math.max(0, Math.min(93, Math.round(score))) + 33);
}

export function meanQuality(qual) {
  let sum = 0;
  for (let i = 0; i < qual.length; i += 1) sum += Math.max(0, qual.charCodeAt(i) - 33);
  return qual.length ? sum / qual.length : 0;
}

export function median(values) {
  if (!values.length) return 0;
  const copy = values.slice().sort((a, b) => a - b);
  return copy[Math.floor(copy.length / 2)];
}

export function medianFromHistogram(lengthCounts) {
  if (!lengthCounts || !lengthCounts.size) return 0;
  let total = 0;
  for (const count of lengthCounts.values()) total += count;
  if (!total) return 0;
  const target = Math.floor(total / 2);
  const sortedLengths = Array.from(lengthCounts.keys()).sort((a, b) => a - b);
  let cumulative = 0;
  for (const len of sortedLengths) {
    cumulative += lengthCounts.get(len);
    if (cumulative > target) return len;
  }
  return sortedLengths[sortedLengths.length - 1] || 0;
}

export function normalizeReadId(header) {
  return String(header || '')
    .replace(/^@/, '')
    .split(/\s+/)[0]
    .replace(/\/[12]$/, '')
    .replace(/[_\-.]R[12]$/, '');
}

export function emptyParsedGroup() {
  return {
    estimatedRecords: 0,
    totalRecords: 0,
    keptRecords: 0,
    malformedRecords: 0,
    droppedShort: 0,
    droppedQuality: 0,
    droppedN: 0,
    maskedBases: 0,
    readLimitReached: false,
    unique: new Map(),
    meanQualityParts: [],
    totalQuality: 0,
    qualityReads: 0,
    basesKept: 0,
    lengthCounts: new Map(),
    warnings: [],
    pairStats: {
      pairedReads: 0,
      joinedPairs: 0,
      unjoinedPairs: 0,
      unpairedReads: 0
    }
  };
}

export function finalizeParsed(parsed) {
  parsed.uniqueReads = parsed.unique.size;
  parsed.meanQuality = parsed.qualityReads ? parsed.totalQuality / parsed.qualityReads : 0;
  parsed.meanReadLength = parsed.keptRecords ? parsed.basesKept / parsed.keptRecords : 0;
  parsed.medianReadLength = medianFromHistogram(parsed.lengthCounts);
  return parsed;
}

export function mergeParsed(target, parsed) {
  target.estimatedRecords += parsed.estimatedRecords || 0;
  target.totalRecords += parsed.totalRecords || 0;
  target.keptRecords += parsed.keptRecords || 0;
  target.malformedRecords += parsed.malformedRecords || 0;
  target.droppedShort += parsed.droppedShort || 0;
  target.droppedQuality += parsed.droppedQuality || 0;
  target.droppedN += parsed.droppedN || 0;
  target.maskedBases += parsed.maskedBases || 0;
  target.readLimitReached = target.readLimitReached || !!parsed.readLimitReached;
  target.totalQuality += parsed.totalQuality || 0;
  target.qualityReads += parsed.qualityReads || 0;
  target.basesKept += parsed.basesKept || 0;
  if (parsed.meanQuality && (parsed.qualityReads || parsed.keptRecords)) {
    target.meanQualityParts.push({ mean: parsed.meanQuality, n: parsed.qualityReads || parsed.keptRecords });
  }
  if (parsed.lengthCounts) {
    for (const [len, count] of parsed.lengthCounts.entries()) {
      target.lengthCounts.set(len, (target.lengthCounts.get(len) || 0) + count);
    }
  }
  (parsed.warnings || []).forEach((warning) => target.warnings.push(warning));
  if (parsed.pairStats) {
    target.pairStats.pairedReads += parsed.pairStats.pairedReads || 0;
    target.pairStats.joinedPairs += parsed.pairStats.joinedPairs || 0;
    target.pairStats.unjoinedPairs += parsed.pairStats.unjoinedPairs || 0;
    target.pairStats.unpairedReads += parsed.pairStats.unpairedReads || 0;
  }
  for (const [seq, row] of parsed.unique.entries()) {
    const current = target.unique.get(seq) || { sequence: seq, count: 0, qualitySum: 0 };
    current.count += row.count;
    current.qualitySum += row.qualitySum;
    target.unique.set(seq, current);
  }
}

export function addReadToParsed(parsed, seqLine, qualLine, settings) {
  parsed.totalRecords += 1;
  let seq = normalizeSeq(seqLine);
  const rawSeqTrimmed = String(seqLine || '').trim();
  const qual = String(qualLine || '').trim();
  if (!seq || seq.length !== rawSeqTrimmed.length || qual.length < seq.length) {
    parsed.malformedRecords += 1;
    return false;
  }
  if (seq.length < settings.minLen) {
    parsed.droppedShort += 1;
    return false;
  }
  if (settings.dropN && seq.includes('N')) {
    parsed.droppedN += 1;
    return false;
  }
  const qSlice = qual.slice(0, seq.length);
  const meanQ = meanQuality(qSlice);
  parsed.totalQuality += meanQ;
  parsed.qualityReads += 1;
  if (meanQ < settings.minQ) {
    parsed.droppedQuality += 1;
    return false;
  }

  // Optional per-base quality masking (masks low-Q bases to 'N' after read-level QC)
  const minBaseQ = Number(settings.minBaseQ) || 0;
  if (minBaseQ > 0) {
    let masked = 0;
    let out = '';
    for (let i = 0; i < seq.length; i += 1) {
      if (qScore(qSlice[i]) < minBaseQ && seq[i] !== 'N') {
        out += 'N';
        masked += 1;
      } else {
        out += seq[i];
      }
    }
    if (masked) {
      seq = out;
      parsed.maskedBases += masked;
    }
  }

  parsed.keptRecords += 1;
  parsed.basesKept += seq.length;
  parsed.lengthCounts.set(seq.length, (parsed.lengthCounts.get(seq.length) || 0) + 1);
  const current = parsed.unique.get(seq) || { sequence: seq, count: 0, qualitySum: 0 };
  current.count += 1;
  current.qualitySum += meanQ;
  parsed.unique.set(seq, current);
  return true;
}

// Robust 4-line FASTQ state-machine iterator over string chunks or ReadableStream
async function* iterateFastqRecordsFromChunks(chunkIterable) {
  let buffer = '';
  let state = 0; // 0: expect @header, 1: seq, 2: +, 3: qual
  let header = '';
  let seq = '';
  let plus = '';

  const processLine = (rawLine) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (state === 0) {
      if (!line) return null; // safely skip stray blank lines between records
      header = line;
      state = 1;
      return null;
    }
    if (state === 1) {
      seq = line;
      state = 2;
      return null;
    }
    if (state === 2) {
      plus = line;
      state = 3;
      return null;
    }
    const qual = line;
    state = 0;
    const validHeader = header.startsWith('@') && plus.startsWith('+');
    return {
      valid: validHeader,
      header,
      id: validHeader ? normalizeReadId(header) : '',
      sequence: seq,
      quality: qual
    };
  };

  for await (const chunk of chunkIterable) {
    buffer += chunk;
    let start = 0;
    while (true) {
      const nl = buffer.indexOf('\n', start);
      if (nl === -1) break;
      const line = buffer.slice(start, nl);
      start = nl + 1;
      const rec = processLine(line);
      if (rec) yield rec;
    }
    buffer = buffer.slice(start);
  }
  if (buffer.length > 0 || state !== 0) {
    if (buffer.length > 0) {
      const rec = processLine(buffer);
      if (rec) yield rec;
    }
    if (state !== 0) {
      // Truncated trailing FASTQ record
      yield { valid: false, header, id: '', sequence: seq, quality: '' };
    }
  }
}

function iterateFastqRecordsSync(text) {
  const records = [];
  const raw = String(text || '');
  let start = 0;
  let state = 0;
  let header = '';
  let seq = '';
  let plus = '';

  const processLine = (rawLine) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (state === 0) {
      if (!line) return;
      header = line;
      state = 1;
      return;
    }
    if (state === 1) {
      seq = line;
      state = 2;
      return;
    }
    if (state === 2) {
      plus = line;
      state = 3;
      return;
    }
    const qual = line;
    state = 0;
    const valid = header.startsWith('@') && plus.startsWith('+');
    records.push({
      valid,
      header,
      id: valid ? normalizeReadId(header) : '',
      sequence: seq,
      quality: qual
    });
  };

  while (start < raw.length) {
    const nl = raw.indexOf('\n', start);
    if (nl === -1) {
      processLine(raw.slice(start));
      break;
    }
    processLine(raw.slice(start, nl));
    start = nl + 1;
  }
  if (state !== 0) {
    records.push({ valid: false, header, id: '', sequence: seq, quality: '' });
  }
  return records;
}

async function* textChunksFromStream(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let completed = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        completed = true;
        break;
      }
      if (value) yield decoder.decode(value, { stream: true });
    }
    const tail = decoder.decode();
    if (tail) yield tail;
  } finally {
    if (!completed) {
      await reader.cancel().catch(() => {});
    }
    reader.releaseLock();
  }
}

export async function parseFastqStream(stream, settings, onRecordTick, options = {}) {
  const yieldFn = options.yieldFn || null;
  const isCancelled = options.isCancelled || null;
  const parsed = emptyParsedGroup();
  const limit = normalizeReadLimit(settings.readLimit);
  for await (const rec of iterateFastqRecordsFromChunks(textChunksFromStream(stream))) {
    if (isCancelled && isCancelled()) throw new Error('Analysis was canceled.');
    if (parsed.totalRecords >= limit) {
      parsed.readLimitReached = true;
      break;
    }
    parsed.estimatedRecords += 1;
    if (!rec.valid) {
      parsed.totalRecords += 1;
      parsed.malformedRecords += 1;
      continue;
    }
    addReadToParsed(parsed, rec.sequence, rec.quality, settings);
    if (onRecordTick && parsed.totalRecords % 10000 === 0) onRecordTick(parsed.totalRecords);
    if (yieldFn && parsed.totalRecords % 5000 === 0) await yieldFn();
  }
  return finalizeParsed(parsed);
}

export function parseFastqText(text, settings) {
  const parsed = emptyParsedGroup();
  const limit = normalizeReadLimit(settings.readLimit);
  const records = iterateFastqRecordsSync(text);
  parsed.estimatedRecords = records.length;
  for (const rec of records) {
    if (parsed.totalRecords >= limit) {
      parsed.readLimitReached = true;
      break;
    }
    if (!rec.valid) {
      parsed.totalRecords += 1;
      parsed.malformedRecords += 1;
      continue;
    }
    addReadToParsed(parsed, rec.sequence, rec.quality, settings);
  }
  return finalizeParsed(parsed);
}

// Paired-end overlap & Bayesian Phred consensus with full dovetail trimming
export function joinPairedReads(r1, r2) {
  const r2Seq = reverseComplement(normalizeSeq(r2.sequence));
  const r2Qual = String(r2.quality || '').trim().slice(0, r2Seq.length).split('').reverse().join('');
  const r1Seq = normalizeSeq(r1.sequence);
  const r1Qual = String(r1.quality || '').trim().slice(0, r1Seq.length);
  if (!r1Seq || !r2Seq || r1Qual.length < r1Seq.length || r2Qual.length < r2Seq.length) return null;
  return mergeOverlappingReads(r1Seq, r1Qual, r2Seq, r2Qual);
}

export function mergeOverlappingReads(seq1, qual1, seq2, qual2) {
  const minOverlap = Math.min(10, seq1.length, seq2.length);
  if (minOverlap < 4) return null;
  const minCompared = Math.min(minOverlap, 8);
  const minOffset = -(seq2.length - minOverlap);
  const maxOffset = seq1.length - minOverlap;

  let best = null;
  for (let offset = minOffset; offset <= maxOffset; offset += 1) {
    const start = Math.max(0, offset);
    const end = Math.min(seq1.length, offset + seq2.length);
    const overlap = end - start;
    if (overlap < minOverlap) continue;
    let matches = 0;
    let mismatches = 0;
    let compared = 0;
    for (let pos = start; pos < end; pos += 1) {
      const a = seq1[pos];
      const b = seq2[pos - offset];
      if (a === 'N' || b === 'N') continue;
      compared += 1;
      if (a === b) matches += 1;
      else mismatches += 1;
    }
    if (compared < minCompared) continue;
    const identity = matches / compared;
    if (identity < 0.90) continue;
    const score = matches * 2 - mismatches * 6 + overlap * 0.05;
    if (!best || score > best.score) best = { offset, score, identity, overlap, mismatches };
  }
  if (!best) return null;
  return buildConsensus(seq1, qual1, seq2, qual2, best.offset);
}

export function buildConsensus(seq1, qual1, seq2, qual2, offset) {
  // For dovetail (offset < 0), 3' read-through beyond the R2 5' start is trimmed while preserving full R2 extension.
  const start = 0;
  const end = offset < 0
    ? Math.max(0, offset + seq2.length)
    : Math.max(seq1.length, offset + seq2.length);
  let sequence = '';
  let quality = '';
  for (let pos = start; pos < end; pos += 1) {
    const i1 = pos;
    const i2 = pos - offset;
    const has1 = i1 >= 0 && i1 < seq1.length;
    const has2 = i2 >= 0 && i2 < seq2.length;
    if (has1 && has2) {
      const b1 = seq1[i1];
      const b2 = seq2[i2];
      const q1 = qScore(qual1[i1]);
      const q2 = qScore(qual2[i2]);
      if (b1 === 'N' && b2 === 'N') {
        sequence += 'N';
        quality += qChar(Math.min(q1, q2));
      } else if (b1 === b2) {
        sequence += b1;
        quality += qChar(Math.min(41, q1 + q2));
      } else if (b1 === 'N') {
        sequence += b2;
        quality += qChar(q2);
      } else if (b2 === 'N') {
        sequence += b1;
        quality += qChar(q1);
      } else if (q1 >= q2) {
        sequence += b1;
        quality += qChar(Math.max(2, q1 - q2));
      } else {
        sequence += b2;
        quality += qChar(Math.max(2, q2 - q1));
      }
    } else if (has1) {
      sequence += seq1[i1];
      quality += qual1[i1] || '!';
    } else if (has2) {
      sequence += seq2[i2];
      quality += qual2[i2] || '!';
    }
  }
  return { sequence, quality };
}

async function* chainedRecordIterator(iterators) {
  for (const it of iterators) {
    for await (const rec of it) yield rec;
  }
}

function isValidFastqPairMember(rec) {
  if (!rec || !rec.valid) return false;
  const seq = normalizeSeq(rec.sequence);
  const rawLen = String(rec.sequence || '').trim().length;
  const qualLen = String(rec.quality || '').trim().length;
  return !!seq && seq.length === rawLen && qualLen >= seq.length;
}

const MAX_MATE_BUFFER = 250000;

function createMateBuffer() {
  return { map: new Map(), count: 0 };
}

function pushMateBuffer(buffer, id, rec, parsed, warnedRef) {
  if (buffer.count >= MAX_MATE_BUFFER) {
    parsed.pairStats.unpairedReads += 1;
    if (!warnedRef.overflowed) {
      warnedRef.overflowed = true;
      parsed.warnings.push(`paired-end mate buffer limit (${MAX_MATE_BUFFER}) exceeded; excess unmatched reads were counted as unpaired`);
    }
    return false;
  }
  let queue = buffer.map.get(id);
  if (!queue) {
    queue = [];
    buffer.map.set(id, queue);
  }
  queue.push(rec);
  buffer.count += 1;
  return true;
}

function shiftMateBuffer(buffer, id) {
  const queue = buffer.map.get(id);
  if (!queue || !queue.length) return null;
  const rec = queue.shift();
  buffer.count = Math.max(0, buffer.count - 1);
  if (!queue.length) buffer.map.delete(id);
  return rec;
}

export async function parsePairedFastqIterables(r1Iterators, r2Iterators, settings, onRecordTick, options = {}) {
  const yieldFn = options.yieldFn || null;
  const isCancelled = options.isCancelled || null;
  const parsed = emptyParsedGroup();
  const limit = normalizeReadLimit(settings.readLimit);
  const r1Stream = chainedRecordIterator(r1Iterators)[Symbol.asyncIterator]();
  const r2Stream = chainedRecordIterator(r2Iterators)[Symbol.asyncIterator]();
  const r1Buffer = createMateBuffer();
  const r2Buffer = createMateBuffer();
  const warnedRef = { overflowed: false };

  let r1Seen = 0;
  let r2Seen = 0;
  let pairAttempts = 0;
  let stepCount = 0;
  let r1Done = false;
  let r2Done = false;

  const tryJoinPair = (r1, r2) => {
    pairAttempts += 1;
    const joined = joinPairedReads(r1, r2);
    if (!joined) {
      parsed.pairStats.unjoinedPairs += 1;
      return;
    }
    parsed.pairStats.joinedPairs += 1;
    addReadToParsed(parsed, joined.sequence, joined.quality, settings);
  };

  try {
    while (!(r1Done && r2Done)) {
      if (isCancelled && isCancelled()) throw new Error('Analysis was canceled.');
      if (hasFiniteReadLimit(limit) && pairAttempts >= limit) {
        parsed.readLimitReached = true;
        break;
      }

      const [step1, step2] = await Promise.all([
        r1Done ? Promise.resolve({ done: true }) : r1Stream.next(),
        r2Done ? Promise.resolve({ done: true }) : r2Stream.next()
      ]);

      if (step1.done) r1Done = true;
      if (step2.done) r2Done = true;
      if (step1.done && step2.done) break;

      let r1 = null;
      let r2 = null;

      if (!step1.done) {
        r1Seen += 1;
        if (isValidFastqPairMember(step1.value)) r1 = step1.value;
        else parsed.malformedRecords += 1;
      }

      if (!step2.done) {
        r2Seen += 1;
        if (isValidFastqPairMember(step2.value)) r2 = step2.value;
        else parsed.malformedRecords += 1;
      }

      // Fast lockstep path when R1 and R2 arrive in matching order and buffers are empty
      if (r1 && r2 && r1.id === r2.id && !r1Buffer.count && !r2Buffer.count) {
        tryJoinPair(r1, r2);
      } else {
        if (r1) {
          const mate2 = shiftMateBuffer(r2Buffer, r1.id);
          if (mate2) {
            tryJoinPair(r1, mate2);
          } else {
            pushMateBuffer(r1Buffer, r1.id, r1, parsed, warnedRef);
          }
        }
        if (r2) {
          if (hasFiniteReadLimit(limit) && pairAttempts >= limit) {
            parsed.readLimitReached = true;
            break;
          }
          const mate1 = shiftMateBuffer(r1Buffer, r2.id);
          if (mate1) {
            tryJoinPair(mate1, r2);
          } else {
            pushMateBuffer(r2Buffer, r2.id, r2, parsed, warnedRef);
          }
        }
      }

      stepCount += 1;
      if (onRecordTick && pairAttempts && pairAttempts % 10000 === 0) onRecordTick(pairAttempts);
      if (yieldFn && stepCount % 5000 === 0) await yieldFn();
    }
  } finally {
    await r1Stream.return?.().catch(() => {});
    await r2Stream.return?.().catch(() => {});
  }

  parsed.pairStats.pairedReads = pairAttempts;
  if (!parsed.readLimitReached) {
    parsed.pairStats.unpairedReads += r1Buffer.count + r2Buffer.count;
  }
  parsed.estimatedRecords = Math.max(r1Seen, r2Seen);
  parsed.totalRecords =
    parsed.keptRecords +
    parsed.droppedShort +
    parsed.droppedQuality +
    parsed.droppedN +
    parsed.malformedRecords +
    parsed.pairStats.unjoinedPairs +
    parsed.pairStats.unpairedReads;

  if (parsed.pairStats.unjoinedPairs) {
    parsed.warnings.push(`${parsed.pairStats.unjoinedPairs} paired-end read(s) did not meet overlap criteria`);
  }
  if (parsed.pairStats.unpairedReads) {
    parsed.warnings.push(`${parsed.pairStats.unpairedReads} read(s) had no mate`);
  }
  return finalizeParsed(parsed);
}

export function parsePairedFastqTexts(r1Texts, r2Texts, settings) {
  const parsed = emptyParsedGroup();
  const limit = normalizeReadLimit(settings.readLimit);
  const r1All = [];
  const r2All = [];
  for (const text of r1Texts) {
    for (const rec of iterateFastqRecordsSync(text)) r1All.push(rec);
  }
  for (const text of r2Texts) {
    for (const rec of iterateFastqRecordsSync(text)) r2All.push(rec);
  }
  const r1Buffer = createMateBuffer();
  const r2Buffer = createMateBuffer();
  const warnedRef = { overflowed: false };
  let r1Seen = 0;
  let r2Seen = 0;
  let pairAttempts = 0;
  const maxLen = Math.max(r1All.length, r2All.length);

  const tryJoinPair = (r1, r2) => {
    pairAttempts += 1;
    const joined = joinPairedReads(r1, r2);
    if (!joined) {
      parsed.pairStats.unjoinedPairs += 1;
      return;
    }
    parsed.pairStats.joinedPairs += 1;
    addReadToParsed(parsed, joined.sequence, joined.quality, settings);
  };

  for (let i = 0; i < maxLen; i += 1) {
    if (hasFiniteReadLimit(limit) && pairAttempts >= limit) {
      parsed.readLimitReached = true;
      break;
    }
    const raw1 = i < r1All.length ? r1All[i] : null;
    const raw2 = i < r2All.length ? r2All[i] : null;
    let r1 = null;
    let r2 = null;
    if (raw1) {
      r1Seen += 1;
      if (isValidFastqPairMember(raw1)) r1 = raw1;
      else parsed.malformedRecords += 1;
    }
    if (raw2) {
      r2Seen += 1;
      if (isValidFastqPairMember(raw2)) r2 = raw2;
      else parsed.malformedRecords += 1;
    }
    if (r1 && r2 && r1.id === r2.id && !r1Buffer.count && !r2Buffer.count) {
      tryJoinPair(r1, r2);
    } else {
      if (r1) {
        const mate2 = shiftMateBuffer(r2Buffer, r1.id);
        if (mate2) {
          tryJoinPair(r1, mate2);
        } else {
          pushMateBuffer(r1Buffer, r1.id, r1, parsed, warnedRef);
        }
      }
      if (r2) {
        if (hasFiniteReadLimit(limit) && pairAttempts >= limit) {
          parsed.readLimitReached = true;
          break;
        }
        const mate1 = shiftMateBuffer(r1Buffer, r2.id);
        if (mate1) {
          tryJoinPair(mate1, r2);
        } else {
          pushMateBuffer(r2Buffer, r2.id, r2, parsed, warnedRef);
        }
      }
    }
  }

  parsed.pairStats.pairedReads = pairAttempts;
  if (!parsed.readLimitReached) {
    parsed.pairStats.unpairedReads += r1Buffer.count + r2Buffer.count;
  }
  parsed.estimatedRecords = Math.max(r1Seen, r2Seen);
  parsed.totalRecords =
    parsed.keptRecords +
    parsed.droppedShort +
    parsed.droppedQuality +
    parsed.droppedN +
    parsed.malformedRecords +
    parsed.pairStats.unjoinedPairs +
    parsed.pairStats.unpairedReads;

  if (parsed.pairStats.unjoinedPairs) {
    parsed.warnings.push(`${parsed.pairStats.unjoinedPairs} paired-end read(s) did not meet overlap criteria`);
  }
  if (parsed.pairStats.unpairedReads) {
    parsed.warnings.push(`${parsed.pairStats.unpairedReads} read(s) had no mate`);
  }
  return finalizeParsed(parsed);
}

export async function parsePairedFastqStreams(r1Streams, r2Streams, settings, onRecordTick, options = {}) {
  const r1Iterators = r1Streams.map((stream) => iterateFastqRecordsFromChunks(textChunksFromStream(stream)));
  const r2Iterators = r2Streams.map((stream) => iterateFastqRecordsFromChunks(textChunksFromStream(stream)));
  return parsePairedFastqIterables(r1Iterators, r2Iterators, settings, onRecordTick, options);
}

export async function parseFileGroupWithStreamOpener(group, allFileNames, settings, openStream, onRecordTick, options = {}) {
  const parsedGroup = emptyParsedGroup();
  const limit = normalizeReadLimit(settings.readLimit);
  const nextSettings = () => {
    if (!hasFiniteReadLimit(limit)) return settings;
    const remaining = limit - parsedGroup.totalRecords;
    return remaining > 0 ? { ...settings, readLimit: remaining } : null;
  };
  const joinedFiles = group.files.filter((file) => inputKind(baseNameOf(file)) === 'joined');
  const rawFiles = group.files.filter((file) => inputKind(baseNameOf(file)) === 'raw');

  if (joinedFiles.length) {
    for (const file of joinedFiles) {
      const subSettings = nextSettings();
      if (!subSettings) {
        parsedGroup.readLimitReached = true;
        break;
      }
      mergeParsed(parsedGroup, await parseFastqStream(await openStream(file), subSettings, onRecordTick, options));
    }
    if (rawFiles.length) {
      parsedGroup.warnings.push('raw R1/R2 files skipped because joined FASTQ files were also provided');
    }
    return finalizeParsed(parsedGroup);
  }

  const pairOpt = { autoPair: settings.autoPair !== false };
  const r1Files = rawFiles.filter((file) => inferReadRole(baseNameOf(file), allFileNames, pairOpt) === 'R1');
  const r2Files = rawFiles.filter((file) => inferReadRole(baseNameOf(file), allFileNames, pairOpt) === 'R2');
  const singleFiles = rawFiles.filter((file) => inferReadRole(baseNameOf(file), allFileNames, pairOpt) === 'single');

  if (r1Files.length && r2Files.length) {
    const r1Sorted = r1Files.slice().sort((a, b) => baseNameOf(a).localeCompare(baseNameOf(b)));
    const r2Sorted = r2Files.slice().sort((a, b) => baseNameOf(a).localeCompare(baseNameOf(b)));
    const r1Streams = await Promise.all(r1Sorted.map((file) => openStream(file)));
    const r2Streams = await Promise.all(r2Sorted.map((file) => openStream(file)));
    const paired = await parsePairedFastqStreams(r1Streams, r2Streams, settings, onRecordTick, options);

    if (!paired.pairStats.joinedPairs && paired.pairStats.pairedReads) {
      parsedGroup.warnings.push('no paired-end overlaps found; analyzed R1/R2 independently');
      for (const file of [...r1Sorted, ...r2Sorted]) {
        const subSettings = nextSettings();
        if (!subSettings) {
          parsedGroup.readLimitReached = true;
          break;
        }
        mergeParsed(parsedGroup, await parseFastqStream(await openStream(file), subSettings, onRecordTick, options));
      }
    } else {
      mergeParsed(parsedGroup, paired);
    }
    for (const file of singleFiles) {
      const subSettings = nextSettings();
      if (!subSettings) {
        parsedGroup.readLimitReached = true;
        break;
      }
      mergeParsed(parsedGroup, await parseFastqStream(await openStream(file), subSettings, onRecordTick, options));
    }
  } else {
    for (const file of rawFiles) {
      const subSettings = nextSettings();
      if (!subSettings) {
        parsedGroup.readLimitReached = true;
        break;
      }
      mergeParsed(parsedGroup, await parseFastqStream(await openStream(file), subSettings, onRecordTick, options));
    }
  }

  return finalizeParsed(parsedGroup);
}

// ---------------------------------------------------------------------------
// Gotoh Affine-Gap Semi-Global Aligner + K-mer Pre-Check + Left Alignment
// ---------------------------------------------------------------------------

const DP_NEG_INF = -1000000000;
let dpScratchCap = 0;
let prevM = new Int32Array(0);
let currM = new Int32Array(0);
let prevD = new Int32Array(0);
let currD = new Int32Array(0);
let prevI = new Int32Array(0);
let currI = new Int32Array(0);
let traceBuf = new Uint8Array(0);

export function releaseDpBuffers() {
  dpScratchCap = 0;
  prevM = new Int32Array(0);
  currM = new Int32Array(0);
  prevD = new Int32Array(0);
  currD = new Int32Array(0);
  prevI = new Int32Array(0);
  currI = new Int32Array(0);
  traceBuf = new Uint8Array(0);
}

function ensureDpBuffers(n, m) {
  const rowWidth = m + 1;
  const totalCells = (n + 1) * rowWidth;
  if (rowWidth > prevM.length) {
    const newWidth = Math.max(rowWidth, 512);
    prevM = new Int32Array(newWidth);
    currM = new Int32Array(newWidth);
    prevD = new Int32Array(newWidth);
    currD = new Int32Array(newWidth);
    prevI = new Int32Array(newWidth);
    currI = new Int32Array(newWidth);
  }
  if (totalCells > dpScratchCap) {
    dpScratchCap = Math.max(totalCells, 262144);
    traceBuf = new Uint8Array(dpScratchCap);
  }
}

export function buildRefIndex(reference, k = ALIGNMENT_PARAMS.kmerSize) {
  const kmers = new Map();
  const effectiveK = Math.min(k, Math.max(4, reference.length));
  for (let i = 0; i <= reference.length - effectiveK; i += 1) {
    const mer = reference.slice(i, i + effectiveK);
    if (mer.includes('N')) continue;
    let list = kmers.get(mer);
    if (!list) {
      list = [];
      kmers.set(mer, list);
    }
    list.push(i);
  }
  return { reference, k: effectiveK, kmers };
}

function countKmerHits(seq, refIndex) {
  if (!refIndex || seq.length < refIndex.k) return 0;
  let hits = 0;
  const step = seq.length > 200 ? 2 : 1;
  for (let i = 0; i <= seq.length - refIndex.k; i += step) {
    const mer = seq.slice(i, i + refIndex.k);
    if (refIndex.kmers.has(mer)) hits += 1;
  }
  return hits;
}

function trimLongReadWithIndex(reference, sequence, refIndex) {
  if (sequence.length <= reference.length + 160) return sequence;
  const minWindow = Math.min(sequence.length, reference.length + 160);
  if (refIndex && refIndex.kmers.size) {
    const offsets = new Map();
    let bestOffset = null;
    let bestHits = 0;
    for (let j = 0; j <= sequence.length - refIndex.k; j += 2) {
      const mer = sequence.slice(j, j + refIndex.k);
      const refPositions = refIndex.kmers.get(mer);
      if (!refPositions) continue;
      for (const refPos of refPositions) {
        const bucket = Math.round((j - refPos) / 16) * 16;
        const nextCount = (offsets.get(bucket) || 0) + 1;
        offsets.set(bucket, nextCount);
        if (nextCount > bestHits) {
          bestHits = nextCount;
          bestOffset = bucket;
        }
      }
    }
    if (bestOffset != null && bestHits >= 2) {
      const threshold = Math.max(2, Math.floor(bestHits * 0.25));
      let minBucket = bestOffset;
      let maxBucket = bestOffset;
      for (const [bucket, count] of offsets.entries()) {
        if (count >= threshold) {
          if (bucket < minBucket) minBucket = bucket;
          if (bucket > maxBucket) maxBucket = bucket;
        }
      }
      const spanStart = Math.max(0, minBucket - 60);
      const spanEnd = Math.min(sequence.length, maxBucket + reference.length + 60);
      if (spanEnd - spanStart <= reference.length + 320 && spanEnd > spanStart) {
        return sequence.slice(spanStart, spanEnd);
      }
      const start = Math.max(0, Math.min(sequence.length - minWindow, bestOffset - 60));
      return sequence.slice(start, start + minWindow);
    }
  }
  let bestStart = 0;
  let bestScore = -Infinity;
  const step = Math.max(1, Math.floor((sequence.length - minWindow) / 80));
  for (let start = 0; start + minWindow <= sequence.length; start += step) {
    let matches = 0;
    const limit = Math.min(reference.length, minWindow);
    for (let i = 0; i < limit; i += 1) {
      if (reference[i] === sequence[start + i]) matches += 1;
    }
    if (matches > bestScore) {
      bestScore = matches;
      bestStart = start;
    }
  }
  return sequence.slice(bestStart, bestStart + minWindow);
}

function basePairScore(a, b) {
  if (a === 'N' || b === 'N') return ALIGNMENT_PARAMS.neutralN;
  return a === b ? ALIGNMENT_PARAMS.match : ALIGNMENT_PARAMS.mismatch;
}

function computeAlignmentMetrics(alignedRef, alignedRead) {
  let coveredStartCol = -1;
  let coveredEndCol = -1;
  for (let k = 0; k < alignedRef.length; k += 1) {
    if (alignedRef[k] !== '-' && alignedRead[k] !== '-') {
      if (coveredStartCol === -1) coveredStartCol = k;
      coveredEndCol = k;
    }
  }
  if (coveredStartCol === -1) {
    return { matches: 0, mismatches: 0, indelCols: 0, alignedLength: 0, identity: 0, coveredCols: 0 };
  }
  let matches = 0;
  let mismatches = 0;
  let indelCols = 0;
  for (let k = coveredStartCol; k <= coveredEndCol; k += 1) {
    const rb = alignedRef[k];
    const qb = alignedRead[k];
    if (rb === '-' || qb === '-') {
      indelCols += 1;
    } else if (rb === 'N' || qb === 'N') {
      // Neutral ambiguous base: excluded from mismatches and identity denominator
    } else if (rb === qb) {
      matches += 1;
    } else {
      mismatches += 1;
    }
  }
  const alignedLength = matches + mismatches + indelCols;
  return {
    matches,
    mismatches,
    indelCols,
    alignedLength,
    identity: alignedLength ? matches / alignedLength : 0,
    coveredCols: coveredEndCol - coveredStartCol + 1
  };
}

function safeDirectAlignment(reference, sequence, orientation) {
  const n = reference.length;
  if (n !== sequence.length || n < 12) return null;
  let score = 0;
  let mismatches = 0;
  let matches = 0;

  for (let i = 0; i < n; i += 1) {
    const rb = reference[i];
    const qb = sequence[i];
    if (rb === 'N' || qb === 'N') return null;
    if (rb === qb) {
      matches += 1;
      score += ALIGNMENT_PARAMS.match;
    } else {
      mismatches += 1;
      if (mismatches > 1) return null;
      score += ALIGNMENT_PARAMS.mismatch;
      // Never fast-path terminal mismatches (could be soft-clip or shifted repeat)
      if (i < 3 || i >= n - 3) return null;
    }
  }

  const alignedLength = matches + mismatches;
  const identity = alignedLength ? matches / alignedLength : 0;
  if (identity < 0.96) return null;

  return {
    alignedRef: reference,
    alignedRead: sequence,
    score,
    orientation,
    refStartOffset: 0,
    identity,
    refCoverage: 1
  };
}

export function leftAlignStrings(rawRef, rawRead) {
  const alignedRef = [];
  const alignedRead = [];
  for (let k = 0; k < rawRef.length; k += 1) {
    if (rawRef[k] === '-' && rawRead[k] === '-') continue;
    alignedRef.push(rawRef[k]);
    alignedRead.push(rawRead[k]);
  }
  const len = alignedRef.length;
  if (!len) return { alignedRef: '', alignedRead: '' };

  let coveredStartCol = -1;
  let coveredEndCol = -1;
  for (let k = 0; k < len; k += 1) {
    if (alignedRef[k] !== '-' && alignedRead[k] !== '-') {
      if (coveredStartCol === -1) coveredStartCol = k;
      coveredEndCol = k;
    }
  }
  if (coveredStartCol === -1 || coveredEndCol - coveredStartCol < 2) {
    return { alignedRef: rawRef, alignedRead: rawRead };
  }

  let changed = true;
  let guard = 0;
  while (changed && guard < 16) {
    changed = false;
    guard += 1;
    let k = coveredStartCol + 1;
    while (k < coveredEndCol) {
      // Deletion block in read (alignedRead[k] === '-' && alignedRef[k] !== '-')
      if (alignedRead[k] === '-' && alignedRef[k] !== '-') {
        let start = k;
        let end = k;
        while (end + 1 < coveredEndCol && alignedRead[end + 1] === '-' && alignedRef[end + 1] !== '-') {
          end += 1;
        }
        while (start - 1 > coveredStartCol) {
          if (alignedRead[start - 1] === '-') {
            // Merge adjacent deletion block
            start -= 1;
            changed = true;
            continue;
          }
          if (
            alignedRef[start - 1] !== '-' &&
            alignedRef[start - 1] === alignedRead[start - 1] &&
            alignedRef[end] === alignedRef[start - 1]
          ) {
            alignedRead[end] = alignedRead[start - 1];
            alignedRead[start - 1] = '-';
            start -= 1;
            end -= 1;
            changed = true;
          } else {
            break;
          }
        }
        k = end + 1;
        continue;
      }

      // Insertion block in read (alignedRef[k] === '-' && alignedRead[k] !== '-')
      if (alignedRef[k] === '-' && alignedRead[k] !== '-') {
        let start = k;
        let end = k;
        while (end + 1 < coveredEndCol && alignedRef[end + 1] === '-' && alignedRead[end + 1] !== '-') {
          end += 1;
        }
        while (start - 1 > coveredStartCol) {
          if (alignedRef[start - 1] === '-') {
            start -= 1;
            changed = true;
            continue;
          }
          if (
            alignedRead[start - 1] !== '-' &&
            alignedRef[start - 1] === alignedRead[start - 1] &&
            alignedRead[end] === alignedRef[start - 1]
          ) {
            alignedRef[end] = alignedRef[start - 1];
            alignedRef[start - 1] = '-';
            start -= 1;
            end -= 1;
            changed = true;
          } else {
            break;
          }
        }
        k = end + 1;
        continue;
      }

      k += 1;
    }
  }

  return { alignedRef: alignedRef.join(''), alignedRead: alignedRead.join('') };
}

export function gotohSemiGlobal(reference, sequence, orientation = 'forward', forceFull = false) {
  const n = reference.length;
  const m = sequence.length;
  if (!n || !m) {
    return {
      alignedRef: '',
      alignedRead: '',
      score: 0,
      orientation,
      refStartOffset: 0,
      identity: 0,
      refCoverage: 0
    };
  }

  ensureDpBuffers(n, m);
  const width = m + 1;
  const gapOpen = ALIGNMENT_PARAMS.gapOpen;
  const gapExtend = ALIGNMENT_PARAMS.gapExtend;

  const useBand = !forceFull && n > 120 && Math.abs(n - m) <= 30;
  const bandHalf = useBand ? Math.max(48, Math.abs(n - m) + 32) : n + m;

  // Row 0 initialization: semi-global free leading gaps in M
  for (let j = 0; j <= m; j += 1) {
    prevM[j] = 0;
    prevD[j] = DP_NEG_INF;
    prevI[j] = DP_NEG_INF;
    traceBuf[j] = 0;
  }

  let bestScore = DP_NEG_INF;
  let bestI = 0;
  let bestJ = 0;
  let bestState = 0; // 0=M, 1=D, 2=I

  for (let i = 1; i <= n; i += 1) {
    const rowOff = i * width;
    const jStart = useBand ? Math.max(1, i - bandHalf) : 1;
    const jEnd = useBand ? Math.min(m, i + bandHalf) : m;

    if (useBand) {
      currM.fill(DP_NEG_INF, 0, width);
      currD.fill(DP_NEG_INF, 0, width);
      currI.fill(DP_NEG_INF, 0, width);
    }
    currM[0] = 0;
    currD[0] = DP_NEG_INF;
    currI[0] = DP_NEG_INF;
    traceBuf[rowOff] = 0;

    const refChar = reference[i - 1];
    for (let j = jStart; j <= jEnd; j += 1) {
      // Deletion state D[i, j]: advancing i (consuming ref), gap in read
      const dFromM = prevM[j] + gapOpen;
      const dFromD = prevD[j] + gapExtend;
      const dFromI = prevI[j] + gapOpen;
      let dBest = dFromM;
      let dSrc = 0;
      if (dFromD > dBest) {
        dBest = dFromD;
        dSrc = 1;
      }
      if (dFromI > dBest) {
        dBest = dFromI;
        dSrc = 2;
      }
      currD[j] = dBest;

      // Insertion state I[i, j]: advancing j (consuming read), gap in ref
      const iFromM = currM[j - 1] + gapOpen;
      const iFromI = currI[j - 1] + gapExtend;
      const iFromD = currD[j - 1] + gapOpen;
      let iBest = iFromM;
      let iSrc = 0;
      if (iFromI > iBest) {
        iBest = iFromI;
        iSrc = 2;
      }
      if (iFromD > iBest) {
        iBest = iFromD;
        iSrc = 1;
      }
      currI[j] = iBest;

      // Match/Mismatch state M[i, j]
      const mFromM = prevM[j - 1];
      const mFromD = prevD[j - 1];
      const mFromI = prevI[j - 1];
      let mBest = mFromM;
      let mSrc = 0;
      if (mFromD > mBest) {
        mBest = mFromD;
        mSrc = 1;
      }
      if (mFromI > mBest) {
        mBest = mFromI;
        mSrc = 2;
      }
      currM[j] = mBest + basePairScore(refChar, sequence[j - 1]);

      traceBuf[rowOff + j] = (mSrc & 3) | ((dSrc & 3) << 2) | ((iSrc & 3) << 4);
    }

    // Check right boundary j = m for semi-global termination
    if (jEnd === m) {
      if (currM[m] > bestScore) {
        bestScore = currM[m];
        bestI = i;
        bestJ = m;
        bestState = 0;
      }
      if (currD[m] > bestScore) {
        bestScore = currD[m];
        bestI = i;
        bestJ = m;
        bestState = 1;
      }
      if (currI[m] > bestScore) {
        bestScore = currI[m];
        bestI = i;
        bestJ = m;
        bestState = 2;
      }
    }

    // Check bottom boundary i = n for semi-global termination
    if (i === n) {
      for (let j = jStart; j <= jEnd; j += 1) {
        if (currM[j] > bestScore) {
          bestScore = currM[j];
          bestI = n;
          bestJ = j;
          bestState = 0;
        }
        if (currD[j] > bestScore) {
          bestScore = currD[j];
          bestI = n;
          bestJ = j;
          bestState = 1;
        }
        if (currI[j] > bestScore) {
          bestScore = currI[j];
          bestI = n;
          bestJ = j;
          bestState = 2;
        }
      }
    }

    // Swap DP rows
    let tmp = prevM; prevM = currM; currM = tmp;
    tmp = prevD; prevD = currD; currD = tmp;
    tmp = prevI; prevI = currI; currI = tmp;
  }

  // Handle corner case where 0-length end score 0 wasn't beaten
  if (bestScore < 0) {
    bestScore = 0;
    bestI = 0;
    bestJ = 0;
    bestState = 0;
  }

  const refOut = [];
  const readOut = [];
  let i = bestI;
  let j = bestJ;
  let state = bestState;
  let touchedBandEdge = false;

  while (i > 0 && j > 0) {
    if (useBand && Math.abs(i - j) >= bandHalf - 2) {
      touchedBandEdge = true;
    }
    const packed = traceBuf[i * width + j];
    if (state === 0) {
      refOut.push(reference[i - 1]);
      readOut.push(sequence[j - 1]);
      state = packed & 3;
      i -= 1;
      j -= 1;
    } else if (state === 1) {
      refOut.push(reference[i - 1]);
      readOut.push('-');
      state = (packed >> 2) & 3;
      i -= 1;
    } else {
      refOut.push('-');
      readOut.push(sequence[j - 1]);
      state = (packed >> 4) & 3;
      j -= 1;
    }
  }

  const endpointNearBand = Math.abs(bestI - bestJ) >= bandHalf - 4;
  const startNearBand = i >= bandHalf - 4 || j >= bandHalf - 4;
  const lowScore = bestScore < Math.min(n, m) * ALIGNMENT_PARAMS.match * 0.5;
  if (useBand && (touchedBandEdge || endpointNearBand || startNearBand || lowScore)) {
    return gotohSemiGlobal(reference, sequence, orientation, true);
  }

  refOut.reverse();
  readOut.reverse();
  const normalized = leftAlignStrings(refOut.join(''), readOut.join(''));
  const metrics = computeAlignmentMetrics(normalized.alignedRef, normalized.alignedRead);

  const refBasesCovered = metrics.coveredCols - (normalized.alignedRef.split('-').length - 1);
  // Compute exact refCoverage from covered ref span
  let firstRef = -1;
  let lastRef = -1;
  let rp = i;
  for (let k = 0; k < normalized.alignedRef.length; k += 1) {
    if (normalized.alignedRef[k] !== '-') {
      rp += 1;
      if (normalized.alignedRead[k] !== '-') {
        if (firstRef === -1) firstRef = rp;
        lastRef = rp;
      }
    }
  }
  const refSpan = firstRef !== -1 ? (lastRef - firstRef + 1) : Math.max(0, refBasesCovered);
  const refCoverage = n ? refSpan / n : 0;

  if (useBand && (metrics.identity < 0.85 || refCoverage < 0.65)) {
    return gotohSemiGlobal(reference, sequence, orientation, true);
  }

  return {
    alignedRef: normalized.alignedRef,
    alignedRead: normalized.alignedRead,
    score: bestScore,
    orientation,
    refStartOffset: i,
    identity: metrics.identity,
    refCoverage
  };
}

export function alignCandidate(reference, sequence, orientation, refIndex = null) {
  const trimmed = trimLongReadWithIndex(reference, sequence, refIndex);
  const direct = safeDirectAlignment(reference, trimmed, orientation);
  if (direct) return direct;
  let result = gotohSemiGlobal(reference, trimmed, orientation, false);
  if (
    trimmed.length < sequence.length &&
    sequence.length <= reference.length + 600 &&
    (result.identity < 0.85 || (result.refCoverage ?? 0) < 0.65)
  ) {
    const untrimmed = gotohSemiGlobal(reference, sequence, orientation, true);
    if (untrimmed.score > result.score) result = untrimmed;
  }
  return result;
}

export function alignRead(reference, sequence, refIndex = null) {
  // Ultra-fast exact match paths
  if (sequence === reference) {
    return {
      alignedRef: reference,
      alignedRead: sequence,
      score: reference.length * ALIGNMENT_PARAMS.match,
      orientation: 'forward',
      refStartOffset: 0,
      identity: 1,
      refCoverage: 1
    };
  }
  const rcSeq = reverseComplement(sequence);
  if (rcSeq === reference) {
    return {
      alignedRef: reference,
      alignedRead: rcSeq,
      score: reference.length * ALIGNMENT_PARAMS.match,
      orientation: 'reverse',
      refStartOffset: 0,
      identity: 1,
      refCoverage: 1
    };
  }

  // K-mer orientation pre-check to skip clearly wrong strand DP, with opposite-strand fallback on weak hits
  if (refIndex && refIndex.kmers && refIndex.kmers.size) {
    const fwdHits = countKmerHits(sequence, refIndex);
    const revHits = countKmerHits(rcSeq, refIndex);
    if (fwdHits >= revHits * 2 + 4) {
      const candidate = alignCandidate(reference, sequence, 'forward', refIndex);
      if (candidate.identity >= 0.85 && (candidate.refCoverage ?? 1) >= 0.65) return candidate;
      const opposite = alignCandidate(reference, rcSeq, 'reverse', refIndex);
      return opposite.score > candidate.score ? opposite : candidate;
    }
    if (revHits >= fwdHits * 2 + 4) {
      const candidate = alignCandidate(reference, rcSeq, 'reverse', refIndex);
      if (candidate.identity >= 0.85 && (candidate.refCoverage ?? 1) >= 0.65) return candidate;
      const opposite = alignCandidate(reference, sequence, 'forward', refIndex);
      return opposite.score > candidate.score ? opposite : candidate;
    }
  }

  const forward = alignCandidate(reference, sequence, 'forward', refIndex);
  const reverse = alignCandidate(reference, rcSeq, 'reverse', refIndex);
  return reverse.score > forward.score ? reverse : forward;
}

// ---------------------------------------------------------------------------
// Event-based Edit Calling & Conservation-Safe Per-Position Counting
// ---------------------------------------------------------------------------

export function collectEdits(alignment) {
  const items = [];
  const nPositions = [];
  const indelSizes = [];
  let refPos = alignment.refStartOffset || 0;
  let mismatchCount = 0;
  let insertionCount = 0;
  let deletionCount = 0;
  let coveredStart = 0;
  let coveredEnd = 0;
  let coveredStartColumn = -1;
  let coveredEndColumn = -1;

  for (let i = 0; i < alignment.alignedRef.length; i += 1) {
    const refBase = alignment.alignedRef[i];
    const readBase = alignment.alignedRead[i];
    if (refBase !== '-') {
      refPos += 1;
      if (readBase !== '-') {
        if (!coveredStart) coveredStart = refPos;
        coveredEnd = refPos;
        if (coveredStartColumn === -1) coveredStartColumn = i;
        coveredEndColumn = i;
      }
    }
  }

  refPos = alignment.refStartOffset || 0;
  let i = 0;
  const len = alignment.alignedRef.length;

  while (i < len) {
    const refBase = alignment.alignedRef[i];
    const readBase = alignment.alignedRead[i];

    // Contiguous deletion event
    if (refBase !== '-' && readBase === '-') {
      const startPos = refPos + 1;
      let delSeq = '';
      let k = i;
      while (k < len && alignment.alignedRef[k] !== '-' && alignment.alignedRead[k] === '-') {
        refPos += 1;
        delSeq += alignment.alignedRef[k];
        k += 1;
      }
      const endPos = refPos;
      if (coveredStart && coveredEnd && startPos >= coveredStart && endPos <= coveredEnd) {
        const eventLen = endPos - startPos + 1;
        deletionCount += eventLen;
        indelSizes.push(-eventLen);
        items.push({
          type: 'deletion',
          position: startPos,
          endPosition: endPos,
          ref: delSeq,
          alt: '-',
          length: eventLen
        });
      }
      i = k;
      continue;
    }

    // Contiguous insertion event
    if (refBase === '-' && readBase !== '-') {
      const anchorPos = Math.max(1, refPos);
      let insSeq = '';
      let k = i;
      while (k < len && alignment.alignedRef[k] === '-' && alignment.alignedRead[k] !== '-') {
        insSeq += alignment.alignedRead[k];
        k += 1;
      }
      if (coveredStartColumn !== -1 && i > coveredStartColumn && k - 1 < coveredEndColumn) {
        insertionCount += insSeq.length;
        indelSizes.push(insSeq.length);
        items.push({
          type: 'insertion',
          position: anchorPos,
          endPosition: anchorPos,
          ref: '+',
          alt: insSeq,
          length: insSeq.length
        });
      }
      i = k;
      continue;
    }

    // Aligned base pair
    if (refBase !== '-') {
      refPos += 1;
      const insideCovered = coveredStart && coveredEnd && refPos >= coveredStart && refPos <= coveredEnd;
      if (insideCovered) {
        if (readBase === 'N' || refBase === 'N') {
          if (readBase === 'N') nPositions.push(refPos);
        } else if (refBase !== readBase) {
          mismatchCount += 1;
          items.push({
            type: 'substitution',
            position: refPos,
            endPosition: refPos,
            ref: refBase,
            alt: readBase,
            length: 1
          });
        }
      }
    }
    i += 1;
  }

  const signature = items.slice(0, 12).map((edit) => formatEditLabel(edit)).join('; ');
  const overflow = items.length > 12 ? `; +${items.length - 12} more` : '';

  return {
    items,
    nPositions,
    indelSizes,
    mismatchCount,
    insertionCount,
    deletionCount,
    hasIndel: insertionCount + deletionCount > 0,
    hasAnyEdit: items.length > 0,
    signature: signature ? signature + overflow : '',
    coveredStart,
    coveredEnd
  };
}

export function getSignalReads(stat, mode) {
  if (mode === 'substitution') return stat.substitutionReads;
  if (mode === 'indel') return stat.indelReads != null ? stat.indelReads : (stat.deletionReads + stat.insertionReads);
  if (mode === 'intended') return stat.intendedEditReads || 0;
  if (mode === 'unwanted') return stat.unwantedEditReads || 0;
  return stat.editedReads;
}

export function getExpectedEditReads(stat, expectedEdit) {
  if (!expectedEdit || stat.refBase !== expectedEdit.from) return 0;
  return stat[expectedEdit.to] || 0;
}

function classifyReadPrimeOutcome(edits, primeModel) {
  if (!primeModel || !primeModel.intendedEdits || !primeModel.intendedEdits.length) return null;
  const intendedKeys = primeModel.intendedKeys;
  const matchedIntended = new Set();
  let unwantedIndels = 0;
  let unwantedSubs = 0;

  for (const edit of edits.items) {
    const cls = classifyEdit(edit, primeModel);
    if (cls === 'intended') {
      matchedIntended.add(editKey(edit));
    } else if (cls === 'unwanted') {
      if (edit.type === 'deletion' || edit.type === 'insertion') unwantedIndels += 1;
      else if (edit.type === 'substitution') unwantedSubs += 1;
    }
  }

  const allIntended = matchedIntended.size === intendedKeys.size;
  const someIntended = matchedIntended.size > 0;
  const hasUnwanted = unwantedIndels + unwantedSubs > 0;

  if (allIntended && !hasUnwanted) return 'pureIntended';
  if (allIntended && hasUnwanted) return 'intendedWithUnwanted';
  if (someIntended) return 'partialIntended';
  if (unwantedIndels > 0) return 'unwantedIndel';
  if (unwantedSubs > 0) return 'unwantedSub';
  return 'unedited';
}

export async function analyzeSample(group, parsedGroup, reference, settings, onProgress, options = {}) {
  const yieldFn = options.yieldFn || null;
  const isCancelled = options.isCancelled || null;
  const refIndex = options.refIndex || buildRefIndex(reference);
  const minIdentity = normalizeFraction(settings.minIdentity ?? 0.8, 0.8);
  const minCoverage = normalizeFraction(settings.minCoverage ?? 0.25, 0.25);

  const stats = Array.from({ length: reference.length }, (_, idx) => ({
    position: idx + 1,
    refBase: reference[idx],
    refReads: 0,
    substitutionReads: 0,
    nonIndelSubstitutionReads: 0,
    deletionReads: 0,
    insertionReads: 0,
    indelReads: 0,
    intendedEditReads: 0,
    unwantedEditReads: 0,
    editedReads: 0,
    coveredReads: 0,
    A: 0,
    C: 0,
    G: 0,
    T: 0,
    N: 0
  }));

  const alleles = [];
  const indelSizeCounts = new Map();
  let alignedReads = 0;
  let noIndelReads = 0;
  let anyIndelReads = 0;
  let editedReads = 0;
  let noIndelSubstitutionEditedReads = 0;
  let noIndelCMutationReads = 0;
  let noIndelGMutationReads = 0;
  let noIndelCgMutationReads = 0;
  let lowIdentityReads = 0;
  let lowCoverageReads = 0;
  let totalIdentity = 0;
  let identityWeight = 0;
  const primeCounts = {
    pureIntendedReads: 0,
    intendedWithUnwantedReads: 0,
    partialIntendedReads: 0,
    unwantedIndelReads: 0,
    unwantedSubReads: 0,
    uneditedReads: 0
  };

  const primeModel = settings.primeModel || null;
  const uniqueRows = Array.from(parsedGroup.unique.values()).sort((a, b) => b.count - a.count);

  for (let idx = 0; idx < uniqueRows.length; idx += 1) {
    if (isCancelled && isCancelled()) throw new Error('Analysis was canceled.');
    const row = uniqueRows[idx];
    const alignment = alignRead(reference, row.sequence, refIndex);

    // Check identity first, then coverage so every excluded read goes to exactly one bucket
    if (alignment.identity < minIdentity) {
      lowIdentityReads += row.count;
      continue;
    }
    if ((alignment.refCoverage ?? 1) < minCoverage) {
      lowCoverageReads += row.count;
      continue;
    }

    const edits = collectEdits(alignment);
    alignedReads += row.count;
    totalIdentity += alignment.identity * row.count;
    identityWeight += row.count;
    if (!edits.hasIndel) noIndelReads += row.count;
    else anyIndelReads += row.count;
    if (edits.hasAnyEdit) editedReads += row.count;

    for (const size of edits.indelSizes) {
      indelSizeCounts.set(size, (indelSizeCounts.get(size) || 0) + row.count);
    }

    // Coverage accounting: exclude N-masked positions from coveredReads denominator, record in stat.N
    const nPosSet = new Set(edits.nPositions);
    if (edits.coveredStart && edits.coveredEnd) {
      for (let position = edits.coveredStart; position <= edits.coveredEnd; position += 1) {
        const stat = stats[position - 1];
        if (!stat) continue;
        if (nPosSet.has(position)) {
          stat.N += row.count;
        } else {
          stat.coveredReads += row.count;
        }
      }
    }

    // Per-read unique position Sets prevent ANY counter from double-counting (>100%)
    const subPos = new Map();
    const delPos = new Set();
    const insPos = new Set();
    const intendedPos = new Set();
    const unwantedPos = new Set();
    const editedPos = new Set();

    let hasSubstitutionEdit = false;
    let hasCMutation = false;
    let hasGMutation = false;

    for (const edit of edits.items) {
      const editClass = classifyEdit(edit, primeModel);
      if (edit.type === 'substitution') {
        const stat = stats[edit.position - 1];
        if (!stat || nPosSet.has(edit.position)) continue;
        hasSubstitutionEdit = true;
        if (stat.refBase === 'C') hasCMutation = true;
        if (stat.refBase === 'G') hasGMutation = true;
        if (!subPos.has(edit.position)) subPos.set(edit.position, edit.alt);
        editedPos.add(edit.position);
        if (editClass === 'intended') intendedPos.add(edit.position);
        else if (editClass === 'unwanted') unwantedPos.add(edit.position);
      } else if (edit.type === 'deletion') {
        const endPos = edit.endPosition || edit.position;
        for (let p = edit.position; p <= endPos; p += 1) {
          if (p < 1 || p > reference.length || nPosSet.has(p)) continue;
          delPos.add(p);
          editedPos.add(p);
          if (editClass === 'intended') intendedPos.add(p);
          else if (editClass === 'unwanted') unwantedPos.add(p);
        }
      } else if (edit.type === 'insertion') {
        const p = Math.max(1, Math.min(reference.length, edit.position));
        if (!stats[p - 1] || nPosSet.has(p)) continue;
        insPos.add(p);
        editedPos.add(p);
        if (editClass === 'intended') intendedPos.add(p);
        else if (editClass === 'unwanted') unwantedPos.add(p);
      }
    }

    for (const [p, alt] of subPos.entries()) {
      const stat = stats[p - 1];
      stat.substitutionReads += row.count;
      if (!edits.hasIndel) stat.nonIndelSubstitutionReads += row.count;
      if (alt === 'A' || alt === 'C' || alt === 'G' || alt === 'T') {
        stat[alt] += row.count;
      }
    }
    for (const p of delPos) {
      stats[p - 1].deletionReads += row.count;
    }
    for (const p of insPos) {
      stats[p - 1].insertionReads += row.count;
    }
    const indelUnion = new Set([...delPos, ...insPos]);
    for (const p of indelUnion) {
      stats[p - 1].indelReads += row.count;
    }
    for (const p of intendedPos) {
      stats[p - 1].intendedEditReads += row.count;
    }
    for (const p of unwantedPos) {
      stats[p - 1].unwantedEditReads += row.count;
    }
    for (const p of editedPos) {
      stats[p - 1].editedReads += row.count;
    }

    if (!edits.hasIndel) {
      if (hasSubstitutionEdit) noIndelSubstitutionEditedReads += row.count;
      if (hasCMutation) noIndelCMutationReads += row.count;
      if (hasGMutation) noIndelGMutationReads += row.count;
      if (hasCMutation || hasGMutation) noIndelCgMutationReads += row.count;
    }

    const peOutcome = classifyReadPrimeOutcome(edits, primeModel);
    if (peOutcome === 'pureIntended') primeCounts.pureIntendedReads += row.count;
    else if (peOutcome === 'intendedWithUnwanted') primeCounts.intendedWithUnwantedReads += row.count;
    else if (peOutcome === 'partialIntended') primeCounts.partialIntendedReads += row.count;
    else if (peOutcome === 'unwantedIndel') primeCounts.unwantedIndelReads += row.count;
    else if (peOutcome === 'unwantedSub') primeCounts.unwantedSubReads += row.count;
    else if (peOutcome === 'unedited') primeCounts.uneditedReads += row.count;

    alleles.push({
      sample: group.sample,
      sequence: row.sequence,
      nReads: row.count,
      ratio: 0,
      orientation: alignment.orientation,
      identity: alignment.identity,
      refCoverage: alignment.refCoverage,
      editSignature: edits.signature || 'WT',
      mismatchCount: edits.mismatchCount,
      insertionCount: edits.insertionCount,
      deletionCount: edits.deletionCount,
      hasIndel: edits.hasIndel,
      coveredStart: edits.coveredStart,
      coveredEnd: edits.coveredEnd,
      nPositions: edits.nPositions,
      edits: edits.items
    });

    if (onProgress && idx % 32 === 0) {
      onProgress(uniqueRows.length ? idx / uniqueRows.length : 1);
      if (yieldFn) await yieldFn();
    }
  }

  alleles.forEach((allele) => {
    allele.ratio = alignedReads ? allele.nReads / alignedReads : 0;
  });

  const rows = stats.map((stat) => {
    // Exact conservation invariant: refReads + substitutionReads + deletionReads === coveredReads
    const refReads = Math.max(0, stat.coveredReads - stat.substitutionReads - stat.deletionReads);
    const displayReads = getSignalReads(stat, settings.signalMode);
    const expectedEditReads = getExpectedEditReads(stat, settings.expectedEdit);
    return {
      sample: group.sample,
      position: stat.position,
      refBase: stat.refBase,
      refReads,
      substitutionReads: stat.substitutionReads,
      nonIndelSubstitutionReads: stat.nonIndelSubstitutionReads,
      deletionReads: stat.deletionReads,
      insertionReads: stat.insertionReads,
      indelReads: stat.indelReads,
      intendedEditReads: stat.intendedEditReads,
      unwantedEditReads: stat.unwantedEditReads,
      ignoredRegion: !!(primeModel && primeModel.ignorePositions && primeModel.ignorePositions.has(stat.position)),
      editedReads: stat.editedReads,
      displayReads,
      denominator: stat.coveredReads,
      percent: stat.coveredReads ? Math.min(100, displayReads / stat.coveredReads * 100) : 0,
      expectedEditReads,
      expectedEditPercent: stat.coveredReads ? Math.min(100, expectedEditReads / stat.coveredReads * 100) : 0,
      coveredReads: stat.coveredReads,
      A: stat.A,
      C: stat.C,
      G: stat.G,
      T: stat.T,
      N: stat.N
    };
  });

  const maxPercent = Math.max(0, ...rows.map((row) => row.percent));
  const warnings = [];
  (parsedGroup.warnings || []).forEach((warning) => warnings.push(warning));
  if (alignedReads < settings.minDepth) warnings.push('below minimum depth');
  if (parsedGroup.malformedRecords) warnings.push('malformed FASTQ records');
  if (parsedGroup.readLimitReached) warnings.push('read limit applied');
  if (!parsedGroup.keptRecords) warnings.push('no QC-passed reads');
  if (lowIdentityReads) warnings.push('low-identity reads excluded');
  if (lowCoverageReads) warnings.push('low-coverage reads excluded');
  if (parsedGroup.keptRecords && !alignedReads) warnings.push('no reads passed alignment identity');

  let primeSummary = null;
  if (primeModel && primeModel.intendedEdits && primeModel.intendedEdits.length) {
    const denom = alignedReads || 0;
    primeSummary = {
      ...primeCounts,
      unwantedOnlyReads: primeCounts.unwantedIndelReads + primeCounts.unwantedSubReads,
      pureIntendedPct: denom ? primeCounts.pureIntendedReads / denom * 100 : 0,
      intendedWithUnwantedPct: denom ? primeCounts.intendedWithUnwantedReads / denom * 100 : 0,
      partialIntendedPct: denom ? primeCounts.partialIntendedReads / denom * 100 : 0,
      unwantedIndelPct: denom ? primeCounts.unwantedIndelReads / denom * 100 : 0,
      unwantedSubPct: denom ? primeCounts.unwantedSubReads / denom * 100 : 0,
      unwantedOnlyPct: denom ? (primeCounts.unwantedIndelReads + primeCounts.unwantedSubReads) / denom * 100 : 0,
      uneditedPct: denom ? primeCounts.uneditedReads / denom * 100 : 0
    };
  }

  return {
    sample: group.sample,
    files: (group.files || []).map((f) => typeof f === 'string' ? f : (f.webkitRelativePath || f.name)),
    roles: Array.from(group.roles || []),
    qc: {
      estimatedRecords: parsedGroup.estimatedRecords,
      parsedRecords: parsedGroup.totalRecords,
      passedReads: parsedGroup.keptRecords,
      alignedReads,
      lowIdentityReads,
      lowCoverageReads,
      noIndelReads,
      anyIndelReads,
      editedReads,
      noIndelSubstitutionEditedReads,
      noIndelCMutationReads,
      noIndelGMutationReads,
      noIndelCgMutationReads,
      uniqueReads: alleles.length,
      meanQuality: groupMeanQuality(parsedGroup),
      medianReadLength: medianFromHistogram(parsedGroup.lengthCounts),
      droppedShort: parsedGroup.droppedShort,
      droppedQuality: parsedGroup.droppedQuality,
      droppedN: parsedGroup.droppedN,
      maskedBases: parsedGroup.maskedBases || 0,
      malformedRecords: parsedGroup.malformedRecords,
      readLimitReached: parsedGroup.readLimitReached,
      pairedReads: parsedGroup.pairStats ? parsedGroup.pairStats.pairedReads : 0,
      joinedPairs: parsedGroup.pairStats ? parsedGroup.pairStats.joinedPairs : 0,
      unjoinedPairs: parsedGroup.pairStats ? parsedGroup.pairStats.unjoinedPairs : 0,
      unpairedReads: parsedGroup.pairStats ? parsedGroup.pairStats.unpairedReads : 0,
      meanIdentity: identityWeight ? totalIdentity / identityWeight : 0,
      primeSummary
    },
    indelDistribution: Array.from(indelSizeCounts.entries()).map(([size, reads]) => ({ size, reads })).sort((a, b) => a.size - b.size),
    positionRows: rows,
    alleles: alleles.sort((a, b) => b.nReads - a.nReads),
    maxPercent,
    warnings
  };
}

export function groupMeanQuality(group) {
  if (group.qualityReads) return group.totalQuality / group.qualityReads;
  const total = (group.meanQualityParts || []).reduce((sum, part) => sum + part.n, 0);
  if (!total) return 0;
  return group.meanQualityParts.reduce((sum, part) => sum + (part.mean * part.n), 0) / total;
}

// Smart auto-routing of sample groups across multi-site references using 7-mer similarity
export function routeSampleToSites(parsedGroup, siteEntries) {
  if (!siteEntries || siteEntries.length <= 1) return siteEntries.map((s) => s.siteId);
  const topSeqs = Array.from(parsedGroup.unique.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 40);
  if (!topSeqs.length) return [];

  let bestSite = null;
  let bestScore = 0;
  for (const entry of siteEntries) {
    let score = 0;
    for (const row of topSeqs) {
      const fwd = countKmerHits(row.sequence, entry.refIndex);
      const rev = countKmerHits(reverseComplement(row.sequence), entry.refIndex);
      score += Math.max(fwd, rev) * row.count;
    }
    if (score > bestScore) {
      bestScore = score;
      bestSite = entry.siteId;
    }
  }
  return bestSite && bestScore > 0 ? [bestSite] : [];
}

// ---------------------------------------------------------------------------
// Live Re-scoring Without Re-alignment
// ---------------------------------------------------------------------------

export function recomputeSampleSignal(sample, settings) {
  const signalMode = settings.signalMode || 'all';
  const expectedEdit = settings.expectedEdit || null;
  const primeModel = settings.primeModel || null;
  sample.positionRows.forEach((row) => {
    row.displayReads = getSignalReads(row, signalMode);
    row.percent = row.denominator ? Math.min(100, row.displayReads / row.denominator * 100) : 0;
    row.expectedEditReads = getExpectedEditReads(row, expectedEdit);
    row.expectedEditPercent = row.denominator ? Math.min(100, row.expectedEditReads / row.denominator * 100) : 0;
    row.ignoredRegion = !!(primeModel && primeModel.ignorePositions && primeModel.ignorePositions.has(row.position));
  });
  sample.maxPercent = Math.max(0, ...sample.positionRows.map((row) => row.percent));

  // Refresh depth warning based on alignedReads
  const filteredWarnings = (sample.warnings || []).filter((w) => w !== 'below minimum depth' && w !== 'below minimum reads');
  if (sample.qc.alignedReads < (settings.minDepth || 0)) {
    filteredWarnings.unshift('below minimum depth');
  }
  sample.warnings = filteredWarnings;
}

// ---------------------------------------------------------------------------
// Run Building, Serialization & CSV/JSON/Report Exports
// ---------------------------------------------------------------------------

export function buildSiteResult(samples, siteConfig, labelFor = (s) => s) {
  const rows = [];
  const alleles = [];
  const qcRows = [];
  for (const sample of samples) {
    const label = labelFor(sample.sample);
    for (const row of sample.positionRows) rows.push({ ...row, site: siteConfig.siteName, siteId: siteConfig.siteId, label });
    for (const allele of sample.alleles) alleles.push({ ...allele, site: siteConfig.siteName, siteId: siteConfig.siteId, label });
    qcRows.push({
      site: siteConfig.siteName,
      siteId: siteConfig.siteId,
      sample: sample.sample,
      label,
      ...sample.qc,
      files: (sample.files || []).join('; '),
      warnings: (sample.warnings || []).join('; ')
    });
  }
  return {
    siteId: siteConfig.siteId,
    siteName: siteConfig.siteName,
    reference: siteConfig.reference,
    sampleStart: siteConfig.sampleStart ?? null,
    sampleEnd: siteConfig.sampleEnd ?? null,
    expectedSampleCount: siteConfig.expectedSampleCount ?? siteConfig.settings?.expectedSampleCount ?? null,
    settings: siteConfig.settings,
    samples,
    mutationRows: rows,
    alleleRows: alleles,
    qcRows,
    maxPercent: Math.max(0, ...samples.map((sample) => sample.maxPercent))
  };
}

export function serializeSampleRange(range) {
  return {
    active: !!(range && range.active),
    start: range && range.start != null ? range.start : null,
    end: range && range.end != null ? range.end : null,
    label: range && range.active ? range.label : 'all samples'
  };
}

export function serializePrimeModel(model) {
  if (!model) return null;
  return {
    intendedEdits: (model.intendedEdits || []).map(formatEditLabel),
    ignoredPositions: Array.from(model.ignorePositions || []).sort((a, b) => a - b),
    ignoreRegions: model.ignoreText || '',
    editedAmpliconLength: model.editedSequenceLength || 0
  };
}

export function buildRunResult(sites, runMeta = {}) {
  const first = sites[0] || { reference: '', settings: normalizeSettings({}), samples: [], mutationRows: [], alleleRows: [], qcRows: [] };
  return {
    engineVersion: ENGINE_VERSION,
    alignmentParams: ALIGNMENT_PARAMS,
    createdAt: runMeta.createdAt || new Date(),
    runName: runMeta.runName || 'Amplicon analysis run',
    routingMode: runMeta.routingMode || 'all',
    sampleRange: runMeta.sampleRange || parseSampleRangeValues('', ''),
    reference: first.reference,
    settings: first.settings,
    samples: first.samples,
    mutationRows: sites.flatMap((site) => site.mutationRows),
    alleleRows: sites.flatMap((site) => site.alleleRows),
    qcRows: sites.flatMap((site) => site.qcRows),
    sites
  };
}

export function getRunSites(run) {
  if (!run) return [];
  if (run.sites && run.sites.length) return run.sites;
  return [run];
}

export function getSignalLabel(mode) {
  if (mode === 'substitution') return 'Base substitution (%)';
  if (mode === 'indel') return 'Indel-only edit rate';
  if (mode === 'intended') return 'Prime editor intended edit rate';
  if (mode === 'unwanted') return 'Prime editor unwanted edit rate';
  return 'Substitution + indel edit rate';
}

export function getFigureLegendLabel(mode) {
  if (mode === 'substitution') return 'Base substitution (%)';
  if (mode === 'indel') return 'Indel (%)';
  if (mode === 'intended') return 'Intended edit (%)';
  if (mode === 'unwanted') return 'Unwanted edit (%)';
  return 'Edit (%)';
}

export function buildExpectedEditSummary(site, labelFor = (s) => s) {
  const expected = site?.settings?.expectedEdit;
  if (!expected) return null;
  const targets = site.settings.targets || new Set();
  const rows = site.samples.map((sample) => {
    const targetRows = sample.positionRows.filter((row) => targets.has(row.position) && row.refBase === expected.from);
    const expectedReads = targetRows.reduce((sum, row) => sum + row.expectedEditReads, 0);
    const denominator = targetRows.reduce((sum, row) => sum + row.denominator, 0);
    const topPosition = targetRows.slice().sort((a, b) => b.expectedEditPercent - a.expectedEditPercent)[0] || null;
    return {
      sample: labelFor(sample.sample),
      rawSample: sample.sample,
      expectedReads,
      denominator,
      percent: denominator ? expectedReads / denominator * 100 : 0,
      topPosition
    };
  });
  return { label: expected.label, rows };
}

export function buildSubstitutionMatrix(samples, labelFor = (s) => s) {
  const matrix = new Map();
  for (const sample of samples) {
    const label = labelFor(sample.sample);
    const refDenomByBase = new Map();
    for (const row of sample.positionRows) {
      refDenomByBase.set(row.refBase, (refDenomByBase.get(row.refBase) || 0) + (row.denominator || 0));
    }
    for (const row of sample.positionRows) {
      for (const alt of ['A', 'C', 'G', 'T']) {
        const reads = row[alt] || 0;
        if (!reads || alt === row.refBase) continue;
        const key = `${sample.sample}|${row.refBase}|${alt}`;
        const current = matrix.get(key) || {
          sample: sample.sample,
          label,
          refBase: row.refBase,
          altBase: alt,
          reads: 0,
          denominator: refDenomByBase.get(row.refBase) || 0
        };
        current.reads += reads;
        matrix.set(key, current);
      }
    }
  }
  return Array.from(matrix.values()).filter((row) => row.reads > 0).map((row) => ({
    ...row,
    percent: row.denominator ? row.reads / row.denominator * 100 : 0
  })).sort((a, b) => b.reads - a.reads);
}

export function buildMutationCsv(run, labelFor = (s) => s) {
  const signalBySite = new Map(getRunSites(run).map((site) => [site.siteId, site.settings?.signalMode || 'all']));
  const header = [
    'site', 'sample', 'label', 'position', 'ref_base',
    'ref_reads', 'substitution_reads', 'deletion_reads', 'insertion_reads', 'indel_reads',
    'intended_edit_reads', 'unwanted_edit_reads', 'ignored_region',
    'signal_mode', 'signal_reads', 'denominator', 'percent', 'expected_edit_reads', 'expected_edit_percent',
    'A', 'C', 'G', 'T', 'N'
  ];
  const rows = run.mutationRows.map((row) => [
    row.site,
    row.sample,
    labelFor(row.sample),
    row.position,
    row.refBase,
    row.refReads != null ? row.refReads : Math.max(0, row.denominator - row.substitutionReads - row.deletionReads),
    row.substitutionReads,
    row.deletionReads,
    row.insertionReads,
    row.indelReads != null ? row.indelReads : (row.deletionReads + row.insertionReads),
    row.intendedEditReads || 0,
    row.unwantedEditReads || 0,
    row.ignoredRegion ? 'true' : 'false',
    signalBySite.get(row.siteId) || run.settings?.signalMode || 'all',
    row.displayReads,
    row.denominator,
    row.percent,
    row.expectedEditReads || 0,
    row.expectedEditPercent || 0,
    row.A,
    row.C,
    row.G,
    row.T,
    row.N
  ]);
  return toCsv(header, rows);
}

export function buildTargetCsv(run, labelFor = (s) => s) {
  const signalBySite = new Map(getRunSites(run).map((site) => [site.siteId, site.settings?.signalMode || 'all']));
  const header = [
    'site', 'sample', 'label', 'position', 'ref_base',
    'ref_reads', 'substitution_reads', 'deletion_reads', 'insertion_reads', 'indel_reads',
    'intended_edit_reads', 'unwanted_edit_reads', 'ignored_region',
    'signal_mode', 'signal_reads', 'denominator', 'percent', 'expected_edit_reads', 'expected_edit_percent',
    'A', 'C', 'G', 'T', 'N'
  ];
  const targetKeys = new Set();
  getRunSites(run).forEach((site) => {
    (site.settings.targets || new Set()).forEach((position) => targetKeys.add(`${site.siteId}:${position}`));
  });
  const rows = run.mutationRows
    .filter((row) => targetKeys.has(`${row.siteId}:${row.position}`))
    .map((row) => [
      row.site,
      row.sample,
      labelFor(row.sample),
      row.position,
      row.refBase,
      row.refReads != null ? row.refReads : Math.max(0, row.denominator - row.substitutionReads - row.deletionReads),
      row.substitutionReads,
      row.deletionReads,
      row.insertionReads,
      row.indelReads != null ? row.indelReads : (row.deletionReads + row.insertionReads),
      row.intendedEditReads || 0,
      row.unwantedEditReads || 0,
      row.ignoredRegion ? 'true' : 'false',
      signalBySite.get(row.siteId) || run.settings?.signalMode || 'all',
      row.displayReads,
      row.denominator,
      row.percent,
      row.expectedEditReads || 0,
      row.expectedEditPercent || 0,
      row.A,
      row.C,
      row.G,
      row.T,
      row.N
    ]);
  return toCsv(header, rows);
}

export function buildConversionCsv(run, labelFor = (s) => s) {
  const header = ['site', 'sample', 'label', 'position', 'from_base', 'to_base', 'substitution_reads', 'covered_reads', 'percent'];
  const rows = [];
  run.mutationRows.forEach((row) => {
    ['A', 'C', 'G', 'T'].filter((base) => base !== row.refBase).forEach((base) => {
      const reads = Number(row[base]) || 0;
      if (!reads) return;
      rows.push([
        row.site,
        row.sample,
        labelFor(row.sample),
        row.position,
        row.refBase,
        base,
        reads,
        row.denominator,
        row.denominator ? reads / row.denominator * 100 : 0
      ]);
    });
  });
  return toCsv(header, rows);
}

export function buildAlleleCsv(run, labelFor = (s) => s) {
  const header = ['site', 'sample', 'label', 'sequence', 'n_reads', 'ratio', 'orientation', 'identity', 'ref_coverage', 'edit_signature', 'mismatch_count', 'insertion_count', 'deletion_count', 'has_indel'];
  const rows = run.alleleRows.map((row) => [
    row.site,
    row.sample,
    labelFor(row.sample),
    row.sequence,
    row.nReads,
    row.ratio,
    row.orientation,
    row.identity,
    row.refCoverage != null ? row.refCoverage : '',
    row.editSignature,
    row.mismatchCount,
    row.insertionCount,
    row.deletionCount,
    row.hasIndel
  ]);
  return toCsv(header, rows);
}

export function buildQcCsv(run, labelFor = (s) => s) {
  const header = [
    'site', 'sample', 'label', 'files', 'estimated_records', 'parsed_records',
    'passed_reads', 'aligned_reads', 'low_identity_reads', 'low_coverage_reads',
    'no_indel_reads', 'any_indel_reads', 'edited_reads', 'unique_allele_sequences',
    'mean_quality', 'mean_identity', 'dropped_short', 'dropped_quality', 'dropped_n', 'masked_bases',
    'malformed_records', 'paired_reads', 'joined_pairs', 'unjoined_pairs', 'unpaired_reads',
    'read_limit_reached', 'warnings'
  ];
  const rows = run.qcRows.map((row) => [
    row.site,
    row.sample,
    labelFor(row.sample),
    row.files,
    row.estimatedRecords,
    row.parsedRecords,
    row.passedReads,
    row.alignedReads,
    row.lowIdentityReads,
    row.lowCoverageReads || 0,
    row.noIndelReads,
    row.anyIndelReads || 0,
    row.editedReads,
    row.uniqueReads,
    row.meanQuality,
    row.meanIdentity,
    row.droppedShort,
    row.droppedQuality,
    row.droppedN,
    row.maskedBases || 0,
    row.malformedRecords,
    row.pairedReads || 0,
    row.joinedPairs || 0,
    row.unjoinedPairs || 0,
    row.unpairedReads || 0,
    row.readLimitReached,
    row.warnings
  ]);
  return toCsv(header, rows);
}

function targetWindowConversionRate(sample, targets, fromBase, toBase) {
  const rows = sample.positionRows.filter((row) => targets.has(row.position) && row.refBase === fromBase);
  if (!rows.length) return '';
  const reads = rows.reduce((sum, r) => sum + (Number(r[toBase]) || 0), 0);
  const denom = rows.reduce((sum, r) => sum + (Number(r.denominator) || 0), 0);
  return denom ? (reads / denom * 100) : 0;
}

export function buildSampleSummaryCsv(run, labelFor = (s) => s) {
  const header = [
    'site', 'sample', 'label', 'qc_passed_reads', 'aligned_reads',
    'low_identity_reads', 'low_coverage_reads', 'mean_q', 'mean_identity_pct', 'masked_bases',
    'paired_reads', 'joined_pairs', 'unjoined_pairs', 'unpaired_reads', 'read_limit_reached',
    'signal_mode', 'target_positions',
    'target_max_edit_pct', 'target_mean_edit_pct', 'target_max_indel_pct',
    'amplicon_max_edit_pct', 'bystander_outside_target_max_pct',
    'expected_edit_model', 'expected_edit_target_pct',
    'expected_edit_top_pos', 'expected_edit_top_ref', 'expected_edit_top_pct',
    'target_A_to_G_pct', 'target_T_to_C_pct', 'target_C_to_T_pct', 'target_G_to_A_pct',
    'any_indel_reads', 'any_indel_pct', 'no_indel_reads',
    'pe_pure_intended_reads', 'pe_pure_intended_pct',
    'pe_intended_with_unwanted_reads', 'pe_intended_with_unwanted_pct',
    'pe_partial_intended_reads', 'pe_partial_intended_pct',
    'pe_unwanted_only_reads', 'pe_unwanted_only_pct',
    'pe_unedited_wt_reads', 'pe_unedited_wt_pct',
    'warnings'
  ];
  const rows = [];
  for (const site of getRunSites(run)) {
    const targets = site.settings.targets || new Set();
    const targetsText = formatTargetSet(targets);
    const expected = site.settings.expectedEdit;
    for (const sample of site.samples) {
      const hasTargets = targets.size > 0;
      const targetRows = hasTargets ? sample.positionRows.filter((r) => targets.has(r.position)) : [];
      const bystanderRows = hasTargets
        ? sample.positionRows.filter((r) => !targets.has(r.position) && !r.ignoredRegion)
        : [];
      const targetMax = targetRows.length ? Math.max(0, ...targetRows.map((r) => r.percent)) : '';
      const targetMean = targetRows.length ? targetRows.reduce((s, r) => s + r.percent, 0) / targetRows.length : '';
      const targetIndelMax = targetRows.length
        ? Math.max(0, ...targetRows.map((r) => (r.denominator ? Math.min(100, (r.indelReads || 0) / r.denominator * 100) : 0)))
        : '';
      const bystanderMax = bystanderRows.length ? Math.max(0, ...bystanderRows.map((r) => r.percent)) : '';

      let expectedPct = '';
      let expectedTopPos = '';
      let expectedTopRef = '';
      let expectedTopPct = '';
      if (expected) {
        const expScope = hasTargets ? targets : new Set(sample.positionRows.map((r) => r.position));
        const expRows = sample.positionRows.filter((r) => expScope.has(r.position) && r.refBase === expected.from);
        const expReads = expRows.reduce((s, r) => s + r.expectedEditReads, 0);
        const expDenom = expRows.reduce((s, r) => s + r.denominator, 0);
        expectedPct = expDenom ? (expReads / expDenom * 100) : 0;
        const top = expRows.slice().sort((a, b) => b.expectedEditPercent - a.expectedEditPercent)[0];
        if (top) {
          expectedTopPos = top.position;
          expectedTopRef = top.refBase;
          expectedTopPct = top.expectedEditPercent;
        }
      }

      const pe = sample.qc.primeSummary;
      const anyIndelReads = sample.qc.anyIndelReads || 0;
      const anyIndelPct = sample.qc.alignedReads ? (anyIndelReads / sample.qc.alignedReads * 100) : 0;

      rows.push([
        site.siteName,
        sample.sample,
        labelFor(sample.sample),
        sample.qc.passedReads,
        sample.qc.alignedReads,
        sample.qc.lowIdentityReads,
        sample.qc.lowCoverageReads || 0,
        sample.qc.meanQuality,
        sample.qc.meanIdentity * 100,
        sample.qc.maskedBases || 0,
        sample.qc.pairedReads || 0,
        sample.qc.joinedPairs || 0,
        sample.qc.unjoinedPairs || 0,
        sample.qc.unpairedReads || 0,
        sample.qc.readLimitReached ? 'true' : 'false',
        site.settings.signalMode,
        targetsText,
        targetMax,
        targetMean,
        targetIndelMax,
        sample.maxPercent,
        bystanderMax,
        expected ? expected.label : '',
        expectedPct,
        expectedTopPos,
        expectedTopRef,
        expectedTopPct,
        hasTargets ? targetWindowConversionRate(sample, targets, 'A', 'G') : '',
        hasTargets ? targetWindowConversionRate(sample, targets, 'T', 'C') : '',
        hasTargets ? targetWindowConversionRate(sample, targets, 'C', 'T') : '',
        hasTargets ? targetWindowConversionRate(sample, targets, 'G', 'A') : '',
        anyIndelReads,
        anyIndelPct,
        sample.qc.noIndelReads,
        pe ? pe.pureIntendedReads : '',
        pe ? pe.pureIntendedPct : '',
        pe ? pe.intendedWithUnwantedReads : '',
        pe ? pe.intendedWithUnwantedPct : '',
        pe ? pe.partialIntendedReads : '',
        pe ? pe.partialIntendedPct : '',
        pe ? pe.unwantedOnlyReads : '',
        pe ? pe.unwantedOnlyPct : '',
        pe ? pe.uneditedReads : '',
        pe ? pe.uneditedPct : '',
        (sample.warnings || []).join('; ')
      ]);
    }
  }
  return toCsv(header, rows);
}

// Legacy CSV builders (100% backward compatible)
function legacyRowName(site, sample, run) {
  const fileName = sample.files && sample.files.length ? baseNameOf(sample.files[0]) : sample.sample;
  const sites = getRunSites(run);
  return sites.length > 1 ? `${safeFileName(site.siteName)}__${fileName}` : fileName;
}

function legacyReadMetric(sample, key, fallback) {
  const value = Number(sample.qc && sample.qc[key]);
  if (Number.isFinite(value)) return value;
  return fallback ? fallback() : 0;
}

function nonReferenceSubstitutionReads(row) {
  return ['A', 'C', 'G', 'T'].reduce((sum, base) => (base === row.refBase ? sum : sum + (Number(row[base]) || 0)), 0);
}

function legacyPositionMutationReads(row) {
  const value = Number(row.nonIndelSubstitutionReads);
  return Number.isFinite(value) ? value : nonReferenceSubstitutionReads(row);
}

function fallbackReferenceMutationReads(sample, refBase) {
  return sample.positionRows
    .filter((row) => row.refBase === refBase)
    .reduce((sum, row) => sum + legacyPositionMutationReads(row), 0);
}

export function buildLegacyMutationSummaryCsv(run) {
  const header = ['filename', 'C', 'G', 'any', 'n_aligned_noindel', 'n_aligned_total'];
  const rows = [];
  getRunSites(run).forEach((site) => {
    site.samples.forEach((sample) => {
      rows.push([
        legacyRowName(site, sample, run),
        legacyReadMetric(sample, 'noIndelCMutationReads', () => fallbackReferenceMutationReads(sample, 'C')),
        legacyReadMetric(sample, 'noIndelGMutationReads', () => fallbackReferenceMutationReads(sample, 'G')),
        legacyReadMetric(sample, 'noIndelCgMutationReads', () => legacyReadMetric(sample, 'noIndelSubstitutionEditedReads', () => sample.qc.editedReads || 0)),
        sample.qc.noIndelReads || 0,
        sample.qc.alignedReads || 0
      ]);
    });
  });
  return toCsv(header, rows);
}

export function buildLegacyPerPositionMutationCsv(run) {
  const sites = getRunSites(run);
  const multiSite = sites.length > 1;
  const positionLabels = [];
  const seen = new Set();
  sites.forEach((site) => {
    for (let idx = 0; idx < site.reference.length; idx += 1) {
      const label = `${site.reference[idx] || 'N'}${idx + 1}`;
      if (!seen.has(label)) {
        seen.add(label);
        positionLabels.push(label);
      }
    }
  });
  const header = multiSite
    ? ['site', 'nonX_per_pos', ...positionLabels, 'n_mut_any', 'n_aligned_noindel', 'n_aligned_total']
    : ['nonX_per_pos', ...positionLabels, 'n_mut_any', 'n_aligned_noindel', 'n_aligned_total'];
  const rows = [];
  sites.forEach((site) => {
    site.samples.forEach((sample) => {
      const countsByLabel = new Map();
      sample.positionRows.forEach((row) => {
        countsByLabel.set(`${row.refBase}${row.position}`, legacyPositionMutationReads(row));
      });
      const row = [];
      if (multiSite) row.push(site.siteName);
      row.push(legacyRowName(site, sample, run));
      positionLabels.forEach((label) => row.push(countsByLabel.has(label) ? countsByLabel.get(label) : ''));
      row.push(legacyReadMetric(sample, 'noIndelSubstitutionEditedReads', () => sample.qc.editedReads || 0));
      row.push(sample.qc.noIndelReads || 0);
      row.push(sample.qc.alignedReads || 0);
      rows.push(row);
    });
  });
  return toCsv(header, rows);
}

export function buildSummaryJson(run, activeSite, labelFor = (s) => s, options = {}) {
  const sites = getRunSites(run);
  const displayed = activeSite || sites[0] || { siteName: '' };
  const defaultFigureSvgs = sites.length > 1
    ? sites.map((site) => `amplicon_mutation_heatmap_${safeFileName(site.siteName)}.svg`)
    : ['amplicon_mutation_heatmap.svg'];
  const defaultOutputs = {
    sampleSummary: 'sample_summary.csv',
    processedMutationTable: 'processed_mutation_table.csv',
    targetWindowTable: 'target_window_table.csv',
    substitutionMatrix: 'substitution_matrix.csv',
    alleleSpectrumTable: 'allele_spectrum_table.csv',
    legacyMutationSummary: 'summary.mutations.csv',
    legacyPerPositionSummary: 'summary.nonX_per_pos.mutations.csv',
    qcReadCounts: 'qc_read_counts.csv',
    figureSvg: 'amplicon_mutation_heatmap.svg',
    figureSvgs: defaultFigureSvgs,
    figurePng: 'amplicon_mutation_heatmap.png',
    markdownReport: 'amplicon_run_report.md',
    htmlReport: 'amplicon_run_report.html'
  };
  const payload = {
    engineVersion: ENGINE_VERSION,
    alignmentParams: ALIGNMENT_PARAMS,
    runName: run.runName,
    createdAt: run.createdAt instanceof Date ? run.createdAt.toISOString() : run.createdAt,
    displayedSite: displayed.siteName,
    routingMode: run.routingMode || 'all',
    sampleNumberFilter: serializeSampleRange(run.sampleRange),
    totals: {
      sites: sites.length,
      sampleSiteAnalyses: run.qcRows.length,
      qcPassedReads: run.qcRows.reduce((sum, row) => sum + row.passedReads, 0),
      alignmentPassedReads: run.qcRows.reduce((sum, row) => sum + row.alignedReads, 0),
      lowIdentityReads: run.qcRows.reduce((sum, row) => sum + row.lowIdentityReads, 0),
      lowCoverageReads: run.qcRows.reduce((sum, row) => sum + (row.lowCoverageReads || 0), 0),
      maskedBases: run.qcRows.reduce((sum, row) => sum + (row.maskedBases || 0), 0),
      maxEditPercent: Math.max(0, ...sites.map((site) => site.maxPercent))
    },
    outputs: options.outputs ? { ...defaultOutputs, ...options.outputs } : defaultOutputs,
    sites: sites.map((site) => ({
      siteName: site.siteName,
      reference: site.reference,
      referenceLength: site.reference.length,
      sampleStart: site.sampleStart ?? null,
      sampleEnd: site.sampleEnd ?? null,
      expectedSampleCount: site.expectedSampleCount ?? site.settings.expectedSampleCount ?? null,
      targetPositions: Array.from(site.settings.targets || []).sort((a, b) => a - b),
      targetSource: site.settings.targetSource,
      signalMode: site.settings.signalMode,
      expectedEdit: site.settings.expectedEdit,
      assayType: site.settings.assayType,
      assayDetails: site.settings.assayDetails || {},
      spacerRegion: site.settings.spacerRegion || null,
      qcSettings: {
        minQ: site.settings.minQ,
        minBaseQ: site.settings.minBaseQ || 0,
        minLen: site.settings.minLen,
        readLimit: hasFiniteReadLimit(site.settings.readLimit) ? site.settings.readLimit : 'all',
        minIdentity: site.settings.minIdentity,
        minCoverage: site.settings.minCoverage ?? 0.25,
        dropN: site.settings.dropN,
        autoPair: site.settings.autoPair !== false,
        minDepth: site.settings.minDepth
      },
      primeEditor: serializePrimeModel(site.settings.primeModel),
      samples: site.samples.map((sample) => ({
        sample: sample.sample,
        label: labelFor(sample.sample),
        files: sample.files,
        qc: sample.qc,
        maxEditPercent: sample.maxPercent,
        warnings: sample.warnings
      })),
      topEditedPositions: site.mutationRows
        .slice()
        .sort((a, b) => b.percent - a.percent)
        .slice(0, 25)
        .map((row) => ({
          sample: row.sample,
          label: labelFor(row.sample),
          position: row.position,
          refBase: row.refBase,
          signalReads: row.displayReads,
          intendedEditReads: row.intendedEditReads || 0,
          unwantedEditReads: row.unwantedEditReads || 0,
          ignoredRegion: !!row.ignoredRegion,
          denominator: row.denominator,
          percent: row.percent,
          expectedEditReads: row.expectedEditReads || 0,
          expectedEditPercent: row.expectedEditPercent || 0
        }))
    }))
  };
  return JSON.stringify(payload, null, 2) + '\n';
}

// ---------------------------------------------------------------------------
// Aligned Allele Projection & Publication SVGs (Heatmap, Allele, BaseComp, Indel)
// ---------------------------------------------------------------------------

export function computePngCanvasSize(width, height, preferredScale = 2, maxDim = 16384, maxPixels = 100000000) {
  const safeW = Math.max(1, Number(width) || 1);
  const safeH = Math.max(1, Number(height) || 1);
  const maxScaleByDim = Math.min(maxDim / safeW, maxDim / safeH);
  const maxScaleByArea = Math.sqrt(maxPixels / (safeW * safeH));
  const scale = Math.max(0.01, Math.min(preferredScale, maxScaleByDim, maxScaleByArea));
  let outW = Math.max(1, Math.min(maxDim, Math.floor(safeW * scale + 1e-9)));
  let outH = Math.max(1, Math.min(maxDim, Math.floor(safeH * scale + 1e-9)));
  if (outW * outH > maxPixels) {
    outH = Math.max(1, Math.floor(maxPixels / outW));
  }
  return {
    width: outW,
    height: outH,
    scale
  };
}

export function normalizeRegion(region, length) {
  if (!region) return null;
  const start = Math.max(1, Math.min(Number(region.start) || 0, Number(region.end) || 0));
  const end = Math.min(length, Math.max(Number(region.start) || 0, Number(region.end) || 0));
  if (!start || !end || end < start) return null;
  return { start, end, label: region.label || 'Spacer' };
}

export function rangesFromPositions(positions) {
  const values = Array.from(positions || []).sort((a, b) => a - b);
  const ranges = [];
  if (!values.length) return ranges;
  let start = values[0];
  let end = values[0];
  for (let i = 1; i <= values.length; i += 1) {
    const value = values[i];
    if (value === end + 1) {
      end = value;
      continue;
    }
    ranges.push({ start, end });
    start = value;
    end = value;
  }
  return ranges;
}

function resolveHeatmapScaleMax(site, scaleSetting) {
  const numeric = Number(scaleSetting) || 0;
  if (numeric > 0) return numeric;
  const maxVal = Math.max(0, site?.maxPercent || 0);
  if (maxVal <= 10) return 10;
  if (maxVal <= 20) return 20;
  if (maxVal <= 25) return 25;
  if (maxVal <= 50) return 50;
  return 100;
}

export function heatColor(percent, scaleMax = 50) {
  const p = Math.max(0, Number(percent) || 0);
  if (p < 0.1) return '#ffffff';
  const t = Math.min(1, p / Math.max(1, scaleMax));
  // Matches linearGradient stops: 0%=#ffffff, 15%=#d6ebff, 42%=#53aef5, 70%=#0575e6, 100%=#0046d8
  const stops = [
    [0.00, [255, 255, 255]],
    [0.15, [214, 235, 255]],
    [0.42, [83, 174, 245]],
    [0.70, [5, 117, 230]],
    [1.00, [0, 70, 216]]
  ];
  for (let i = 1; i < stops.length; i += 1) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const u = (t - t0) / (t1 - t0);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * u);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * u);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * u);
      return `rgb(${r},${g},${b})`;
    }
  }
  return '#0046d8';
}

let legendSeq = 0;

function buildLegend(x, y, signalMode, showSpacer, scaleMax) {
  const gradientId = `heatGradient_${++legendSeq}`;
  const legendW = 260;
  let svg = `<defs><linearGradient id="${gradientId}" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#ffffff"/><stop offset="15%" stop-color="#d6ebff"/><stop offset="42%" stop-color="#53aef5"/><stop offset="70%" stop-color="#0575e6"/><stop offset="100%" stop-color="#0046d8"/></linearGradient></defs>`;
  svg += `<g><rect x="${x}" y="${y}" width="${legendW}" height="12" fill="url(#${gradientId})" stroke="#000" stroke-width=".8"/>`;
  const ticks = [0, Math.round(scaleMax * 0.2), Math.round(scaleMax * 0.5), scaleMax];
  ticks.forEach((value) => {
    const tx = x + (value / Math.max(1, scaleMax)) * legendW;
    svg += `<text x="${tx}" y="${y + 28}" text-anchor="middle" class="tiny">${value}</text>`;
  });
  svg += `<text x="${x + legendW / 2}" y="${y + 48}" text-anchor="middle" class="legend">${escapeHtml(getFigureLegendLabel(signalMode))}</text>`;
  if (showSpacer) {
    const lx = x + legendW + 42;
    svg += `<rect class="spacer-legend" x="${lx}" y="${y - 1}" width="34" height="14" fill="none" stroke="#18a538" stroke-width="2"/>`;
    svg += `<text x="${lx + 42}" y="${y + 11}" class="spacer">Spacer</text>`;
  }
  svg += '</g>';
  return svg;
}

function splitPanels(samples) {
  if (samples.length <= 32) return [samples];
  const panelCount = Math.min(4, Math.ceil(samples.length / 28));
  const perPanel = Math.ceil(samples.length / panelCount);
  const panels = [];
  for (let start = 0; start < samples.length; start += perPanel) panels.push(samples.slice(start, start + perPanel));
  return panels;
}

function resolveDisplayRange(site, cropMode) {
  const refLen = site.reference.length;
  if (!cropMode || cropMode === 'full') return { start: 1, end: refLen };
  const pad = cropMode === 'target10' ? 10 : 20;
  const targets = Array.from(site.settings.targets || []).filter((p) => p >= 1 && p <= refLen).sort((a, b) => a - b);
  const spacer = normalizeRegion(site.settings.spacerRegion, refLen);
  let anchorStart = 1;
  let anchorEnd = refLen;
  if (targets.length) {
    anchorStart = targets[0];
    anchorEnd = targets[targets.length - 1];
  } else if (spacer) {
    anchorStart = spacer.start;
    anchorEnd = spacer.end;
  } else {
    return { start: 1, end: refLen };
  }
  return {
    start: Math.max(1, anchorStart - pad),
    end: Math.min(refLen, anchorEnd + pad)
  };
}

export function buildSvgFigure(site, options = {}) {
  if (!site || !site.samples || !site.samples.length || !site.reference || !site.reference.length) return '';
  const labelFor = options.labelFor || ((s) => s);
  const sortByMax = !!options.sortByMax;
  const cropMode = options.cropMode || 'full';
  const scaleMax = resolveHeatmapScaleMax(site, options.scaleMax ?? 50);

  const settings = site.settings;
  const targets = settings.targets || new Set();
  const displayRange = resolveDisplayRange(site, cropMode);
  const spacerRegion = normalizeRegion(settings.spacerRegion, site.reference.length);
  const samples = site.samples.slice();
  if (sortByMax) samples.sort((a, b) => b.maxPercent - a.maxPercent);

  const cols = [];
  for (let pos = displayRange.start; pos <= displayRange.end; pos += 1) {
    cols.push({ position: pos, refBase: site.reference[pos - 1] });
  }
  const colIndexByPos = new Map(cols.map((c, idx) => [c.position, idx]));

  const panels = splitPanels(samples);
  const compact = panels.length > 1 || samples.length > 26;
  const cellW = compact ? (cols.length > 90 ? 7 : cols.length > 62 ? 9 : 13) : (cols.length > 90 ? 10 : 15);
  const rowH = compact ? 15 : 20;
  const maxLabelUnits = Math.max(8, ...samples.map((sample) => {
    const lbl = clip(labelFor(sample.sample), compact ? 18 : 26);
    let units = 0;
    for (const ch of lbl) units += ch.charCodeAt(0) > 0x7f ? 1.7 : 1;
    return units;
  }));
  const left = Math.min(260, Math.max(compact ? 124 : 162, Math.ceil(maxLabelUnits * (compact ? 6.8 : 7.4) + 22)));
  const right = 78;
  const top = 46;
  const bottom = spacerRegion ? 92 : 74;
  const gap = compact ? 24 : 0;
  const sequenceH = compact ? 28 : 32;
  const panelW = left + cols.length * cellW + right;
  const maxRows = Math.max(...panels.map((panel) => panel.length));
  const width = Math.max(820, panels.length * panelW + (panels.length - 1) * gap);
  const height = top + maxRows * rowH + sequenceH + bottom;
  const targetRanges = rangesFromPositions(Array.from(targets).filter((p) => p >= displayRange.start && p <= displayRange.end));

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Amplicon mutation heatmap">`;
  svg += '<rect width="100%" height="100%" fill="#ffffff"/>';
  svg += '<style>.title{font:700 italic 22px Arial,sans-serif;fill:#000}.axis{font:700 12px Arial,sans-serif;fill:#000}.row{font:700 12px Arial,sans-serif;fill:#000}.base{font:700 11px Arial,sans-serif;fill:#000}.tiny{font:700 10px Arial,sans-serif;fill:#000}.legend{font:700 13px Arial,sans-serif;fill:#000}.spacer{font:700 11px Arial,sans-serif;fill:#168b2b}.tick{font:700 9px Arial,sans-serif;fill:#556370}</style>';
  svg += `<text x="${width / 2}" y="24" text-anchor="middle" class="title">${escapeHtml(options.title || site.siteName)}</text>`;

  const edgeMinCols = Math.ceil(26 / Math.max(1, cellW));
  panels.forEach((panel, panelIndex) => {
    const ox = panelIndex * (panelW + gap);
    // Position ticks above panel without overlapping start/end edges
    cols.forEach((col, colIndex) => {
      const isStart = col.position === displayRange.start;
      const isEnd = col.position === displayRange.end;
      const isMajor = col.position % 10 === 0;
      const nearEdge = !isStart && !isEnd && ((col.position - displayRange.start) < edgeMinCols || (displayRange.end - col.position) < edgeMinCols);
      if (isStart || isEnd || (isMajor && !nearEdge)) {
        const x = ox + left + colIndex * cellW + cellW / 2;
        if (isStart || isEnd || cellW >= 9 || col.position % 20 === 0) {
          svg += `<text x="${x}" y="${top - 5}" text-anchor="middle" class="tick">${col.position}</text>`;
        }
      }
    });

    panel.forEach((sample, rowIndex) => {
      const y = top + rowIndex * rowH;
      const label = labelFor(sample.sample);
      const low = sample.qc.alignedReads < (settings.minDepth || 0);
      svg += `<text x="${ox + left - 8}" y="${y + rowH * 0.72}" text-anchor="end" class="row">${escapeHtml(clip(label, compact ? 18 : 26))}</text>`;
      for (let colIndex = 0; colIndex < cols.length; colIndex += 1) {
        const col = cols[colIndex];
        const row = sample.positionRows[col.position - 1];
        const x = ox + left + colIndex * cellW;
        const fill = low ? '#e1e6ec' : heatColor(row.percent, scaleMax);
        svg += `<rect class="heat-cell" data-sample="${escapeHtml(sample.sample)}" data-pos="${row.position}" x="${x}" y="${y}" width="${cellW}" height="${rowH}" fill="${fill}" stroke="#000" stroke-width=".65" shape-rendering="crispEdges"><title>${escapeHtml(label)} pos ${row.position} (${escapeHtml(row.refBase)}): ${formatPct(row.percent, 2)}% (${row.displayReads}/${row.denominator})</title></rect>`;
      }
      svg += `<text x="${ox + left + cols.length * cellW + 8}" y="${y + rowH * 0.72}" class="axis">${formatPct(sample.maxPercent, 1)}%</text>`;
    });

    targetRanges.forEach((range) => {
      const startIdx = colIndexByPos.get(range.start);
      const endIdx = colIndexByPos.get(range.end);
      if (startIdx == null || endIdx == null) return;
      const x = ox + left + startIdx * cellW;
      const w = (endIdx - startIdx + 1) * cellW;
      svg += `<rect class="target-outline" x="${x}" y="${top}" width="${w}" height="${panel.length * rowH}" fill="none" stroke="#e00000" stroke-width="2.1" shape-rendering="crispEdges"><title>Target position ${range.start === range.end ? range.start : `${range.start}-${range.end}`}</title></rect>`;
    });

    const sequenceY = top + maxRows * rowH + (compact ? 19 : 22);
    const sequenceBoxY = sequenceY - (compact ? 13 : 15);
    svg += `<text x="${ox + left - 8}" y="${sequenceY}" text-anchor="end" class="axis">Reference</text>`;
    cols.forEach((col, idx) => {
      const x = ox + left + idx * cellW + cellW / 2;
      if (cellW >= 7) svg += `<text x="${x}" y="${sequenceY}" text-anchor="middle" class="base">${escapeHtml(col.refBase)}</text>`;
    });
    if (spacerRegion && spacerRegion.end >= displayRange.start && spacerRegion.start <= displayRange.end) {
      const sClamped = Math.max(displayRange.start, spacerRegion.start);
      const eClamped = Math.min(displayRange.end, spacerRegion.end);
      const startIdx = colIndexByPos.get(sClamped);
      const endIdx = colIndexByPos.get(eClamped);
      if (startIdx != null && endIdx != null) {
        const x = ox + left + startIdx * cellW;
        const w = (endIdx - startIdx + 1) * cellW;
        svg += `<rect class="spacer-outline" x="${x}" y="${sequenceBoxY}" width="${w}" height="${compact ? 18 : 21}" fill="none" stroke="#18a538" stroke-width="2.2" shape-rendering="crispEdges"><title>${escapeHtml(spacerRegion.label || 'Spacer')} ${spacerRegion.start}-${spacerRegion.end}</title></rect>`;
      }
    }
  });

  svg += buildLegend(left, height - 66, settings.signalMode, !!spacerRegion, scaleMax);
  svg += '</svg>';
  return svg;
}

export function alleleReportRange(site, padding = 8) {
  const refLen = site.reference.length;
  const targets = Array.from(site.settings.targets || []).filter((p) => p >= 1 && p <= refLen).sort((a, b) => a - b);
  const spacer = normalizeRegion(site.settings.spacerRegion, refLen);
  let start = 1;
  let end = Math.min(refLen, 36);
  if (targets.length) {
    start = Math.max(1, targets[0] - padding);
    end = Math.min(refLen, targets[targets.length - 1] + padding);
  } else if (spacer) {
    start = Math.max(1, spacer.start - Math.max(4, padding - 2));
    end = Math.min(refLen, spacer.end + Math.max(4, padding - 2));
  }
  if (end - start + 1 > 46) {
    const center = Math.round((start + end) / 2);
    start = Math.max(1, center - 22);
    end = Math.min(refLen, start + 45);
    start = Math.max(1, end - 45);
  }
  return { start, end };
}

// Accurate alignment-based projection onto 1-based reference window
export function projectAlleleWindow(allele, reference, range) {
  const cells = [];
  const subByPos = new Map();
  const delSet = new Set();
  const insAfter = new Map();
  const nSet = new Set(allele.nPositions || []);
  let covStart = allele.coveredStart > 0 ? allele.coveredStart : 1;
  let covEnd = allele.coveredEnd > 0 ? allele.coveredEnd : reference.length;

  if (Array.isArray(allele.edits)) {
    for (const edit of allele.edits) {
      if (edit.type === 'substitution') {
        subByPos.set(edit.position, edit.alt);
      } else if (edit.type === 'deletion') {
        const endPos = edit.endPosition || edit.position;
        for (let p = edit.position; p <= endPos; p += 1) delSet.add(p);
      } else if (edit.type === 'insertion') {
        insAfter.set(edit.position, (insAfter.get(edit.position) || '') + edit.alt);
      }
    }
  } else {
    // Fallback if serialized without edits array: align directly without mutating caller object
    const aln = alignRead(reference, allele.sequence);
    const ed = collectEdits(aln);
    for (const p of ed.nPositions) nSet.add(p);
    for (const edit of ed.items) {
      if (edit.type === 'substitution') subByPos.set(edit.position, edit.alt);
      else if (edit.type === 'deletion') {
        for (let p = edit.position; p <= (edit.endPosition || edit.position); p += 1) delSet.add(p);
      } else if (edit.type === 'insertion') {
        insAfter.set(edit.position, (insAfter.get(edit.position) || '') + edit.alt);
      }
    }
    covStart = ed.coveredStart > 0 ? ed.coveredStart : 1;
    covEnd = ed.coveredEnd > 0 ? ed.coveredEnd : reference.length;
  }

  const insBeforeStart = range.start > 1 ? (insAfter.get(range.start - 1) || '') : '';

  for (let pos = range.start; pos <= range.end; pos += 1) {
    const refBase = reference[pos - 1] || 'N';
    const insertionBefore = pos === range.start && pos >= covStart && pos <= covEnd ? insBeforeStart : '';
    const insertionAfter = insAfter.get(pos) || '';
    if (pos < covStart || pos > covEnd) {
      cells.push({ pos, refBase, displayBase: ' ', status: 'uncovered', insertionBefore: '', insertionAfter: '' });
    } else if (delSet.has(pos)) {
      cells.push({ pos, refBase, displayBase: '-', status: 'del', insertionBefore, insertionAfter });
    } else if (nSet.has(pos)) {
      cells.push({ pos, refBase, displayBase: 'N', status: 'n', insertionBefore, insertionAfter });
    } else if (subByPos.has(pos)) {
      cells.push({ pos, refBase, displayBase: subByPos.get(pos), status: 'sub', insertionBefore, insertionAfter });
    } else {
      cells.push({ pos, refBase, displayBase: refBase, status: 'wt', insertionBefore, insertionAfter });
    }
  }
  return cells;
}

export function alleleHasHighlightedEdit(allele, site, range) {
  const targets = site.settings.targets && site.settings.targets.size
    ? site.settings.targets
    : positionsFromRange(range.start, range.end, site.reference.length);
  const cells = projectAlleleWindow(allele, site.reference, range);
  return cells.some((cell) => {
    if (!targets.has(cell.pos)) return false;
    return cell.status === 'sub' || cell.status === 'del' || !!cell.insertionAfter || !!cell.insertionBefore;
  });
}

function alleleReportAxis(x, y, width, maxPct) {
  let svg = `<text x="${x + width / 2}" y="${y - 10}" text-anchor="middle" class="head">Read (%)</text>`;
  svg += `<line x1="${x}" y1="${y + 16}" x2="${x + width}" y2="${y + 16}" stroke="#000" stroke-width="1"/>`;
  const step = maxPct <= 20 ? 5 : maxPct <= 50 ? 10 : 20;
  for (let value = 0; value <= maxPct; value += step) {
    const tx = x + (value / maxPct) * width;
    svg += `<line x1="${tx}" y1="${y + 12}" x2="${tx}" y2="${y + 20}" stroke="#000" stroke-width="1"/>`;
    svg += `<text x="${tx}" y="${y + 10}" text-anchor="middle" class="small">${value}</text>`;
  }
  return svg;
}

export function buildAlleleReportSvg(site, sample, options = {}) {
  const labelFor = options.labelFor || ((s) => s);
  const topN = Math.max(5, Math.min(40, Number(options.topN) || 12));
  const padding = Math.max(4, Math.min(20, Number(options.padding) || 8));
  const alleles = sample.alleles.slice(0, topN);
  const rowCount = Math.max(1, alleles.length);
  const range = alleleReportRange(site, padding);
  const ref = site.reference.slice(range.start - 1, range.end);
  const charW = 9.0;
  const rowH = 19;
  const top = 60;
  const left = 26;
  const sampleW = 92;
  const alleleW = 72;
  const seqW = Math.max(200, ref.length * charW + 24);
  const readW = 66;
  const noteW = 128;
  const barGap = 16;
  const barW = 150;
  const tableW = sampleW + alleleW + seqW + readW + noteW;
  const bodyH = rowCount * rowH;
  const tableH = 26 + bodyH;
  const width = Math.ceil(left + tableW + barGap + barW + 46);
  const height = Math.ceil(top + tableH + 34);
  const maxPct = Math.max(20, Math.ceil(Math.max(0, ...alleles.map((row) => row.ratio * 100)) / 10) * 10);
  const barX = left + tableW + barGap;
  const rowTop = top + 26;
  const targets = site.settings.targets || new Set();

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Allele spectrum report">`;
  svg += '<rect width="100%" height="100%" fill="#fff"/>';
  svg += '<style>.head{font:700 11px Arial,sans-serif;fill:#000}.cell{font:700 10px Arial,sans-serif;fill:#000}.seq{font:700 11px Courier New,monospace;fill:#111}.mut{font:700 11px Courier New,monospace;fill:#d60000}.del{font:700 11px Courier New,monospace;fill:#b42318}.ins{font:700 9px Arial,sans-serif;fill:#6c4ab6}.small{font:700 9px Arial,sans-serif;fill:#000}.title{font:700 italic 13px Arial,sans-serif;fill:#000}.sig{font:600 9px Courier New,monospace;fill:#475569}</style>';

  svg += `<text x="${left}" y="20" class="title">${escapeHtml(site.siteName)} (${range.start}-${range.end} bp)</text>`;
  svg += `<text x="${left + sampleW + alleleW + 10}" y="20" class="small">Ref.</text>`;
  const refStartX = left + sampleW + alleleW + 10;
  let refTspans = `<text x="${refStartX}" y="44" class="seq">`;
  for (let pos = range.start; pos <= range.end; pos += 1) {
    const ch = site.reference[pos - 1] || 'N';
    const isTarget = targets.has(pos);
    refTspans += `<tspan x="${refStartX + (pos - range.start) * charW}" fill="${isTarget ? '#0f6f8f' : '#111'}" text-decoration="${isTarget ? 'underline' : 'none'}">${escapeHtml(ch)}</tspan>`;
  }
  refTspans += '</text>';
  svg += refTspans;

  svg += `<rect x="${left}" y="${top}" width="${tableW}" height="${tableH}" fill="none" stroke="#000" stroke-width="1.2"/>`;
  svg += `<line x1="${left}" y1="${top + 26}" x2="${left + tableW}" y2="${top + 26}" stroke="#000" stroke-width="1"/>`;
  svg += `<line x1="${left + sampleW}" y1="${top}" x2="${left + sampleW}" y2="${top + tableH}" stroke="#000" stroke-width="1"/>`;
  svg += `<line x1="${left + sampleW + alleleW}" y1="${top}" x2="${left + sampleW + alleleW}" y2="${top + tableH}" stroke="#000" stroke-width="1"/>`;
  svg += `<line x1="${left + sampleW + alleleW + seqW}" y1="${top}" x2="${left + sampleW + alleleW + seqW}" y2="${top + tableH}" stroke="#000" stroke-width="1"/>`;
  svg += `<line x1="${left + sampleW + alleleW + seqW + readW}" y1="${top}" x2="${left + sampleW + alleleW + seqW + readW}" y2="${top + tableH}" stroke="#000" stroke-width="1"/>`;

  svg += `<text x="${left + sampleW / 2}" y="${top + 17}" text-anchor="middle" class="head">Sample</text>`;
  svg += `<text x="${left + sampleW + alleleW / 2}" y="${top + 17}" text-anchor="middle" class="head">Allele</text>`;
  svg += `<text x="${refStartX}" y="${top + 17}" class="head">Aligned Window</text>`;
  svg += `<text x="${left + sampleW + alleleW + seqW + readW / 2}" y="${top + 17}" text-anchor="middle" class="head">Read (%)</text>`;
  svg += `<text x="${left + sampleW + alleleW + seqW + readW + 8}" y="${top + 17}" class="head">Edits</text>`;
  svg += `<text x="${left + sampleW / 2}" y="${rowTop + bodyH / 2}" text-anchor="middle" dominant-baseline="middle" class="cell">${escapeHtml(clip(labelFor(sample.sample), 14))}</text>`;
  svg += alleleReportAxis(barX, top + 6, barW, maxPct);

  alleles.forEach((allele, idx) => {
    const y = rowTop + idx * rowH;
    const midY = y + 13;
    const pct = allele.ratio * 100;
    const cells = projectAlleleWindow(allele, site.reference, range);
    if (idx > 0) svg += `<line x1="${left + sampleW}" y1="${y}" x2="${left + tableW}" y2="${y}" stroke="#cbd5e1" stroke-width=".7"/>`;
    svg += `<text x="${left + sampleW + 8}" y="${midY}" class="cell">Allele-${idx + 1}</text>`;

    let seqOut = `<text x="${refStartX}" y="${midY}" class="seq">`;
    cells.forEach((cell, cIdx) => {
      const cls = cell.status === 'sub' ? 'mut' : cell.status === 'del' ? 'del' : cell.status === 'n' ? 'sig' : 'seq';
      const xPos = refStartX + cIdx * charW;
      seqOut += `<tspan x="${xPos}" class="${cls}">${escapeHtml(cell.displayBase)}</tspan>`;
    });
    seqOut += '</text>';
    svg += seqOut;

    // Insertion markers placed cleanly between reference coordinates (including boundary before window start)
    cells.forEach((cell, cIdx) => {
      if (cIdx === 0 && cell.insertionBefore) {
        const mx = refStartX - 0.25 * charW;
        svg += `<text x="${mx}" y="${y + 8}" class="ins">^<title>ins${range.start - 1}${escapeHtml(cell.insertionBefore)}</title></text>`;
      }
      if (!cell.insertionAfter) return;
      const mx = refStartX + (cIdx + 0.75) * charW;
      svg += `<text x="${mx}" y="${y + 8}" class="ins">^<title>ins${cell.pos}${escapeHtml(cell.insertionAfter)}</title></text>`;
    });

    svg += `<text x="${left + sampleW + alleleW + seqW + readW - 8}" y="${midY}" text-anchor="end" class="cell">${formatPct(pct, 2)}</text>`;
    svg += `<text x="${left + sampleW + alleleW + seqW + readW + 8}" y="${midY}" class="sig">${escapeHtml(clip(allele.editSignature, 19))}</text>`;
    const barColor = alleleHasHighlightedEdit(allele, site, range) ? '#d60000' : '#18212b';
    svg += `<rect x="${barX}" y="${y + 5}" width="${Math.max(1, (pct / maxPct) * barW)}" height="9" fill="${barColor}"/>`;
  });

  svg += '</svg>';
  return svg;
}

export function buildBaseCompositionSvg(site, sample, options = {}) {
  if (!site || !sample) return '';
  const labelFor = options.labelFor || ((s) => s);
  const range = alleleReportRange(site, Number(options.padding) || 6);
  const rows = [];
  for (let p = range.start; p <= range.end; p += 1) {
    const r = sample.positionRows[p - 1];
    if (r) rows.push(r);
  }
  if (!rows.length) return '';

  const left = 64;
  const right = 24;
  const top = 48;
  const bottom = 68;
  const barW = Math.max(12, Math.min(24, Math.floor(680 / rows.length)));
  const gap = 3;
  const plotW = rows.length * (barW + gap);
  const plotH = 220;
  const width = Math.max(660, left + plotW + right);
  const height = top + plotH + bottom;
  const colors = { A: '#20815f', C: '#2468b3', G: '#aa6b00', T: '#b42318', del: '#334155', ins: '#6c4ab6' };

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Base composition plot">`;
  svg += '<rect width="100%" height="100%" fill="#ffffff"/>';
  svg += '<style>.t{font:700 14px Arial,sans-serif;fill:#18212b}.ax{font:700 10px Arial,sans-serif;fill:#5d6b78}.bx{font:700 10px Courier New,monospace;fill:#18212b}.lg{font:700 11px Arial,sans-serif;fill:#18212b}</style>';
  svg += `<text x="${left}" y="26" class="t">${escapeHtml(site.siteName)} — ${escapeHtml(labelFor(sample.sample))} Base Composition (${range.start}–${range.end} bp)</text>`;

  // Grid lines 0..100%
  [0, 25, 50, 75, 100].forEach((pct) => {
    const gy = top + plotH - (pct / 100) * plotH;
    svg += `<line x1="${left}" y1="${gy}" x2="${left + plotW}" y2="${gy}" stroke="#e2e8f0" stroke-width="1"/>`;
    svg += `<text x="${left - 8}" y="${gy + 3}" text-anchor="end" class="ax">${pct}%</text>`;
  });

  const targets = site.settings.targets || new Set();
  rows.forEach((row, idx) => {
    const denom = row.denominator || 0;
    const x = left + idx * (barW + gap);
    const counts = {
      A: row.refBase === 'A' ? (row.refReads || 0) : row.A,
      C: row.refBase === 'C' ? (row.refReads || 0) : row.C,
      G: row.refBase === 'G' ? (row.refReads || 0) : row.G,
      T: row.refBase === 'T' ? (row.refReads || 0) : row.T,
      del: row.deletionReads || 0
    };
    let curY = top + plotH;
    ['A', 'C', 'G', 'T', 'del'].forEach((key) => {
      const val = counts[key];
      if (!val || !denom) return;
      const h = (val / denom) * plotH;
      curY -= h;
      svg += `<rect x="${x}" y="${curY.toFixed(2)}" width="${barW}" height="${h.toFixed(2)}" fill="${colors[key]}"><title>Pos ${row.position} ${key}: ${formatInt(val)}/${formatInt(denom)} (${formatPct(val / denom * 100, 2)}%)</title></rect>`;
    });
    if (row.insertionReads && denom) {
      const insPct = Math.min(100, row.insertionReads / denom * 100);
      const markerH = Math.max(2, Math.min(8, insPct / 100 * plotH));
      svg += `<rect x="${x}" y="${top - 4}" width="${barW}" height="${markerH.toFixed(1)}" fill="${colors.ins}"><title>Pos ${row.position} ins: ${formatInt(row.insertionReads)} (${formatPct(insPct, 2)}%)</title></rect>`;
    }
    if (targets.has(row.position)) {
      svg += `<rect x="${x - 1}" y="${top}" width="${barW + 2}" height="${plotH}" fill="none" stroke="#e00000" stroke-width="1.3"/>`;
    }
    svg += `<text x="${x + barW / 2}" y="${top + plotH + 14}" text-anchor="middle" class="bx" fill="${targets.has(row.position) ? '#d60000' : '#18212b'}">${escapeHtml(row.refBase)}</text>`;
    if (idx === 0 || idx === rows.length - 1 || row.position % 5 === 0) {
      svg += `<text x="${x + barW / 2}" y="${top + plotH + 27}" text-anchor="middle" class="ax">${row.position}</text>`;
    }
  });

  // Legend
  let lx = left;
  const ly = height - 22;
  [['A', colors.A], ['C', colors.C], ['G', colors.G], ['T', colors.T], ['Del', colors.del], ['Ins (top)', colors.ins]].forEach(([lbl, col]) => {
    svg += `<rect x="${lx}" y="${ly}" width="11" height="11" fill="${col}" rx="2"/>`;
    svg += `<text x="${lx + 15}" y="${ly + 10}" class="lg">${lbl}</text>`;
    lx += lbl.length * 7 + 34;
  });
  svg += '</svg>';
  return svg;
}

export function buildIndelDistributionSvg(site, sample, options = {}) {
  if (!site || !sample) return '';
  const labelFor = options.labelFor || ((s) => s);
  const denom = sample.qc.alignedReads || 1;
  const bins = new Map();
  for (let s = -20; s <= 20; s += 1) {
    if (s !== 0) bins.set(s, 0);
  }
  let lt20 = 0;
  let gt20 = 0;
  for (const item of sample.indelDistribution || []) {
    if (item.size < -20) lt20 += item.reads;
    else if (item.size > 20) gt20 += item.reads;
    else if (item.size !== 0) bins.set(item.size, (bins.get(item.size) || 0) + item.reads);
  }

  const ordered = [
    { label: '≤-21', size: -21, reads: lt20 },
    ...Array.from(bins.entries()).map(([size, reads]) => ({ label: String(size), size, reads })),
    { label: '≥+21', size: 21, reads: gt20 }
  ];
  const maxPct = Math.max(5, Math.ceil(Math.max(0, ...ordered.map((b) => b.reads / denom * 100)) * 1.15));

  const left = 58;
  const right = 24;
  const top = 46;
  const bottom = 52;
  const barW = 12;
  const gap = 3;
  const plotW = ordered.length * (barW + gap);
  const plotH = 180;
  const width = Math.max(660, left + plotW + right);
  const height = top + plotH + bottom;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Indel size distribution">`;
  svg += '<rect width="100%" height="100%" fill="#ffffff"/>';
  svg += '<style>.t{font:700 14px Arial,sans-serif;fill:#18212b}.ax{font:700 10px Arial,sans-serif;fill:#5d6b78}.lg{font:700 11px Arial,sans-serif;fill:#18212b}</style>';
  svg += `<text x="${left}" y="25" class="t">${escapeHtml(site.siteName)} — ${escapeHtml(labelFor(sample.sample))} Indel Length Distribution (${formatInt(sample.qc.anyIndelReads || 0)} indel reads, ${formatPct((sample.qc.anyIndelReads || 0) / denom * 100, 2)}%)</text>`;

  for (let i = 0; i <= 4; i += 1) {
    const val = (maxPct / 4) * i;
    const gy = top + plotH - (val / maxPct) * plotH;
    svg += `<line x1="${left}" y1="${gy}" x2="${left + plotW}" y2="${gy}" stroke="#e2e8f0" stroke-width="1"/>`;
    svg += `<text x="${left - 8}" y="${gy + 3}" text-anchor="end" class="ax">${formatPct(val, 1)}%</text>`;
  }

  ordered.forEach((b, idx) => {
    const pct = b.reads / denom * 100;
    const h = (pct / maxPct) * plotH;
    const x = left + idx * (barW + gap);
    const y = top + plotH - h;
    const color = b.size < 0 ? '#b42318' : '#2468b3';
    if (h > 0) {
      svg += `<rect x="${x}" y="${y.toFixed(2)}" width="${barW}" height="${Math.max(1.5, h).toFixed(2)}" fill="${color}"><title>Indel ${b.label} bp: ${formatInt(b.reads)} (${formatPct(pct, 2)}%)</title></rect>`;
    }
    if (b.size === -21 || b.size === 21 || b.size % 5 === 0) {
      svg += `<text x="${x + barW / 2}" y="${top + plotH + 14}" text-anchor="middle" class="ax">${escapeHtml(b.label)}</text>`;
    }
  });

  svg += `<text x="${left + plotW / 2}" y="${height - 14}" text-anchor="middle" class="ax">Indel size (bp: negative = deletion, positive = insertion)</text>`;
  svg += '</svg>';
  return svg;
}

// ---------------------------------------------------------------------------
// Reports (Markdown & Self-Contained HTML)
// ---------------------------------------------------------------------------

export function buildReport(run, activeSite, labelFor = (s) => s) {
  const sites = getRunSites(run);
  const displayed = activeSite || sites[0];
  const settings = displayed.settings;
  const totalPassed = run.qcRows.reduce((sum, row) => sum + row.passedReads, 0);
  const totalAligned = run.qcRows.reduce((sum, row) => sum + row.alignedReads, 0);
  const maxEdit = Math.max(0, ...sites.map((site) => site.maxPercent));
  const siteSummaryRows = sites.map((site) => {
    const passed = site.samples.reduce((sum, sample) => sum + sample.qc.passedReads, 0);
    const aligned = site.samples.reduce((sum, sample) => sum + sample.qc.alignedReads, 0);
    return `| ${site.siteName} | ${site.reference.length} | ${site.samples.length} | ${passed} | ${aligned} | ${formatPct(site.maxPercent, 3)}% | ${Array.from(site.settings.targets).sort((a, b) => a - b).join(', ') || 'none'} |`;
  });
  const expectedSummaryRows = sites.flatMap((site) => {
    const summary = buildExpectedEditSummary(site, labelFor);
    if (!summary) return [];
    return summary.rows.map((row) => `| ${site.siteName} | ${row.sample} | ${summary.label} | ${row.expectedReads} | ${row.denominator} | ${formatPct(row.percent, 3)}% | ${row.topPosition ? `${row.topPosition.position} ${row.topPosition.refBase}, ${formatPct(row.topPosition.expectedEditPercent, 3)}%` : 'none'} |`);
  });
  const primeRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const pe = sample.qc.primeSummary;
    if (!pe) return [];
    return `| ${site.siteName} | ${labelFor(sample.sample)} | ${formatPct(pe.pureIntendedPct, 2)}% (${pe.pureIntendedReads}) | ${formatPct(pe.intendedWithUnwantedPct, 2)}% (${pe.intendedWithUnwantedReads}) | ${formatPct(pe.partialIntendedPct, 2)}% (${pe.partialIntendedReads}) | ${formatPct(pe.unwantedOnlyPct, 2)}% (${pe.unwantedOnlyReads}) | ${formatPct(pe.uneditedPct, 2)}% (${pe.uneditedReads}) |`;
  }));
  const sampleRows = sites.flatMap((site) => site.samples.map((sample) => `| ${site.siteName} | ${sample.sample} | ${labelFor(sample.sample)} | ${sample.qc.passedReads} | ${sample.qc.alignedReads} | ${sample.qc.lowIdentityReads} | ${sample.qc.lowCoverageReads || 0} | ${sample.qc.uniqueReads} | ${formatPct(sample.qc.meanQuality, 2)} | ${formatPct(sample.qc.meanIdentity * 100, 2)}% | ${formatPct(sample.maxPercent, 3)}% | ${sample.warnings.join('; ') || 'OK'} |`));

  return [
    `# ${run.runName}`,
    '',
    `- Engine version: Amplicon Analyzer v${ENGINE_VERSION}`,
    `- Created: ${formatTimestamp(run.createdAt)}`,
    `- Sites: ${sites.length}`,
    `- Sample-site analyses: ${run.qcRows.length}`,
    `- QC-passed reads across site analyses: ${totalPassed}`,
    `- Alignment-passed reads across site analyses: ${totalAligned}`,
    `- Edit signal shown in heatmap: ${getSignalLabel(settings.signalMode)}`,
    `- Displayed site at export: ${displayed.siteName}`,
    `- Sample number filter: ${serializeSampleRange(run.sampleRange).label}`,
    `- Minimum mean Q: ${settings.minQ}`,
    `- Minimum base Q masking: ${settings.minBaseQ ? `Q${settings.minBaseQ}` : 'off'}`,
    `- Minimum read length: ${settings.minLen} bp`,
    `- Read limit per sample: ${formatReadLimit(settings.readLimit)}`,
    `- Minimum alignment identity: ${formatPct(settings.minIdentity * 100, 1)}%`,
    `- Minimum alignment coverage: ${formatPct((settings.minCoverage ?? 0.25) * 100, 1)}%`,
    `- Gotoh alignment scoring: match=+${ALIGNMENT_PARAMS.match}, mismatch=${ALIGNMENT_PARAMS.mismatch}, gapOpen=${ALIGNMENT_PARAMS.gapOpen}, gapExtend=${ALIGNMENT_PARAMS.gapExtend}`,
    `- Max edit percentage: ${formatPct(maxEdit, 3)}%`,
    '',
    '## Site Summary',
    '',
    '| site | reference bp | samples | QC-passed reads | alignment-passed reads | max per-base edit % | target positions |',
    '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
    ...siteSummaryRows,
    '',
    ...(expectedSummaryRows.length ? [
      '## Expected Edit Summary',
      '',
      '| site | sample | model | expected reads | covered target-position reads | current-target rate | top expected position |',
      '| --- | --- | --- | ---: | ---: | ---: | --- |',
      ...expectedSummaryRows,
      ''
    ] : []),
    ...(primeRows.length ? [
      '## Prime Editing Read-Level Classification',
      '',
      '| site | sample | pure intended | intended + unwanted | partial intended | unwanted only | unedited WT |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
      ...primeRows,
      ''
    ] : []),
    '## Sample Summary',
    '',
    '| site | sample | label | QC-passed reads | alignment-passed reads | low-identity excluded | low-coverage excluded | unique allele sequences | mean Q | mean identity | max per-base edit % | warnings |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...sampleRows,
    '',
    '## Notes',
    '',
    `- Reads were aligned with semi-global Gotoh affine-gap DP with left-alignment normalization and filtered at ${formatPct(settings.minIdentity * 100, 1)}% identity and ${formatPct((settings.minCoverage ?? 0.25) * 100, 1)}% reference coverage.`,
    '- Edit percentages use position-level non-N covered reads as the denominator; terminal no-coverage gaps are not counted as deletion edits.',
    '- Raw R1/R2 FASTQ files are grouped by sample name and joined by overlap consensus (including dovetail read-through trimming) when possible; unjoined pairs are reported in QC exports.',
    '- Joined FASTQ files take precedence when raw and joined files are provided for the same sample to avoid double counting.'
  ].join('\n');
}

function htmlRow(values) {
  return `<tr>${values.map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`;
}

export function buildHtmlReport(run, activeSite, options = {}) {
  const labelFor = options.labelFor || ((s) => s);
  const sites = getRunSites(run);
  const displayed = activeSite || sites[0];
  const settings = displayed.settings;
  const totalPassed = run.qcRows.reduce((sum, row) => sum + row.passedReads, 0);
  const totalAligned = run.qcRows.reduce((sum, row) => sum + row.alignedReads, 0);
  const maxEdit = Math.max(0, ...sites.map((site) => site.maxPercent));
  const sampleRangeText = serializeSampleRange(run.sampleRange).label;

  const siteSummaryRows = sites.map((site) => htmlRow([
    site.siteName,
    `${formatInt(site.reference.length)} bp`,
    formatInt(site.samples.length),
    formatInt(site.samples.reduce((s, sm) => s + sm.qc.passedReads, 0)),
    formatInt(site.samples.reduce((s, sm) => s + sm.qc.alignedReads, 0)),
    `${formatPct(site.maxPercent, 3)}%`,
    Array.from(site.settings.targets).sort((a, b) => a - b).join(', ') || 'none'
  ])).join('');

  const expectedSummaryRows = sites.flatMap((site) => {
    const summary = buildExpectedEditSummary(site, labelFor);
    if (!summary) return [];
    return summary.rows.map((row) => htmlRow([
      site.siteName,
      row.sample,
      summary.label,
      formatInt(row.expectedReads),
      formatInt(row.denominator),
      `${formatPct(row.percent, 3)}%`,
      row.topPosition ? `${row.topPosition.position} ${row.topPosition.refBase}, ${formatPct(row.topPosition.expectedEditPercent, 3)}%` : 'none'
    ]));
  }).join('');

  const primeSummaryRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const pe = sample.qc.primeSummary;
    if (!pe) return '';
    return htmlRow([
      site.siteName,
      labelFor(sample.sample),
      `${formatPct(pe.pureIntendedPct, 2)}% (${formatInt(pe.pureIntendedReads)})`,
      `${formatPct(pe.intendedWithUnwantedPct, 2)}% (${formatInt(pe.intendedWithUnwantedReads)})`,
      `${formatPct(pe.partialIntendedPct, 2)}% (${formatInt(pe.partialIntendedReads)})`,
      `${formatPct(pe.unwantedOnlyPct, 2)}% (${formatInt(pe.unwantedOnlyReads)})`,
      `${formatPct(pe.uneditedPct, 2)}% (${formatInt(pe.uneditedReads)})`
    ]);
  })).join('');

  const sampleRows = sites.flatMap((site) => site.samples.map((sample) => htmlRow([
    site.siteName,
    sample.sample,
    labelFor(sample.sample),
    formatInt(sample.qc.passedReads),
    formatInt(sample.qc.alignedReads),
    formatInt(sample.qc.lowIdentityReads),
    formatInt(sample.qc.lowCoverageReads || 0),
    formatInt(sample.qc.uniqueReads),
    formatPct(sample.qc.meanQuality, 2),
    `${formatPct(sample.qc.meanIdentity * 100, 2)}%`,
    `${formatPct(sample.maxPercent, 3)}%`,
    sample.warnings.join('; ') || 'OK'
  ]))).join('');

  const figureMarkup = sites.length > 1
    ? sites.map((site) => {
      const svg = buildSvgFigure(site, { ...options, title: site.siteName });
      return svg ? `<div class="site-figure"><h3>${escapeHtml(site.siteName)}</h3>${svg}</div>` : '';
    }).join('')
    : buildSvgFigure(displayed, options);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(run.runName)} - Amplicon Analyzer Report</title>
  <style>
    :root { color-scheme: light; --ink:#18212b; --muted:#5d6b78; --line:#d8e1ea; --paper:#f6f8fb; --panel:#fff; --accent:#0f6f8f; }
    * { box-sizing: border-box; }
    body { margin:0; background:var(--paper); color:var(--ink); font:14px/1.55 Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; }
    main { width:min(1180px, calc(100% - 32px)); margin:0 auto; padding:28px 0 44px; }
    h1 { margin:0 0 6px; font-size:30px; line-height:1.15; }
    h2 { margin:0 0 10px; font-size:18px; }
    h3 { margin:14px 0 8px; font-size:15px; color:#263746; }
    p { color:var(--muted); margin:0 0 10px; }
    .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap:10px; margin:16px 0; }
    .metric, section { background:var(--panel); border:1px solid var(--line); border-radius:8px; box-shadow:0 12px 28px rgba(24,33,43,.07); }
    .metric { padding:12px; }
    .metric span { display:block; color:var(--muted); font-size:11px; font-weight:800; }
    .metric strong { display:block; margin-top:3px; font-size:22px; }
    section { padding:16px; margin-top:14px; overflow:auto; }
    table { width:100%; border-collapse:collapse; font-size:13px; }
    th, td { border-bottom:1px solid var(--line); padding:8px; text-align:left; vertical-align:top; }
    th { background:#f8fbfd; color:#263746; }
    .figure svg { max-width:100%; height:auto; display:block; }
    .site-figure + .site-figure { margin-top:16px; padding-top:12px; border-top:1px solid var(--line); }
    .note { border-left:4px solid var(--accent); background:#eef8fb; color:#275260; padding:10px 12px; border-radius:8px; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${escapeHtml(run.runName)}</h1>
      <p>Generated by Amplicon Analyzer v${ENGINE_VERSION} on ${escapeHtml(formatTimestamp(run.createdAt))}. Displayed figure site: ${escapeHtml(displayed.siteName)}.</p>
    </header>
    <div class="grid">
      <div class="metric"><span>Sites</span><strong>${formatInt(sites.length)}</strong></div>
      <div class="metric"><span>Sample-site analyses</span><strong>${formatInt(run.qcRows.length)}</strong></div>
      <div class="metric"><span>QC-passed reads</span><strong>${formatInt(totalPassed)}</strong></div>
      <div class="metric"><span>Alignment-passed reads</span><strong>${formatInt(totalAligned)}</strong></div>
      <div class="metric"><span>Max edit</span><strong>${formatPct(maxEdit, 3)}%</strong></div>
      <div class="metric"><span>Signal</span><strong>${escapeHtml(getSignalLabel(settings.signalMode))}</strong></div>
      <div class="metric"><span>Sample filter</span><strong>${escapeHtml(sampleRangeText)}</strong></div>
    </div>
    <section class="figure">
      <h2>Mutation Heatmap</h2>
      ${figureMarkup}
    </section>
    <section>
      <h2>Site Summary</h2>
      <table><thead><tr><th>site</th><th>reference</th><th>samples</th><th>QC-passed reads</th><th>alignment-passed reads</th><th>max per-base edit</th><th>target positions</th></tr></thead><tbody>${siteSummaryRows}</tbody></table>
    </section>
    ${expectedSummaryRows ? `<section><h2>Expected Edit Summary</h2><table><thead><tr><th>site</th><th>sample</th><th>model</th><th>expected reads</th><th>covered target reads</th><th>current-target rate</th><th>top expected position</th></tr></thead><tbody>${expectedSummaryRows}</tbody></table></section>` : ''}
    ${primeSummaryRows ? `<section><h2>Prime Editing Read-Level Classification</h2><table><thead><tr><th>site</th><th>sample</th><th>pure intended</th><th>intended + unwanted</th><th>partial intended</th><th>unwanted only</th><th>unedited WT</th></tr></thead><tbody>${primeSummaryRows}</tbody></table></section>` : ''}
    <section>
      <h2>Sample Summary</h2>
      <table><thead><tr><th>site</th><th>sample</th><th>label</th><th>QC-passed</th><th>aligned</th><th>low-identity</th><th>low-coverage</th><th>unique alleles</th><th>mean Q</th><th>mean identity</th><th>max edit</th><th>warnings</th></tr></thead><tbody>${sampleRows}</tbody></table>
    </section>
    <section>
      <h2>Methods &amp; Provenance</h2>
      <p class="note">Amplicon Analyzer v${ENGINE_VERSION}: Gotoh affine-gap semi-global alignment (match +${ALIGNMENT_PARAMS.match}, mismatch ${ALIGNMENT_PARAMS.mismatch}, gapOpen ${ALIGNMENT_PARAMS.gapOpen}, gapExtend ${ALIGNMENT_PARAMS.gapExtend}) with canonical left-alignment. QC &amp; filter settings: min mean Q ${settings.minQ}, base Q masking ${settings.minBaseQ ? `Q${settings.minBaseQ}` : 'off'}, min length ${settings.minLen} bp, read limit ${escapeHtml(formatReadLimit(settings.readLimit))}, min identity ${formatPct(settings.minIdentity * 100, 1)}%, min coverage ${formatPct((settings.minCoverage ?? 0.25) * 100, 1)}%, drop N reads ${settings.dropN ? 'on' : 'off'}, auto-pair R1/R2 ${settings.autoPair !== false ? 'on' : 'off'}, min depth highlight ${settings.minDepth || 0}. Sample filter: ${escapeHtml(sampleRangeText)}.</p>
    </section>
  </main>
</body>
</html>`;
}

export function buildSettingTemplateCsv() {
  const header = [
    'site_name',
    'reference_amplicon_sequence',
    'target_positions',
    'assay_type',
    'spacer_sequence',
    'pam_sequence',
    'spacer_window',
    'tale_left_sequence',
    'tale_right_sequence',
    'tale_spacer_sequence',
    'tale_padding',
    'prime_edited_amplicon_sequence',
    'prime_intended_edits',
    'prime_ignore_regions',
    'expected_edit',
    'signal_mode',
    'sample_start',
    'sample_end',
    'expected_sample_count',
    'preferred_input',
    'notes'
  ];
  const rows = [
    [
      'cas_base_editor',
      PUBLIC_BENCHMARK.reference,
      '',
      '',
      PUBLIC_BENCHMARK.spacer,
      PUBLIC_BENCHMARK.pam,
      spreadsheetText(PUBLIC_BENCHMARK.spacerWindow),
      '', '', '', '', '', '', '',
      PUBLIC_BENCHMARK.expectedEdit,
      'substitution',
      '', '', '', 'joined',
      'PAM plus spacer infers Cas / CRISPR. Blank target_positions lets spacer_window define the target window.'
    ],
    [
      'tale_pair_site',
      DEMO_REF,
      '',
      '',
      '', '', '',
      'TGGTAGTTGG',
      'TGACGATCTG',
      '',
      0,
      '', '', '', '',
      'all',
      '', '', '', 'joined',
      'TALE left/right binding sites annotate the spacer. Fill target_positions only for exact target bases.'
    ],
    [
      'prime_editor_site',
      DEMO_REF,
      '16,19',
      'prime',
      '', '', '', '', '', '', '', '',
      'G16A',
      spreadsheetText('1-8'),
      '',
      'unwanted',
      '', '', '', 'joined',
      'Prime editor mode separates intended edits (G16A) from unwanted edits and supports read-level PE quantification.'
    ],
    [
      'custom_window_site',
      DEMO_REF,
      '16,19,35',
      'custom',
      '', '', '', '', '', '', '', '', '', '', '',
      'all',
      '', '', '', 'raw',
      'Custom mode uses target_positions directly. Blank assay fields are ignored.'
    ]
  ];
  return toCsv(header, rows, false) + '\n';
}
