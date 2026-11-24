# Amplicon Analyzer (v2.1)

Amplicon Analyzer is a zero-dependency, 100% client-side static web application and Node.js CLI for amplicon NGS FASTQ QC, paired-end overlap consensus joining, Gotoh affine-gap alignment, Base Editing / TALED / Prime Editing mutation calling, and publication-ready figure export.

Open the live web app:

```text
https://park-junjae.github.io/NGS_analyzer/
```

## Key Features (v2.1)

- **Single-source core engine (`src/core.js`)**: Identical bioinformatics algorithms shared across the browser UI, Web Worker (`src/worker.js`), and Node.js CLI (`tools/amplicon-analyzer-benchmark.mjs`) — zero build step, zero browser/CLI drift.
- **Gotoh affine-gap semi-global alignment + canonical left-alignment**: Affine gap scoring (`match +2`, `mismatch -2`, `gapOpen -6`, `gapExtend -1`) with k-mer orientation pre-check, 9-mer off-target fast-reject (~3x speedup on multiplexed MiSeq runs), automatic unbanded fallback on local error clusters, canonical homopolymer/repeat indel left-alignment, **gap-compressed identity**, and **70% default non-N reference coverage** (`minCoverage`) to reject primer dimers and truncated misprimed PCR artifacts while keeping genuine internal deletions.
- **Hardened FASTQ & Edgar–Flyvbjerg (2015) Bayesian paired-end consensus**: Supports **Illumina multi-member concatenated `.fastq.gz` & BGZF** natively in Chrome/Edge/Safari/Firefox (`openBrowserFastqStream`, solving Chromium's `DecompressionStream` single-member limit), UTF-8 BOM, wrapped multi-line records, Phred+64 auto-detection/conversion, optional **3' Mott quality trimming (`trimQ`)**, exact 1-to-1 per-lane R1/R2 pairing (`pairMateKey`), BGI/Cutadapt `_[12]`/`-[12]` ID suffixes, dovetail read-through adapter trimming (`offset <= 0`), narrow banded `±3` overlap indel rescue, and max-entropy clamped Bayesian Phred consensus with equal-Q tie-`N` protection.
- **Smart replicate-safe filename grouping & MAUND / IBS compatibility**: Distinguishes explicit `R1`/`R2` pairs from single-end biological replicates (`WT_1`, `WT_2`, `WT_3`), recognizes `.extendedFrags`/`.assembled`/`.fastqjoin` joined files, imports IBS/MAUND row-based `run_align_mutations` Setting CSVs (exact `pamStart`-anchored `--user_region_beg_offset` on forward/reverse strands + automatic sample range inference), and exports legacy `summary.mutations.csv` & `summary.nonX_per_pos.mutations.csv`.
- **Base Editing Read-Level Product Purity & Wilson 95% CI**: Supports all 12 expected substitution types (`C>T`, `G>A`, `A>G`, `T>C`, plus all transversions), computes target-window read-level product purity (immune to distant primer-oligo 1-bp deletions), and reports **Wilson 95% confidence intervals** in the Cell Inspector, Overview, and Markdown/HTML reports.
- **Prime Editing event-level & read-level quantification**: Supports `delins`, MNPs, `61_63del`, reference-base mismatch warnings, composite multi-edit canonicalization, and mutually exclusive read-level outcomes (`Pure Intended PE`, `Intended + Unwanted`, `Partial Clean`, `Partial + Unwanted`, `Unwanted Only`, `Unedited WT`, plus `Uncovered` exclusion from `evaluableReads`).
- **Interactive workflow & publication-ready figure export**: Web Worker streaming gzip parser, interactive clickable reference sequence ruler, live per-site re-filtering without re-alignment, **control background subtraction (`Bg: -<control>`)** on full/window-cropped heatmaps with clickable cell inspector, live aligned Allele Report SVG, stacked Base Composition chart, signed Net-Indel Length Distribution (with `0 (bal)` & Frameshift %), Excel/Prism TSV clipboard copy, batch sample renaming, `localStorage` presets, and one-click **`Download All (.zip)`**.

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
| `substitution_matrix.csv` | Reference-to-observed substitution counts normalized across all covered positions of each reference base |
| `allele_spectrum_table.csv` | Unique aligned allele sequences, coverage, and canonical edit signatures |
| `allele_report_<site>_<sample>.svg/.png` | Alignment-projected publication allele spectrum report |
| `base_composition_<site>_<sample>.svg/.png` | Stacked A/C/G/T/Del/Ins base composition chart across target window |
| `indel_distribution_<site>_<sample>.svg/.png` | Signed indel length distribution (`-20` to `+20 bp`) |
| `summary.mutations.csv` | Legacy-compatible C/G mutation outcome summary by sample |
| `summary.nonX_per_pos.mutations.csv` | Legacy-compatible per-position non-reference mutation counts |
| `qc_read_counts.csv` | Read count, QC filtering, coverage/identity exclusion, masked bases, and paired-end join summary |
| `amplicon_run_summary.json` | Engine version, Gotoh alignment parameters, site summaries, QC totals, and top edits |
| `amplicon_mutation_heatmap.svg/.png` | Full or window-cropped editable vector heatmap & PNGs |
| `amplicon_run_report.md` / `.html` | Reproducible Markdown and self-contained HTML reports |

## Validation & Automated Testing

Run the comprehensive 30-test ground-truth, security, & independent Gotoh DP oracle fuzz test suite:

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
