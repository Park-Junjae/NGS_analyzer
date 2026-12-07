# CRISPResso2 EMX1 Base Editor Public FASTQ Benchmark

- Engine version: Amplicon Analyzer v3.0.0
- Created: 2026-12-07 17:59:23
- Sites: 1
- Sample-site analyses: 1
- QC-passed reads across site analyses: 25000
- Alignment-passed reads across site analyses: 24968
- Edit signal shown in heatmap: Base substitution (%)
- Displayed site at export: Primary site
- Sample number filter: all samples
- Minimum mean Q: 20
- 3' Mott quality trimming: off
- Minimum base Q masking: off
- Minimum read length: 30 bp
- Read limit per sample: 25,000 reads/sample
- Minimum alignment identity (gap-compressed): 80.0%
- Minimum alignment coverage: 70.0%
- Gotoh alignment scoring: match=+2, mismatch=-2, gapOpen=-6, gapExtend=-1
- Max edit percentage: 27.695%

## Site Summary

| site | reference bp | samples | QC-passed reads | alignment-passed reads | max per-base edit % | target positions |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Primary site | 238 | 1 | 25000 | 24968 | 27.695% | 135, 136, 137, 138, 139, 140, 141, 142, 143, 144 |

## Expected Edit Summary

| site | sample | model | expected reads | covered target-position reads | current-target rate (Wilson 95% CI) | top expected position |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Primary site | emx1_base_editor | C>T | 12365 | 74904 | 16.508% (16.24-16.78%) | 136 C, 26.854% |

## Base Editing Read-Level Product Purity

| site | sample | edit | pure expected | expected + byproduct | byproduct only | product purity |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Primary site | emx1_base_editor | C>T | 26.51% (6619) | 0.85% (211) | 1.45% (361) | 92.05% |

## Insertion & Deletion Read-Level Breakdown

| site | sample | scope | pure deletion | pure insertion | del + ins | total indel | frameshift (% of indels) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Primary site | emx1_base_editor | Target window +/-5 bp (130-149 bp) | 0.43% (107) | 0.10% (26) | 0.01% (3) | 0.54% (136) | 58.1% |

## Sample Summary

| site | sample | label | QC-passed reads | alignment-passed reads | low-identity excluded | low-coverage excluded | unique allele sequences | mean Q | mean identity | max per-base edit % | warnings |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Primary site | emx1_base_editor | emx1_base_editor | 25000 | 24968 | 21 | 11 | 3907 | 37.29 | 99.70% | 27.695% | low-identity reads excluded; low-coverage reads excluded |

## Notes

- Reads were aligned with semi-global Gotoh affine-gap DP with canonical left-alignment and filtered at 80.0% gap-compressed identity and 70.0% non-N reference coverage; binomial intervals use Wilson 95% confidence bounds.
- Edit percentages use position-level non-N covered reads as the denominator; terminal no-coverage gaps are not counted as deletion edits.
- Raw R1/R2 FASTQ files are paired 1-to-1 per lane and joined using Edgar & Flyvbjerg (2015) Bayesian Phred consensus with dovetail read-through trimming and narrow indel-tolerant overlap fallback.
- Joined FASTQ files take precedence when raw and joined files are provided for the same sample to avoid double counting.
