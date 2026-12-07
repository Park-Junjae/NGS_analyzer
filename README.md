# Amplicon Analyzer (v2.2.1)

Amplicon Analyzer is a zero-dependency, 100% client-side static web application and Node.js CLI for amplicon NGS FASTQ QC, paired-end overlap consensus joining, Gotoh affine-gap & Dual-Reference Prime Editing alignment, separate Insertion / Deletion breakdown, Base Editing / TALED / Prime Editing quantification, and publication-ready figure export.

Open the live web app:

```text
https://park-junjae.github.io/NGS_analyzer/
```

## Key Features (v2.2)

- **Single-source core engine (`src/core.js`)**: Identical bioinformatics algorithms shared across the browser UI, Web Worker (`src/worker.js`), and Node.js CLI (`tools/amplicon-analyzer-benchmark.mjs`) — zero build step, zero browser/CLI drift.
- **Prime Editing Intended Insertion & Deletion Dual-Reference Engine (New in v2.2)**:
  - **Flank-anchored Dual-Reference alignment (`alignPrimeReferencePair` + `composeAlignments`)**: Recovers large intended PE insertions & deletions (`+1 bp` to `+300 bp`, `-1 bp` to `-300 bp`) and multi-base recodings without semi-global flank clipping, while guarding against mis-aligned NHEJ deletions via WT Gotoh score / coverage / identity gating and adjacent `D+I` collapse.
  - **Live PE Quantification Window (`±15 bp` UI default, editable live to `0 = full amplicon`)**: Isolates true PE outcomes from universal primer-oligo 1-bp synthesis deletions and distal SNPs (`50–100 bp` away), with automatic Wilson 95% CI, separate **Unwanted Indel (Only & Any)** vs **Unwanted Sub**, **PE Purity (`Pure PE / (Pure PE + Any Unwanted Indel)`)**, **Edit:Indel ratio**, and **3' RTT-adjacent pegRNA scaffold readthrough** detection.
  - **Publication Prime Editing Efficiency Summary SVG**: Horizontal stacked bar chart comparing `Pure PE`, `PE + Unw`, `Partial`, `Unw Indel`, and `Unw Sub` across all samples with `Pure PE% | Any Unw Indel% | Edit:Indel` stats.
- **Separate Deletion vs Insertion Analysis (New in v2.2)**:
  - Dedicated **`Deletion only`** and **`Insertion only`** heatmap signal modes.
  - **Read-Level Insertion & Deletion Breakdown** (scoped to Target/PE window or Full amplicon) reporting `Pure Del`, `Pure Ins`, `Del + Ins`, `Any Del`, `Any Ins`, `Total Indel`, `Frameshift %`, and `Del:Ins ratio`.
  - **Mirrored Deletion vs Insertion Position Profile SVG**, **Scoped Indel Length Distribution SVG**, **Top Deletion & Top Insertion Events** tables (flagging `[Intended]` edits), and **`indel_events_table.csv`** export.
- **macOS & Hidden System File Protection (New in v2.2)**: Automatically skips `__MACOSX/`, `._*` AppleDouble files, `.DS_Store`, `Thumbs.db`, `Desktop.ini`, and hidden dot-directories during folder upload and drag-and-drop.
- **Gotoh affine-gap semi-global alignment + canonical left-alignment**: Affine gap scoring (`match +2`, `mismatch -2`, `gapOpen -6`, `gapExtend -1`) with k-mer orientation pre-check, 9-mer/7-mer off-target fast-reject, automatic unbanded fallback on local error clusters, canonical homopolymer/repeat indel left-alignment, **gap-compressed identity**, and **70% default non-N reference coverage** (`minCoverage`).
- **Hardened FASTQ & Edgar–Flyvbjerg (2015) Bayesian paired-end consensus**: Supports **Illumina multi-member concatenated `.fastq.gz` & BGZF** natively in Chrome/Edge/Safari/Firefox (`openBrowserFastqStream`), UTF-8 BOM, wrapped multi-line records, Phred+64 auto-detection/conversion, optional **3' Mott quality trimming (`trimQ`)**, exact 1-to-1 per-lane R1/R2 pairing (`pairMateKey`), dovetail read-through adapter trimming (`offset <= 0`), and narrow banded `±3` overlap indel rescue.
- **Smart replicate-safe filename grouping, MAUND / IBS compatibility & Base Editing Product Purity**: Imports IBS/MAUND `run_align_mutations` Setting CSVs, exports legacy `summary.mutations.csv` & `summary.nonX_per_pos.mutations.csv`, computes Base Editing read-level purity + Wilson 95% CI across all 12 substitutions, and supports control background subtraction (`Bg: -<control>`) and one-click **`Download All (.zip)`**.

## Basic Use

1. Open the app at `https://park-junjae.github.io/NGS_analyzer/`.
2. Enter the site name and full reference amplicon sequence (or load a saved preset / Setting CSV).
3. Select the assay type (`Custom`, `Cas / CRISPR`, `TALE / TALEN`, or `Prime editor`) and click bases on the interactive ruler to toggle target positions.
4. Drag-and-drop FASTQ / FASTQ.GZ files, nested folders, or a Setting CSV onto the drop zone.
5. Verify inferred pairing, targets, and QC thresholds in Preflight. Leave `Read limit / sample` blank (or `0`) to process all reads.
6. Click **Run analysis** (executes asynchronously in a Web Worker with live reads/sec and ETA).
7. Inspect interactive charts, copy tables straight into Excel/Prism, or click **Download All (.zip)**.

## Inputs

| Input | Notes |
| --- | --- |
| `.fastq`, `.fq` | Plain FASTQ |
| `.fastq.gz`, `.fq.gz` | Gzip-compressed FASTQ (stream-decompressed in browser) |
| `.fastjoin`, `.fastqjoin`, `.fqjoin`, `.join`, `.extendedFrags.fastq(.gz)`, `.assembled.fastq(.gz)`, `.txt`, `.txt.gz` | Pre-joined FASTQ-style files (including gzip; takes precedence over raw R1/R2 for same sample) |
| Setting CSV | Modern single/multi-site CSV or legacy IBS/MAUND `run_align_mutations` Setting CSV (`pamStart`-anchored `--user_region_beg_offset`, automatic sample range) |

## Outputs

| Output | Contents |
| --- | --- |
| `<run>_bundle.zip` | One-click archive containing all CSVs, JSON summary, per-site heatmaps, and Markdown/HTML reports |
| `sample_summary.csv` | One row per sample-site: aligned depth, `read_limit_reached`, target max/mean/indel %, `A>G`/`T>C`/`C>T`/`G>A` target %, bystander max %, expected-edit top pos/ref/%, and Prime read-level % |
| `processed_mutation_table.csv` | Position-level counts (`ref_reads`, `substitution_reads`, `deletion_reads`, `insertion_reads`, `indel_reads`, `intended_edit_reads`, `unwanted_edit_reads`, `signal_mode`, `A/C/G/T/N`) |
| `target_window_table.csv` | Target-window subset of the mutation table |
| `substitution_matrix.csv` | Per-position substitution counts (`A/C/G/T`) and covered depth aggregated by reference base |
| `allele_spectrum_table.csv` | Unique aligned allele sequences, coverage, and canonical edit signatures |
| `indel_events_table.csv` | Per-sample top deletion & insertion events (position, size, sequence, intended flag, reads, %, frame class) |
| `prime_editing_summary[_<site>].svg/.png` | Horizontal stacked Prime Editing outcome summary across all samples with `Pure PE% \| Any Unw Indel% \| Edit:Indel` |
| `del_ins_profile_<site>_<sample>.svg/.png` | Mirrored Deletion % (top) vs Insertion % (bottom) per-position profile |
| `allele_report_<site>_<sample>.svg/.png` | Alignment-projected publication allele spectrum report |
| `base_composition_<site>_<sample>.svg/.png` | Stacked A/C/G/T/Del/Ins base composition chart across target window |
| `indel_distribution_<site>_<sample>.svg/.png` | Signed net-indel length distribution (`-20` to `+20 bp`, Target/PE window or Full amplicon) |
| `summary.mutations.csv` | Legacy-compatible C/G mutation outcome summary by sample |
| `summary.nonX_per_pos.mutations.csv` | Legacy-compatible per-position non-reference mutation counts |
| `qc_read_counts.csv` | Read count, QC filtering, coverage/identity exclusion, masked bases, and paired-end join summary |
| `amplicon_run_summary.json` | Engine version, Gotoh alignment parameters, site summaries, QC totals, and top edits |
| `amplicon_mutation_heatmap.svg/.png` | Full or window-cropped editable vector heatmap & PNGs |
| `amplicon_run_report.md` / `.html` | Reproducible Markdown and self-contained HTML reports |

## Validation & Automated Testing

Run the comprehensive 44-test ground-truth, Prime Dual-Reference, multiplexed routing, security, & independent Gotoh DP oracle fuzz test suite:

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
