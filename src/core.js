// Single-source bioinformatics core for Amplicon Analyzer (v3.0.0)
// Shared identically across Browser Main Thread, Web Worker, and Node.js CLI/Tests.

export const ENGINE_VERSION = '3.0.0';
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
  primeWindow: ['prime_window', 'pe_window', 'quantification_window', 'prime_quantification_window'],
  primeScaffold: ['prime_scaffold', 'pe_scaffold', 'pegrna_scaffold', 'scaffold_sequence'],
  expectedEdit: ['expected_edit', 'base_edit', 'conversion'],
  sampleStart: ['sample_start', 'first_sample_number', 'first_sample', 'start_sample'],
  sampleEnd: ['sample_end', 'last_sample_number', 'last_sample', 'end_sample'],
  expectedSampleCount: ['expected_sample_count', 'sample_count', 'plate_size'],
  preferredInput: ['preferred_input', 'input_type'],
  signalMode: ['signal_mode', 'edit_signal', 'heatmap_signal']
};

const FASTQ_EXT_RE = /(?:(?:\.extendedFrags|\.assembled|[._]merged)?\.(?:fastq|fq)|\.(?:fastjoin|fastqjoin|fqjoin|join|txt))(\.gz)?$/i;
const JOINED_EXT_RE = /(?:\.extendedFrags\.(?:fastq|fq)|\.assembled\.(?:fastq|fq)|[._]merged\.(?:fastq|fq)|\.(?:fastjoin|fastqjoin|fqjoin|join|txt))(\.gz)?$/i;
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

export function clipByDisplayWidth(value, maxUnits) {
  const text = String(value == null ? '' : value);
  let total = 0;
  for (const ch of text) total += ch.charCodeAt(0) > 0x7f ? 1.7 : 1;
  if (total <= maxUnits) return text;
  const budget = Math.max(2, maxUnits - 2.4);
  let acc = 0;
  let out = '';
  for (const ch of text) {
    const w = ch.charCodeAt(0) > 0x7f ? 1.7 : 1;
    if (acc + w > budget) break;
    out += ch;
    acc += w;
  }
  return `${out}...`;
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
    trimQ: Math.max(0, Math.min(40, Number(raw.trimQ ?? 0) || 0)),
    minLen: Math.max(1, Number(raw.minLen ?? 30) || 1),
    readLimit: normalizeReadLimit(raw.readLimit),
    minIdentity: normalizeFraction(raw.minIdentity ?? 0.8, 0.8),
    minCoverage: normalizeFraction(raw.minCoverage ?? 0.7, 0.7),
    dropN: raw.dropN !== false,
    autoPair: raw.autoPair !== false,
    minDepth: Math.max(0, Number(raw.minDepth ?? 0) || 0),
    signalMode: ['all', 'substitution', 'expected', 'indel', 'deletion', 'insertion', 'unwanted', 'intended'].includes(raw.signalMode) ? raw.signalMode : 'all',
    expectedEdit: raw.expectedEdit && typeof raw.expectedEdit === 'object'
      ? (raw.expectedEdit.pairs && Array.isArray(raw.expectedEdit.pairs) && raw.expectedEdit.pairs.length
          ? parseExpectedEdit(raw.expectedEdit.label || raw.expectedEdit.pairs.map((p) => `${p.from}>${p.to}`).join('+'))
          : (raw.expectedEdit.from && raw.expectedEdit.to ? parseExpectedEdit(`${raw.expectedEdit.from}>${raw.expectedEdit.to}`) : null))
      : parseExpectedEdit(raw.expectedEdit)
  };
}

// ---------------------------------------------------------------------------
// File grouping, smart pairing, & sample numbering
// ---------------------------------------------------------------------------

export function isHiddenSystemFile(fileOrPath) {
  const raw = typeof fileOrPath === 'string'
    ? fileOrPath
    : (fileOrPath?.webkitRelativePath || fileOrPath?._relativePath || fileOrPath?.name || '');
  if (!raw) return false;
  const parts = String(raw).split(/[/\\]/).filter(Boolean);
  if (!parts.length) return false;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const seg = parts[i];
    if (/^__macosx$/i.test(seg) || (seg.startsWith('.') && seg !== '.' && seg !== '..')) return true;
  }
  const base = parts[parts.length - 1] || '';
  return /^__macosx$/i.test(base) || base.startsWith('._') || base === '.DS_Store' || /^thumbs\.db$/i.test(base) || /^desktop\.ini$/i.test(base);
}

export function isFastqName(name) {
  if (isHiddenSystemFile(name)) return false;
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

  // Prioritize terminal mate markers first so e.g. MSH6_R1_R2.fastq.gz resolves as R2
  if (/(^|[_\-.])R1(?:_001)?$/i.test(stem)) return 'R1';
  if (/(^|[_\-.])R2(?:_001)?$/i.test(stem)) return 'R2';

  const r1Mid = /(^|[_\-.])R1(?=[_\-.]|$)/i.test(stem);
  const r2Mid = /(^|[_\-.])R2(?=[_\-.]|$)/i.test(stem);
  if (r1Mid && !r2Mid) return 'R1';
  if (r2Mid && !r1Mid) return 'R2';

  const bare = parseBarePairCandidate(base);
  if (bare && bareMateContextMatches(base, allNames)) {
    return bare.mate === '1' ? 'R1' : 'R2';
  }
  return 'single';
}

function stripSingleMateTokenFromStem(stem) {
  let out = stem
    .replace(/(?:_S\d+)?_L\d{3}_R[12](?:_001)?$/i, '')
    .replace(/(?:_S\d+)?_L\d{3}$/i, '');
  if (out !== stem) return out;
  if (/[_\-.]R[12](?:_001)?$/i.test(out)) {
    return out.replace(/[_\-.]R[12](?:_001)?$/i, '');
  }
  if (/^R[12](?:_001)?[_\-.]/i.test(out) && !/[_\-.]R[12]/i.test(out.slice(2))) {
    return out.replace(/^R[12](?:_001)?[_\-.]/i, '');
  }
  // Remove only the rightmost delimited R1/R2 marker
  return out.replace(/^(.*)[_\-.]R[12](?=[_\-.]|$)([_\-.].*)?$/i, (_, prefix, suffix = '') => {
    const cleanSuffix = suffix.replace(/^[_\-.]+/, '');
    return prefix && cleanSuffix ? `${prefix}_${cleanSuffix}` : (prefix || cleanSuffix);
  });
}

export function inferSampleName(name, allNames = [], options = {}) {
  let stem = stripFastqExtension(name);
  const autoPair = !options || options.autoPair !== false;

  if (autoPair) {
    stem = stripSingleMateTokenFromStem(stem).replace(/^[_\-.]+|[_\-.]+$/g, '');
    const bare = parseBarePairCandidate(name);
    if (bare && bareMateContextMatches(name, allNames)) {
      stem = bare.prefix;
    }
  } else {
    stem = stem.replace(/(?:_S\d+)?_L\d{3}$/i, '');
  }

  return stem.replace(/[_\-.]{2,}/g, '_').replace(/\s+/g, '_') || 'sample';
}

export function pairMateKey(name, allNames = [], options = {}) {
  const base = baseNameOf(name);
  const stem = stripFastqExtension(base);
  if (options && options.autoPair === false) return stem;

  if (/(^|[_\-.])R[12](_001)?$/i.test(stem)) {
    return stem.replace(/(^|[_\-.])R[12](_001)?$/i, (_, sep, tail = '') => (sep && tail ? `${sep}${tail.replace(/^_/, '')}` : tail));
  }
  const mid = /^(.*)([_\-.])R[12](?=[_\-.]|$)(.*)$/i.exec(stem);
  if (mid) {
    const suffix = mid[3] || '';
    return mid[1] && suffix ? `${mid[1]}${suffix}` : (mid[1] || suffix);
  }
  const bare = parseBarePairCandidate(base);
  if (bare && bareMateContextMatches(base, allNames)) {
    return `${bare.prefix}${bare.had001 ? '_001' : ''}`;
  }
  return stem;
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
  return /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
}

export function csvEncode(value, formulaSafe = true) {
  if (value == null || value === '') return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  let text = String(value);
  if (formulaSafe && /^\s*[=+\-@]|^[\t\r\n]/.test(text)) text = `'${text}`;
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
  const raw = String(value || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!raw) return null;
  if (raw === 'A>G+T>C' || raw === 'A>G/T>C' || raw === 'T>C+A>G' || raw === 'T>C/A>G' || raw === 'TALED' || raw === 'ABE_BOTH') {
    return {
      from: 'A',
      to: 'G',
      label: 'A>G+T>C',
      dual: true,
      pairs: [{ from: 'A', to: 'G' }, { from: 'T', to: 'C' }]
    };
  }
  if (raw === 'C>T+G>A' || raw === 'C>T/G>A' || raw === 'G>A+C>T' || raw === 'G>A/C>T' || raw === 'DDCBE' || raw === 'CBE_BOTH') {
    return {
      from: 'C',
      to: 'T',
      label: 'C>T+G>A',
      dual: true,
      pairs: [{ from: 'C', to: 'T' }, { from: 'G', to: 'A' }]
    };
  }
  const match = raw.match(/^([ACGT])>([ACGT])$/);
  if (!match || match[1] === match[2]) return null;
  return {
    from: match[1],
    to: match[2],
    label: `${match[1]}>${match[2]}`,
    dual: false,
    pairs: [{ from: match[1], to: match[2] }]
  };
}

export function parseSettingCsv(text) {
  const rows = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(parseCsvLine).filter((row) => row.some(Boolean));
  if (rows.some((row) => String(row[0] || '').trim() === 'run_align_mutations')) return parseRowBasedSettingRows(rows);
  return parseModernSettingRows(rows);
}

function parseRowBasedSettingRows(rows) {
  const args = new Map();
  const opts = new Map();
  const runRows = [];
  rows.forEach((row) => {
    const kind = String(row[0] || '').trim();
    const key = String(row[1] || '').trim();
    if (kind === 'arg' && key) args.set(key, row[2] || '');
    if (kind === 'opts' && key) opts.set(key, row[2] || '');
    if (kind === 'run_align_mutations') runRows.push(row);
  });
  if (!runRows.length) throw new Error('Setting CSV does not contain a run_align_mutations row.');

  const parsedSites = runRows.map((runRow, idx) => {
    const optsKey = runRow[1] || '';
    const referenceKey = runRow[2] || Array.from(args.keys()).find((key) => /^aseq/i.test(key));
    const siteKey = runRow[3] || Array.from(args.keys()).find((key) => /^site/i.test(key));
    const reference = normalizeSeq(args.get(referenceKey));
    const site = normalizeSeq(args.get(siteKey));
    if (reference.length < 20) throw new Error(`Setting CSV reference ${referenceKey || ''} is missing or too short.`);
    if (!site) throw new Error(`Setting CSV site sequence ${siteKey || ''} is missing.`);
    const fwdIndex = reference.indexOf(site);
    const revIndex = fwdIndex < 0 ? reference.indexOf(reverseComplement(site)) : -1;
    if (fwdIndex < 0 && revIndex < 0) throw new Error(`Setting CSV site sequence ${siteKey || idx + 1} was not found in the reference amplicon.`);
    const isReverse = fwdIndex < 0;
    const optionText = opts.get(optsKey) || '';
    const lengthMatch = optionText.match(/--user_region_length\s+(\d+)/i);
    const offsetMatch = optionText.match(/--user_region_beg_offset\s+(\d+)/i);
    const siteStart = (isReverse ? revIndex : fwdIndex) + 1;
    let targetStart = siteStart;
    let targetEnd = siteStart + site.length - 1;
    let targetSource = `site sequence ${siteKey}`;
    if (lengthMatch && offsetMatch) {
      const regionLength = Number(lengthMatch[1]);
      const beginOffset = Number(offsetMatch[1]);
      if (!isReverse) {
        // IBS align_mutations.py anchors user_region_beg_offset relative to pamStart (3' end - 2 bases)
        const pamStart = siteStart + Math.max(0, site.length - 3);
        targetStart = Math.max(1, pamStart - beginOffset);
        targetEnd = Math.min(reference.length, targetStart + regionLength - 1);
      } else {
        const pamStart = siteStart + Math.min(2, Math.max(0, site.length - 1));
        targetEnd = Math.min(reference.length, pamStart + beginOffset);
        targetStart = Math.max(1, targetEnd - regionLength + 1);
      }
      targetSource = `${optsKey || 'opts'} user region (${regionLength} bp, begin offset ${beginOffset})`;
    }
    const files = runRow.slice(4).map((value) => value.trim()).filter((value) => isFastqName(value));
    const numbers = files.map(sampleNumberFromName).filter((value) => value != null).sort((a, b) => a - b);
    const targetsText = `${targetStart}-${targetEnd}`;
    return {
      siteName: siteKey || `Site ${idx + 1}`,
      reference,
      siteSeq: site,
      siteStart,
      siteEnd: siteStart + site.length - 1,
      targetsText,
      targetSource,
      warning: '',
      assayType: 'custom',
      assayValues: { type: 'custom' },
      hasManualTargets: true,
      hasExpectedEditColumn: false,
      expectedEdit: '',
      sampleStart: numbers.length ? numbers[0] : null,
      sampleEnd: numbers.length ? numbers[numbers.length - 1] : null,
      expectedSampleCount: numbers.length || null,
      preferredInput: '',
      signalMode: '',
      files,
      listedSampleCount: numbers.length
    };
  });

  const first = parsedSites[0];
  return {
    format: 'row-based',
    reference: first.reference,
    site: first.siteName || first.siteSeq,
    siteStart: first.siteStart,
    siteEnd: first.siteEnd,
    targets: first.targetsText,
    targetSource: first.targetSource,
    assayType: 'custom',
    assayValues: {},
    expectedEdit: '',
    firstSample: first.sampleStart,
    lastSample: first.sampleEnd,
    expectedSampleCount: first.expectedSampleCount,
    preferredInput: '',
    listedSampleCount: first.listedSampleCount,
    files: first.files,
    sites: parsedSites,
    siteManifest: parsedSites.slice(1).map((s) => [s.siteName, s.reference, s.targetsText].map((v) => csvEncode(v, false)).join(',')).join('\n'),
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
    primeIgnore: get('primeIgnore').trim(),
    primeWindow: get('primeWindow').trim(),
    primeScaffold: normalizeSeq(get('primeScaffold'))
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
  const signalMode = ['all', 'substitution', 'expected', 'indel', 'deletion', 'insertion', 'unwanted', 'intended'].includes(rawSignal) ? rawSignal : '';
  const headerSet = new Set(header);
  const hasExpectedEditColumn = hasAnyHeader(headerSet, SETTING_ALIASES.expectedEdit);
  const rawExpected = get('expectedEdit').trim();
  const parsedExpected = parseExpectedEdit(rawExpected);
  return {
    siteName: get('siteName').trim() || `Site ${index + 1}`,
    reference,
    targetsText,
    targetSource: derived.source,
    warning: derived.warning,
    assayType: values.type,
    assayValues: values,
    hasManualTargets: !!manualTargets,
    hasExpectedEditColumn,
    expectedEdit: parsedExpected ? parsedExpected.label : rawExpected.toUpperCase(),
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
  // MNP / complex multi-base replacement: 21CCC>ATG or CCC21ATG
  match = text.match(/^(\d+):?([ACGT]{2,})>([ACGT]{2,})$/);
  if (match) {
    const start = Number(match[1]);
    const refBases = match[2];
    const altBases = match[3];
    if (start < 1) return null;
    return [{
      type: 'delins',
      position: start,
      endPosition: start + refBases.length - 1,
      ref: refBases,
      alt: altBases,
      length: Math.max(refBases.length, altBases.length),
      explicitRef: refBases
    }];
  }
  match = text.match(/^([ACGT]{2,})(\d+)>?([ACGT]{2,})$/);
  if (match) {
    const start = Number(match[2]);
    const refBases = match[1];
    const altBases = match[3];
    if (start < 1) return null;
    return [{
      type: 'delins',
      position: start,
      endPosition: start + refBases.length - 1,
      ref: refBases,
      alt: altBases,
      length: Math.max(refBases.length, altBases.length),
      explicitRef: refBases
    }];
  }
  // Complex delins: 21_23delinsATGTA, 21-23delinsATGTA, 21delinsATG
  match = text.match(/^(\d+)[_\-](\d+)DELINS([ACGT]+)$/);
  if (match) {
    const s = Number(match[1]);
    const e = Number(match[2]);
    if (s < 1 || e < 1) return null;
    const start = Math.min(s, e);
    const end = Math.max(s, e);
    const refSlice = reference.slice(Math.max(0, start - 1), end) || 'N'.repeat(end - start + 1);
    const alt = match[3];
    return [{ type: 'delins', position: start, endPosition: end, ref: refSlice, alt, length: Math.max(end - start + 1, alt.length) }];
  }
  match = text.match(/^(\d+)DELINS([ACGT]+)$/);
  if (match) {
    const pos = Number(match[1]);
    if (pos < 1) return null;
    const refSlice = reference.slice(Math.max(0, pos - 1), pos) || 'N';
    const alt = match[2];
    return [{ type: 'delins', position: pos, endPosition: pos, ref: refSlice, alt, length: alt.length }];
  }
  // Range deletion: del61-63, del61_63, 61-63del, 61_63del
  match = text.match(/^DEL(\d+)[_\-](\d+)$/) || text.match(/^(\d+)[_\-](\d+)DEL$/);
  if (match) {
    const s = Number(match[1]);
    const e = Number(match[2]);
    if (s < 1 || e < 1) return null;
    const start = Math.min(s, e);
    const end = Math.max(s, e);
    const refSlice = reference.slice(Math.max(0, start - 1), end) || 'N'.repeat(end - start + 1);
    return [{ type: 'deletion', position: start, endPosition: end, ref: refSlice, alt: '-', length: end - start + 1 }];
  }
  // Single or sequence deletion: del61, del61C, 61del, 61delC, 61delATG
  match = text.match(/^DEL(\d+)([ACGT]+)?$/) || text.match(/^(\d+)DEL([ACGT]+)?$/);
  if (match) {
    const start = Number(match[1]);
    if (start < 1) return null;
    const bases = match[2] || '';
    const length = bases.length > 1 ? bases.length : 1;
    const end = start + length - 1;
    const refSlice = bases || reference.slice(Math.max(0, start - 1), end) || 'N';
    return [{
      type: 'deletion',
      position: start,
      endPosition: end,
      ref: refSlice,
      alt: '-',
      length,
      explicitRef: bases || ''
    }];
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

function synthesizeEditedSequenceFromManual(reference, rawEdits) {
  if (!reference || !rawEdits.length) return null;
  const normalized = [];
  for (const edit of rawEdits) {
    if (edit.type === 'insertion') {
      if (edit.position < 1 || edit.position > reference.length) return null;
      normalized.push({ kind: 'ins', anchor: edit.position, alt: edit.alt });
    } else if (edit.type === 'deletion') {
      if (edit.position < 1 || edit.endPosition > reference.length) return null;
      normalized.push({ kind: 'replace', start: edit.position, end: edit.endPosition, alt: '' });
    } else if (edit.type === 'substitution') {
      if (edit.position < 1 || edit.position > reference.length) return null;
      normalized.push({ kind: 'replace', start: edit.position, end: edit.position, alt: edit.alt });
    } else if (edit.type === 'delins') {
      if (edit.position < 1 || edit.endPosition > reference.length) return null;
      normalized.push({ kind: 'replace', start: edit.position, end: edit.endPosition, alt: edit.alt });
    } else {
      return null;
    }
  }
  // Sort ascending using the same coordinate key as desc (replace at start, insertion at anchor + 0.5)
  const sorted = normalized.slice().sort((a, b) => (a.start ?? a.anchor + 0.5) - (b.start ?? b.anchor + 0.5));
  let maxReplaceEnd = 0;
  const seenInsAnchors = new Set();
  for (const op of sorted) {
    if (op.kind === 'replace') {
      if (op.start <= maxReplaceEnd) return null;
      maxReplaceEnd = op.end;
    } else {
      if (seenInsAnchors.has(op.anchor)) return null;
      if (op.anchor < maxReplaceEnd) return null;
      seenInsAnchors.add(op.anchor);
    }
  }
  let seq = reference;
  const desc = normalized.slice().sort((a, b) => (b.start ?? b.anchor + 0.5) - (a.start ?? a.anchor + 0.5));
  for (const op of desc) {
    if (op.kind === 'ins') {
      seq = seq.slice(0, op.anchor) + op.alt + seq.slice(op.anchor);
    } else {
      seq = seq.slice(0, op.start - 1) + op.alt + seq.slice(op.end);
    }
  }
  return seq.length >= 20 ? seq : null;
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
    const actualRef = reference.slice(edit.position - 1, edit.endPosition);
    const refWarning = edit.explicitRef && actualRef !== edit.explicitRef
      ? `Prime editor mode: deletion ${formatEditLabel(edit)} reference mismatch (expected ${actualRef}, got ${edit.explicitRef}).`
      : '';
    const delLen = edit.endPosition - edit.position + 1;
    const rawRead = reference.slice(0, edit.position - 1) + '-'.repeat(delLen) + reference.slice(edit.endPosition);
    const norm = leftAlignStrings(reference, rawRead);
    const collected = collectEdits({ alignedRef: norm.alignedRef, alignedRead: norm.alignedRead, refStartOffset: 0 });
    if (collected.items.length === 1 && collected.items[0].type === 'deletion') {
      return { edit: collected.items[0], warning: refWarning };
    }
    return { edit, warning: refWarning };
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
  if (edit.type === 'delins' && edit.position >= 1 && edit.endPosition <= reference.length) {
    const synth = synthesizeEditedSequenceFromManual(reference, [edit]);
    if (synth) {
      const aln = alignPrimeReferencePair(reference, synth, { forceForward: true });
      const collected = collectEdits(aln);
      return { edit: collected.items, warning: '', expanded: true };
    }
  }
  return { edit, warning: '' };
}

function gotohGlobalSmall(refMid, readMid) {
  const n = refMid.length;
  const m = readMid.length;
  if (!n) return { alignedRef: '-'.repeat(m), alignedRead: readMid };
  if (!m) return { alignedRef: refMid, alignedRead: '-'.repeat(n) };
  const width = m + 1;
  const gapOpen = ALIGNMENT_PARAMS.gapOpen;
  const gapExtend = ALIGNMENT_PARAMS.gapExtend;
  const NEG = DP_NEG_INF;
  const M = new Int32Array((n + 1) * width).fill(NEG);
  const D = new Int32Array((n + 1) * width).fill(NEG);
  const I = new Int32Array((n + 1) * width).fill(NEG);
  const trace = new Uint8Array((n + 1) * width);

  M[0] = 0;
  for (let i = 1; i <= n; i += 1) {
    D[i * width] = gapOpen + (i - 1) * gapExtend;
    trace[i * width] = ((i === 1 ? 0 : 1) << 2);
  }
  for (let j = 1; j <= m; j += 1) {
    I[j] = gapOpen + (j - 1) * gapExtend;
    trace[j] = ((j === 1 ? 0 : 2) << 4);
  }

  for (let i = 1; i <= n; i += 1) {
    const row = i * width;
    const prev = (i - 1) * width;
    const rc = refMid[i - 1];
    for (let j = 1; j <= m; j += 1) {
      const dFromM = M[prev + j] + gapOpen;
      const dFromD = D[prev + j] + gapExtend;
      const dFromI = I[prev + j] + gapOpen;
      let dBest = dFromM;
      let dSrc = 0;
      if (dFromD > dBest) { dBest = dFromD; dSrc = 1; }
      if (dFromI > dBest) { dBest = dFromI; dSrc = 2; }
      D[row + j] = dBest;

      const iFromM = M[row + j - 1] + gapOpen;
      const iFromI = I[row + j - 1] + gapExtend;
      const iFromD = D[row + j - 1] + gapOpen;
      let iBest = iFromM;
      let iSrc = 0;
      if (iFromI > iBest) { iBest = iFromI; iSrc = 2; }
      if (iFromD > iBest) { iBest = iFromD; iSrc = 1; }
      I[row + j] = iBest;

      const mFromM = M[prev + j - 1];
      const mFromD = D[prev + j - 1];
      const mFromI = I[prev + j - 1];
      let mBest = mFromM;
      let mSrc = 0;
      if (mFromD > mBest) { mBest = mFromD; mSrc = 1; }
      if (mFromI > mBest) { mBest = mFromI; mSrc = 2; }
      M[row + j] = mBest + basePairScore(rc, readMid[j - 1]);

      trace[row + j] = (mSrc & 3) | ((dSrc & 3) << 2) | ((iSrc & 3) << 4);
    }
  }

  const endIdx = n * width + m;
  let state = 0;
  let best = M[endIdx];
  if (D[endIdx] > best) { best = D[endIdx]; state = 1; }
  if (I[endIdx] > best) { state = 2; }

  const outR = [];
  const outQ = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const packed = trace[i * width + j];
    if (i > 0 && j > 0 && state === 0) {
      outR.push(refMid[i - 1]);
      outQ.push(readMid[j - 1]);
      state = packed & 3;
      i -= 1;
      j -= 1;
    } else if (i > 0 && (state === 1 || j === 0)) {
      outR.push(refMid[i - 1]);
      outQ.push('-');
      state = (packed >> 2) & 3;
      i -= 1;
    } else {
      outR.push('-');
      outQ.push(readMid[j - 1]);
      state = (packed >> 4) & 3;
      j -= 1;
    }
  }
  outR.reverse();
  outQ.reverse();
  return { alignedRef: outR.join(''), alignedRead: outQ.join('') };
}

function alignPrimeReferencePair(reference, editedSequence, opts = {}) {
  const n = reference.length;
  const rcEdited = reverseComplement(editedSequence);
  let isReverse = false;
  if (!opts.forceForward) {
    const refIdx = buildRefIndex(reference, Math.min(7, Math.max(4, Math.floor(n / 4))));
    const fwdHits = countKmerHits(editedSequence, refIdx, 1);
    const revHits = countKmerHits(rcEdited, refIdx, 1);
    isReverse = revHits > fwdHits;
  }
  const edSeq = isReverse ? rcEdited : editedSequence;
  const orientation = isReverse ? 'reverse' : 'forward';
  const m = edSeq.length;

  // Shared exact prefix & suffix anchoring prevents semi-global clipping on large +150/-150 bp PE indels
  const minLen = Math.min(n, m);
  let p = 0;
  while (p < minLen && reference[p] === edSeq[p]) p += 1;
  let s = 0;
  while (s < minLen - p && reference[n - 1 - s] === edSeq[m - 1 - s]) s += 1;

  if ((p >= 3 && s >= 3) || (opts.forceForward && (n - p - s) * (m - p - s) <= 250000)) {
    const refMid = reference.slice(p, n - s);
    const edMid = edSeq.slice(p, m - s);
    let midAln = null;
    if (!refMid.length && !edMid.length) {
      midAln = { alignedRef: '', alignedRead: '' };
    } else if (!refMid.length) {
      midAln = { alignedRef: '-'.repeat(edMid.length), alignedRead: edMid };
    } else if (!edMid.length) {
      midAln = { alignedRef: refMid, alignedRead: '-'.repeat(refMid.length) };
    } else if (refMid.length * edMid.length <= 250000) {
      midAln = gotohGlobalSmall(refMid, edMid);
    }
    if (midAln) {
      const rawRef = reference.slice(0, p) + midAln.alignedRef + reference.slice(n - s);
      const rawRead = edSeq.slice(0, p) + midAln.alignedRead + edSeq.slice(m - s);
      const norm = leftAlignStrings(rawRef, rawRead);
      const metrics = computeAlignmentMetrics(norm.alignedRef, norm.alignedRead);
      return {
        alignedRef: norm.alignedRef,
        alignedRead: norm.alignedRead,
        orientation,
        refStartOffset: 0,
        identity: metrics.identity,
        rawIdentity: metrics.rawIdentity,
        refCoverage: 1,
        editedForward: edSeq
      };
    }
  }

  if ((n + 1) * (m + 1) > MAX_DP_CELLS) {
    return {
      alignedRef: '',
      alignedRead: '',
      orientation,
      refStartOffset: 0,
      identity: 0,
      rawIdentity: 0,
      refCoverage: 0,
      editedForward: edSeq,
      dpOverflow: true
    };
  }

  const aln = opts.forceForward
    ? gotohSemiGlobal(reference, edSeq, 'forward', true)
    : alignRead(reference, editedSequence);
  return {
    ...aln,
    editedForward: aln.orientation === 'reverse' ? rcEdited : editedSequence
  };
}

function collapseAdjacentIndels(rawRef, rawRead) {
  const len = rawRef.length;
  let firstPaired = -1;
  let lastPaired = -1;
  for (let i = 0; i < len; i += 1) {
    if (rawRef[i] !== '-' && rawRead[i] !== '-') {
      if (firstPaired === -1) firstPaired = i;
      lastPaired = i;
    }
  }
  const outRef = [];
  const outRead = [];
  if (firstPaired === -1) {
    for (let i = 0; i < len; i += 1) {
      if (rawRef[i] === '-' && rawRead[i] === '-') continue;
      outRef.push(rawRef[i]);
      outRead.push(rawRead[i]);
    }
    return { alignedRef: outRef.join(''), alignedRead: outRead.join('') };
  }
  // Preserve leading terminal overhang / soft-clip verbatim (never collapse into uncovered WT flank)
  for (let i = 0; i < firstPaired; i += 1) {
    if (rawRef[i] === '-' && rawRead[i] === '-') continue;
    outRef.push(rawRef[i]);
    outRead.push(rawRead[i]);
  }
  let k = firstPaired;
  while (k <= lastPaired) {
    if (rawRef[k] !== '-' && rawRead[k] !== '-') {
      outRef.push(rawRef[k]);
      outRead.push(rawRead[k]);
      k += 1;
      continue;
    }
    let end = k;
    let hasDel = false;
    let hasIns = false;
    while (end <= lastPaired && (rawRef[end] === '-' || rawRead[end] === '-')) {
      if (rawRef[end] !== '-' && rawRead[end] === '-') hasDel = true;
      else if (rawRef[end] === '-' && rawRead[end] !== '-') hasIns = true;
      end += 1;
    }
    if (hasDel && hasIns) {
      let subRef = '';
      let subRead = '';
      for (let t = k; t < end; t += 1) {
        if (rawRef[t] !== '-') subRef += rawRef[t];
        if (rawRead[t] !== '-') subRead += rawRead[t];
      }
      if (subRef.length * subRead.length <= 250000) {
        const re = gotohGlobalSmall(subRef, subRead);
        outRef.push(re.alignedRef);
        outRead.push(re.alignedRead);
      } else {
        const shared = Math.min(subRef.length, subRead.length);
        outRef.push(subRef.slice(0, shared));
        outRead.push(subRead.slice(0, shared));
        if (subRef.length > shared) {
          outRef.push(subRef.slice(shared));
          outRead.push('-'.repeat(subRef.length - shared));
        } else if (subRead.length > shared) {
          outRef.push('-'.repeat(subRead.length - shared));
          outRead.push(subRead.slice(shared));
        }
      }
    } else {
      for (let t = k; t < end; t += 1) {
        if (rawRef[t] === '-' && rawRead[t] === '-') continue;
        outRef.push(rawRef[t]);
        outRead.push(rawRead[t]);
      }
    }
    k = end;
  }
  // Preserve trailing terminal overhang / soft-clip verbatim
  for (let i = lastPaired + 1; i < len; i += 1) {
    if (rawRef[i] === '-' && rawRead[i] === '-') continue;
    outRef.push(rawRef[i]);
    outRead.push(rawRead[i]);
  }
  return { alignedRef: outRef.join(''), alignedRead: outRead.join('') };
}

function scoreAlignmentColumns(alignedRef, alignedRead) {
  let first = -1;
  let last = -1;
  for (let k = 0; k < alignedRef.length; k += 1) {
    if (alignedRef[k] !== '-' && alignedRead[k] !== '-') {
      if (first === -1) first = k;
      last = k;
    }
  }
  if (first === -1) return DP_NEG_INF;
  let score = 0;
  let gapMode = 0; // 0: match/mm, 1: del, 2: ins
  for (let k = first; k <= last; k += 1) {
    const rb = alignedRef[k];
    const qb = alignedRead[k];
    if (rb === '-' && qb === '-') continue;
    if (rb === '-' || qb === '-') {
      const mode = qb === '-' ? 1 : 2;
      score += (mode === gapMode) ? ALIGNMENT_PARAMS.gapExtend : ALIGNMENT_PARAMS.gapOpen;
      gapMode = mode;
    } else {
      gapMode = 0;
      if (rb === 'N' || qb === 'N') score += ALIGNMENT_PARAMS.neutralN;
      else score += (rb === qb) ? ALIGNMENT_PARAMS.match : ALIGNMENT_PARAMS.mismatch;
    }
  }
  return score;
}

export function composeAlignments(wtToEd, edToRead, referenceLength) {
  const wStr = wtToEd.alignedRef;
  const eStr = wtToEd.alignedRead;
  const erStr = edToRead.alignedRef;
  const rStr = edToRead.alignedRead;
  const edSkip = edToRead.refStartOffset || 0;
  const outW = [];
  const outR = [];

  let i = 0;
  let edSkipped = 0;
  while (i < wStr.length && edSkipped < edSkip) {
    if (wStr[i] !== '-') {
      outW.push(wStr[i]);
      outR.push('-');
    }
    if (eStr[i] !== '-') edSkipped += 1;
    i += 1;
  }

  let j = 0;
  while (i < wStr.length || j < erStr.length) {
    if (j < erStr.length && erStr[j] === '-') {
      outW.push('-');
      outR.push(rStr[j]);
      j += 1;
      continue;
    }
    if (i < wStr.length && eStr[i] === '-') {
      outW.push(wStr[i]);
      outR.push('-');
      i += 1;
      continue;
    }
    if (i < wStr.length && j < erStr.length) {
      if (wStr[i] !== '-' || rStr[j] !== '-') {
        outW.push(wStr[i]);
        outR.push(rStr[j]);
      }
      i += 1;
      j += 1;
    } else if (i < wStr.length) {
      if (wStr[i] !== '-') {
        outW.push(wStr[i]);
        outR.push('-');
      }
      i += 1;
    } else {
      outW.push('-');
      outR.push(rStr[j]);
      j += 1;
    }
  }

  const collapsed = collapseAdjacentIndels(outW.join(''), outR.join(''));
  const norm = leftAlignStrings(collapsed.alignedRef, collapsed.alignedRead);
  const metrics = computeAlignmentMetrics(norm.alignedRef, norm.alignedRead);
  const wtScore = scoreAlignmentColumns(norm.alignedRef, norm.alignedRead);
  let firstRef = -1;
  let lastRef = -1;
  let rp = 0;
  for (let k = 0; k < norm.alignedRef.length; k += 1) {
    if (norm.alignedRef[k] !== '-') {
      rp += 1;
      if (norm.alignedRead[k] !== '-') {
        if (firstRef === -1) firstRef = rp;
        lastRef = rp;
      }
    }
  }
  const spanCoverage = firstRef !== -1 && referenceLength ? (lastRef - firstRef + 1) / referenceLength : 0;
  const nonNCoverage = referenceLength ? Math.min(1, (metrics.nonNCoveredBases + metrics.deletedRefBases) / referenceLength) : 0;
  const refCoverage = Math.min(spanCoverage, nonNCoverage);
  return {
    alignedRef: norm.alignedRef,
    alignedRead: norm.alignedRead,
    score: wtScore,
    wtScore,
    editedScore: edToRead.score,
    editedIdentity: edToRead.identity,
    orientation: edToRead.orientation,
    refStartOffset: 0,
    identity: metrics.identity,
    rawIdentity: metrics.rawIdentity,
    refCoverage,
    alignedViaEditedRef: true
  };
}

function summarizePrimeEditType(intendedEdits, netLenChange) {
  if (!intendedEdits || !intendedEdits.length) return 'none';
  const types = new Set(intendedEdits.map((e) => e.type));
  if (types.size === 1) {
    if (types.has('insertion')) return 'insertion';
    if (types.has('deletion')) return 'deletion';
    if (types.has('substitution')) return 'substitution';
  }
  if (types.has('insertion') && types.has('deletion')) return 'delins';
  if (netLenChange > 0) return 'insertion+sub';
  if (netLenChange < 0) return 'deletion+sub';
  return 'complex';
}

export function buildPrimeModel(reference, values) {
  const intendedEdits = [];
  const warnings = [];
  const editedSequence = normalizeSeq(values.primeEditedSequence || '');
  let intendedEditedSequence = '';
  let wtToEditedAln = null;
  if (editedSequence) {
    if (editedSequence.length < 20) {
      warnings.push('Prime editor mode: intended edited amplicon is shorter than 20 bp and was ignored.');
    } else {
      const alignment = alignPrimeReferencePair(reference, editedSequence);
      if (alignment.dpOverflow) {
        warnings.push('Prime editor mode: intended edited amplicon is too long for pairwise alignment and was ignored.');
      } else {
        const matchedEdSeq = alignment.alignedRead.replace(/-/g, '');
        if (alignment.refStartOffset === 0 && alignment.alignedRef.replace(/-/g, '').length === reference.length && matchedEdSeq.length >= 20) {
          intendedEditedSequence = matchedEdSeq;
          wtToEditedAln = { alignedRef: alignment.alignedRef, alignedRead: alignment.alignedRead };
        } else {
          intendedEditedSequence = alignment.editedForward || editedSequence;
          warnings.push('Prime editor mode: intended edited amplicon does not span full WT reference ends; dual-reference alignment was disabled.');
        }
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
  }
  const parsedManual = parsePrimeEditList(reference, values.primeEdits || '');
  warnings.push(...parsedManual.warnings);
  if (parsedManual.edits.length) {
    for (const rawEdit of parsedManual.edits) {
      if ((rawEdit.type === 'substitution' || rawEdit.explicitRef) && rawEdit.position >= 1 && rawEdit.endPosition <= reference.length) {
        const expectedSlice = reference.slice(rawEdit.position - 1, rawEdit.endPosition);
        const given = rawEdit.type === 'substitution' ? rawEdit.ref : rawEdit.explicitRef;
        if (given && expectedSlice !== given) {
          warnings.push(`Prime editor mode: ${rawEdit.type} at pos ${rawEdit.position} reference mismatch (reference is ${expectedSlice}, specified ${given}).`);
        }
      }
    }
    const compositeSeq = !intendedEditedSequence ? synthesizeEditedSequenceFromManual(reference, parsedManual.edits) : null;
    if (compositeSeq) {
      const compositeAln = alignPrimeReferencePair(reference, compositeSeq, { forceForward: true });
      const matchedComposite = compositeAln.alignedRead.replace(/-/g, '');
      if (!compositeAln.dpOverflow && compositeAln.refStartOffset === 0 && compositeAln.alignedRef.replace(/-/g, '').length === reference.length && matchedComposite.length >= 20) {
        intendedEditedSequence = matchedComposite;
        wtToEditedAln = { alignedRef: compositeAln.alignedRef, alignedRead: compositeAln.alignedRead };
      } else {
        intendedEditedSequence = compositeSeq;
      }
      const compositeEdits = !compositeAln.dpOverflow ? collectEdits(compositeAln).items : [];
      if (compositeEdits.length) {
        intendedEdits.push(...compositeEdits);
      } else {
        // Terminal deletions (at pos 1 or refLen) are trimmed as read truncation by collectEdits:
        // keep explicit manual edits and disable Dual-Ref on unanchored terminal deletions.
        wtToEditedAln = null;
        for (const rawEdit of parsedManual.edits) {
          const res = canonicalizeManualPrimeEdit(reference, rawEdit);
          if (res.expanded && Array.isArray(res.edit)) intendedEdits.push(...res.edit);
          else if (res.edit) intendedEdits.push(res.edit);
        }
      }
    } else {
      for (const rawEdit of parsedManual.edits) {
        const res = canonicalizeManualPrimeEdit(reference, rawEdit);
        if (res.expanded && Array.isArray(res.edit)) intendedEdits.push(...res.edit);
        else if (res.edit) intendedEdits.push(res.edit);
      }
    }
  }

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
  let minPos = Infinity;
  let maxPos = 0;
  for (const edit of deduped) {
    const start = edit.position || 0;
    const end = edit.endPosition && edit.endPosition >= start ? edit.endPosition : start;
    if (!start) continue;
    if (start < minPos) minPos = start;
    if (end > maxPos) maxPos = end;
    for (let p = start; p <= end; p += 1) intendedPositions.add(p);
  }

  // Optional PE quantification window (±N bp around intended edit span; 0 or blank = full amplicon)
  const rawWin = values.primeWindow;
  const parsedWin = (rawWin != null && String(rawWin).trim() !== '') ? Math.max(0, Math.min(200, Math.floor(Number(rawWin) || 0))) : 0;
  const windowRange = (parsedWin > 0 && minPos <= maxPos && reference.length)
    ? {
      start: Math.max(1, minPos - parsedWin),
      end: Math.min(reference.length, maxPos + parsedWin),
      pad: parsedWin
    }
    : null;

  let scaffoldSeq = normalizeSeq(values.primeScaffold || '');
  if (scaffoldSeq.length >= 6) {
    // Strip trailing U6 poly-T terminator if pasted from Benchling/cloning map
    const trimmedPolyT = scaffoldSeq.replace(/T{4,}$/, '');
    if (trimmedPolyT.length >= 6) scaffoldSeq = trimmedPolyT;
    // If full epegRNA/pegRNA pasted past SpCas9 scaffold 3' core, truncate at 3' scaffold junction (before RTT/PBS/tevopreQ1)
    const coreIdx = scaffoldSeq.indexOf('GCACCGAGTCGGTGC');
    if (coreIdx >= 0 && coreIdx + 15 < scaffoldSeq.length) {
      scaffoldSeq = scaffoldSeq.slice(0, coreIdx + 15);
      warnings.push('Prime editor mode: scaffold input contained downstream sequence past the SpCas9 3-prime scaffold core and was trimmed to the RTT-adjacent junction.');
    }
  }
  const editedRef = intendedEditedSequence || '';
  const netLengthChange = (wtToEditedAln && editedRef)
    ? (editedRef.length - reference.length)
    : deduped.reduce((acc, e) => (
      e.type === 'insertion'
        ? acc + (e.length || (e.alt ? e.alt.length : 0))
        : (e.type === 'deletion' ? acc - (e.length || ((e.endPosition || e.position) - e.position + 1)) : acc)
    ), 0);
  const editSummaryType = summarizePrimeEditType(deduped, netLengthChange);
  const labels = deduped.map((e) => (e.type === 'insertion' && e.alt && e.alt.length > 10 ? `${e.position}ins+${e.alt.length}bp` : formatEditLabel(e)));
  const previewText = deduped.length
    ? `${netLengthChange > 0 ? `+${netLengthChange} bp` : (netLengthChange < 0 ? `${netLengthChange} bp` : '0 bp')} ${editSummaryType} (${labels.slice(0, 4).join(', ')}${labels.length > 4 ? `, +${labels.length - 4}` : ''})${windowRange ? ` · Window ${windowRange.start}–${windowRange.end} bp (±${windowRange.pad} bp)` : ' · Full amplicon'}`
    : '';

  return {
    intendedEdits: deduped,
    intendedKeys: new Set(deduped.map(editKey)),
    intendedPositions,
    ignorePositions,
    ignoreText: values.primeIgnore || '',
    windowPad: parsedWin,
    windowRange,
    scaffoldSeq: scaffoldSeq.length >= 6 ? scaffoldSeq : '',
    editedSequenceLength: editedRef.length,
    intendedEditedSequence: editedRef,
    editedRef,
    wtToEditedAln,
    netLengthChange,
    editSummaryType,
    previewText,
    refLength: reference.length,
    warnings
  };
}

export function classifyEdit(edit, primeModel) {
  if (!primeModel) return 'unwanted';
  if (primeModel.intendedKeys && primeModel.intendedKeys.has(editKey(edit))) return 'intended';
  const start = edit.position || 0;
  const end = edit.type === 'insertion'
    ? (primeModel.refLength ? Math.min(primeModel.refLength, start + 1) : start + 1)
    : (edit.endPosition && edit.endPosition >= start ? edit.endPosition : start);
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
  if (primeModel.windowRange) {
    const { start: wStart, end: wEnd } = primeModel.windowRange;
    if (end < wStart || start > wEnd) return 'ignored';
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
    const useManual = assayValues.preferManualTargets !== false && manual.size > 0;
    const targets = useManual ? manual : new Set(primeModel.intendedPositions);
    const warning = primeModel.warnings.join(' ');
    return {
      targets,
      source: `Prime editor - ${primeModel.intendedEdits.length ? `${primeModel.intendedEdits.length} intended edit(s)` : 'no intended edits'}${primeModel.windowRange ? ` - ±${primeModel.windowRange.pad} bp window` : ''}${primeModel.ignorePositions.size ? ` - ${primeModel.ignorePositions.size} ignored position(s)` : ''}${useManual ? ` - manual target override (${manual.size} bp)` : ''}`,
      warning,
      details: {
        intendedEditCount: primeModel.intendedEdits.length,
        intendedEdits: primeModel.intendedEdits.map(formatEditLabel),
        ignoreRegions: primeModel.ignoreText,
        windowPad: primeModel.windowPad || 0,
        windowRange: primeModel.windowRange,
        scaffoldSeq: primeModel.scaffoldSeq || '',
        netLengthChange: primeModel.netLengthChange || 0,
        editSummaryType: primeModel.editSummaryType || 'none',
        previewText: primeModel.previewText || '',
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
        const useManual = assayValues.preferManualTargets !== false && manual.size > 0;
        const targets = useManual ? manual : positionsFromRange(paddedStart, paddedEnd, reference.length);
        return {
          targets,
          source: `TALE/TALEN binding sites matched - spacer ${match.spacerLength} bp${padding ? ` - padding ${padding} bp` : ''}${useManual ? ` - manual target override (${manual.size} bp)` : ''}`,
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
        const useManual = assayValues.preferManualTargets !== false && manual.size > 0;
        const targets = useManual ? manual : positionsFromRange(paddedStart, paddedEnd, reference.length);
        return {
          targets,
          source: `TALE spacer-only ${match.orientation} match${padding ? ` - padding ${padding} bp` : ''}${useManual ? ` - manual target override (${manual.size} bp)` : ''}`,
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

export function normalizeReadId(header, stripBareSuffix = false) {
  let id = String(header || '')
    .replace(/^@/, '')
    .split(/\s+/)[0]
    .replace(/\/[12]$/, '')
    .replace(/[_\-.]R[12]$/, '');
  if (stripBareSuffix) {
    id = id.replace(/[_\-][12]$/, '');
  }
  return id;
}

export function detectPhredOffset(qualStrings) {
  let minAscii = 255;
  let maxAscii = 0;
  let inspected = 0;
  for (const raw of qualStrings || []) {
    const q = String(raw || '').trim();
    if (!q) continue;
    inspected += 1;
    for (let i = 0; i < q.length; i += 1) {
      const code = q.charCodeAt(i);
      if (code < minAscii) minAscii = code;
      if (code > maxAscii) maxAscii = code;
      if (code < 59) return 33; // Characters < ';' only exist in Phred+33
    }
  }
  if (inspected > 0 && minAscii >= 64 && maxAscii >= 79) return 64;
  return 33;
}

export function normalizeQualToPhred33(qual, offset = 33) {
  const q = String(qual || '').trim();
  if (offset !== 64 || !q) return q;
  let out = '';
  for (let i = 0; i < q.length; i += 1) {
    out += String.fromCharCode(Math.max(33, Math.min(126, q.charCodeAt(i) - 31)));
  }
  return out;
}

export function trimTailByMott(seq, qual, trimQ) {
  const cutoff = Number(trimQ) || 0;
  if (cutoff <= 0 || !seq || !qual || seq.length !== qual.length) {
    return { sequence: seq, quality: qual, trimmedBases: 0 };
  }
  // Exact prefix-maximum Mott trimming: argmax_k sum_{i=0..k-1} (q_i - cutoff)
  let cumulative = 0;
  let maxPrefix = 0;
  let bestLen = 0;
  for (let i = 0; i < seq.length; i += 1) {
    cumulative += qScore(qual[i]) - cutoff;
    if (cumulative >= maxPrefix) {
      maxPrefix = cumulative;
      bestLen = i + 1;
    }
  }
  if (maxPrefix <= 0) {
    return { sequence: '', quality: '', trimmedBases: seq.length };
  }
  if (bestLen >= seq.length) {
    return { sequence: seq, quality: qual, trimmedBases: 0 };
  }
  return {
    sequence: seq.slice(0, bestLen),
    quality: qual.slice(0, bestLen),
    trimmedBases: seq.length - bestLen
  };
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
    trimmedBases: 0,
    phredOffset: 33,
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
  target.trimmedBases = (target.trimmedBases || 0) + (parsed.trimmedBases || 0);
  if (parsed.phredOffset === 64) target.phredOffset = 64;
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

export function addReadToParsed(parsed, seqLine, qualLine, settings, opts = {}) {
  parsed.totalRecords += 1;
  let seq = normalizeSeq(seqLine);
  const rawSeqTrimmed = String(seqLine || '').trim();
  let qSlice = normalizeQualToPhred33(qualLine, opts.phredOffset || parsed.phredOffset || 33);
  if (!seq || seq.length !== rawSeqTrimmed.length || qSlice.length !== seq.length) {
    parsed.malformedRecords += 1;
    return false;
  }

  const trimQ = Number(settings.trimQ) || 0;
  if (trimQ > 0) {
    const trimmed = trimTailByMott(seq, qSlice, trimQ);
    seq = trimmed.sequence;
    qSlice = trimmed.quality;
    parsed.trimmedBases += trimmed.trimmedBases;
  }

  if (seq.length < settings.minLen) {
    parsed.droppedShort += 1;
    return false;
  }
  if (settings.dropN && !opts.skipRawDropN && seq.includes('N')) {
    parsed.droppedN += 1;
    return false;
  }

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

// Hardened FASTQ state-machine iterator: strips UTF-8 BOM, skips whitespace-only lines,
// supports wrapped multi-line sequence/quality blocks, and recovers cleanly at next @header.
function createFastqRecordStateMachine() {
  let state = 0; // 0: expect @header, 1: seq (1+ lines until '+'), 2: qual (1+ lines until >= seq.length)
  let header = '';
  let seq = '';
  let seqLines = 0;
  let plus = '';
  let qual = '';
  let sawFirstLine = false;

  const finalizeCurrent = (validOverride = null) => {
    const valid = validOverride !== null
      ? validOverride
      : (header.startsWith('@') && plus.startsWith('+') && seq.length > 0 && qual.length === seq.length);
    const rec = {
      valid,
      header,
      id: valid ? normalizeReadId(header) : '',
      sequence: seq,
      quality: qual
    };
    state = 0;
    header = '';
    seq = '';
    seqLines = 0;
    plus = '';
    qual = '';
    return rec;
  };

  return {
    feed(rawLine) {
      const emitted = [];
      let line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      if (!sawFirstLine) {
        sawFirstLine = true;
        if (line.charCodeAt(0) === 0xFEFF) line = line.slice(1);
      }

      if (state === 0) {
        if (!line.trim()) return emitted;
        header = line;
        seq = '';
        seqLines = 0;
        plus = '';
        qual = '';
        state = 1;
        return emitted;
      }

      if (state === 1) {
        const trimmed = line.trim();
        if (trimmed.startsWith('+')) {
          plus = line;
          state = 2;
          return emitted;
        }
        // Recover if an earlier corrupted record omitted '+'/'qual' and a fresh @header arrived
        if (seqLines > 0 && trimmed.startsWith('@')) {
          emitted.push(finalizeCurrent(false));
          header = line;
          seq = '';
          seqLines = 0;
          plus = '';
          qual = '';
          state = 1;
          return emitted;
        }
        seq += trimmed;
        seqLines += 1;
        return emitted;
      }

      // state === 2: reading quality lines
      const trimmed = line.trim();
      if (qual.length > 0 && qual.length < seq.length && trimmed.startsWith('@') && (seqLines === 1 || /[:\s]/.test(trimmed))) {
        emitted.push(finalizeCurrent(false));
        header = line;
        seq = '';
        seqLines = 0;
        plus = '';
        qual = '';
        state = 1;
        return emitted;
      }

      qual += trimmed;
      if (qual.length >= seq.length) {
        emitted.push(finalizeCurrent(null));
      } else if (!trimmed && seqLines === 1) {
        emitted.push(finalizeCurrent(false));
      }
      return emitted;
    },
    flush() {
      if (state === 0) return null;
      return finalizeCurrent(false);
    }
  };
}

async function* iterateFastqRecordsFromChunks(chunkIterable) {
  let buffer = '';
  const sm = createFastqRecordStateMachine();

  for await (const chunk of chunkIterable) {
    buffer += chunk;
    let start = 0;
    while (true) {
      const nl = buffer.indexOf('\n', start);
      if (nl === -1) break;
      const line = buffer.slice(start, nl);
      start = nl + 1;
      for (const rec of sm.feed(line)) yield rec;
    }
    buffer = buffer.slice(start);
  }
  if (buffer.length > 0) {
    for (const rec of sm.feed(buffer)) yield rec;
  }
  const trailing = sm.flush();
  if (trailing) yield trailing;
}

function iterateFastqRecordsSync(text) {
  const records = [];
  const raw = String(text || '');
  const sm = createFastqRecordStateMachine();
  let start = 0;

  while (start < raw.length) {
    const nl = raw.indexOf('\n', start);
    if (nl === -1) {
      for (const rec of sm.feed(raw.slice(start))) records.push(rec);
      break;
    }
    for (const rec of sm.feed(raw.slice(start, nl))) records.push(rec);
    start = nl + 1;
  }
  const trailing = sm.flush();
  if (trailing) records.push(trailing);
  return records;
}

function parseBgzfBlockSize(bytes) {
  if (bytes.length < 18) return 0;
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b || bytes[2] !== 0x08 || !(bytes[3] & 0x04)) return 0;
  const xlen = bytes[10] | (bytes[11] << 8);
  const end = Math.min(bytes.length, 12 + xlen);
  let p = 12;
  while (p + 4 <= end) {
    const si1 = bytes[p];
    const si2 = bytes[p + 1];
    const slen = bytes[p + 2] | (bytes[p + 3] << 8);
    if (si1 === 0x42 && si2 === 0x43 && slen === 2 && p + 6 <= end) {
      const bsize = (bytes[p + 4] | (bytes[p + 5] << 8)) + 1;
      return bsize >= 20 ? bsize : 0;
    }
    p += 4 + slen;
  }
  return 0;
}

async function decompressGzipBlobCollect(blob) {
  const ds = new DecompressionStream('gzip');
  const reader = blob.stream().pipeThrough(ds).getReader();
  const chunks = [];
  let completed = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        completed = true;
        break;
      }
      if (value && value.byteLength) chunks.push(value);
    }
    return chunks;
  } finally {
    if (!completed) {
      await reader.cancel().catch(() => {});
    }
    reader.releaseLock();
  }
}

async function findGzipMemberCandidates(blob) {
  const size = blob.size || 0;
  const candidates = [0];
  const CHUNK_SIZE = 262144;
  for (let offset = 0; offset < size; offset += CHUNK_SIZE) {
    const end = Math.min(size, offset + CHUNK_SIZE + 3);
    const buf = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
    const limit = Math.min(buf.length - 4, CHUNK_SIZE - 1);
    for (let i = 0; i <= limit; i += 1) {
      if (buf[i] === 0x1f && buf[i + 1] === 0x8b && buf[i + 2] === 0x08 && (buf[i + 3] & 0xe0) === 0) {
        const pos = offset + i;
        if (pos >= 18) candidates.push(pos);
      }
    }
  }
  candidates.push(size);
  return candidates;
}

async function openMultiMemberGzipStream(blob) {
  const size = blob.size || 0;
  const candidates = await findGzipMemberCandidates(blob);
  if (candidates.length <= 2) {
    return blob.stream().pipeThrough(new DecompressionStream('gzip'));
  }
  let memberIdx = 0;
  return new ReadableStream({
    async pull(controller) {
      try {
        while (memberIdx < candidates.length - 1) {
          const startPos = candidates[memberIdx];
          let decoded = false;
          let lastError = null;
          for (let endIdx = memberIdx + 1; endIdx < candidates.length; endIdx += 1) {
            const endPos = candidates[endIdx];
            const slice = blob.slice(startPos, endPos);
            const isFinal = endIdx === candidates.length - 1;
            if (isFinal && (endPos - startPos) > 16 * 1024 * 1024) {
              const reader = slice.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
              let completed = false;
              try {
                while (true) {
                  const { value, done } = await reader.read();
                  if (done) {
                    completed = true;
                    break;
                  }
                  if (value && value.byteLength) controller.enqueue(value);
                }
                memberIdx = endIdx;
                decoded = true;
                controller.close();
                return;
              } catch (err) {
                lastError = err;
              } finally {
                if (!completed) await reader.cancel().catch(() => {});
                reader.releaseLock();
              }
              break;
            }
            try {
              const chunks = await decompressGzipBlobCollect(slice);
              memberIdx = endIdx;
              decoded = true;
              if (chunks.length) {
                for (const chunk of chunks) controller.enqueue(chunk);
                return;
              }
              break;
            } catch (err) {
              lastError = err;
            }
          }
          if (!decoded) {
            const rem = new Uint8Array(await blob.slice(startPos, Math.min(size, startPos + 4096)).arrayBuffer());
            if (size - startPos <= 4096 && rem.every((b) => b === 0)) {
              memberIdx = candidates.length - 1;
              break;
            }
            throw lastError || new Error('Failed to decompress multi-member gzip stream.');
          }
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    }
  });
}

// RFC 1952 multi-member gzip & BGZF streaming reader for browsers.
// Chromium's DecompressionStream('gzip') errors after member 1 on Illumina bcl2fastq / pigz / bgzip .fastq.gz files.
export async function openBrowserFastqStream(file, forceGzip = null) {
  const isGz = forceGzip != null ? !!forceGzip : /\.gz$/i.test(baseNameOf(file));
  if (!isGz) return file.stream();
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress gzip FASTQ files. Please use uncompressed .fastq files.');
  }
  const size = file.size || 0;
  if (size < 18) return file.stream().pipeThrough(new DecompressionStream('gzip'));

  const head = new Uint8Array(await file.slice(0, Math.min(size, 64)).arrayBuffer());
  if (head[0] !== 0x1f || head[1] !== 0x8b) {
    return file.stream().pipeThrough(new DecompressionStream('gzip'));
  }

  if (parseBgzfBlockSize(head) > 0) {
    let pos = 0;
    return new ReadableStream({
      async pull(controller) {
        try {
          while (pos < size) {
            const hdr = new Uint8Array(await file.slice(pos, Math.min(size, pos + 64)).arrayBuffer());
            const bsize = parseBgzfBlockSize(hdr);
            if (!bsize || pos + bsize > size) {
              const tailStream = await openMultiMemberGzipStream(file.slice(pos));
              const tailReader = tailStream.getReader();
              let tailDone = false;
              try {
                while (true) {
                  const { value, done } = await tailReader.read();
                  if (done) {
                    tailDone = true;
                    break;
                  }
                  if (value && value.byteLength) controller.enqueue(value);
                }
              } finally {
                if (!tailDone) await tailReader.cancel().catch(() => {});
                tailReader.releaseLock();
              }
              pos = size;
              controller.close();
              return;
            }
            const chunks = await decompressGzipBlobCollect(file.slice(pos, pos + bsize));
            pos += bsize;
            if (chunks.length) {
              for (const chunk of chunks) controller.enqueue(chunk);
              return;
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      }
    });
  }

  return openMultiMemberGzipStream(file);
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
  const warmup = [];
  let offsetResolved = false;

  const processRecord = (rec) => {
    parsed.estimatedRecords += 1;
    if (!rec.valid) {
      parsed.totalRecords += 1;
      parsed.malformedRecords += 1;
      return;
    }
    addReadToParsed(parsed, rec.sequence, rec.quality, settings);
  };

  for await (const rec of iterateFastqRecordsFromChunks(textChunksFromStream(stream))) {
    if (isCancelled && isCancelled()) throw new Error('Analysis was canceled.');
    if (parsed.totalRecords + (offsetResolved ? 0 : warmup.length) >= limit) {
      parsed.readLimitReached = true;
      break;
    }
    if (!offsetResolved) {
      warmup.push(rec);
      if (warmup.length >= 100) {
        parsed.phredOffset = detectPhredOffset(warmup.filter((r) => r.valid).map((r) => r.quality));
        if (parsed.phredOffset === 64) {
          parsed.warnings.push('Detected Phred+64 quality encoding; normalized scores to Phred+33');
        }
        offsetResolved = true;
        for (const item of warmup) processRecord(item);
        warmup.length = 0;
      }
      continue;
    }
    processRecord(rec);
    if (onRecordTick && parsed.totalRecords % 10000 === 0) onRecordTick(parsed.totalRecords);
    if (yieldFn && parsed.totalRecords % 5000 === 0) await yieldFn();
  }

  if (!offsetResolved && warmup.length) {
    parsed.phredOffset = detectPhredOffset(warmup.filter((r) => r.valid).map((r) => r.quality));
    if (parsed.phredOffset === 64) {
      parsed.warnings.push('Detected Phred+64 quality encoding; normalized scores to Phred+33');
    }
    for (const item of warmup) {
      if (parsed.totalRecords >= limit) {
        parsed.readLimitReached = true;
        break;
      }
      processRecord(item);
    }
  }
  return finalizeParsed(parsed);
}

export function parseFastqText(text, settings) {
  const parsed = emptyParsedGroup();
  const limit = normalizeReadLimit(settings.readLimit);
  const records = iterateFastqRecordsSync(text);
  parsed.estimatedRecords = records.length;
  parsed.phredOffset = detectPhredOffset(records.slice(0, 100).filter((r) => r.valid).map((r) => r.quality));
  if (parsed.phredOffset === 64) {
    parsed.warnings.push('Detected Phred+64 quality encoding; normalized scores to Phred+33');
  }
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

// Precomputed Edgar & Flyvbjerg (2015) Bayesian Phred posterior lookup tables (Q 0..45)
const PHRED_LUT_MAX = 45;
const PHRED_LUT_STRIDE = PHRED_LUT_MAX + 1;
const AGREE_Q_LUT = new Uint8Array(PHRED_LUT_STRIDE * PHRED_LUT_STRIDE);
const DISAGREE_Q_LUT = new Uint8Array(PHRED_LUT_STRIDE * PHRED_LUT_STRIDE);

(function initBayesianPhredLuts() {
  for (let q1 = 0; q1 <= PHRED_LUT_MAX; q1 += 1) {
    const p1 = Math.min(0.75, Math.pow(10, -q1 / 10));
    for (let q2 = 0; q2 <= PHRED_LUT_MAX; q2 += 1) {
      const p2 = Math.min(0.75, Math.pow(10, -q2 / 10));
      const idx = q1 * PHRED_LUT_STRIDE + q2;

      const agreeErrNum = (p1 * p2) / 3;
      const agreeDen = (1 - p1) * (1 - p2) + agreeErrNum;
      const pAgreeWrong = agreeDen > 0 ? Math.min(1, Math.max(1e-12, agreeErrNum / agreeDen)) : 1;
      AGREE_Q_LUT[idx] = Math.max(0, Math.min(41, Math.round(-10 * Math.log10(pAgreeWrong))));

      const hi = Math.max(q1, q2);
      const lo = Math.min(q1, q2);
      const pHi = Math.min(0.75, Math.pow(10, -hi / 10));
      const pLo = Math.min(0.75, Math.pow(10, -lo / 10));
      const disErrNum = pHi * (1 - pLo / 3);
      const disDen = (1 - pHi) * pLo + disErrNum;
      const pDisWrong = disDen > 0 ? Math.min(1, Math.max(1e-12, disErrNum / disDen)) : 1;
      DISAGREE_Q_LUT[idx] = Math.max(2, Math.min(41, Math.round(-10 * Math.log10(pDisWrong))));
    }
  }
})();

function consensusBaseCall(b1, q1Raw, b2, q2Raw) {
  const q1 = Math.max(0, Math.min(PHRED_LUT_MAX, q1Raw));
  const q2 = Math.max(0, Math.min(PHRED_LUT_MAX, q2Raw));
  if (b1 === 'N' && b2 === 'N') return { base: 'N', q: Math.min(q1, q2) };
  if (b1 === 'N') return { base: b2, q: q2 };
  if (b2 === 'N') return { base: b1, q: q1 };
  if (b1 === b2) return { base: b1, q: AGREE_Q_LUT[q1 * PHRED_LUT_STRIDE + q2] };
  if (q1 === q2) return { base: 'N', q: 2 };
  if (q1 > q2) return { base: b1, q: DISAGREE_Q_LUT[q1 * PHRED_LUT_STRIDE + q2] };
  return { base: b2, q: DISAGREE_Q_LUT[q2 * PHRED_LUT_STRIDE + q1] };
}

// Paired-end overlap & Bayesian Phred consensus with full dovetail trimming
export function joinPairedReads(r1, r2) {
  const r2Seq = reverseComplement(normalizeSeq(r2.sequence));
  const r2QualRaw = String(r2.quality || '').trim();
  const r1Seq = normalizeSeq(r1.sequence);
  const r1Qual = String(r1.quality || '').trim();
  if (!r1Seq || !r2Seq || r1Qual.length !== r1Seq.length || r2QualRaw.length !== r2Seq.length) return null;
  const r2Qual = r2QualRaw.split('').reverse().join('');
  return mergeOverlappingReads(r1Seq, r1Qual, r2Seq, r2Qual);
}

function mergeOverlappingWithIndelFallback(seq1, qual1, seq2, qual2) {
  const L1 = seq1.length;
  const L2 = seq2.length;
  if (L1 < 24 || L2 < 24) return null;

  const k = 8;
  const index = new Map();
  for (let i = 0; i <= L1 - k; i += 1) {
    const kmer = seq1.slice(i, i + k);
    if (kmer.includes('N')) continue;
    const list = index.get(kmer);
    if (!list) index.set(kmer, [i]);
    else if (list.length < 4) list.push(i);
  }
  if (!index.size) return null;

  const bucketVotes = new Map();
  const exactOffsets = [];
  for (let j = 0; j <= L2 - k; j += 2) {
    const kmer = seq2.slice(j, j + k);
    const hits = index.get(kmer);
    if (!hits) continue;
    for (const i of hits) {
      const d = i - j;
      const bucket = Math.round(d / 4) * 4;
      bucketVotes.set(bucket, (bucketVotes.get(bucket) || 0) + 1);
      exactOffsets.push(d);
    }
  }
  let bestBucket = null;
  let bestVotes = 0;
  for (const [bucket, votes] of bucketVotes.entries()) {
    if (votes > bestVotes) {
      bestVotes = votes;
      bestBucket = bucket;
    }
  }
  if (bestBucket === null || bestVotes < 3) return null;

  const nearOffsets = exactOffsets.filter((d) => Math.abs(d - bestBucket) <= 4).sort((a, b) => a - b);
  if (nearOffsets.length < 3) return null;
  const d0 = nearOffsets[Math.floor(nearOffsets.length / 2)];

  const ovStart1 = Math.max(0, d0);
  const ovStart2 = Math.max(0, -d0);
  const ovEnd1 = Math.min(L1, d0 + L2);
  const ovEnd2 = Math.min(L2, L1 - d0);
  if (Math.min(ovEnd1 - ovStart1, ovEnd2 - ovStart2) < 20) return null;

  const B = 3;
  const winStart1 = Math.max(0, ovStart1 - (ovStart1 > 0 ? B : 0));
  const winEnd1 = Math.min(L1, ovEnd1 + B);
  const winStart2 = Math.max(0, ovStart2 - (ovStart2 > 0 ? B : 0));
  const winEnd2 = Math.min(L2, ovEnd2 + B);
  const s1 = seq1.slice(winStart1, winEnd1);
  const s2 = seq2.slice(winStart2, winEnd2);
  const n = s1.length;
  const m = s2.length;
  if (n < 20 || m < 20) return null;

  const bandShift = (ovStart2 - winStart2) - (ovStart1 - winStart1);
  const bandWidth = 2 * B + 1;
  const NEG = -1e9;
  const dp = new Int32Array((n + 1) * bandWidth).fill(NEG);
  const bt = new Uint8Array((n + 1) * bandWidth);

  const cellIdx = (i, j) => {
    const kCol = j - (i + bandShift) + B;
    return kCol >= 0 && kCol < bandWidth ? i * bandWidth + kCol : -1;
  };

  if (ovStart1 > 0) {
    for (let i = 0; i <= Math.min(n, 2 * B); i += 1) {
      const idx = cellIdx(i, 0);
      if (idx !== -1) dp[idx] = 0;
    }
  } else {
    for (let j = 0; j <= Math.min(m, 2 * B); j += 1) {
      const idx = cellIdx(0, j);
      if (idx !== -1) dp[idx] = 0;
    }
  }

  for (let i = 0; i <= n; i += 1) {
    const jMin = Math.max(0, i + bandShift - B);
    const jMax = Math.min(m, i + bandShift + B);
    for (let j = jMin; j <= jMax; j += 1) {
      const idx = cellIdx(i, j);
      if (idx === -1) continue;
      let bestVal = dp[idx];
      let bestDir = 0;

      if (i > 0 && j > 0) {
        const prev = cellIdx(i - 1, j - 1);
        if (prev !== -1 && dp[prev] > NEG / 2) {
          const a = s1[i - 1];
          const b = s2[j - 1];
          const sub = (a === 'N' || b === 'N') ? 0 : (a === b ? 2 : -4);
          const v = dp[prev] + sub;
          if (v > bestVal) {
            bestVal = v;
            bestDir = 1;
          }
        }
      }
      if (i > 0) {
        const up = cellIdx(i - 1, j);
        if (up !== -1 && dp[up] > NEG / 2) {
          const v = dp[up] - 6;
          if (v > bestVal) {
            bestVal = v;
            bestDir = 2;
          }
        }
      }
      if (j > 0) {
        const left = cellIdx(i, j - 1);
        if (left !== -1 && dp[left] > NEG / 2) {
          const v = dp[left] - 6;
          if (v > bestVal) {
            bestVal = v;
            bestDir = 3;
          }
        }
      }
      dp[idx] = bestVal;
      bt[idx] = bestDir;
    }
  }

  let bestEndScore = NEG;
  let endI = -1;
  let endJ = -1;
  if (winEnd1 === L1) {
    for (let j = Math.max(0, n + bandShift - B); j <= Math.min(m, n + bandShift + B); j += 1) {
      const idx = cellIdx(n, j);
      if (idx !== -1 && dp[idx] > bestEndScore) {
        bestEndScore = dp[idx];
        endI = n;
        endJ = j;
      }
    }
  }
  if (winEnd2 === L2) {
    for (let i = Math.max(0, m - bandShift - B); i <= Math.min(n, m - bandShift + B); i += 1) {
      const idx = cellIdx(i, m);
      if (idx !== -1 && dp[idx] > bestEndScore) {
        bestEndScore = dp[idx];
        endI = i;
        endJ = m;
      }
    }
  }
  if (endI < 0 || bestEndScore <= 0) return null;

  const ops = [];
  let ci = endI;
  let cj = endJ;
  while (ci > 0 || cj > 0) {
    const idx = cellIdx(ci, cj);
    if (idx === -1) break;
    const dir = bt[idx];
    if (dir === 0) break;
    ops.push({ dir, i: ci - 1, j: cj - 1 });
    if (dir === 1) { ci -= 1; cj -= 1; }
    else if (dir === 2) { ci -= 1; }
    else { cj -= 1; }
  }
  ops.reverse();

  let matches = 0;
  let mismatches = 0;
  let gapCols = 0;
  let firstGapIdx = -1;
  let lastGapIdx = -1;
  for (let kOp = 0; kOp < ops.length; kOp += 1) {
    const op = ops[kOp];
    if (op.dir === 1) {
      const a = s1[op.i];
      const b = s2[op.j];
      if (a !== 'N' && b !== 'N') {
        if (a === b) matches += 1;
        else mismatches += 1;
      }
    } else {
      gapCols += 1;
      if (firstGapIdx === -1) firstGapIdx = kOp;
      lastGapIdx = kOp;
    }
  }
  const denom = matches + mismatches + gapCols;
  if (gapCols < 1 || gapCols > 4 || denom < 20 || matches / denom < 0.88) return null;
  if (firstGapIdx < 6 || (ops.length - 1 - lastGapIdx) < 6) return null;

  const absStart1 = winStart1 + ci;
  const absEnd2 = winStart2 + endJ;
  let sequence = absStart1 > 0 ? seq1.slice(0, absStart1) : '';
  let quality = absStart1 > 0 ? qual1.slice(0, absStart1) : '';

  for (const op of ops) {
    const g1 = winStart1 + op.i;
    const g2 = winStart2 + op.j;
    if (op.dir === 1) {
      const call = consensusBaseCall(seq1[g1], qScore(qual1[g1]), seq2[g2], qScore(qual2[g2]));
      sequence += call.base;
      quality += qChar(call.q);
    } else if (op.dir === 2) {
      const q1 = qScore(qual1[g1]);
      const q2Flank = Math.min(
        g2 >= 0 && g2 < L2 ? qScore(qual2[g2]) : 20,
        g2 + 1 < L2 ? qScore(qual2[g2 + 1]) : 20
      );
      if (q1 > q2Flank + 5) {
        sequence += seq1[g1];
        quality += qChar(Math.max(2, q1 - q2Flank));
      }
    } else {
      const q2 = qScore(qual2[g2]);
      const q1Flank = Math.min(
        g1 >= 0 && g1 < L1 ? qScore(qual1[g1]) : 20,
        g1 + 1 < L1 ? qScore(qual1[g1 + 1]) : 20
      );
      if (q2 > q1Flank + 5) {
        sequence += seq2[g2];
        quality += qChar(Math.max(2, q2 - q1Flank));
      }
    }
  }

  if (absEnd2 < L2) {
    sequence += seq2.slice(absEnd2);
    quality += qual2.slice(absEnd2);
  }
  return sequence ? { sequence, quality } : null;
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
    const minReqIdentity = compared >= 40 ? 0.84 : (compared >= 20 ? 0.87 : 0.90);
    if (identity < minReqIdentity) continue;
    const score = matches * 2 - mismatches * 6 + compared * 0.05;
    if (!best || score > best.score) best = { offset, score, identity, overlap, mismatches };
  }
  if (!best) {
    return mergeOverlappingWithIndelFallback(seq1, qual1, seq2, qual2);
  }
  return buildConsensus(seq1, qual1, seq2, qual2, best.offset);
}

export function buildConsensus(seq1, qual1, seq2, qual2, offset) {
  // Trim 5' R2 overhang (start = 0) and 3' R1 read-through past R2 5' primer boundary
  const start = 0;
  const end = (offset < 0 || offset + seq2.length < seq1.length)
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
      const call = consensusBaseCall(seq1[i1], qScore(qual1[i1]), seq2[i2], qScore(qual2[i2]));
      sequence += call.base;
      quality += qChar(call.q);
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
  return !!seq && seq.length === rawLen && qualLen === seq.length;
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

function shouldStripBarePairSuffix(r1Samples, r2Samples) {
  if (!r1Samples.length || !r2Samples.length) return false;
  const std1 = new Set(r1Samples.map((r) => normalizeReadId(r.header, false)));
  let stdOverlap = 0;
  for (const r of r2Samples) {
    if (std1.has(normalizeReadId(r.header, false))) stdOverlap += 1;
  }
  if (stdOverlap > 0) return false;
  const bare1 = new Map();
  for (const r of r1Samples) {
    const std = normalizeReadId(r.header, false);
    const bare = normalizeReadId(r.header, true);
    if (bare !== std) bare1.set(bare, std);
  }
  if (!bare1.size) return false;
  let bareOverlap = 0;
  for (const r of r2Samples) {
    const std = normalizeReadId(r.header, false);
    const bare = normalizeReadId(r.header, true);
    if (bare !== std && bare1.has(bare) && bare1.get(bare) !== std) {
      bareOverlap += 1;
    }
  }
  return bareOverlap > 0;
}

function createPairAssembler(parsed, settings) {
  const limit = normalizeReadLimit(settings.readLimit);
  const r1Buffer = createMateBuffer();
  const r2Buffer = createMateBuffer();
  const warnedRef = { overflowed: false };
  const warmupR1 = [];
  const warmupR2 = [];
  let warmupResolved = false;
  let stripBareSuffix = false;
  let r1PhredOffset = 33;
  let r2PhredOffset = 33;
  let r1Seen = 0;
  let r2Seen = 0;
  let pairAttempts = 0;

  const normalizeRecordForPairing = (rec, offset) => ({
    ...rec,
    id: normalizeReadId(rec.header, stripBareSuffix),
    quality: normalizeQualToPhred33(rec.quality, offset)
  });

  const tryJoinPair = (r1, r2) => {
    pairAttempts += 1;
    if (settings.dropN && (normalizeSeq(r1.sequence).includes('N') || normalizeSeq(r2.sequence).includes('N'))) {
      parsed.droppedN += 1;
      return;
    }
    const joined = joinPairedReads(r1, r2);
    if (!joined) {
      parsed.pairStats.unjoinedPairs += 1;
      return;
    }
    parsed.pairStats.joinedPairs += 1;
    addReadToParsed(parsed, joined.sequence, joined.quality, settings, { phredOffset: 33, skipRawDropN: true });
  };

  const dispatchStep = (raw1, raw2) => {
    const r1 = raw1 ? normalizeRecordForPairing(raw1, r1PhredOffset) : null;
    const r2 = raw2 ? normalizeRecordForPairing(raw2, r2PhredOffset) : null;

    if (r1 && r2 && r1.id === r2.id && !r1Buffer.count && !r2Buffer.count) {
      tryJoinPair(r1, r2);
      return;
    }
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
        return;
      }
      const mate1 = shiftMateBuffer(r1Buffer, r2.id);
      if (mate1) {
        tryJoinPair(mate1, r2);
      } else {
        pushMateBuffer(r2Buffer, r2.id, r2, parsed, warnedRef);
      }
    }
  };

  const flushWarmup = () => {
    if (warmupResolved) return;
    warmupResolved = true;
    const valid1 = warmupR1.filter(Boolean);
    const valid2 = warmupR2.filter(Boolean);
    r1PhredOffset = detectPhredOffset(valid1.map((r) => r.quality));
    r2PhredOffset = detectPhredOffset(valid2.map((r) => r.quality));
    if (r1PhredOffset === 64 || r2PhredOffset === 64) {
      parsed.phredOffset = 64;
      parsed.warnings.push('Detected Phred+64 quality encoding in paired FASTQ; normalized scores to Phred+33');
    }
    stripBareSuffix = shouldStripBarePairSuffix(valid1.slice(0, 20), valid2.slice(0, 20));
    const nSteps = Math.max(warmupR1.length, warmupR2.length);
    for (let i = 0; i < nSteps; i += 1) {
      if (hasFiniteReadLimit(limit) && pairAttempts >= limit) {
        parsed.readLimitReached = true;
        break;
      }
      dispatchStep(i < warmupR1.length ? warmupR1[i] : null, i < warmupR2.length ? warmupR2[i] : null);
    }
    warmupR1.length = 0;
    warmupR2.length = 0;
  };

  return {
    limitReached() {
      return hasFiniteReadLimit(limit) && pairAttempts >= limit;
    },
    pairAttempts() {
      return pairAttempts;
    },
    step(raw1, raw2) {
      let v1 = null;
      let v2 = null;
      if (raw1) {
        r1Seen += 1;
        if (isValidFastqPairMember(raw1)) v1 = raw1;
        else parsed.malformedRecords += 1;
      }
      if (raw2) {
        r2Seen += 1;
        if (isValidFastqPairMember(raw2)) v2 = raw2;
        else parsed.malformedRecords += 1;
      }
      if (!warmupResolved) {
        warmupR1.push(v1);
        warmupR2.push(v2);
        if (warmupR1.length >= 25 || warmupR2.length >= 25) {
          flushWarmup();
        }
        return;
      }
      dispatchStep(v1, v2);
    },
    finish() {
      flushWarmup();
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
        const pct = pairAttempts ? (parsed.pairStats.unjoinedPairs / pairAttempts) * 100 : 0;
        parsed.warnings.push(`${parsed.pairStats.unjoinedPairs} paired-end read(s) (${pct.toFixed(1)}%) did not meet overlap criteria`);
        if (pairAttempts >= 20 && pct > 5) {
          parsed.warnings.push(`High unjoined read-pair rate (${pct.toFixed(1)}% > 5%): check amplicon length vs read length or R1/R2 orientation`);
        }
      }
      if (parsed.pairStats.unpairedReads) {
        parsed.warnings.push(`${parsed.pairStats.unpairedReads} read(s) had no mate`);
      }
      return finalizeParsed(parsed);
    }
  };
}

export async function parsePairedFastqIterables(r1Iterators, r2Iterators, settings, onRecordTick, options = {}) {
  const yieldFn = options.yieldFn || null;
  const isCancelled = options.isCancelled || null;
  const parsed = emptyParsedGroup();
  const assembler = createPairAssembler(parsed, settings);
  const r1Stream = chainedRecordIterator(r1Iterators)[Symbol.asyncIterator]();
  const r2Stream = chainedRecordIterator(r2Iterators)[Symbol.asyncIterator]();

  let stepCount = 0;
  let r1Done = false;
  let r2Done = false;

  try {
    while (!(r1Done && r2Done)) {
      if (isCancelled && isCancelled()) throw new Error('Analysis was canceled.');
      if (assembler.limitReached()) {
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

      assembler.step(step1.done ? null : step1.value, step2.done ? null : step2.value);

      stepCount += 1;
      const attempts = assembler.pairAttempts();
      if (onRecordTick && attempts && attempts % 10000 === 0) onRecordTick(attempts);
      if (yieldFn && stepCount % 5000 === 0) await yieldFn();
    }
  } finally {
    await r1Stream.return?.().catch(() => {});
    await r2Stream.return?.().catch(() => {});
  }

  return assembler.finish();
}

export function parsePairedFastqTexts(r1Texts, r2Texts, settings) {
  const parsed = emptyParsedGroup();
  const assembler = createPairAssembler(parsed, settings);
  const r1All = [];
  const r2All = [];
  for (const text of r1Texts) {
    for (const rec of iterateFastqRecordsSync(text)) r1All.push(rec);
  }
  for (const text of r2Texts) {
    for (const rec of iterateFastqRecordsSync(text)) r2All.push(rec);
  }
  const maxLen = Math.max(r1All.length, r2All.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (assembler.limitReached()) {
      parsed.readLimitReached = true;
      break;
    }
    assembler.step(i < r1All.length ? r1All[i] : null, i < r2All.length ? r2All[i] : null);
  }
  return assembler.finish();
}

export async function parsePairedFastqStreams(r1Streams, r2Streams, settings, onRecordTick, options = {}) {
  const r1Iterators = r1Streams.map((stream) => iterateFastqRecordsFromChunks(textChunksFromStream(stream)));
  const r2Iterators = r2Streams.map((stream) => iterateFastqRecordsFromChunks(textChunksFromStream(stream)));
  return parsePairedFastqIterables(r1Iterators, r2Iterators, settings, onRecordTick, options);
}

function numericBaseSort(a, b) {
  return baseNameOf(a).localeCompare(baseNameOf(b), undefined, { numeric: true, sensitivity: 'base' });
}

export async function parseFileGroupWithStreamOpener(group, allFileNames, settings, openStream, onRecordTick, options = {}) {
  const parsedGroup = emptyParsedGroup();
  const limit = normalizeReadLimit(settings.readLimit);
  const nextSettings = (capOverride = null) => {
    if (!hasFiniteReadLimit(limit)) return settings;
    const remaining = limit - parsedGroup.totalRecords;
    if (remaining <= 0) return null;
    const cap = capOverride && capOverride > 0 ? Math.min(remaining, capOverride) : remaining;
    return { ...settings, readLimit: cap };
  };
  const joinedFiles = group.files.filter((file) => inputKind(baseNameOf(file)) === 'joined').sort(numericBaseSort);
  const rawFiles = group.files.filter((file) => inputKind(baseNameOf(file)) === 'raw').sort(numericBaseSort);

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
  const r1Files = rawFiles.filter((file) => inferReadRole(baseNameOf(file), allFileNames, pairOpt) === 'R1').sort(numericBaseSort);
  const r2Files = rawFiles.filter((file) => inferReadRole(baseNameOf(file), allFileNames, pairOpt) === 'R2').sort(numericBaseSort);
  const singleFiles = rawFiles.filter((file) => inferReadRole(baseNameOf(file), allFileNames, pairOpt) === 'single').sort(numericBaseSort);

  if (r1Files.length && r2Files.length) {
    const r2ByKey = new Map();
    for (const file of r2Files) {
      const key = pairMateKey(baseNameOf(file), allFileNames, pairOpt);
      const bucket = r2ByKey.get(key) || [];
      bucket.push(file);
      r2ByKey.set(key, bucket);
    }

    const matchedPairs = [];
    const orphanMates = [];
    for (const r1File of r1Files) {
      const key = pairMateKey(baseNameOf(r1File), allFileNames, pairOpt);
      const bucket = r2ByKey.get(key);
      if (bucket && bucket.length) {
        matchedPairs.push([r1File, bucket.shift()]);
      } else {
        orphanMates.push(r1File);
      }
    }
    for (const bucket of r2ByKey.values()) {
      for (const rem of bucket) orphanMates.push(rem);
    }

    if (!matchedPairs.length && r1Files.length && r2Files.length) {
      const shared = Math.min(r1Files.length, r2Files.length);
      orphanMates.length = 0;
      for (let i = 0; i < shared; i += 1) matchedPairs.push([r1Files[i], r2Files[i]]);
      for (let i = shared; i < r1Files.length; i += 1) orphanMates.push(r1Files[i]);
      for (let i = shared; i < r2Files.length; i += 1) orphanMates.push(r2Files[i]);
    }

    if (orphanMates.length) {
      parsedGroup.warnings.push(`${orphanMates.length} unmatched R1/R2 lane file(s) analyzed independently (${orphanMates.map((f) => baseNameOf(f)).join(', ')})`);
    }

    for (const [r1File, r2File] of matchedPairs) {
      const subSettings = nextSettings();
      if (!subSettings) {
        parsedGroup.readLimitReached = true;
        break;
      }
      const [s1, s2] = await Promise.all([openStream(r1File), openStream(r2File)]);
      const paired = await parsePairedFastqStreams([s1], [s2], subSettings, onRecordTick, options);

      const noOverlapFallback = !paired.pairStats.joinedPairs && paired.pairStats.pairedReads > 0;
      const idMismatchFallback = !paired.pairStats.joinedPairs && !paired.pairStats.pairedReads && paired.pairStats.unpairedReads > 0;

      if (noOverlapFallback || idMismatchFallback) {
        parsedGroup.warnings.push(
          idMismatchFallback
            ? `R1 and R2 read IDs did not match (${baseNameOf(r1File)} / ${baseNameOf(r2File)}); analyzed R1/R2 independently`
            : `no paired-end overlaps found (${baseNameOf(r1File)} / ${baseNameOf(r2File)}); analyzed R1/R2 independently`
        );
        const fallbackFiles = [r1File, r2File];
        const totalRemaining = hasFiniteReadLimit(limit) ? Math.max(0, limit - parsedGroup.totalRecords) : null;
        const perFileCap = totalRemaining ? Math.max(1, Math.ceil(totalRemaining / fallbackFiles.length)) : null;
        for (const file of fallbackFiles) {
          const fbSettings = nextSettings(perFileCap);
          if (!fbSettings) {
            parsedGroup.readLimitReached = true;
            break;
          }
          mergeParsed(parsedGroup, await parseFastqStream(await openStream(file), fbSettings, onRecordTick, options));
        }
      } else {
        mergeParsed(parsedGroup, paired);
      }
    }

    for (const file of [...orphanMates, ...singleFiles]) {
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

const MAX_DP_CELLS = 128000000;

function ensureDpBuffers(n, m) {
  const rowWidth = m + 1;
  const totalCells = (n + 1) * rowWidth;
  if (totalCells > MAX_DP_CELLS) {
    throw new Error(`Alignment DP matrix (${n} x ${m} = ${totalCells} cells) exceeds safety limit (${MAX_DP_CELLS}).`);
  }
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

function countKmerHits(seq, refIndex, stepOverride = null) {
  if (!refIndex || seq.length < refIndex.k) return 0;
  let hits = 0;
  const step = stepOverride || (seq.length > 200 ? 2 : 1);
  for (let i = 0; i <= seq.length - refIndex.k; i += step) {
    const mer = seq.slice(i, i + refIndex.k);
    if (refIndex.kmers.has(mer)) hits += 1;
  }
  return hits;
}

const _DIAG_TABLE_SIZE = 2048;
const _DIAG_OFFSET = 1024;
const _diagStamps = new Int32Array(_DIAG_TABLE_SIZE);
const _diagCounts = new Uint16Array(_DIAG_TABLE_SIZE);
let _diagStamp = 1;

function baseCodeTo2Bit(c) {
  if (c === 65) return 0; // A
  if (c === 67) return 1; // C
  if (c === 71) return 2; // G
  if (c === 84) return 3; // T
  return -1;
}

function buildFastPrefilter(ref) {
  if (!ref || ref.length < 100 || ref.length > 4000) return null;
  const k9Set = new Uint8Array(262144); // 4^9 = 262,144 bytes (256 KB)
  const k7Pos = new Int16Array(16384);  // 4^7 = 16,384 slots (32 KB, L1-friendly)
  k7Pos.fill(-1);
  let code7 = 0;
  let code9 = 0;
  let validRun = 0;
  let uniqueK7 = 0;
  for (let i = 0; i < ref.length; i += 1) {
    const b = baseCodeTo2Bit(ref.charCodeAt(i));
    if (b < 0) {
      validRun = 0;
      code7 = 0;
      code9 = 0;
      continue;
    }
    validRun += 1;
    code7 = ((code7 << 2) | b) & 16383;
    code9 = ((code9 << 2) | b) & 262143;
    if (validRun >= 7) {
      const start7 = i - 6;
      const prev = k7Pos[code7];
      if (prev === -1) {
        k7Pos[code7] = start7;
        uniqueK7 += 1;
      } else if (prev >= 0) {
        k7Pos[code7] = -2; // mark repeated 7-mer (e.g. homopolymer) so it never causes random diag false positives
        uniqueK7 -= 1;
      }
    }
    if (validRun >= 9) k9Set[code9] = 1;
  }
  if (uniqueK7 < Math.floor((ref.length - 6) * 0.5)) return null;
  return { refLen: ref.length, k9Set, k7Pos };
}

function passesFastPrefilterStrand(seq, pre, reverse, k9Min, diagMin) {
  const n = seq.length;
  const k9Set = pre.k9Set;
  const k7Pos = pre.k7Pos;
  _diagStamp += 1;
  if (_diagStamp > 1000000000) {
    _diagStamps.fill(0);
    _diagStamp = 1;
  }
  const stamp = _diagStamp;
  let code7 = 0;
  let code9 = 0;
  let validRun = 0;
  let valid7Windows = 0;
  let k9Hits = 0;
  for (let q = 0; q < n; q += 1) {
    const raw = baseCodeTo2Bit(seq.charCodeAt(reverse ? n - 1 - q : q));
    if (raw < 0) {
      validRun = 0;
      code7 = 0;
      code9 = 0;
      continue;
    }
    const b = reverse ? (3 - raw) : raw;
    validRun += 1;
    code7 = ((code7 << 2) | b) & 16383;
    code9 = ((code9 << 2) | b) & 262143;
    if (validRun >= 9 && k9Set[code9]) {
      k9Hits += 1;
      if (k9Hits >= k9Min) return true;
    }
    if (validRun >= 7) {
      valid7Windows += 1;
      const refPos = k7Pos[code7];
      if (refPos >= 0) {
        const bin = (((q - 6) - refPos) >> 3) + _DIAG_OFFSET;
        if (bin >= 0 && bin < _DIAG_TABLE_SIZE) {
          if (_diagStamps[bin] !== stamp) {
            _diagStamps[bin] = stamp;
            _diagCounts[bin] = 1;
          } else {
            const next = _diagCounts[bin] + 1;
            _diagCounts[bin] = next;
            if (next >= diagMin) return true;
          }
        }
      }
    }
  }
  // If dense scattered N-masking broke almost all contiguous 7-mer windows, bypass prefilter safely
  if (valid7Windows < diagMin * 4) return true;
  return false;
}

function passesFastPrefilter(seq, pre) {
  if (!pre || !seq || seq.length < 60 || seq.length > 4000) return true;
  const span = Math.min(pre.refLen, seq.length);
  const k9Min = pre.refLen >= 120 && seq.length >= 80 ? 4 : 1;
  const diagMin = Math.max(4, Math.min(7, Math.floor(span / 20)));
  return passesFastPrefilterStrand(seq, pre, false, k9Min, diagMin) ||
    passesFastPrefilterStrand(seq, pre, true, k9Min, diagMin);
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
      if (spanEnd - spanStart <= reference.length + 1200 && spanEnd > spanStart) {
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
    return {
      matches: 0,
      mismatches: 0,
      indelCols: 0,
      indelEvents: 0,
      deletedRefBases: 0,
      nonNCoveredBases: 0,
      alignedLength: 0,
      rawAlignedLength: 0,
      identity: 0,
      rawIdentity: 0,
      coveredCols: 0
    };
  }
  let matches = 0;
  let mismatches = 0;
  let indelCols = 0;
  let indelEvents = 0;
  let deletedRefBases = 0;
  let prevGapMode = 0; // 0: none, 1: deletion, 2: insertion
  for (let k = coveredStartCol; k <= coveredEndCol; k += 1) {
    const rb = alignedRef[k];
    const qb = alignedRead[k];
    if (rb === '-' || qb === '-') {
      indelCols += 1;
      const mode = qb === '-' ? 1 : 2;
      if (mode === 1) deletedRefBases += 1;
      if (mode !== prevGapMode) indelEvents += 1;
      prevGapMode = mode;
    } else {
      prevGapMode = 0;
      if (rb === 'N' || qb === 'N') {
        // Neutral ambiguous base: excluded from mismatches and identity denominator
      } else if (rb === qb) {
        matches += 1;
      } else {
        mismatches += 1;
      }
    }
  }
  const gapCompressedLength = matches + mismatches + indelEvents;
  const rawAlignedLength = matches + mismatches + indelCols;
  return {
    matches,
    mismatches,
    indelCols,
    indelEvents,
    deletedRefBases,
    nonNCoveredBases: matches + mismatches,
    alignedLength: gapCompressedLength,
    rawAlignedLength,
    identity: gapCompressedLength ? matches / gapCompressedLength : 0,
    rawIdentity: rawAlignedLength ? matches / rawAlignedLength : 0,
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
    rawIdentity: identity,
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
    return { alignedRef: alignedRef.join(''), alignedRead: alignedRead.join('') };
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
        // Simplify adjacent D+I edge matches into direct aligned bases
        if (end + 1 < coveredEndCol && alignedRef[end + 1] === '-' && alignedRead[end + 1] !== '-') {
          const iStart = end + 1;
          let iEnd = iStart;
          while (iEnd + 1 < coveredEndCol && alignedRef[iEnd + 1] === '-' && alignedRead[iEnd + 1] !== '-') {
            iEnd += 1;
          }
          if (alignedRef[end] !== 'N' && alignedRef[end] === alignedRead[iStart]) {
            alignedRead[end] = alignedRead[iStart];
            alignedRef.splice(iStart, 1);
            alignedRead.splice(iStart, 1);
            coveredEndCol -= 1;
            changed = true;
            continue;
          }
          if (alignedRef[start] !== 'N' && alignedRef[start] === alignedRead[iStart]) {
            alignedRead[start] = alignedRead[iStart];
            alignedRef.splice(iStart, 1);
            alignedRead.splice(iStart, 1);
            coveredEndCol -= 1;
            changed = true;
            continue;
          }
          if (alignedRef[end] !== 'N' && alignedRef[end] === alignedRead[iEnd]) {
            alignedRef[iEnd] = alignedRef[end];
            alignedRef.splice(end, 1);
            alignedRead.splice(end, 1);
            coveredEndCol -= 1;
            changed = true;
            continue;
          }
        }
        while (start - 1 > coveredStartCol) {
          if (alignedRead[start - 1] === '-') {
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
        // Simplify adjacent I+D edge matches into direct aligned bases
        if (end + 1 < coveredEndCol && alignedRead[end + 1] === '-' && alignedRef[end + 1] !== '-') {
          const dStart = end + 1;
          let dEnd = dStart;
          while (dEnd + 1 < coveredEndCol && alignedRead[dEnd + 1] === '-' && alignedRef[dEnd + 1] !== '-') {
            dEnd += 1;
          }
          if (alignedRead[end] !== 'N' && alignedRead[end] === alignedRef[dStart]) {
            alignedRead[dStart] = alignedRead[end];
            alignedRef.splice(end, 1);
            alignedRead.splice(end, 1);
            coveredEndCol -= 1;
            changed = true;
            continue;
          }
          if (alignedRead[start] !== 'N' && alignedRead[start] === alignedRef[dStart]) {
            alignedRef[start] = alignedRef[dStart];
            alignedRef.splice(dStart, 1);
            alignedRead.splice(dStart, 1);
            coveredEndCol -= 1;
            changed = true;
            continue;
          }
          if (alignedRead[end] !== 'N' && alignedRead[end] === alignedRef[dEnd]) {
            alignedRead[dEnd] = alignedRead[end];
            alignedRef.splice(end, 1);
            alignedRead.splice(end, 1);
            coveredEndCol -= 1;
            changed = true;
            continue;
          }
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

  if (useBand) {
    let hasDenseCluster = false;
    const alen = normalized.alignedRef.length;
    if (alen >= 30) {
      const winErr = new Uint8Array(alen);
      let curSum = 0;
      for (let k = 0; k < alen; k += 1) {
        const rb = normalized.alignedRef[k];
        const qb = normalized.alignedRead[k];
        const isErr = (rb === '-' || qb === '-' || (rb !== 'N' && qb !== 'N' && rb !== qb)) ? 1 : 0;
        winErr[k] = isErr;
        curSum += isErr;
        if (k >= 30) curSum -= winErr[k - 30];
        if (k >= 29 && curSum >= 10) {
          hasDenseCluster = true;
          break;
        }
      }
    }
    if (hasDenseCluster) {
      return gotohSemiGlobal(reference, sequence, orientation, true);
    }
  }

  // Compute exact refCoverage from covered span capped by non-N ref base coverage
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
  const refSpan = firstRef !== -1 ? (lastRef - firstRef + 1) : 0;
  const spanCoverage = n ? refSpan / n : 0;
  const nonNCoverage = n ? (metrics.matches + metrics.mismatches + metrics.deletedRefBases) / n : 0;
  const refCoverage = Math.min(spanCoverage, nonNCoverage);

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
    rawIdentity: metrics.rawIdentity,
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
    sequence.length <= reference.length + 1200 &&
    (result.identity < 0.85 || (result.refCoverage ?? 0) < 0.90)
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

export function expectedEditPairs(expectedEdit) {
  if (!expectedEdit) return [];
  if (Array.isArray(expectedEdit.pairs) && expectedEdit.pairs.length) return expectedEdit.pairs;
  if (expectedEdit.from && expectedEdit.to) return [{ from: expectedEdit.from, to: expectedEdit.to }];
  return [];
}

export function getSignalReads(stat, mode, expectedEdit = null) {
  if (mode === 'substitution') return stat.substitutionReads;
  if (mode === 'expected') return expectedEdit ? getExpectedEditReads(stat, expectedEdit) : stat.substitutionReads;
  if (mode === 'indel') return stat.indelReads != null ? stat.indelReads : (stat.deletionReads + stat.insertionReads);
  if (mode === 'deletion') return stat.deletionReads || 0;
  if (mode === 'insertion') return stat.insertionReads || 0;
  if (mode === 'intended') return stat.intendedEditReads || 0;
  if (mode === 'unwanted') return stat.unwantedEditReads || 0;
  return stat.editedReads;
}

export function wilsonCI95(k, n) {
  const total = Number(n) || 0;
  if (total <= 0) return { low: 0, high: 0, pctLow: 0, pctHigh: 0 };
  const hits = Math.max(0, Math.min(total, Number(k) || 0));
  const z = 1.959963984540054;
  const z2 = z * z;
  const p = hits / total;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const radius = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  let low = hits <= 0 ? 0 : Math.max(0, center - radius);
  let high = hits >= total ? 1 : Math.min(1, center + radius);
  if (low < 1e-12) low = 0;
  if (high > 1 - 1e-12 && hits >= total) high = 1;
  return { low, high, pctLow: low * 100, pctHigh: high * 100 };
}

export function getExpectedEditReads(stat, expectedEdit) {
  const pairs = expectedEditPairs(expectedEdit);
  if (!pairs.length) return 0;
  let sum = 0;
  for (const p of pairs) {
    if (stat.refBase === p.from) sum += Number(stat[p.to]) || 0;
  }
  return sum;
}

function isIntendedEditObservable(ie, coveredStart, coveredEnd, nSet, refLength) {
  if (!coveredStart || !coveredEnd) return false;
  if (ie.type === 'insertion') {
    const p1 = ie.position;
    const p2 = refLength ? Math.min(refLength, ie.position + 1) : (ie.position + 1);
    return coveredStart <= p1 && coveredEnd >= p2 && !nSet.has(p1) && !nSet.has(p2);
  }
  const startP = ie.position;
  const endP = ie.endPosition || ie.position;
  if (ie.type === 'deletion') {
    const leftFlank = Math.max(1, startP - 1);
    const rightFlank = refLength ? Math.min(refLength, endP + 1) : (endP + 1);
    if (coveredStart > leftFlank || coveredEnd < rightFlank) return false;
  } else if (coveredStart > startP || coveredEnd < endP) {
    return false;
  }
  for (let p = startP; p <= endP; p += 1) {
    if (nSet.has(p)) return false;
  }
  return true;
}

function hammingAtMost(a, b, maxDiff) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      diff += 1;
      if (diff > maxDiff) return false;
    }
  }
  return true;
}

function buildScaffoldMatcher(scafSeq, intendedEdits) {
  if (!scafSeq || scafSeq.length < 6) return null;
  // M-MLV RT polymerizes 3'->5' along the pegRNA, so readthrough past the RTT copies the 3' tail of the scaffold.
  const tailLen = Math.min(16, scafSeq.length);
  const tail = scafSeq.slice(-tailLen);
  const rcTail = reverseComplement(tail);
  const sixMers = new Set();
  for (let i = 0; i <= tail.length - 6; i += 1) {
    sixMers.add(tail.slice(i, i + 6));
    sixMers.add(rcTail.slice(i, i + 6));
  }
  const tip4 = tail.slice(-4);
  const rcTip4 = reverseComplement(tip4);
  const tip5 = tail.slice(-5);
  const rcTip5 = reverseComplement(tip5);
  const tip6 = tail.slice(-6);
  const rcTip6 = reverseComplement(tip6);
  const intendedInsAlts = (intendedEdits || [])
    .filter((e) => e.type === 'insertion' && e.alt && e.alt.length >= 2)
    .map((e) => e.alt)
    .sort((a, b) => b.length - a.length);
  return { sixMers, tip4, rcTip4, tip5, rcTip5, tip6, rcTip6, intendedInsAlts };
}

function matchesScaffoldIncorporation(altSeq, matcher) {
  if (!matcher || !altSeq || altSeq.length < 4) return false;
  let residual = altSeq;
  for (const ieAlt of matcher.intendedInsAlts) {
    if (residual.length > ieAlt.length) {
      const allowErr = ieAlt.length >= 4 ? 1 : 0;
      if (hammingAtMost(residual.slice(0, ieAlt.length), ieAlt, allowErr)) {
        residual = residual.slice(ieAlt.length);
        break;
      }
      if (hammingAtMost(residual.slice(-ieAlt.length), ieAlt, allowErr)) {
        residual = residual.slice(0, residual.length - ieAlt.length);
        break;
      }
    }
  }
  if (residual.length < 4) return false;
  if (residual.length <= 5) {
    return residual.endsWith(matcher.tip4) || residual.startsWith(matcher.rcTip4) ||
      residual.startsWith(matcher.tip4) || residual.endsWith(matcher.rcTip4) ||
      (residual.length === 5 && (residual === matcher.tip5 || residual === matcher.rcTip5));
  }
  // Polarity-anchored 4-bp junction tips (RT readthrough polarity: ...tip4 or rcTip4...) + 5-bp exact + 6-bp 1-mismatch junction tips
  if (residual.endsWith(matcher.tip4) || residual.startsWith(matcher.rcTip4) ||
      residual.startsWith(matcher.tip5) || residual.endsWith(matcher.tip5) ||
      residual.startsWith(matcher.rcTip5) || residual.endsWith(matcher.rcTip5)) {
    return true;
  }
  if (hammingAtMost(residual.slice(-6), matcher.tip6, 1) || hammingAtMost(residual.slice(0, 6), matcher.rcTip6, 1)) {
    return true;
  }
  for (let i = 0; i <= residual.length - 6; i += 1) {
    if (matcher.sixMers.has(residual.slice(i, i + 6))) return true;
  }
  return false;
}

function matchesIntendedInsWithN(edit, intendedEdits) {
  if (!edit || edit.type !== 'insertion' || !edit.alt) return false;
  for (const ie of intendedEdits || []) {
    if (ie.type !== 'insertion' || !ie.alt) continue;
    if (ie.alt.length !== edit.alt.length) continue;
    if (Math.abs((ie.position || 0) - (edit.position || 0)) > ie.alt.length + 10) continue;
    let compatible = true;
    for (let i = 0; i < edit.alt.length; i += 1) {
      if (edit.alt[i] !== 'N' && edit.alt[i] !== ie.alt[i]) {
        compatible = false;
        break;
      }
    }
    if (compatible) return true;
  }
  return false;
}

export function classifyReadPrimeDetails(edits, primeModel, refLength = 0) {
  if (!primeModel || !primeModel.intendedEdits || !primeModel.intendedEdits.length) return null;
  const nSet = new Set(edits.nPositions || []);
  const coveredStart = edits.coveredStart || 0;
  const coveredEnd = edits.coveredEnd || 0;
  for (const ie of primeModel.intendedEdits) {
    if (!isIntendedEditObservable(ie, coveredStart, coveredEnd, nSet, refLength)) {
      return { outcome: 'uncovered', hasUnwantedIndel: false };
    }
  }

  const intendedKeys = primeModel.intendedKeys;
  const matchedIntended = new Set();
  let unwantedIndels = 0;
  let unwantedSubs = 0;

  for (const edit of edits.items || []) {
    const cls = classifyEdit(edit, primeModel);
    if (cls === 'ignored') continue;
    if (edit.type === 'insertion' && String(edit.alt || '').includes('N')) {
      if (matchesIntendedInsWithN(edit, primeModel.intendedEdits)) {
        return { outcome: 'uncovered', hasUnwantedIndel: false };
      }
      unwantedIndels += 1;
      continue;
    }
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
  const hasUnwantedIndel = unwantedIndels > 0;

  let outcome = 'unedited';
  if (allIntended && !hasUnwanted) outcome = 'pureIntended';
  else if (allIntended && hasUnwanted) outcome = 'intendedWithUnwanted';
  else if (someIntended && !hasUnwanted) outcome = 'partialIntended';
  else if (someIntended && hasUnwanted) outcome = 'partialIntendedWithUnwanted';
  else if (unwantedIndels > 0) outcome = 'unwantedIndel';
  else if (unwantedSubs > 0) outcome = 'unwantedSub';
  return { outcome, hasUnwantedIndel };
}

export function recomputePrimeMetricsFromAlleles(sample, primeModel) {
  if (!sample || !sample.positionRows) return null;
  const refLen = sample.positionRows.length;
  const ignorePositions = primeModel && primeModel.ignorePositions ? primeModel.ignorePositions : null;
  const windowRange = primeModel && primeModel.windowRange ? primeModel.windowRange : null;

  for (let i = 0; i < refLen; i += 1) {
    const row = sample.positionRows[i];
    row.intendedEditReads = 0;
    row.unwantedEditReads = 0;
    row.ignoredRegion = Boolean(
      (ignorePositions && ignorePositions.has(row.position)) ||
      (windowRange && (row.position < windowRange.start || row.position > windowRange.end))
    );
  }

  // Non-Prime assays (Cas/TALE/Custom) have primeModel === null: never label intended base/indel edits as "unwanted"
  if (!primeModel) {
    if (sample.qc) sample.qc.primeSummary = null;
    return null;
  }

  const hasPrime = !!(primeModel.intendedEdits && primeModel.intendedEdits.length);
  const scafSeq = hasPrime && primeModel.scaffoldSeq && primeModel.scaffoldSeq.length >= 6 ? primeModel.scaffoldSeq : '';
  const scafMatcher = hasPrime ? buildScaffoldMatcher(scafSeq, primeModel.intendedEdits) : null;

  const counts = {
    pureIntendedReads: 0,
    intendedWithUnwantedReads: 0,
    partialIntendedReads: 0,
    partialIntendedWithUnwantedReads: 0,
    unwantedIndelReads: 0,
    unwantedSubReads: 0,
    anyUnwantedIndelReads: 0,
    uneditedReads: 0,
    uncoveredReads: 0,
    scaffoldIncorpReads: 0
  };

  for (const allele of sample.alleles || []) {
    const nReads = allele.nReads || 0;
    if (!nReads) continue;
    const nPosSet = new Set(allele.nPositions || []);
    const items = allele.edits || [];
    const intendedPos = new Set();
    const unwantedPos = new Set();
    let hasScaffoldIncorp = false;

    for (const edit of items) {
      const cls = classifyEdit(edit, primeModel);
      if (cls !== 'intended' && cls !== 'unwanted') continue;
      if (edit.type === 'substitution') {
        if (edit.position < 1 || edit.position > refLen || nPosSet.has(edit.position)) continue;
        if (cls === 'intended') intendedPos.add(edit.position);
        else unwantedPos.add(edit.position);
      } else if (edit.type === 'deletion') {
        const endPos = edit.endPosition || edit.position;
        for (let p = edit.position; p <= endPos; p += 1) {
          if (p < 1 || p > refLen || nPosSet.has(p)) continue;
          if (cls === 'intended') intendedPos.add(p);
          else unwantedPos.add(p);
        }
      } else if (edit.type === 'insertion') {
        let p = Math.max(1, Math.min(refLen, edit.position));
        if (p < 1 || p > refLen || nPosSet.has(p)) continue;
        if (cls === 'intended') {
          if (!String(edit.alt || '').includes('N')) intendedPos.add(p);
        } else {
          // If boundary insertion is anchored at wStart - 1 (spanning into wStart), attribute display to wStart
          if (windowRange && p === windowRange.start - 1 && windowRange.start <= refLen && !nPosSet.has(windowRange.start)) {
            p = windowRange.start;
          }
          unwantedPos.add(p);
          if (scafMatcher && !String(edit.alt || '').includes('N') && matchesScaffoldIncorporation(edit.alt, scafMatcher)) {
            hasScaffoldIncorp = true;
          }
        }
      }
    }

    for (const p of intendedPos) sample.positionRows[p - 1].intendedEditReads += nReads;
    for (const p of unwantedPos) sample.positionRows[p - 1].unwantedEditReads += nReads;

    if (!hasPrime) continue;

    const details = classifyReadPrimeDetails(
      { items, coveredStart: allele.coveredStart, coveredEnd: allele.coveredEnd, nPositions: allele.nPositions || [] },
      primeModel,
      refLen
    );
    const outcome = details ? details.outcome : null;
    if (outcome !== 'uncovered') {
      if (hasScaffoldIncorp) counts.scaffoldIncorpReads += nReads;
      if (details && details.hasUnwantedIndel) counts.anyUnwantedIndelReads += nReads;
    }
    if (outcome === 'pureIntended') counts.pureIntendedReads += nReads;
    else if (outcome === 'intendedWithUnwanted') counts.intendedWithUnwantedReads += nReads;
    else if (outcome === 'partialIntended') counts.partialIntendedReads += nReads;
    else if (outcome === 'partialIntendedWithUnwanted') counts.partialIntendedWithUnwantedReads += nReads;
    else if (outcome === 'unwantedIndel') counts.unwantedIndelReads += nReads;
    else if (outcome === 'unwantedSub') counts.unwantedSubReads += nReads;
    else if (outcome === 'unedited') counts.uneditedReads += nReads;
    else if (outcome === 'uncovered') counts.uncoveredReads += nReads;
  }

  if (!hasPrime) {
    if (sample.qc) sample.qc.primeSummary = null;
    return null;
  }

  const alignedReads = sample.qc?.alignedReads ?? (sample.alleles || []).reduce((s, a) => s + (a.nReads || 0), 0);
  const evaluableReads = Math.max(0, alignedReads - counts.uncoveredReads);
  const unwantedOnlyReads = counts.unwantedIndelReads + counts.unwantedSubReads;
  const totalIntendedReads = counts.pureIntendedReads + counts.intendedWithUnwantedReads;
  const pct = (val, den) => (den ? (val / den) * 100 : 0);
  const pureCi = evaluableReads > 0 ? wilsonCI95(counts.pureIntendedReads, evaluableReads) : { pctLow: null, pctHigh: null };
  const unwantedIndelCi = evaluableReads > 0 ? wilsonCI95(counts.unwantedIndelReads, evaluableReads) : { pctLow: null, pctHigh: null };
  const anyUnwantedIndelCi = evaluableReads > 0 ? wilsonCI95(counts.anyUnwantedIndelReads, evaluableReads) : { pctLow: null, pctHigh: null };
  const pePurityDenom = counts.pureIntendedReads + counts.anyUnwantedIndelReads;

  const summary = {
    ...counts,
    totalIntendedReads,
    unwantedOnlyReads,
    evaluableReads,
    alignedReads,
    pureIntendedPct: pct(counts.pureIntendedReads, evaluableReads),
    pureIntendedCiLow: pureCi.pctLow,
    pureIntendedCiHigh: pureCi.pctHigh,
    totalIntendedPct: pct(totalIntendedReads, evaluableReads),
    intendedWithUnwantedPct: pct(counts.intendedWithUnwantedReads, evaluableReads),
    partialIntendedPct: pct(counts.partialIntendedReads, evaluableReads),
    partialIntendedWithUnwantedPct: pct(counts.partialIntendedWithUnwantedReads, evaluableReads),
    unwantedIndelPct: pct(counts.unwantedIndelReads, evaluableReads),
    unwantedIndelCiLow: unwantedIndelCi.pctLow,
    unwantedIndelCiHigh: unwantedIndelCi.pctHigh,
    anyUnwantedIndelPct: pct(counts.anyUnwantedIndelReads, evaluableReads),
    anyUnwantedIndelCiLow: anyUnwantedIndelCi.pctLow,
    anyUnwantedIndelCiHigh: anyUnwantedIndelCi.pctHigh,
    unwantedSubPct: pct(counts.unwantedSubReads, evaluableReads),
    unwantedOnlyPct: pct(unwantedOnlyReads, evaluableReads),
    uneditedPct: pct(counts.uneditedReads, evaluableReads),
    uncoveredPct: pct(counts.uncoveredReads, alignedReads),
    scaffoldIncorpPct: pct(counts.scaffoldIncorpReads, evaluableReads),
    pePurityPct: pePurityDenom ? pct(counts.pureIntendedReads, pePurityDenom) : 0,
    editToIndelRatio: counts.anyUnwantedIndelReads > 0 ? (counts.pureIntendedReads / counts.anyUnwantedIndelReads) : null,
    windowPad: primeModel.windowPad || 0,
    windowRange: windowRange ? { ...windowRange } : null,
    hasScaffoldCheck: !!scafSeq,
    editSummaryType: primeModel.editSummaryType || 'none',
    netLengthChange: primeModel.netLengthChange || 0
  };
  if (sample.qc) sample.qc.primeSummary = summary;
  return summary;
}

function summarizeIndelScope(alleles, scopeMin, scopeMax, intendedKeys) {
  let alignedReads = 0;
  let pureDeletionReads = 0;
  let pureInsertionReads = 0;
  let complexDelInsReads = 0;
  let frameshiftReads = 0;
  let inframeReads = 0;
  const netCounts = new Map();
  const delEvents = new Map();
  const insEvents = new Map();

  for (const allele of alleles || []) {
    const nReads = allele.nReads || 0;
    if (!nReads) continue;
    alignedReads += nReads;
    let delLen = 0;
    let insLen = 0;
    let hasDel = false;
    let hasIns = false;
    const seenDel = new Set();
    const seenIns = new Set();

    for (const edit of allele.edits || []) {
      if (edit.type !== 'deletion' && edit.type !== 'insertion') continue;
      const eStart = edit.position || 0;
      const eEnd = edit.type === 'insertion' ? (eStart + 1) : (edit.endPosition ?? eStart);
      if (scopeMin > 0 && scopeMax > 0 && (eEnd < scopeMin || eStart > scopeMax)) continue;
      const len = edit.length || (edit.type === 'deletion' ? (eEnd - eStart + 1) : (edit.alt ? edit.alt.length : 1));
      const key = editKey(edit);
      if (edit.type === 'deletion') {
        hasDel = true;
        delLen += len;
        if (!seenDel.has(key)) {
          seenDel.add(key);
          const cur = delEvents.get(key) || {
            type: 'deletion',
            position: eStart,
            endPosition: eEnd,
            length: len,
            sequence: edit.ref || '',
            label: formatEditLabel(edit),
            isIntended: !!(intendedKeys && intendedKeys.has(key)),
            reads: 0
          };
          cur.reads += nReads;
          delEvents.set(key, cur);
        }
      } else {
        hasIns = true;
        insLen += len;
        if (!seenIns.has(key)) {
          seenIns.add(key);
          const cur = insEvents.get(key) || {
            type: 'insertion',
            position: eStart,
            endPosition: eStart,
            length: len,
            sequence: edit.alt || '',
            label: formatEditLabel(edit),
            isIntended: !!(intendedKeys && intendedKeys.has(key)),
            reads: 0
          };
          cur.reads += nReads;
          insEvents.set(key, cur);
        }
      }
    }

    if (hasDel && hasIns) complexDelInsReads += nReads;
    else if (hasDel) pureDeletionReads += nReads;
    else if (hasIns) pureInsertionReads += nReads;

    if (hasDel || hasIns) {
      const net = insLen - delLen;
      netCounts.set(net, (netCounts.get(net) || 0) + nReads);
      if (Math.abs(net) % 3 !== 0) frameshiftReads += nReads;
      else inframeReads += nReads;
    }
  }

  const anyDeletionReads = pureDeletionReads + complexDelInsReads;
  const anyInsertionReads = pureInsertionReads + complexDelInsReads;
  const anyIndelReads = pureDeletionReads + pureInsertionReads + complexDelInsReads;
  const noIndelReads = Math.max(0, alignedReads - anyIndelReads);
  const pct = (v, d) => (d ? (v / d) * 100 : 0);
  const sortEvents = (map) => Array.from(map.values())
    .sort((a, b) => b.reads - a.reads)
    .slice(0, 15)
    .map((ev) => ({ ...ev, pct: pct(ev.reads, alignedReads) }));

  return {
    alignedReads,
    pureDeletionReads,
    pureDeletionPct: pct(pureDeletionReads, alignedReads),
    pureInsertionReads,
    pureInsertionPct: pct(pureInsertionReads, alignedReads),
    complexDelInsReads,
    complexDelInsPct: pct(complexDelInsReads, alignedReads),
    anyDeletionReads,
    anyDeletionPct: pct(anyDeletionReads, alignedReads),
    anyInsertionReads,
    anyInsertionPct: pct(anyInsertionReads, alignedReads),
    anyIndelReads,
    anyIndelPct: pct(anyIndelReads, alignedReads),
    noIndelReads,
    noIndelPct: pct(noIndelReads, alignedReads),
    frameshiftReads,
    frameshiftOfAlignedPct: pct(frameshiftReads, alignedReads),
    frameshiftOfIndelPct: pct(frameshiftReads, anyIndelReads),
    inframeReads,
    inframeOfAlignedPct: pct(inframeReads, alignedReads),
    delToInsRatio: anyInsertionReads > 0 ? (anyDeletionReads / anyInsertionReads) : null,
    indelDistribution: Array.from(netCounts.entries()).map(([size, reads]) => ({ size, reads })).sort((a, b) => a.size - b.size),
    topDeletions: sortEvents(delEvents),
    topInsertions: sortEvents(insEvents)
  };
}

export function computeIndelBreakdownFromAlleles(sample, targets, primeModel = null, windowPad = 5, spacerRegion = null) {
  if (!sample) return null;
  const intendedKeys = primeModel && primeModel.intendedKeys ? primeModel.intendedKeys : null;
  const refLen = sample.positionRows ? sample.positionRows.length : 0;
  let scopeMin = 0;
  let scopeMax = 0;
  let scopeLabel = 'Full amplicon';

  if (primeModel) {
    // Prime Editor mode: honor primeModel.windowRange strictly; when primeWindow === 0 (null windowRange), stay Full amplicon
    if (primeModel.windowRange) {
      scopeMin = primeModel.windowRange.start;
      scopeMax = primeModel.windowRange.end;
      scopeLabel = `PE window (${scopeMin}-${scopeMax} bp, +/-${primeModel.windowRange.pad} bp)`;
    }
  } else {
    const validTargets = Array.from(targets || []).filter((p) => p >= 1 && (!refLen || p <= refLen));
    if (validTargets.length) {
      let minT = Infinity;
      let maxT = 0;
      for (const p of validTargets) {
        if (p < minT) minT = p;
        if (p > maxT) maxT = p;
      }
      if (minT <= maxT) {
        scopeMin = Math.max(1, minT - windowPad);
        scopeMax = refLen ? Math.min(refLen, maxT + windowPad) : (maxT + windowPad);
        if (scopeMax >= scopeMin) {
          scopeLabel = `Target window +/-${windowPad} bp (${scopeMin}-${scopeMax} bp)`;
        } else {
          scopeMin = 0;
          scopeMax = 0;
        }
      }
    } else if (spacerRegion && spacerRegion.start && spacerRegion.end) {
      const normSpacer = normalizeRegion(spacerRegion, refLen || spacerRegion.end);
      if (normSpacer) {
        scopeMin = Math.max(1, normSpacer.start - windowPad);
        scopeMax = refLen ? Math.min(refLen, normSpacer.end + windowPad) : (normSpacer.end + windowPad);
        scopeLabel = `Spacer window +/-${windowPad} bp (${scopeMin}-${scopeMax} bp)`;
      }
    }
  }

  const hasScopedWindow = scopeMin > 0 && scopeMax >= scopeMin;
  const full = summarizeIndelScope(sample.alleles, 0, 0, intendedKeys);
  const scoped = hasScopedWindow
    ? summarizeIndelScope(sample.alleles, scopeMin, scopeMax, intendedKeys)
    : full;
  return {
    scopeLabel,
    hasScopedWindow,
    scopeMin: hasScopedWindow ? scopeMin : 0,
    scopeMax: hasScopedWindow ? scopeMax : 0,
    scoped,
    full
  };
}

export function computeBaseEditPurityFromAlleles(sample, targets, expectedEdit) {
  const pairs = expectedEditPairs(expectedEdit);
  if (!sample || !pairs.length) return null;
  const pairMatch = (refB, altB) => pairs.some((p) => p.from === refB && p.to === altB);
  const fromBases = new Set(pairs.map((p) => p.from));
  const refLen = sample.positionRows ? sample.positionRows.length : 0;
  const validList = Array.from(targets || []).filter((p) => p >= 1 && (!refLen || p <= refLen));
  const scope = validList.length ? new Set(validList) : null;
  let scopeIndelMin = 1;
  let scopeIndelMax = Infinity;
  if (scope) {
    let minTarget = Infinity;
    let maxTarget = 0;
    for (const pos of scope) {
      if (pos < minTarget) minTarget = pos;
      if (pos > maxTarget) maxTarget = pos;
    }
    scopeIndelMin = Math.max(1, minTarget - 5);
    scopeIndelMax = maxTarget + 5;
  }
  let alignedReads = 0;
  let expectedPureReads = 0;
  let expectedWithByproductReads = 0;
  let byproductOnlyReads = 0;
  let uneditedScopeReads = 0;

  for (const allele of sample.alleles || []) {
    const nReads = allele.nReads || 0;
    if (!nReads) continue;
    alignedReads += nReads;
    let hasExpected = false;
    let hasOtherSubInScope = false;
    let hasScopeIndel = false;

    for (const edit of allele.edits || []) {
      if (edit.type === 'substitution') {
        if (scope && !scope.has(edit.position)) continue;
        if (pairMatch(edit.ref, edit.alt)) {
          hasExpected = true;
        } else {
          hasOtherSubInScope = true;
        }
      } else if (edit.type === 'deletion' || edit.type === 'insertion') {
        const editEnd = edit.endPosition ?? edit.position;
        if (!scope || (editEnd >= scopeIndelMin && edit.position <= scopeIndelMax)) {
          hasScopeIndel = true;
        }
      }
    }
    if (!scope && allele.hasIndel) hasScopeIndel = true;
    if (hasExpected && !hasOtherSubInScope && !hasScopeIndel) expectedPureReads += nReads;
    else if (hasExpected) expectedWithByproductReads += nReads;
    else if (hasOtherSubInScope || hasScopeIndel) byproductOnlyReads += nReads;
    else uneditedScopeReads += nReads;
  }

  let fromExpectedSubReads = 0;
  let fromAllSubReads = 0;
  for (const row of sample.positionRows || []) {
    if (scope && !scope.has(row.position)) continue;
    if (!fromBases.has(row.refBase)) continue;
    fromExpectedSubReads += getExpectedEditReads(row, expectedEdit);
    fromAllSubReads += Number(row.substitutionReads) || 0;
  }

  const totalEditedScopeReads = expectedPureReads + expectedWithByproductReads + byproductOnlyReads;
  const pct = (v, d) => (d ? (v / d) * 100 : 0);
  return {
    label: expectedEdit.label,
    alignedReads,
    expectedPureReads,
    expectedWithByproductReads,
    byproductOnlyReads,
    uneditedScopeReads,
    totalEditedScopeReads,
    expectedPurePct: pct(expectedPureReads, alignedReads),
    expectedWithByproductPct: pct(expectedWithByproductReads, alignedReads),
    byproductOnlyPct: pct(byproductOnlyReads, alignedReads),
    uneditedScopePct: pct(uneditedScopeReads, alignedReads),
    productPurityPct: pct(expectedPureReads, totalEditedScopeReads),
    baseLevelPurityPct: pct(fromExpectedSubReads, fromAllSubReads)
  };
}

export async function analyzeSample(group, parsedGroup, reference, settings, onProgress, options = {}) {
  const yieldFn = options.yieldFn || null;
  const isCancelled = options.isCancelled || null;
  const refIndex = options.refIndex || buildRefIndex(reference);
  const refPre = buildFastPrefilter(reference);
  const refRc = reverseComplement(reference);
  const minIdentity = normalizeFraction(settings.minIdentity ?? 0.8, 0.8);
  const minCoverage = normalizeFraction(settings.minCoverage ?? 0.7, 0.7);
  const useKmerPrefilter = Boolean(refPre && minIdentity >= 0.80 && minCoverage >= 0.50);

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
  let frameshiftIndelReads = 0;
  let inframeIndelReads = 0;
  let editedReads = 0;
  let noIndelSubstitutionEditedReads = 0;
  let noIndelCMutationReads = 0;
  let noIndelGMutationReads = 0;
  let noIndelCgMutationReads = 0;
  let lowIdentityReads = 0;
  let lowCoverageReads = 0;
  let totalIdentity = 0;
  let identityWeight = 0;

  const primeModel = settings.primeModel || null;
  const hasDualRef = Boolean(primeModel && primeModel.editedRef && primeModel.wtToEditedAln && primeModel.editedRef !== reference);
  const editedRef = hasDualRef ? primeModel.editedRef : '';
  const editedRefRc = hasDualRef ? reverseComplement(editedRef) : '';
  const editedRefIndex = hasDualRef ? buildRefIndex(editedRef) : null;
  const editedRefPre = hasDualRef ? buildFastPrefilter(editedRef) : null;
  const largePrimeIndel = hasDualRef && Math.abs(editedRef.length - reference.length) >= 6;
  const uniqueRows = Array.from(parsedGroup.unique.values()).sort((a, b) => b.count - a.count);

  for (let idx = 0; idx < uniqueRows.length; idx += 1) {
    if (isCancelled && isCancelled()) throw new Error('Analysis was canceled.');
    if (idx > 0 && idx % 32 === 0) {
      if (onProgress) onProgress(uniqueRows.length ? idx / uniqueRows.length : 1);
      if (yieldFn) await yieldFn();
    }
    const row = uniqueRows[idx];
    let cachedEdPrePass = null;
    if (useKmerPrefilter && row.sequence.length >= 60 && row.sequence.length <= 4000) {
      // Zero-allocation rolling 2-bit dual-stage prefilter:
      // Passes immediately on >=4 exact 9-mers OR >=4..7 unique 7-mers on the same diagonal bin (rescues 87-90% periodic substitutions),
      // while rejecting unrelated multiplexed loci ~20x faster with zero GC allocations.
      if (!passesFastPrefilter(row.sequence, refPre)) {
        let edPass = false;
        if (hasDualRef) {
          cachedEdPrePass = !editedRefPre || passesFastPrefilter(row.sequence, editedRefPre);
          edPass = cachedEdPrePass;
        }
        if (!edPass) {
          lowIdentityReads += row.count;
          continue;
        }
      }
    }

    let alignment;
    if (hasDualRef && (row.sequence === editedRef || row.sequence === editedRefRc)) {
      // Exact match to intended PE edited amplicon -> O(1) zero-clipping exact WT alignment
      const orient = row.sequence === editedRef ? 'forward' : 'reverse';
      const exactMetrics = computeAlignmentMetrics(primeModel.wtToEditedAln.alignedRef, primeModel.wtToEditedAln.alignedRead);
      alignment = {
        alignedRef: primeModel.wtToEditedAln.alignedRef,
        alignedRead: primeModel.wtToEditedAln.alignedRead,
        score: scoreAlignmentColumns(primeModel.wtToEditedAln.alignedRef, primeModel.wtToEditedAln.alignedRead),
        orientation: orient,
        refStartOffset: 0,
        identity: exactMetrics.identity,
        editedIdentity: 1,
        rawIdentity: exactMetrics.rawIdentity,
        refCoverage: 1,
        alignedViaEditedRef: true
      };
    } else {
      alignment = alignRead(reference, row.sequence, refIndex);
      const isNearExactWt = row.sequence === reference || row.sequence === refRc || (
        alignment.identity >= 0.97 &&
        (alignment.refCoverage ?? 0) >= 0.999 &&
        alignment.score >= reference.length * ALIGNMENT_PARAMS.match - 10
      );
      if (
        hasDualRef &&
        !isNearExactWt &&
        (largePrimeIndel || alignment.identity < minIdentity || (alignment.refCoverage ?? 1) < 0.999 || alignment.score < reference.length * 1.5)
      ) {
        let shouldTryEd = true;
        if (!largePrimeIndel && editedRefPre && row.sequence.length >= 60 && row.sequence.length <= 4000) {
          if (cachedEdPrePass == null) cachedEdPrePass = passesFastPrefilter(row.sequence, editedRefPre);
          if (!cachedEdPrePass) shouldTryEd = false;
        }
        if (shouldTryEd) {
          const edAln = alignRead(editedRef, row.sequence, editedRefIndex);
          if (edAln.score > alignment.score && edAln.identity >= minIdentity && (edAln.refCoverage ?? 0) >= minCoverage) {
            const composed = composeAlignments(primeModel.wtToEditedAln, edAln, reference.length);
            const rescuedClip = composed.refCoverage > (alignment.refCoverage ?? 0) + 0.01;
            const wtScoreOk = composed.wtScore >= alignment.score;
            const rescuedLowId = alignment.identity < minIdentity && edAln.identity >= minIdentity;
            const rescuedShatteredIndel = composed.identity >= alignment.identity + 0.03 && edAln.identity >= Math.max(minIdentity, 0.95);
            if (composed.refCoverage >= minCoverage && (rescuedClip || wtScoreOk || rescuedLowId || rescuedShatteredIndel)) {
              alignment = composed;
            }
          }
        }
      }
    }

    // Check identity first (honoring exact/near-exact match to intended editedRef for multi-base recodings), then coverage
    const effectiveIdentity = Math.max(alignment.identity, alignment.editedIdentity ?? 0);
    if (effectiveIdentity < minIdentity) {
      lowIdentityReads += row.count;
      continue;
    }
    if ((alignment.refCoverage ?? 1) < minCoverage) {
      lowCoverageReads += row.count;
      continue;
    }

    const edits = collectEdits(alignment);
    alignedReads += row.count;
    totalIdentity += effectiveIdentity * row.count;
    identityWeight += row.count;
    if (!edits.hasIndel) {
      noIndelReads += row.count;
    } else {
      anyIndelReads += row.count;
      const netIndel = edits.insertionCount - edits.deletionCount;
      indelSizeCounts.set(netIndel, (indelSizeCounts.get(netIndel) || 0) + row.count);
      if (Math.abs(netIndel) % 3 !== 0) frameshiftIndelReads += row.count;
      else inframeIndelReads += row.count;
    }
    if (edits.hasAnyEdit) editedReads += row.count;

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

    const subPos = new Map();
    const delPos = new Set();
    const insPos = new Set();
    const editedPos = new Set();

    let hasSubstitutionEdit = false;
    let hasCMutation = false;
    let hasGMutation = false;

    for (const edit of edits.items) {
      if (edit.type === 'substitution') {
        const stat = stats[edit.position - 1];
        if (!stat || nPosSet.has(edit.position)) continue;
        hasSubstitutionEdit = true;
        if (stat.refBase === 'C') hasCMutation = true;
        if (stat.refBase === 'G') hasGMutation = true;
        if (!subPos.has(edit.position)) subPos.set(edit.position, edit.alt);
        editedPos.add(edit.position);
      } else if (edit.type === 'deletion') {
        const endPos = edit.endPosition || edit.position;
        for (let p = edit.position; p <= endPos; p += 1) {
          if (p < 1 || p > reference.length || nPosSet.has(p)) continue;
          delPos.add(p);
          editedPos.add(p);
        }
      } else if (edit.type === 'insertion') {
        const p = Math.max(1, Math.min(reference.length, edit.position));
        if (!stats[p - 1] || nPosSet.has(p)) continue;
        insPos.add(p);
        editedPos.add(p);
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
    for (const p of editedPos) {
      stats[p - 1].editedReads += row.count;
    }

    if (!edits.hasIndel) {
      if (hasSubstitutionEdit) noIndelSubstitutionEditedReads += row.count;
      if (hasCMutation) noIndelCMutationReads += row.count;
      if (hasGMutation) noIndelGMutationReads += row.count;
      if (hasCMutation || hasGMutation) noIndelCgMutationReads += row.count;
    }

    alleles.push({
      sample: group.sample,
      sequence: row.sequence,
      nReads: row.count,
      ratio: 0,
      orientation: alignment.orientation,
      identity: effectiveIdentity,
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
  }

  alleles.sort((a, b) => b.nReads - a.nReads);
  alleles.forEach((allele) => {
    allele.ratio = alignedReads ? allele.nReads / alignedReads : 0;
  });

  const rows = stats.map((stat) => {
    const refReads = Math.max(0, stat.coveredReads - stat.substitutionReads - stat.deletionReads);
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
      intendedEditReads: 0,
      unwantedEditReads: 0,
      ignoredRegion: !!(primeModel && primeModel.ignorePositions && primeModel.ignorePositions.has(stat.position)),
      editedReads: stat.editedReads,
      displayReads: 0,
      denominator: stat.coveredReads,
      percent: 0,
      expectedEditReads: 0,
      expectedEditPercent: 0,
      coveredReads: stat.coveredReads,
      A: stat.A,
      C: stat.C,
      G: stat.G,
      T: stat.T,
      N: stat.N
    };
  });

  const warnings = [];
  (parsedGroup.warnings || []).forEach((warning) => warnings.push(warning));
  if (alignedReads < settings.minDepth) warnings.push('below minimum depth');
  if (parsedGroup.malformedRecords) warnings.push('malformed FASTQ records');
  if (parsedGroup.readLimitReached) warnings.push('read limit applied');
  if (!parsedGroup.keptRecords) warnings.push('no QC-passed reads');
  if (lowIdentityReads) warnings.push('low-identity reads excluded');
  if (lowCoverageReads) warnings.push('low-coverage reads excluded');
  if (parsedGroup.keptRecords && !alignedReads) warnings.push('no reads passed alignment identity');

  const sampleResult = {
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
      frameshiftIndelReads,
      inframeIndelReads,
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
      trimmedBases: parsedGroup.trimmedBases || 0,
      phredOffset: parsedGroup.phredOffset || 33,
      malformedRecords: parsedGroup.malformedRecords,
      readLimitReached: parsedGroup.readLimitReached,
      pairedReads: parsedGroup.pairStats ? parsedGroup.pairStats.pairedReads : 0,
      joinedPairs: parsedGroup.pairStats ? parsedGroup.pairStats.joinedPairs : 0,
      unjoinedPairs: parsedGroup.pairStats ? parsedGroup.pairStats.unjoinedPairs : 0,
      unpairedReads: parsedGroup.pairStats ? parsedGroup.pairStats.unpairedReads : 0,
      meanIdentity: identityWeight ? totalIdentity / identityWeight : 0,
      primeSummary: null,
      baseEditPurity: null,
      indelSummary: null
    },
    indelDistribution: Array.from(indelSizeCounts.entries()).map(([size, reads]) => ({ size, reads })).sort((a, b) => a.size - b.size),
    positionRows: rows,
    alleles,
    maxPercent: 0,
    warnings
  };

  recomputePrimeMetricsFromAlleles(sampleResult, primeModel);
  const peSum = sampleResult.qc.primeSummary;
  if (peSum && alignedReads > 0) {
    if (peSum.evaluableReads === 0) sampleResult.warnings.push('no evaluable Prime reads');
    else if (peSum.uncoveredPct > 10) sampleResult.warnings.push('high uncovered PE reads');
  }
  rows.forEach((row) => {
    row.displayReads = getSignalReads(row, settings.signalMode, settings.expectedEdit);
    row.percent = row.denominator ? Math.min(100, row.displayReads / row.denominator * 100) : 0;
    row.expectedEditReads = getExpectedEditReads(row, settings.expectedEdit);
    row.expectedEditPercent = row.denominator ? Math.min(100, row.expectedEditReads / row.denominator * 100) : 0;
  });
  sampleResult.maxPercent = Math.max(0, ...rows.map((row) => row.percent));
  sampleResult.qc.baseEditPurity = computeBaseEditPurityFromAlleles(sampleResult, settings.targets, settings.expectedEdit);
  sampleResult.qc.indelSummary = computeIndelBreakdownFromAlleles(sampleResult, settings.targets, primeModel, 5, settings.spacerRegion);

  return sampleResult;
}

export function groupMeanQuality(group) {
  if (group.qualityReads) return group.totalQuality / group.qualityReads;
  const total = (group.meanQualityParts || []).reduce((sum, part) => sum + part.n, 0);
  if (!total) return 0;
  return group.meanQualityParts.reduce((sum, part) => sum + (part.mean * part.n), 0) / total;
}

// Smart auto-routing of multiplexed samples across multi-site references using dense 7-mer similarity (WT + optional PE editedRef)
export function routeSampleToSites(parsedGroup, siteEntries) {
  if (!siteEntries || siteEntries.length <= 1) return siteEntries.map((s) => s.siteId);
  const topSeqs = Array.from(parsedGroup.unique.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 400);
  if (!topSeqs.length) return [];

  const statsBySite = siteEntries.map((entry) => ({
    siteId: entry.siteId,
    matchedReads: 0,
    totalScore: 0
  }));
  let totalMatchedReads = 0;

  const evalIndex = (seq, revSeq, idxObj) => {
    if (!idxObj) return { hits: 0, hitFrac: 0, minHits: 4 };
    const refLen = idxObj.reference ? idxObj.reference.length : seq.length;
    const possible = Math.max(1, Math.min(seq.length, refLen) - idxObj.k + 1);
    const hits = Math.max(countKmerHits(seq, idxObj, 1), countKmerHits(revSeq, idxObj, 1));
    const minHits = Math.min(8, Math.max(4, Math.floor(possible * 0.25)));
    return { hits, hitFrac: hits / possible, minHits };
  };

  for (const row of topSeqs) {
    const revSeq = reverseComplement(row.sequence);
    const siteFracs = new Array(siteEntries.length).fill(0);
    let bestFrac = 0;
    for (let sIdx = 0; sIdx < siteEntries.length; sIdx += 1) {
      const entry = siteEntries[sIdx];
      const wtRes = evalIndex(row.sequence, revSeq, entry.refIndex);
      const edRes = entry.editedRefIndex ? evalIndex(row.sequence, revSeq, entry.editedRefIndex) : null;
      const chosen = (edRes && edRes.hitFrac > wtRes.hitFrac) ? edRes : wtRes;
      if (chosen.hits >= chosen.minHits && chosen.hitFrac >= 0.25) {
        siteFracs[sIdx] = chosen.hitFrac;
        statsBySite[sIdx].totalScore += chosen.hitFrac * row.count;
        if (chosen.hitFrac > bestFrac) bestFrac = chosen.hitFrac;
      }
    }
    if (bestFrac > 0) {
      totalMatchedReads += row.count;
      const tieCutoff = Math.max(0.25, bestFrac - 0.02);
      for (let sIdx = 0; sIdx < siteEntries.length; sIdx += 1) {
        if (siteFracs[sIdx] >= tieCutoff) {
          statsBySite[sIdx].matchedReads += row.count;
        }
      }
    }
  }

  const bestScore = Math.max(0, ...statsBySite.map((s) => s.totalScore));
  if (bestScore <= 0) return [];
  const minAbsReads = Math.min(10, Math.max(1, totalMatchedReads));
  return statsBySite
    .filter((s) => (
      s.matchedReads >= minAbsReads ||
      (totalMatchedReads > 0 && s.matchedReads >= 3 && s.matchedReads / totalMatchedReads >= 0.01) ||
      (s.matchedReads >= 3 && s.totalScore >= bestScore * 0.90)
    ))
    .sort((a, b) => b.totalScore - a.totalScore)
    .map((s) => s.siteId);
}

// ---------------------------------------------------------------------------
// Live Re-scoring Without Re-alignment
// ---------------------------------------------------------------------------

export function recomputeSampleSignal(sample, settings) {
  const signalMode = settings.signalMode || 'all';
  const expectedEdit = settings.expectedEdit || null;
  const primeModel = settings.primeModel || null;
  recomputePrimeMetricsFromAlleles(sample, primeModel);
  const windowRange = primeModel && primeModel.windowRange ? primeModel.windowRange : null;
  sample.positionRows.forEach((row) => {
    row.displayReads = getSignalReads(row, signalMode, expectedEdit);
    row.percent = row.denominator ? Math.min(100, row.displayReads / row.denominator * 100) : 0;
    row.expectedEditReads = getExpectedEditReads(row, expectedEdit);
    row.expectedEditPercent = row.denominator ? Math.min(100, row.expectedEditReads / row.denominator * 100) : 0;
    row.ignoredRegion = Boolean(
      (primeModel && primeModel.ignorePositions && primeModel.ignorePositions.has(row.position)) ||
      (windowRange && (row.position < windowRange.start || row.position > windowRange.end))
    );
  });
  sample.maxPercent = Math.max(0, ...sample.positionRows.map((row) => row.percent));
  if (sample.qc) {
    sample.qc.baseEditPurity = computeBaseEditPurityFromAlleles(sample, settings.targets, expectedEdit);
    sample.qc.indelSummary = computeIndelBreakdownFromAlleles(sample, settings.targets, primeModel, 5, settings.spacerRegion);
  }

  // Refresh dynamic depth & Prime observability warnings
  const filteredWarnings = (sample.warnings || []).filter((w) => (
    w !== 'below minimum depth' &&
    w !== 'below minimum reads' &&
    w !== 'no evaluable Prime reads' &&
    w !== 'high uncovered PE reads'
  ));
  if (sample.qc.alignedReads < (settings.minDepth || 0)) {
    filteredWarnings.unshift('below minimum depth');
  }
  const peSum = sample.qc?.primeSummary;
  if (peSum && sample.qc.alignedReads > 0) {
    if (peSum.evaluableReads === 0) filteredWarnings.push('no evaluable Prime reads');
    else if (peSum.uncoveredPct > 10) filteredWarnings.push('high uncovered PE reads');
  }
  sample.warnings = filteredWarnings;
}

// ---------------------------------------------------------------------------
// Run Building, Serialization & CSV/JSON/Report Exports
// ---------------------------------------------------------------------------

export function buildSiteResult(samples, siteConfig, labelFor = (s) => s, options = {}) {
  const includeAlleleRows = options.includeAlleleRows !== false;
  const rows = [];
  const alleles = [];
  const qcRows = [];
  for (const sample of samples) {
    const label = labelFor(sample.sample);
    for (const row of sample.positionRows) rows.push({ ...row, site: siteConfig.siteName, siteId: siteConfig.siteId, label });
    if (includeAlleleRows) {
      for (const allele of sample.alleles) alleles.push({ ...allele, site: siteConfig.siteName, siteId: siteConfig.siteId, label });
    }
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
    windowPad: model.windowPad || 0,
    windowRange: model.windowRange || null,
    scaffoldSeq: model.scaffoldSeq || '',
    netLengthChange: model.netLengthChange || 0,
    editSummaryType: model.editSummaryType || 'none',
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
  if (mode === 'expected') return 'Expected base edit (%)';
  if (mode === 'indel') return 'Indel-only edit rate';
  if (mode === 'deletion') return 'Deletion-only edit rate';
  if (mode === 'insertion') return 'Insertion-only edit rate';
  if (mode === 'intended') return 'Prime editor intended edit rate';
  if (mode === 'unwanted') return 'Prime editor unwanted edit rate';
  return 'Substitution + indel edit rate';
}

export function getFigureLegendLabel(mode) {
  if (mode === 'substitution') return 'Base substitution (%)';
  if (mode === 'expected') return 'Expected edit (%)';
  if (mode === 'indel') return 'Indel (%)';
  if (mode === 'deletion') return 'Deletion (%)';
  if (mode === 'insertion') return 'Insertion (%)';
  if (mode === 'intended') return 'Intended edit (%)';
  if (mode === 'unwanted') return 'Unwanted edit (%)';
  return 'Edit (%)';
}

export function buildExpectedEditSummary(site, labelFor = (s) => s) {
  const expected = site?.settings?.expectedEdit;
  const pairs = expectedEditPairs(expected);
  if (!expected || !pairs.length) return null;
  const fromBases = new Set(pairs.map((p) => p.from));
  const targets = site.settings.targets || new Set();
  const rows = site.samples.map((sample) => {
    const targetRows = sample.positionRows.filter((row) => (targets.size ? targets.has(row.position) : true) && fromBases.has(row.refBase));
    const expectedReads = targetRows.reduce((sum, row) => sum + row.expectedEditReads, 0);
    const denominator = targetRows.reduce((sum, row) => sum + row.denominator, 0);
    const topPosition = targetRows.slice().sort((a, b) => b.expectedEditPercent - a.expectedEditPercent)[0] || null;
    return {
      sample: labelFor(sample.sample),
      rawSample: sample.sample,
      alignedReads: sample.qc?.alignedReads || 0,
      expectedReads,
      denominator,
      percent: denominator ? expectedReads / denominator * 100 : 0,
      peakPercent: topPosition ? topPosition.expectedEditPercent : 0,
      topPosition
    };
  });
  return { label: expected.label, dual: !!expected.dual, rows };
}

export function detectEndogenousSnpCandidates(site, options = {}) {
  const pm = site?.settings?.primeModel;
  if (!pm || !pm.intendedEdits || !pm.intendedEdits.length || !site.samples || !site.samples.length) return [];
  const minDepth = Math.max(20, Number(options.minDepth ?? site.settings.minDepth) || 20);
  const minRate = Number(options.minRate ?? 15);
  const eligible = site.samples.filter((s) => (s.qc?.alignedReads || 0) >= minDepth);
  const pool = eligible.length ? eligible : site.samples.filter((s) => (s.qc?.alignedReads || 0) >= 10);
  if (!pool.length) return [];
  const win = pm.windowRange;
  const intendedPos = pm.intendedPositions || new Set();
  const ignorePos = pm.ignorePositions || new Set();
  const refLen = site.reference.length;
  const start = win ? win.start : 1;
  const end = win ? win.end : refLen;
  const candidates = [];

  for (let pos = start; pos <= end; pos += 1) {
    if (intendedPos.has(pos) || ignorePos.has(pos)) continue;
    const refBase = site.reference[pos - 1];
    if (!refBase || !'ACGT'.includes(refBase)) continue;
    for (const alt of ['A', 'C', 'G', 'T']) {
      if (alt === refBase) continue;
      const pcts = [];
      let affected = 0;
      let wtAffected = 0;
      for (const sample of pool) {
        const row = sample.positionRows[pos - 1];
        if (!row || !row.denominator) continue;
        const pct = (Number(row[alt]) || 0) / row.denominator * 100;
        pcts.push(pct);
        if (pct >= minRate) {
          affected += 1;
          const purePe = sample.qc?.primeSummary?.pureIntendedPct || 0;
          if (purePe < 5) wtAffected += 1;
        }
      }
      if (!pcts.length) continue;
      pcts.sort((a, b) => a - b);
      const medianPct = pcts[Math.floor(pcts.length / 2)];
      const maxPct = pcts[pcts.length - 1];
      const isRecurrent = pool.length === 1
        ? maxPct >= minRate
        : (
            (medianPct >= minRate && affected >= Math.max(2, Math.ceil(pool.length * 0.4))) ||
            (wtAffected > 0 && affected >= Math.max(2, Math.ceil(pool.length * 0.25)))
          );
      if (isRecurrent) {
        candidates.push({
          position: pos,
          refBase,
          altBase: alt,
          medianPct,
          maxPct,
          affectedSamples: affected,
          totalSamples: pool.length
        });
      }
    }
  }
  return candidates.sort((a, b) => b.medianPct - a.medianPct || b.maxPct - a.maxPct).slice(0, 6);
}

export function buildTargetMatrixData(site, labelFor = (s) => s, options = {}) {
  if (!site || !site.samples || !site.samples.length) return { header: [], rows: [] };
  const minDepth = Number(options.minDepth ?? site.settings.minDepth) || 0;
  const hideLowDepth = !!options.hideLowDepth;
  const useExpected = Boolean(options.useExpected && site.settings.expectedEdit);
  const targets = Array.from(site.settings.targets || [])
    .filter((p) => p >= 1 && p <= site.reference.length)
    .sort((a, b) => a - b);
  const positions = targets.length
    ? targets
    : Array.from({ length: Math.min(site.reference.length, 40) }, (_, i) => i + 1);
  const filtered = hideLowDepth
    ? site.samples.filter((s) => (s.qc?.alignedReads || 0) >= minDepth)
    : site.samples;
  const header = [
    'Sample',
    'Aligned_Reads',
    ...positions.map((pos) => `${site.reference[pos - 1] || 'N'}${pos}`)
  ];
  const rows = filtered.map((sample) => [
    labelFor(sample.sample),
    sample.qc?.alignedReads || 0,
    ...positions.map((pos) => {
      const row = sample.positionRows[pos - 1];
      if (!row) return '0.000';
      const val = useExpected ? (row.expectedEditPercent || 0) : (row.percent || 0);
      return Number(val).toFixed(3);
    })
  ]);
  return { header, rows };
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
  const sourceRows = (run && Array.isArray(run.sites) && run.sites.length)
    ? getRunSites(run).flatMap((site) => (site.samples || []).flatMap((sample) => (sample.alleles || []).map((row) => ({
      ...row,
      site: site.siteName,
      sample: row.sample || sample.sample
    }))))
    : (run?.alleleRows || []);
  const rows = sourceRows.map((row) => [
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
    'no_indel_reads', 'any_indel_reads', 'frameshift_indel_reads', 'inframe_indel_reads', 'edited_reads', 'unique_allele_sequences',
    'mean_quality', 'mean_identity', 'dropped_short', 'dropped_quality', 'dropped_n', 'masked_bases', 'trimmed_bases', 'phred_offset',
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
    row.frameshiftIndelReads || 0,
    row.inframeIndelReads || 0,
    row.editedReads,
    row.uniqueReads,
    row.meanQuality,
    row.meanIdentity,
    row.droppedShort,
    row.droppedQuality,
    row.droppedN,
    row.maskedBases || 0,
    row.trimmedBases || 0,
    row.phredOffset || 33,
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
    'target_max_edit_ci95_low_pct', 'target_max_edit_ci95_high_pct',
    'frameshift_indel_reads', 'frameshift_indel_pct', 'inframe_indel_reads', 'inframe_indel_pct',
    'be_product_purity_pct', 'be_expected_pure_reads', 'be_expected_with_byproduct_reads', 'be_byproduct_only_reads',
    'pe_partial_with_unwanted_reads', 'pe_partial_with_unwanted_pct', 'pe_uncovered_reads', 'pe_evaluable_reads',
    'trimmed_bases', 'phred_offset',
    'pe_pure_ci95_low_pct', 'pe_pure_ci95_high_pct',
    'pe_unwanted_indel_reads', 'pe_unwanted_indel_pct',
    'pe_any_unwanted_indel_reads', 'pe_any_unwanted_indel_pct',
    'pe_unwanted_sub_reads', 'pe_unwanted_sub_pct',
    'pe_purity_vs_indel_pct', 'pe_edit_to_indel_ratio',
    'pe_scaffold_incorp_reads', 'pe_scaffold_incorp_pct', 'pe_window_bp',
    'scoped_indel_window',
    'scoped_pure_del_reads', 'scoped_pure_del_pct',
    'scoped_pure_ins_reads', 'scoped_pure_ins_pct',
    'scoped_del_ins_reads', 'scoped_del_ins_pct', 'scoped_any_indel_pct',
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
      const targetTopRow = targetRows.length ? targetRows.slice().sort((a, b) => b.percent - a.percent)[0] : null;
      const targetMax = targetTopRow ? targetTopRow.percent : '';
      const targetCi = (targetTopRow && targetTopRow.denominator > 0) ? wilsonCI95(targetTopRow.displayReads, targetTopRow.denominator) : null;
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
        const expPairs = expectedEditPairs(expected);
        const fromBases = new Set(expPairs.map((p) => p.from));
        const expScope = hasTargets ? targets : new Set(sample.positionRows.map((r) => r.position));
        const expRows = sample.positionRows.filter((r) => expScope.has(r.position) && fromBases.has(r.refBase));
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
      const be = sample.qc.baseEditPurity || (expected ? computeBaseEditPurityFromAlleles(sample, targets, expected) : null);
      const ind = sample.qc.indelSummary || computeIndelBreakdownFromAlleles(sample, targets, site.settings.primeModel);
      const indScope = ind ? ind.scoped : null;
      const anyIndelReads = sample.qc.anyIndelReads || 0;
      const aligned = sample.qc.alignedReads || 0;
      const anyIndelPct = aligned ? (anyIndelReads / aligned * 100) : 0;
      const frameshiftReads = sample.qc.frameshiftIndelReads || 0;
      const inframeReads = sample.qc.inframeIndelReads || 0;

      const peEval = pe ? (pe.evaluableReads ?? aligned) : 0;
      const peHasEval = Boolean(pe && peEval > 0);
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
        peHasEval ? pe.pureIntendedPct : '',
        pe ? pe.intendedWithUnwantedReads : '',
        peHasEval ? pe.intendedWithUnwantedPct : '',
        pe ? pe.partialIntendedReads : '',
        peHasEval ? pe.partialIntendedPct : '',
        pe ? pe.unwantedOnlyReads : '',
        peHasEval ? pe.unwantedOnlyPct : '',
        pe ? pe.uneditedReads : '',
        peHasEval ? pe.uneditedPct : '',
        targetCi ? targetCi.pctLow : '',
        targetCi ? targetCi.pctHigh : '',
        frameshiftReads,
        aligned ? (frameshiftReads / aligned * 100) : 0,
        inframeReads,
        aligned ? (inframeReads / aligned * 100) : 0,
        be ? be.productPurityPct : '',
        be ? be.expectedPureReads : '',
        be ? be.expectedWithByproductReads : '',
        be ? be.byproductOnlyReads : '',
        pe ? (pe.partialIntendedWithUnwantedReads || 0) : '',
        peHasEval ? (pe.partialIntendedWithUnwantedPct || 0) : '',
        pe ? (pe.uncoveredReads || 0) : '',
        pe ? peEval : '',
        sample.qc.trimmedBases || 0,
        sample.qc.phredOffset || 33,
        peHasEval && pe.pureIntendedCiLow != null ? pe.pureIntendedCiLow : '',
        peHasEval && pe.pureIntendedCiHigh != null ? pe.pureIntendedCiHigh : '',
        pe ? pe.unwantedIndelReads : '',
        peHasEval ? pe.unwantedIndelPct : '',
        pe ? (pe.anyUnwantedIndelReads ?? pe.unwantedIndelReads) : '',
        peHasEval ? (pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct) : '',
        pe ? pe.unwantedSubReads : '',
        peHasEval ? pe.unwantedSubPct : '',
        peHasEval ? pe.pePurityPct : '',
        peHasEval && pe.editToIndelRatio != null ? pe.editToIndelRatio : '',
        pe && pe.hasScaffoldCheck ? (pe.scaffoldIncorpReads || 0) : '',
        peHasEval && pe.hasScaffoldCheck ? (pe.scaffoldIncorpPct || 0) : '',
        pe ? (pe.windowPad || 0) : '',
        ind ? ind.scopeLabel : '',
        indScope ? indScope.pureDeletionReads : '',
        indScope ? indScope.pureDeletionPct : '',
        indScope ? indScope.pureInsertionReads : '',
        indScope ? indScope.pureInsertionPct : '',
        indScope ? indScope.complexDelInsReads : '',
        indScope ? indScope.complexDelInsPct : '',
        indScope ? indScope.anyIndelPct : '',
        (sample.warnings || []).join('; ')
      ]);
    }
  }
  return toCsv(header, rows);
}

export function buildIndelEventsCsv(run, labelFor = (s) => s, scopeMode = 'scoped') {
  const header = [
    'site', 'sample', 'label', 'scope', 'event_type', 'start_pos', 'end_pos',
    'length_bp', 'sequence', 'canonical_label', 'is_intended',
    'reads', 'aligned_reads', 'percent', 'frame_class'
  ];
  const rows = [];
  for (const site of getRunSites(run)) {
    const targets = site.settings.targets || new Set();
    for (const sample of site.samples) {
      const ind = sample.qc.indelSummary || computeIndelBreakdownFromAlleles(sample, targets, site.settings.primeModel);
      const bucket = scopeMode === 'full' ? ind.full : ind.scoped;
      const scopeName = scopeMode === 'full' ? 'full_amplicon' : ind.scopeLabel;
      const combined = [...(bucket.topDeletions || []), ...(bucket.topInsertions || [])]
        .sort((a, b) => b.reads - a.reads);
      for (const ev of combined) {
        rows.push([
          site.siteName,
          sample.sample,
          labelFor(sample.sample),
          scopeName,
          ev.type,
          ev.position,
          ev.endPosition,
          ev.length,
          ev.sequence,
          ev.label,
          ev.isIntended ? 'true' : 'false',
          ev.reads,
          bucket.alignedReads,
          ev.pct,
          ev.length % 3 === 0 ? 'in-frame' : 'frameshift'
        ]);
      }
    }
  }
  return toCsv(header, rows);
}

// Legacy CSV builders (100% backward compatible for single-site; collision-safe for multi-site)
function legacyRowName(site, sample, run) {
  const fileName = sample.files && sample.files.length ? baseNameOf(sample.files[0]) : sample.sample;
  const sites = getRunSites(run);
  return sites.length > 1 ? `${String(site.siteName || 'site').trim()}__${fileName}` : fileName;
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
  const distinctRefs = new Set(sites.map((s) => s.reference)).size > 1;
  const namespaceCols = multiSite && distinctRefs;
  const colKey = (site, refBase, pos) => (namespaceCols ? `${site.siteName}:${refBase}${pos}` : `${refBase}${pos}`);
  const positionLabels = [];
  const seen = new Set();
  sites.forEach((site) => {
    for (let idx = 0; idx < site.reference.length; idx += 1) {
      const label = colKey(site, site.reference[idx] || 'N', idx + 1);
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
        countsByLabel.set(colKey(site, row.refBase, row.position), legacyPositionMutationReads(row));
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
    indelEventsTable: 'indel_events_table.csv',
    legacyMutationSummary: 'summary.mutations.csv',
    legacyPerPositionSummary: 'summary.nonX_per_pos.mutations.csv',
    qcReadCounts: 'qc_read_counts.csv',
    figureSvg: 'amplicon_mutation_heatmap.svg',
    figureSvgs: defaultFigureSvgs,
    figurePng: 'amplicon_mutation_heatmap.png',
    markdownReport: 'amplicon_run_report.md',
    htmlReport: 'amplicon_run_report.html'
  };
  const mergedOutputs = options.outputs ? { ...defaultOutputs, ...options.outputs } : { ...defaultOutputs };
  Object.keys(mergedOutputs).forEach((key) => {
    if (mergedOutputs[key] == null) delete mergedOutputs[key];
  });
  const payload = {
    engineVersion: ENGINE_VERSION,
    alignmentParams: ALIGNMENT_PARAMS,
    runName: run.runName,
    createdAt: run.createdAt instanceof Date ? run.createdAt.toISOString() : run.createdAt,
    displayedSite: displayed.siteName,
    routingMode: run.routingMode || 'all',
    indelEventsScope: options.indelScope || 'scoped',
    sampleNumberFilter: serializeSampleRange(run.sampleRange),
    totals: {
      sites: sites.length,
      sampleSiteAnalyses: run.qcRows.length,
      qcPassedReads: run.qcRows.reduce((sum, row) => sum + row.passedReads, 0),
      alignmentPassedReads: run.qcRows.reduce((sum, row) => sum + row.alignedReads, 0),
      lowIdentityReads: run.qcRows.reduce((sum, row) => sum + row.lowIdentityReads, 0),
      lowCoverageReads: run.qcRows.reduce((sum, row) => sum + (row.lowCoverageReads || 0), 0),
      maskedBases: run.qcRows.reduce((sum, row) => sum + (row.maskedBases || 0), 0),
      trimmedBases: run.qcRows.reduce((sum, row) => sum + (row.trimmedBases || 0), 0),
      maxEditPercent: Math.max(0, ...sites.map((site) => site.maxPercent))
    },
    outputs: mergedOutputs,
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
        trimQ: site.settings.trimQ || 0,
        minLen: site.settings.minLen,
        readLimit: hasFiniteReadLimit(site.settings.readLimit) ? site.settings.readLimit : 'all',
        minIdentity: site.settings.minIdentity,
        minCoverage: site.settings.minCoverage ?? 0.7,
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
  const hideLowDepth = !!options.hideLowDepth;
  const ctrlSample = options.controlSample
    ? site.samples.find((s) => s.sample === options.controlSample) || null
    : null;

  const settings = site.settings;
  const minDepth = Number(settings.minDepth) || 0;
  const targets = settings.targets || new Set();
  const displayRange = resolveDisplayRange(site, cropMode);
  const spacerRegion = normalizeRegion(settings.spacerRegion, site.reference.length);

  const cols = [];
  for (let pos = displayRange.start; pos <= displayRange.end; pos += 1) {
    cols.push({ position: pos, refBase: site.reference[pos - 1] });
  }
  const colIndexByPos = new Map(cols.map((c, idx) => [c.position, idx]));

  const effCellPct = (row) => {
    if (!ctrlSample) return row.percent;
    const ctrlRow = ctrlSample.positionRows[row.position - 1];
    return Math.max(0, row.percent - (ctrlRow ? ctrlRow.percent : 0));
  };
  const isCropped = displayRange.start > 1 || displayRange.end < site.reference.length;
  const effSampleMax = (sample) => {
    if (!ctrlSample && !isCropped) return sample.maxPercent;
    let best = 0;
    for (let i = 0; i < cols.length; i += 1) {
      const row = sample.positionRows[cols[i].position - 1];
      if (row) {
        const v = effCellPct(row);
        if (v > best) best = v;
      }
    }
    return best;
  };

  let samples = site.samples.slice();
  if (hideLowDepth && minDepth > 0) {
    const filtered = samples.filter((s) => (s.qc?.alignedReads || 0) >= minDepth);
    if (filtered.length) samples = filtered;
  }
  const effSiteMax = Math.max(0, ...samples.map((s) => effSampleMax(s)));
  const scaleMax = resolveHeatmapScaleMax({ ...site, maxPercent: effSiteMax }, options.scaleMax ?? 50);
  if (sortByMax) samples.sort((a, b) => effSampleMax(b) - effSampleMax(a));

  const panels = splitPanels(samples);
  const compact = panels.length > 1 || samples.length > 26;
  const cellW = compact ? (cols.length > 90 ? 7 : cols.length > 62 ? 9 : 13) : (cols.length > 90 ? 10 : 15);
  const rowH = compact ? 16 : 21;
  const displayLabelFor = (sample) => (
    ctrlSample && sample.sample === ctrlSample.sample ? `${labelFor(sample.sample)} (ctrl)` : labelFor(sample.sample)
  );
  const labelMaxUnits = compact ? 18 : 26;
  const maxLabelUnits = Math.max(8, ...samples.map((sample) => {
    const lbl = clipByDisplayWidth(displayLabelFor(sample), labelMaxUnits);
    let units = 0;
    for (const ch of lbl) units += ch.charCodeAt(0) > 0x7f ? 1.7 : 1;
    return units;
  }));
  const left = Math.min(260, Math.max(compact ? 124 : 162, Math.ceil(maxLabelUnits * (compact ? 6.8 : 7.4) + 22)));
  const right = 82;
  const top = 58;
  const bottom = spacerRegion ? 94 : 76;
  const gap = compact ? 24 : 0;
  const sequenceH = compact ? 28 : 34;
  const panelW = left + cols.length * cellW + right;
  const maxRows = Math.max(...panels.map((panel) => panel.length));
  const width = Math.max(820, panels.length * panelW + (panels.length - 1) * gap);
  const height = top + maxRows * rowH + sequenceH + bottom;
  const targetRanges = rangesFromPositions(Array.from(targets).filter((p) => p >= displayRange.start && p <= displayRange.end));
  const baseTitle = options.title || site.siteName;
  const scopeNote = isCropped ? ` (${displayRange.start}-${displayRange.end} bp)` : '';
  const fullTitle = ctrlSample ? `${baseTitle}${scopeNote} (Δ vs ${labelFor(ctrlSample.sample)})` : `${baseTitle}${scopeNote}`;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Amplicon mutation heatmap">`;
  svg += '<rect width="100%" height="100%" fill="#ffffff"/>';
  svg += '<style>.title{font:700 18px Inter,Arial,sans-serif;fill:#0f172a}.axis{font:700 11.5px Inter,Arial,sans-serif;fill:#0f172a}.row{font:600 11.5px Inter,Arial,sans-serif;fill:#0f172a}.base{font:700 11px Consolas,monospace;fill:#0f172a}.tiny{font:600 10px Inter,Arial,sans-serif;fill:#475569}.legend{font:700 12px Inter,Arial,sans-serif;fill:#0f172a}.spacer{font:700 11px Inter,Arial,sans-serif;fill:#157347}.tick{font:600 9.5px Inter,Arial,sans-serif;fill:#556476}</style>';
  svg += `<text x="${width / 2}" y="28" text-anchor="middle" class="title">${escapeHtml(fullTitle)}</text>`;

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
      const label = displayLabelFor(sample);
      const low = sample.qc.alignedReads < (settings.minDepth || 0);
      const sMax = effSampleMax(sample);
      svg += `<text x="${ox + left - 8}" y="${y + rowH * 0.72}" text-anchor="end" class="row">${escapeHtml(clipByDisplayWidth(label, labelMaxUnits))}</text>`;
      for (let colIndex = 0; colIndex < cols.length; colIndex += 1) {
        const col = cols[colIndex];
        const row = sample.positionRows[col.position - 1];
        const x = ox + left + colIndex * cellW;
        const pct = effCellPct(row);
        const ctrlPct = ctrlSample ? (ctrlSample.positionRows[row.position - 1]?.percent || 0) : 0;
        const fill = low ? '#e1e6ec' : heatColor(pct, scaleMax);
        const indelNote = row.indelReads > 0 && row.denominator
          ? `, Del ${formatPct(Math.min(100, row.deletionReads / row.denominator * 100), 2)}%, Ins ${formatPct(Math.min(100, row.insertionReads / row.denominator * 100), 2)}%`
          : '';
        const titleText = ctrlSample
          ? `${label} pos ${row.position} (${row.refBase}): ${formatPct(pct, 2)}% (raw ${formatPct(row.percent, 2)}% - ctrl ${formatPct(ctrlPct, 2)}%, ${row.displayReads}/${row.denominator}${indelNote})`
          : `${label} pos ${row.position} (${row.refBase}): ${formatPct(pct, 2)}% (${row.displayReads}/${row.denominator}${indelNote})`;
        svg += `<rect class="heat-cell" data-sample="${escapeHtml(sample.sample)}" data-pos="${row.position}" x="${x}" y="${y}" width="${cellW}" height="${rowH}" fill="${fill}" stroke="#000" stroke-width=".65" shape-rendering="crispEdges"><title>${escapeHtml(titleText)}</title></rect>`;
      }
      svg += `<text x="${ox + left + cols.length * cellW + 8}" y="${y + rowH * 0.72}" class="axis">${formatPct(sMax, 1)}%</text>`;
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

  const refStartX = left + sampleW + alleleW + 10;
  svg += `<text x="${left}" y="20" class="title">${escapeHtml(clipByDisplayWidth(`${site.siteName} (${range.start}-${range.end} bp)`, Math.floor((width - left - 30) / 7.5)))}</text>`;
  svg += `<text x="${refStartX - 8}" y="44" text-anchor="end" class="small">Ref.</text>`;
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
  svg += `<text x="${left + sampleW / 2}" y="${rowTop + bodyH / 2}" text-anchor="middle" dominant-baseline="middle" class="cell">${escapeHtml(clipByDisplayWidth(labelFor(sample.sample), 12.5))}</text>`;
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

    // Show left/right continuation markers if a deletion spans outside the displayed window
    const extendsLeft = (allele.edits || []).some((e) => e.type === 'deletion' && e.position < range.start && (e.endPosition || e.position) >= range.start);
    const extendsRight = (allele.edits || []).some((e) => e.type === 'deletion' && e.position <= range.end && (e.endPosition || e.position) > range.end);
    if (extendsLeft) {
      svg += `<text x="${refStartX - 7}" y="${midY}" class="del" font-size="8">&#9664;<title>Deletion continues upstream of pos ${range.start}</title></text>`;
    }
    if (extendsRight) {
      svg += `<text x="${refStartX + cells.length * charW + 1}" y="${midY}" class="del" font-size="8">&#9654;<title>Deletion continues downstream of pos ${range.end}</title></text>`;
    }

    // Insertion markers placed cleanly between reference coordinates with visible +N badge
    cells.forEach((cell, cIdx) => {
      if (cIdx === 0 && cell.insertionBefore) {
        const mx = refStartX - 0.25 * charW;
        const badge = `+${cell.insertionBefore.length}`;
        svg += `<text x="${mx}" y="${y + 8}" class="ins">^<title>ins${range.start - 1}${escapeHtml(cell.insertionBefore)}</title></text>`;
        svg += `<text x="${mx + 4.5}" y="${y + 7}" class="ins" font-size="7.5">${escapeHtml(badge)}</text>`;
      }
      if (!cell.insertionAfter) return;
      const mx = refStartX + (cIdx + 0.75) * charW;
      const badge = `+${cell.insertionAfter.length}`;
      svg += `<text x="${mx}" y="${y + 8}" class="ins">^<title>ins${cell.pos}${escapeHtml(cell.insertionAfter)}</title></text>`;
      svg += `<text x="${mx + 4.5}" y="${y + 7}" class="ins" font-size="7.5">${escapeHtml(badge)}</text>`;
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
  const baseCompTitle = clipByDisplayWidth(`${site.siteName} | ${labelFor(sample.sample)} Base Composition (${range.start}-${range.end} bp)`, Math.floor((width - left - right) / 7.8));
  svg += `<text x="${left}" y="26" class="t">${escapeHtml(baseCompTitle)}</text>`;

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
    if (idx === 0 || idx === rows.length - 1 || (row.position % 5 === 0 && idx >= 2 && idx <= rows.length - 3)) {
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
  const useScoped = options.scope === 'scoped' && sample.qc?.indelSummary?.hasScopedWindow;
  const indBucket = useScoped ? sample.qc.indelSummary.scoped : null;
  const distSource = indBucket ? (indBucket.indelDistribution || []) : (sample.indelDistribution || []);
  const denom = (indBucket ? indBucket.alignedReads : sample.qc.alignedReads) || 1;
  const bins = new Map();
  for (let s = -20; s <= 20; s += 1) {
    if (s !== 0) bins.set(s, 0);
  }
  let lt20 = 0;
  let gt20 = 0;
  let balancedZero = 0;
  for (const item of distSource) {
    if (item.size < -20) lt20 += item.reads;
    else if (item.size > 20) gt20 += item.reads;
    else if (item.size === 0) balancedZero += item.reads;
    else bins.set(item.size, (bins.get(item.size) || 0) + item.reads);
  }

  const ordered = [
    { label: '≤-21', size: -21, reads: lt20 },
    ...Array.from(bins.entries()).filter(([s]) => s < 0).map(([size, reads]) => ({ label: String(size), size, reads })),
    ...(balancedZero > 0 ? [{ label: '0 (bal)', size: 0, reads: balancedZero }] : []),
    ...Array.from(bins.entries()).filter(([s]) => s > 0).map(([size, reads]) => ({ label: String(size), size, reads })),
    { label: '≥+21', size: 21, reads: gt20 }
  ];
  const maxPct = Math.min(100, Math.max(5, Math.ceil(Math.max(0, ...ordered.map((b) => b.reads / denom * 100)) * 1.15)));

  const left = 58;
  const right = 24;
  const top = 56;
  const bottom = 52;
  const barW = 12;
  const gap = 3;
  const plotW = ordered.length * (barW + gap);
  const plotH = 180;
  const width = Math.max(660, left + plotW + right);
  const height = top + plotH + bottom;
  const anyIndels = indBucket ? indBucket.anyIndelReads : (sample.qc.anyIndelReads || 0);
  const fsReads = indBucket ? indBucket.frameshiftReads : (sample.qc.frameshiftIndelReads || 0);
  const fsText = anyIndels
    ? `, Frameshift ${formatPct(fsReads / anyIndels * 100, 1)}%`
    : '';
  const scopeTag = useScoped ? ` [${sample.qc.indelSummary.scopeMin}–${sample.qc.indelSummary.scopeMax} bp]` : '';
  const mainTitle = clipByDisplayWidth(`${site.siteName} | ${labelFor(sample.sample)} Indel Length Distribution${scopeTag}`, Math.floor((width - left - right) / 7.8));
  const subTitle = `${formatInt(anyIndels)} indel reads (${formatPct(anyIndels / denom * 100, 2)}% of aligned${fsText})`;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Indel size distribution">`;
  svg += '<rect width="100%" height="100%" fill="#ffffff"/>';
  svg += '<style>.t{font:700 14px Arial,sans-serif;fill:#18212b}.sub{font:600 11px Arial,sans-serif;fill:#5d6b78}.ax{font:700 10px Arial,sans-serif;fill:#5d6b78}.lg{font:700 11px Arial,sans-serif;fill:#18212b}</style>';
  svg += `<text x="${left}" y="22" class="t">${escapeHtml(mainTitle)}</text>`;
  svg += `<text x="${left}" y="39" class="sub">${escapeHtml(subTitle)}</text>`;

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
    const color = b.size < 0 ? '#b42318' : (b.size === 0 ? '#64748b' : '#2468b3');
    if (h > 0) {
      const barH = Math.max(1.5, h);
      const y = top + plotH - barH;
      svg += `<rect x="${x}" y="${y.toFixed(2)}" width="${barW}" height="${barH.toFixed(2)}" fill="${color}"><title>Indel ${b.label} bp: ${formatInt(b.reads)} (${formatPct(pct, 2)}%)</title></rect>`;
    }
    if (b.size === -21 || b.size === 21 || b.size === 0 || (b.size % 5 === 0 && Math.abs(b.size) <= 15)) {
      svg += `<text x="${x + barW / 2}" y="${top + plotH + 14}" text-anchor="middle" class="ax">${escapeHtml(b.label)}</text>`;
    }
  });

  svg += `<text x="${left + plotW / 2}" y="${height - 14}" text-anchor="middle" class="ax">Net indel size per read (bp: negative = deletion, positive = insertion)</text>`;
  svg += '</svg>';
  return svg;
}

export function buildDelInsProfileSvg(site, sample, options = {}) {
  if (!site || !sample) return '';
  const labelFor = options.labelFor || ((s) => s);
  const peWin = site.settings?.primeModel?.windowRange || null;
  const range = options.fullRange
    ? { start: 1, end: site.reference.length }
    : (peWin ? { start: Math.max(1, peWin.start), end: Math.min(site.reference.length, peWin.end) } : alleleReportRange(site, Number(options.padding) || 12));
  const rows = [];
  for (let p = range.start; p <= range.end; p += 1) {
    const r = sample.positionRows[p - 1];
    if (r) rows.push(r);
  }
  if (!rows.length) return '';

  const delPcts = rows.map((r) => (r.denominator ? Math.min(100, (r.deletionReads || 0) / r.denominator * 100) : 0));
  const insPcts = rows.map((r) => (r.denominator ? Math.min(100, (r.insertionReads || 0) / r.denominator * 100) : 0));
  const maxVal = Math.min(100, Math.max(5, Math.ceil(Math.max(0, ...delPcts, ...insPcts) * 1.15)));

  const left = 64;
  const right = 24;
  const top = 46;
  const halfH = 96;
  const midGap = 24;
  const bottom = 46;
  const barW = Math.max(6, Math.min(20, Math.floor(680 / rows.length)));
  const gap = rows.length > 60 ? 1 : 2;
  const plotW = rows.length * (barW + gap);
  const width = Math.max(660, left + plotW + right);
  const zeroDelY = top + halfH;
  const zeroInsY = zeroDelY + midGap;
  const height = zeroInsY + halfH + bottom;
  const targets = site.settings.targets || new Set();

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Deletion vs Insertion position profile">`;
  svg += '<rect width="100%" height="100%" fill="#ffffff"/>';
  svg += '<style>.t{font:700 14px Arial,sans-serif;fill:#18212b}.ax{font:700 10px Arial,sans-serif;fill:#5d6b78}.bx{font:700 9px Courier New,monospace;fill:#18212b}.lg{font:700 11px Arial,sans-serif;fill:#18212b}</style>';
  const diTitle = clipByDisplayWidth(`${site.siteName} | ${labelFor(sample.sample)} Deletion vs Insertion Profile (${range.start}-${range.end} bp)`, Math.floor((width - left - right) / 7.8));
  svg += `<text x="${left}" y="25" class="t">${escapeHtml(diTitle)}</text>`;

  // Grid lines for Deletion (upward) & Insertion (downward)
  [0, 0.5, 1].forEach((frac) => {
    const val = maxVal * frac;
    const dy = zeroDelY - frac * halfH;
    const iy = zeroInsY + frac * halfH;
    svg += `<line x1="${left}" y1="${dy.toFixed(1)}" x2="${left + plotW}" y2="${dy.toFixed(1)}" stroke="${frac === 0 ? '#94a3b8' : '#e2e8f0'}" stroke-width="1"/>`;
    svg += `<text x="${left - 8}" y="${(dy + 3).toFixed(1)}" text-anchor="end" class="ax">${formatPct(val, 1)}%</text>`;
    svg += `<line x1="${left}" y1="${iy.toFixed(1)}" x2="${left + plotW}" y2="${iy.toFixed(1)}" stroke="${frac === 0 ? '#94a3b8' : '#e2e8f0'}" stroke-width="1"/>`;
    if (frac > 0) svg += `<text x="${left - 8}" y="${(iy + 3).toFixed(1)}" text-anchor="end" class="ax">${formatPct(val, 1)}%</text>`;
  });

  rows.forEach((row, idx) => {
    const x = left + idx * (barW + gap);
    const dp = delPcts[idx];
    const ip = insPcts[idx];
    if (targets.has(row.position)) {
      svg += `<rect x="${x - 0.5}" y="${top}" width="${barW + 1}" height="${halfH * 2 + midGap}" fill="#fef2f2" opacity="0.65"/>`;
    }
    if (dp > 0) {
      const h = Math.max(1.5, (dp / maxVal) * halfH);
      svg += `<rect x="${x}" y="${(zeroDelY - h).toFixed(2)}" width="${barW}" height="${h.toFixed(2)}" fill="#b42318"><title>Pos ${row.position} (${escapeHtml(row.refBase)}) Deletion: ${formatInt(row.deletionReads)}/${formatInt(row.denominator)} (${formatPct(dp, 2)}%)</title></rect>`;
    }
    if (ip > 0) {
      const h = Math.max(1.5, (ip / maxVal) * halfH);
      svg += `<rect x="${x}" y="${zeroInsY.toFixed(2)}" width="${barW}" height="${h.toFixed(2)}" fill="#2468b3"><title>after Pos ${row.position} (${escapeHtml(row.refBase)}) Insertion: ${formatInt(row.insertionReads)}/${formatInt(row.denominator)} (${formatPct(ip, 2)}%)</title></rect>`;
    }
    if (barW >= 8) {
      svg += `<text x="${x + barW / 2}" y="${zeroDelY + 15}" text-anchor="middle" class="bx" fill="${targets.has(row.position) ? '#b42318' : '#334155'}">${escapeHtml(row.refBase)}</text>`;
    }
    const tickStep = rows.length > 80 ? 10 : 5;
    const edgeMinCols = Math.ceil(28 / Math.max(1, barW + gap));
    if (idx === 0 || idx === rows.length - 1 || (row.position % tickStep === 0 && idx >= edgeMinCols && idx <= rows.length - 1 - edgeMinCols)) {
      svg += `<text x="${x + barW / 2}" y="${zeroInsY + halfH + 15}" text-anchor="middle" class="ax">${row.position}</text>`;
    }
  });

  const ly = height - 16;
  svg += `<rect x="${left}" y="${ly - 9}" width="11" height="11" fill="#b42318" rx="2"/><text x="${left + 15}" y="${ly}" class="lg">Deletion % (top)</text>`;
  svg += `<rect x="${left + 140}" y="${ly - 9}" width="11" height="11" fill="#2468b3" rx="2"/><text x="${left + 155}" y="${ly}" class="lg">Insertion % (bottom)</text>`;
  svg += `<rect x="${left + 305}" y="${ly - 9}" width="11" height="11" fill="#fef2f2" stroke="#b42318" stroke-width="1" rx="2"/><text x="${left + 320}" y="${ly}" class="lg">Target / PE positions</text>`;
  svg += '</svg>';
  return svg;
}

export function buildPrimeOutcomeSummarySvg(site, options = {}) {
  if (!site || !site.samples || !site.samples.length) return '';
  const peSamples = site.samples.filter((s) => s.qc && s.qc.primeSummary);
  if (!peSamples.length) return '';
  const labelFor = options.labelFor || ((s) => s);
  const minDepth = Number(options.minDepth ?? site.settings?.minDepth ?? 0) || 0;
  const hideLowDepth = !!options.hideLowDepth;
  const maxRows = Number(options.maxRows || 0);

  let pool = hideLowDepth && minDepth > 0
    ? peSamples.filter((s) => (s.qc.alignedReads || 0) >= minDepth)
    : peSamples.slice();
  let filteredOutCount = peSamples.length - pool.length;
  let fallbackAllLow = false;
  if (!pool.length) {
    pool = peSamples.slice();
    filteredOutCount = 0;
    fallbackAllLow = hideLowDepth && minDepth > 0;
  }

  let ordered = options.sortByPure
    ? pool.slice().sort((a, b) => {
      const aLow = minDepth > 0 && (a.qc.alignedReads || 0) < minDepth ? 1 : 0;
      const bLow = minDepth > 0 && (b.qc.alignedReads || 0) < minDepth ? 1 : 0;
      if (aLow !== bLow) return aLow - bLow;
      return (b.qc.primeSummary.pureIntendedPct || 0) - (a.qc.primeSummary.pureIntendedPct || 0);
    })
    : pool;
  const totalInPool = ordered.length;
  if (maxRows > 0 && ordered.length > maxRows) {
    ordered = ordered.slice(0, maxRows);
  }

  const peLabelUnits = 24;
  const maxLabelUnits = Math.max(8, ...ordered.map((s) => {
    const lbl = clipByDisplayWidth(labelFor(s.sample), peLabelUnits);
    let u = 0;
    for (const ch of lbl) u += ch.charCodeAt(0) > 0x7f ? 1.7 : 1;
    return u;
  }));
  const compact = ordered.length > 32;
  const left = Math.min(230, Math.max(120, Math.ceil(maxLabelUnits * 7.2 + 24)));
  const barW = 340;
  const rightStatsW = 310;
  const right = 20;
  const hasSubtitle = filteredOutCount > 0 || fallbackAllLow || ordered.length < totalInPool;
  const top = hasSubtitle ? 70 : 56;
  const rowH = compact ? 19 : 26;
  const bottom = compact ? 62 : 46;
  const width = left + barW + rightStatsW + right;
  const height = top + ordered.length * rowH + bottom;
  const firstPe = ordered[0].qc.primeSummary;
  const winTag = firstPe.windowRange
    ? `Window ${firstPe.windowRange.start}-${firstPe.windowRange.end} bp (+/-${firstPe.windowRange.pad} bp)`
    : 'Full amplicon';

  const colors = {
    pure: '#0c5c78',
    intendedUnw: '#d97706',
    partial: '#7c3aed',
    unwIndel: '#b42318',
    unwSub: '#94a3b8'
  };

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Prime Editing efficiency summary">`;
  svg += '<rect width="100%" height="100%" fill="#ffffff"/>';
  svg += `<style>.t{font:700 14px Inter,Arial,sans-serif;fill:#0f172a}.sub{font:500 11px Inter,Arial,sans-serif;fill:#475569}.lbl{font:600 ${compact ? 10 : 11}px Inter,Arial,sans-serif;fill:#0f172a}.lbl-low{font:600 ${compact ? 10 : 11}px Inter,Arial,sans-serif;fill:#64748b}.ax{font:700 10px Inter,Arial,sans-serif;fill:#556476}.stat{font:600 ${compact ? 9.5 : 10.5}px Consolas,monospace;fill:#0f172a;white-space:pre}.stat-low{font:600 ${compact ? 9.5 : 10.5}px Consolas,monospace;fill:#64748b;white-space:pre}.inbar{font:700 ${compact ? 9 : 10}px Inter,Arial,sans-serif;fill:#ffffff}.lg{font:600 10.5px Inter,Arial,sans-serif;fill:#0f172a}</style>`;
  svg += `<text x="${left}" y="22" class="t">${escapeHtml(clipByDisplayWidth(`${site.siteName} | Prime Editing Efficiency (${winTag})`, Math.floor((width - left - right) / 7.8)))}</text>`;
  if (hasSubtitle) {
    const subParts = [];
    if (ordered.length < totalInPool) subParts.push(`Showing ${ordered.length} of ${totalInPool} eligible samples`);
    if (filteredOutCount > 0) subParts.push(`${filteredOutCount} sample(s) below ${formatInt(minDepth)}x hidden`);
    if (fallbackAllLow) subParts.push(`All ${peSamples.length} sample(s) below ${formatInt(minDepth)}x (showing all)`);
    svg += `<text x="${left}" y="38" class="sub">${escapeHtml(subParts.join(' | '))}</text>`;
  }
  svg += `<text x="${left + barW + 18}" y="${top - 10}" class="ax">Pure PE% | Unw Indel | Edit:Indel | n</text>`;

  // Vertical grid lines 0..100%
  [0, 25, 50, 75, 100].forEach((p) => {
    const gx = left + (p / 100) * barW;
    svg += `<line x1="${gx.toFixed(1)}" y1="${top}" x2="${gx.toFixed(1)}" y2="${top + ordered.length * rowH}" stroke="#e2e8f0" stroke-width="1"/>`;
    svg += `<text x="${gx.toFixed(1)}" y="${top - 6}" text-anchor="middle" class="ax">${p}%</text>`;
    if (compact) {
      svg += `<text x="${gx.toFixed(1)}" y="${top + ordered.length * rowH + 14}" text-anchor="middle" class="ax">${p}%</text>`;
    }
  });

  ordered.forEach((sample, idx) => {
    const pe = sample.qc.primeSummary;
    const isLow = minDepth > 0 && (sample.qc.alignedReads || 0) < minDepth;
    const y = top + idx * rowH;
    const barPad = compact ? 3 : 4;
    const barY = y + barPad;
    const barH = rowH - barPad * 2;
    const lbl = clipByDisplayWidth(labelFor(sample.sample), peLabelUnits);
    svg += `<text x="${left - 10}" y="${y + rowH * 0.67}" text-anchor="end" class="${isLow ? 'lbl-low' : 'lbl'}">${escapeHtml(lbl)}</text>`;
    svg += `<rect x="${left}" y="${barY}" width="${barW}" height="${barH}" fill="#f1f5f9" rx="2"/>`;

    const ciText = pe.pureIntendedCiLow != null && pe.pureIntendedCiHigh != null
      ? `95% CI ${formatPct(pe.pureIntendedCiLow, 2)}-${formatPct(pe.pureIntendedCiHigh, 2)}%, `
      : '';
    const segs = [
      { key: 'pure', pct: pe.pureIntendedPct || 0, label: `Pure Intended PE: ${formatPct(pe.pureIntendedPct, 2)}% (${ciText}${formatInt(pe.pureIntendedReads)}/${formatInt(pe.evaluableReads)})` },
      { key: 'intendedUnw', pct: pe.intendedWithUnwantedPct || 0, label: `Intended + Unwanted: ${formatPct(pe.intendedWithUnwantedPct, 2)}% (${formatInt(pe.intendedWithUnwantedReads)})` },
      { key: 'partial', pct: (pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0), label: `Partial Intended: ${formatPct((pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0), 2)}%` },
      { key: 'unwIndel', pct: pe.unwantedIndelPct || 0, label: `Unwanted Indel: ${formatPct(pe.unwantedIndelPct, 2)}% (${formatInt(pe.unwantedIndelReads)})` },
      { key: 'unwSub', pct: pe.unwantedSubPct || 0, label: `Unwanted Sub: ${formatPct(pe.unwantedSubPct, 2)}% (${formatInt(pe.unwantedSubReads)})` }
    ];
    let cx = left;
    const barOpacity = isLow ? ' opacity="0.38"' : '';
    for (const seg of segs) {
      if (seg.pct <= 0) continue;
      const w = Math.min(left + barW - cx, (seg.pct / 100) * barW);
      if (w <= 0) continue;
      svg += `<rect x="${cx.toFixed(2)}" y="${barY}" width="${w.toFixed(2)}" height="${barH}" fill="${colors[seg.key]}"${barOpacity}><title>${escapeHtml(lbl)} | ${escapeHtml(seg.label)}${isLow ? ' [Low depth]' : ''}</title></rect>`;
      if (seg.key === 'pure' && w >= 42 && !isLow) {
        svg += `<text x="${(cx + w / 2).toFixed(1)}" y="${barY + barH - (compact ? 3 : 5)}" text-anchor="middle" class="inbar">${formatPct(seg.pct, 1)}%</text>`;
      }
      cx += w;
    }

    const noEval = (pe.alignedReads || 0) > 0 && (pe.evaluableReads || 0) === 0;
    if (noEval) {
      svg += `<rect x="${left + barW / 2 - 96}" y="${barY + 1}" width="192" height="${Math.max(11, barH - 2)}" rx="3" fill="#ffffff" fill-opacity="0.92"/>`;
      svg += `<text x="${left + barW / 2}" y="${barY + barH - (compact ? 3 : 5)}" text-anchor="middle" class="lbl">0 evaluable (${formatInt(pe.uncoveredReads)} uncovered)</text>`;
    } else if (isLow) {
      svg += `<rect x="${left + barW / 2 - 64}" y="${barY + 1}" width="128" height="${Math.max(11, barH - 2)}" rx="3" fill="#ffffff" fill-opacity="0.92"/>`;
      svg += `<text x="${left + barW / 2}" y="${barY + barH - (compact ? 3 : 5)}" text-anchor="middle" class="lbl">low depth (n=${formatInt(pe.evaluableReads)})</text>`;
    }
    const anyIndelPctVal = pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct ?? 0;
    const ratioTxt = noEval
      ? 'N/A'
      : (pe.editToIndelRatio != null
        ? `${pe.editToIndelRatio >= 100 ? '>99' : pe.editToIndelRatio.toFixed(1)}x`
        : (pe.pureIntendedReads > 0 ? 'Inf' : '--'));
    const nTxt = formatInt(pe.evaluableReads ?? pe.alignedReads ?? 0);
    const statLine = noEval
      ? `  N/A |   N/A |   N/A | 0`
      : `${formatPct(pe.pureIntendedPct, 1).padStart(5)}% | ${formatPct(anyIndelPctVal, 1).padStart(5)}% | ${ratioTxt.padStart(5)} | ${nTxt}`;
    svg += `<text x="${left + barW + 18}" y="${y + rowH * 0.67}" class="${isLow ? 'stat-low' : 'stat'}" xml:space="preserve">${escapeHtml(statLine)}</text>`;
  });

  // Legend
  let lx = left;
  const ly = height - 16;
  [
    ['Pure PE', colors.pure],
    ['PE + Unw', colors.intendedUnw],
    ['Partial', colors.partial],
    ['Unw Indel', colors.unwIndel],
    ['Unw Sub', colors.unwSub]
  ].forEach(([text, col]) => {
    svg += `<rect x="${lx}" y="${ly - 9}" width="10" height="10" fill="${col}" rx="2"/>`;
    svg += `<text x="${lx + 14}" y="${ly}" class="lg">${text}</text>`;
    lx += text.length * 6.5 + 30;
  });

  svg += '</svg>';
  return svg;
}

// ---------------------------------------------------------------------------
// Reports (Markdown & Self-Contained HTML)
// ---------------------------------------------------------------------------

export function buildReport(run, activeSite, labelFor = (s) => s, options = {}) {
  const sites = getRunSites(run);
  const displayed = activeSite || sites[0];
  const settings = displayed.settings;
  const indelScopeMode = options.indelScope === 'full' ? 'full' : 'scoped';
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
    return summary.rows.map((row) => {
      const ciStr = row.denominator > 0
        ? (() => { const ci = wilsonCI95(row.expectedReads, row.denominator); return `${formatPct(row.percent, 3)}% (${formatPct(ci.pctLow, 2)}-${formatPct(ci.pctHigh, 2)}%)`; })()
        : 'N/A';
      return `| ${site.siteName} | ${row.sample} | ${summary.label} | ${row.expectedReads} | ${row.denominator} | ${ciStr} | ${row.topPosition ? `${row.topPosition.position} ${row.topPosition.refBase}, ${formatPct(row.topPosition.expectedEditPercent, 3)}%` : 'none'} |`;
    });
  });
  const bePurityRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const be = sample.qc.baseEditPurity;
    if (!be) return [];
    return `| ${site.siteName} | ${labelFor(sample.sample)} | ${be.label} | ${formatPct(be.expectedPurePct, 2)}% (${be.expectedPureReads}) | ${formatPct(be.expectedWithByproductPct, 2)}% (${be.expectedWithByproductReads}) | ${formatPct(be.byproductOnlyPct, 2)}% (${be.byproductOnlyReads}) | ${formatPct(be.productPurityPct, 2)}% |`;
  }));
  const primeRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const pe = sample.qc.primeSummary;
    if (!pe) return [];
    const ratio = pe.editToIndelRatio != null ? `${pe.editToIndelRatio.toFixed(1)}x` : (pe.pureIntendedReads > 0 ? '∞' : '--');
    const partialPct = (pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0);
    const partialReads = (pe.partialIntendedReads || 0) + (pe.partialIntendedWithUnwantedReads || 0);
    const anyUnwIndelPct = pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct ?? 0;
    const anyUnwIndelReads = pe.anyUnwantedIndelReads ?? pe.unwantedIndelReads ?? 0;
    const noEval = (pe.evaluableReads ?? pe.alignedReads) === 0;
    const pureCell = noEval
      ? `N/A (0)`
      : `${formatPct(pe.pureIntendedPct, 2)}% (${pe.pureIntendedCiLow != null && pe.pureIntendedCiHigh != null ? `${formatPct(pe.pureIntendedCiLow, 2)}-${formatPct(pe.pureIntendedCiHigh, 2)}%` : 'N/A'}, ${pe.pureIntendedReads})`;
    return `| ${site.siteName} | ${labelFor(sample.sample)} | ${pureCell} | ${noEval ? 'N/A' : `${formatPct(pe.intendedWithUnwantedPct, 2)}%`} (${pe.intendedWithUnwantedReads}) | ${noEval ? 'N/A' : `${formatPct(partialPct, 2)}%`} (${partialReads}) | ${noEval ? 'N/A' : `${formatPct(pe.unwantedIndelPct, 2)}%`} (${pe.unwantedIndelReads}) | ${noEval ? 'N/A' : `${formatPct(anyUnwIndelPct, 2)}%`} (${anyUnwIndelReads}) | ${noEval ? 'N/A' : `${formatPct(pe.unwantedSubPct, 2)}%`} (${pe.unwantedSubReads}) | ${noEval ? 'N/A' : `${formatPct(pe.pePurityPct, 1)}% (${ratio})`} | ${noEval ? 'N/A' : `${formatPct(pe.uneditedPct, 2)}%`} (${pe.uneditedReads}) | ${pe.uncoveredReads || 0} / ${pe.evaluableReads ?? pe.alignedReads} |`;
  }));
  const indelBreakdownRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const ind = sample.qc.indelSummary;
    if (!ind) return [];
    const sc = indelScopeMode === 'full' ? ind.full : ind.scoped;
    const scLabel = indelScopeMode === 'full' ? 'Full amplicon' : ind.scopeLabel;
    return `| ${site.siteName} | ${labelFor(sample.sample)} | ${scLabel} | ${formatPct(sc.pureDeletionPct, 2)}% (${sc.pureDeletionReads}) | ${formatPct(sc.pureInsertionPct, 2)}% (${sc.pureInsertionReads}) | ${formatPct(sc.complexDelInsPct, 2)}% (${sc.complexDelInsReads}) | ${formatPct(sc.anyIndelPct, 2)}% (${sc.anyIndelReads}) | ${formatPct(sc.frameshiftOfIndelPct, 1)}% |`;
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
    `- 3' Mott quality trimming: ${settings.trimQ ? `Q${settings.trimQ}` : 'off'}`,
    `- Minimum base Q masking: ${settings.minBaseQ ? `Q${settings.minBaseQ}` : 'off'}`,
    `- Minimum read length: ${settings.minLen} bp`,
    `- Read limit per sample: ${formatReadLimit(settings.readLimit)}`,
    `- Minimum alignment identity (gap-compressed): ${formatPct(settings.minIdentity * 100, 1)}%`,
    `- Minimum alignment coverage: ${formatPct((settings.minCoverage ?? 0.7) * 100, 1)}%`,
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
      '| site | sample | model | expected reads | covered target-position reads | current-target rate (Wilson 95% CI) | top expected position |',
      '| --- | --- | --- | ---: | ---: | ---: | --- |',
      ...expectedSummaryRows,
      ''
    ] : []),
    ...(bePurityRows.length ? [
      '## Base Editing Read-Level Product Purity',
      '',
      '| site | sample | edit | pure expected | expected + byproduct | byproduct only | product purity |',
      '| --- | --- | --- | ---: | ---: | ---: | ---: |',
      ...bePurityRows,
      ''
    ] : []),
    ...(primeRows.length ? [
      '## Prime Editing Read-Level Classification',
      '',
      '| site | sample | pure intended (Wilson 95% CI) | intended + unwanted | partial | unwanted indel only | any unwanted indel | unwanted sub | PE purity (Edit:Indel) | unedited WT | uncovered / evaluable |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...primeRows,
      ''
    ] : []),
    ...(indelBreakdownRows.length ? [
      '## Insertion & Deletion Read-Level Breakdown',
      '',
      '| site | sample | scope | pure deletion | pure insertion | del + ins | total indel | frameshift (% of indels) |',
      '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |',
      ...indelBreakdownRows,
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
    `- Reads were aligned with semi-global Gotoh affine-gap DP with canonical left-alignment and filtered at ${formatPct(settings.minIdentity * 100, 1)}% gap-compressed identity and ${formatPct((settings.minCoverage ?? 0.7) * 100, 1)}% non-N reference coverage; binomial intervals use Wilson 95% confidence bounds.`,
    '- Edit percentages use position-level non-N covered reads as the denominator; terminal no-coverage gaps are not counted as deletion edits.',
    '- Raw R1/R2 FASTQ files are paired 1-to-1 per lane and joined using Edgar & Flyvbjerg (2015) Bayesian Phred consensus with dovetail read-through trimming and narrow indel-tolerant overlap fallback.',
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
    return summary.rows.map((row) => {
      const ciCell = row.denominator > 0
        ? (() => { const ci = wilsonCI95(row.expectedReads, row.denominator); return `${formatPct(row.percent, 3)}% (${formatPct(ci.pctLow, 2)}-${formatPct(ci.pctHigh, 2)}%)`; })()
        : 'N/A';
      return htmlRow([
        site.siteName,
        row.sample,
        summary.label,
        formatInt(row.expectedReads),
        formatInt(row.denominator),
        ciCell,
        row.topPosition ? `${row.topPosition.position} ${row.topPosition.refBase}, ${formatPct(row.topPosition.expectedEditPercent, 3)}%` : 'none'
      ]);
    });
  }).join('');

  const bePurityRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const be = sample.qc.baseEditPurity;
    if (!be) return [];
    return htmlRow([
      site.siteName,
      labelFor(sample.sample),
      be.label,
      `${formatPct(be.expectedPurePct, 2)}% (${formatInt(be.expectedPureReads)})`,
      `${formatPct(be.expectedWithByproductPct, 2)}% (${formatInt(be.expectedWithByproductReads)})`,
      `${formatPct(be.byproductOnlyPct, 2)}% (${formatInt(be.byproductOnlyReads)})`,
      `${formatPct(be.productPurityPct, 2)}%`
    ]);
  })).join('');

  const primeSummaryRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const pe = sample.qc.primeSummary;
    if (!pe) return [];
    const evalReads = pe.evaluableReads ?? pe.alignedReads;
    const noEval = evalReads === 0;
    const ratio = noEval ? 'N/A' : (pe.editToIndelRatio != null ? `${pe.editToIndelRatio.toFixed(1)}x` : (pe.pureIntendedReads > 0 ? '∞' : '--'));
    const partialPct = (pe.partialIntendedPct || 0) + (pe.partialIntendedWithUnwantedPct || 0);
    const partialReads = (pe.partialIntendedReads || 0) + (pe.partialIntendedWithUnwantedReads || 0);
    const anyUnwIndelPct = pe.anyUnwantedIndelPct ?? pe.unwantedIndelPct ?? 0;
    const anyUnwIndelReads = pe.anyUnwantedIndelReads ?? pe.unwantedIndelReads ?? 0;
    const ciStr = pe.pureIntendedCiLow != null && pe.pureIntendedCiHigh != null
      ? `${formatPct(pe.pureIntendedCiLow, 2)}-${formatPct(pe.pureIntendedCiHigh, 2)}%, `
      : 'N/A, ';
    return htmlRow([
      site.siteName,
      labelFor(sample.sample),
      noEval ? 'N/A (0)' : `${formatPct(pe.pureIntendedPct, 2)}% (${ciStr}${formatInt(pe.pureIntendedReads)})`,
      noEval ? 'N/A' : `${formatPct(pe.intendedWithUnwantedPct, 2)}% (${formatInt(pe.intendedWithUnwantedReads)})`,
      noEval ? 'N/A' : `${formatPct(partialPct, 2)}% (${formatInt(partialReads)})`,
      noEval ? 'N/A' : `${formatPct(pe.unwantedIndelPct, 2)}% (${formatInt(pe.unwantedIndelReads)})`,
      noEval ? 'N/A' : `${formatPct(anyUnwIndelPct, 2)}% (${formatInt(anyUnwIndelReads)})`,
      noEval ? 'N/A' : `${formatPct(pe.unwantedSubPct, 2)}% (${formatInt(pe.unwantedSubReads)})`,
      noEval ? 'N/A' : `${formatPct(pe.pePurityPct, 1)}% (${ratio})`,
      noEval ? 'N/A' : `${formatPct(pe.uneditedPct, 2)}% (${formatInt(pe.uneditedReads)})`,
      `${formatInt(pe.uncoveredReads || 0)} / ${formatInt(evalReads)}`
    ]);
  })).join('');

  const indelScopeMode = options.indelScope === 'full' ? 'full' : 'scoped';
  const indelBreakdownRows = sites.flatMap((site) => site.samples.flatMap((sample) => {
    const ind = sample.qc.indelSummary;
    if (!ind) return [];
    const sc = indelScopeMode === 'full' ? ind.full : ind.scoped;
    const scLabel = indelScopeMode === 'full' ? 'Full amplicon' : ind.scopeLabel;
    return htmlRow([
      site.siteName,
      labelFor(sample.sample),
      scLabel,
      `${formatPct(sc.pureDeletionPct, 2)}% (${formatInt(sc.pureDeletionReads)})`,
      `${formatPct(sc.pureInsertionPct, 2)}% (${formatInt(sc.pureInsertionReads)})`,
      `${formatPct(sc.complexDelInsPct, 2)}% (${formatInt(sc.complexDelInsReads)})`,
      `${formatPct(sc.anyIndelPct, 2)}% (${formatInt(sc.anyIndelReads)})`,
      `${formatPct(sc.frameshiftOfIndelPct, 1)}%`
    ]);
  })).join('');

  const primeOutcomeSvg = sites.map((site) => {
    const svg = buildPrimeOutcomeSummarySvg(site, { labelFor });
    return svg ? `<div class="site-figure">${sites.length > 1 ? `<h3>${escapeHtml(site.siteName)}</h3>` : ''}${svg}</div>` : '';
  }).join('');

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
      const svg = buildSvgFigure(site, { ...options, controlSample: site.siteId === displayed.siteId ? options.controlSample : undefined, title: site.siteName });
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
    ${expectedSummaryRows ? `<section><h2>Expected Edit Summary</h2><table><thead><tr><th>site</th><th>sample</th><th>model</th><th>expected reads</th><th>covered target reads</th><th>current-target rate (Wilson 95% CI)</th><th>top expected position</th></tr></thead><tbody>${expectedSummaryRows}</tbody></table></section>` : ''}
    ${bePurityRows ? `<section><h2>Base Editing Read-Level Product Purity</h2><table><thead><tr><th>site</th><th>sample</th><th>edit</th><th>pure expected</th><th>expected + byproduct</th><th>byproduct only</th><th>product purity</th></tr></thead><tbody>${bePurityRows}</tbody></table></section>` : ''}
    ${primeOutcomeSvg ? `<section class="figure"><h2>Prime Editing Efficiency Summary</h2>${primeOutcomeSvg}</section>` : ''}
    ${primeSummaryRows ? `<section><h2>Prime Editing Read-Level Classification</h2><table><thead><tr><th>site</th><th>sample</th><th>pure intended (Wilson 95% CI)</th><th>intended + unwanted</th><th>partial</th><th>unwanted indel only</th><th>any unwanted indel</th><th>unwanted sub</th><th>PE purity (Edit:Indel)</th><th>unedited WT</th><th>uncovered / evaluable</th></tr></thead><tbody>${primeSummaryRows}</tbody></table></section>` : ''}
    ${indelBreakdownRows ? `<section><h2>Insertion &amp; Deletion Read-Level Breakdown</h2><table><thead><tr><th>site</th><th>sample</th><th>scope</th><th>pure deletion</th><th>pure insertion</th><th>del + ins</th><th>total indel</th><th>frameshift (% of indels)</th></tr></thead><tbody>${indelBreakdownRows}</tbody></table></section>` : ''}
    <section>
      <h2>Sample Summary</h2>
      <table><thead><tr><th>site</th><th>sample</th><th>label</th><th>QC-passed</th><th>aligned</th><th>low-identity</th><th>low-coverage</th><th>unique alleles</th><th>mean Q</th><th>mean identity</th><th>max edit</th><th>warnings</th></tr></thead><tbody>${sampleRows}</tbody></table>
    </section>
    <section>
      <h2>Methods &amp; Provenance</h2>
      <p class="note">Amplicon Analyzer v${ENGINE_VERSION}: Gotoh affine-gap semi-global alignment (match +${ALIGNMENT_PARAMS.match}, mismatch ${ALIGNMENT_PARAMS.mismatch}, gapOpen ${ALIGNMENT_PARAMS.gapOpen}, gapExtend ${ALIGNMENT_PARAMS.gapExtend}) with canonical left-alignment and Edgar &amp; Flyvbjerg (2015) Bayesian paired-end consensus. QC &amp; filter settings: min mean Q ${settings.minQ}, 3' Mott trim ${settings.trimQ ? `Q${settings.trimQ}` : 'off'}, base Q masking ${settings.minBaseQ ? `Q${settings.minBaseQ}` : 'off'}, min length ${settings.minLen} bp, read limit ${escapeHtml(formatReadLimit(settings.readLimit))}, min gap-compressed identity ${formatPct(settings.minIdentity * 100, 1)}%, min non-N coverage ${formatPct((settings.minCoverage ?? 0.7) * 100, 1)}%, drop N reads ${settings.dropN ? 'on' : 'off'}, auto-pair R1/R2 ${settings.autoPair !== false ? 'on' : 'off'}, min depth highlight ${settings.minDepth || 0}. Sample filter: ${escapeHtml(sampleRangeText)}.</p>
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
    'prime_window',
    'prime_scaffold',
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
      '', '', '', '', '', '', '', '', '',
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
      '', '', '', '', '', '',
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
      15,
      '',
      '',
      'unwanted',
      '', '', '', 'joined',
      'Prime editor mode separates intended edits (G16A) from unwanted edits with ±15 bp quantification window.'
    ],
    [
      'custom_window_site',
      DEMO_REF,
      '16,19,35',
      'custom',
      '', '', '', '', '', '', '', '', '', '', '', '', '',
      'all',
      '', '', '', 'raw',
      'Custom mode uses target_positions directly. Blank assay fields are ignored.'
    ]
  ];
  return toCsv(header, rows, false) + '\n';
}
