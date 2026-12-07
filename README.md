# Amplicon Analyzer (v3.0.0)

Amplicon Analyzer is a zero-dependency, 100% client-side static web application and Node.js CLI for amplicon NGS FASTQ QC, paired-end overlap consensus joining, Gotoh affine-gap & Dual-Reference Prime Editing alignment, separate Insertion / Deletion breakdown, Base Editing / TALED / Prime Editing quantification, and publication-ready figure export.

Open the live web app:

```text
https://park-junjae.github.io/NGS_analyzer/
```

## Key Features (v3.0)

- **Redesigned Optical-Bench Workspace & Bilingual UI (`한국어 / EN`)**:
  - Clean split-pane layout (`index.html`, `src/styles.css`, `src/i18n.js`) with a pinned Run/Preflight footer, collapsible Advanced QC & Multi-site drawers, adaptive-height heatmap (auto-cropped & auto-fitted with zero clipping), and mobile `Setup | Results` switcher.
  - Instant `한국어 / EN` interface toggle while preserving canonical biochemical/bioinformatics terms (`Phred Q`, `A>G / T>C`, `Wilson 95% CI`, `TALE spacer`, `Indel`).
- **Wet-Lab Base Editing & TALED Upgrades**:
  - **Dual-strand `A>G+T>C` (TALED) & `C>T+G>A` (DdCBE)** expected-edit support in both heatmap signal (`Expected base edit`) and read-level Product Purity (eliminating false opposite-strand byproduct penalties).
  - **1-click Copy Target Matrix (Prism/Excel)**, **Peak target edit %** alongside pooled window %, **Control pinning** in Overview, **TALE spacer `1..N` coordinates** on an expandable interactive ruler, and **persistent 96-well sample labeling** (`SampleID [TAB] Label` paste preserved across re-runs).
- **Prime Editing & Indel Workflow Upgrades**:
  - **Dual-Reference alignment** (`+1` to `+300 bp`, `-1` to `-300 bp`) with **1-click SpCas9 WT / FE pegRNA scaffold presets** and **automatic candidate endogenous SNP detection** (`Mask pos X` one-click button in Overview).
  - **Fast multiplexed 9-mer prefilter** (`20x+` faster on 96-well multiplexed pools with bit-exact aligned read parity).
  - **Interactive Prime Efficiency SVG** with visible `n=` evaluable read counts, low-depth dimming (`<100x`), `Hide <minDepth` filter, `Pure PE %` sort, and `Top 24 / 48 / All` cap; **rich color-coded HTML allele strips** and inline `+N` insertion markers in `allele_report_*.svg`.
- **Excel-Safe Exports & Correctness Hardening**:
  - Automatic **UTF-8 BOM (`\uFEFF`)** and pure ASCII metadata on all downloaded & ZIP-packaged `.csv` files for clean opening in Windows Korean Excel.
  - Multi-site collision-safe `summary.nonX_per_pos.mutations.csv` + per-site legacy files in ZIP, strict Wilson 95% CI clamping (`0` lower bound at `k = 0`, `N/A` at `evaluableReads = 0`), and explicit labeling of Legacy substitution-only CSVs.

## Validation & Automated Testing

Run the comprehensive 48-test unit, oracle, Prime Dual-Reference, dual-strand TALED, security, and export test suite:

```text
node tools/test-suite.mjs
```

Run the public EMX1 CRISPResso2 FASTQ benchmark (25,000 reads):

```text
node tools/amplicon-analyzer-benchmark.mjs benchmarks/public/crispresso2_base_editor/config.json
```

Run the paired-end truth test:

```text
node tools/validate-paired-end.mjs
```

## Repository Layout

```text
.
|-- index.html
|-- src/
|   |-- core.js
|   |-- worker.js
|   |-- app.js
|   |-- i18n.js
|   |-- styles.css
|   `-- zip.js
|-- docs/
|   `-- user_guide.html
|-- benchmarks/
|   `-- public/
|       `-- crispresso2_base_editor/
|-- tools/
|   |-- amplicon-analyzer-benchmark.mjs
|   |-- validate-paired-end.mjs
|   `-- test-suite.mjs
`-- README.md
```
