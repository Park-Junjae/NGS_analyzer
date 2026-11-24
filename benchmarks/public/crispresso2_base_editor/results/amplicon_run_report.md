# CRISPResso2 EMX1 Base Editor Public FASTQ Benchmark

- Engine version: Amplicon Analyzer v2.0.0
- Created: 2026-11-24 20:59:45
- Sites: 1
- Sample-site analyses: 1
- QC-passed reads across site analyses: 25000
- Alignment-passed reads across site analyses: 24971
- Edit signal shown in heatmap: Base substitution (%)
- Displayed site at export: Primary site
- Sample number filter: all samples
- Minimum mean Q: 20
- Minimum base Q masking: off
- Minimum read length: 30 bp
- Read limit per sample: 25,000 reads/sample
- Minimum alignment identity: 80.0%
- Minimum alignment coverage: 25.0%
- Gotoh alignment scoring: match=+2, mismatch=-2, gapOpen=-6, gapExtend=-1
- Max edit percentage: 27.716%

## Site Summary

| site | reference bp | samples | QC-passed reads | alignment-passed reads | max per-base edit % | target positions |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Primary site | 238 | 1 | 25000 | 24971 | 27.716% | 135, 136, 137, 138, 139, 140, 141, 142, 143, 144 |

## Expected Edit Summary

| site | sample | model | expected reads | covered target-position reads | current-target rate | top expected position |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Primary site | emx1_base_editor | C>T | 12376 | 74913 | 16.520% | 136 C, 26.871% |

## Sample Summary

| site | sample | label | QC-passed reads | alignment-passed reads | low-identity excluded | low-coverage excluded | unique allele sequences | mean Q | mean identity | max per-base edit % | warnings |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Primary site | emx1_base_editor | emx1_base_editor | 25000 | 24971 | 27 | 2 | 3910 | 37.29 | 99.67% | 27.716% | low-identity reads excluded; low-coverage reads excluded |

## Notes

- Reads were aligned with semi-global Gotoh affine-gap DP with left-alignment normalization and filtered at 80.0% identity and 25.0% reference coverage.
- Edit percentages use position-level non-N covered reads as the denominator; terminal no-coverage gaps are not counted as deletion edits.
- Raw R1/R2 FASTQ files are grouped by sample name and joined by overlap consensus (including dovetail read-through trimming) when possible; unjoined pairs are reported in QC exports.
- Joined FASTQ files take precedence when raw and joined files are provided for the same sample to avoid double counting.
