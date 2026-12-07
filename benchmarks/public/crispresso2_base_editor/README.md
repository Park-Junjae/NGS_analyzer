# CRISPResso2 EMX1 Base Editor Benchmark

This fixture uses the CRISPResso2 base-editor example FASTQ file and analyzes it with the Amplicon Analyzer CLI runner.

Source:

- CRISPResso2 examples: <https://docs.crispresso.com/latest/core/examples.html>
- FASTQ: <https://crispresso.com/static/demo/base_editor.fastq.gz>

Run:

```bash
node tools/amplicon-analyzer-benchmark.mjs benchmarks/public/crispresso2_base_editor/config.json
```

Outputs are written to `benchmarks/public/crispresso2_base_editor/results/`.

Current reproduced result (Amplicon Analyzer v2.2.0) with an 80% minimum gap-compressed alignment identity threshold and 70% minimum non-N reference coverage threshold:

| Metric | Value |
| --- | ---: |
| QC-passed reads | 25,000 |
| Alignment-passed reads | 24,968 |
| Low-identity reads excluded | 21 |
| Low-coverage reads excluded | 11 |
| Alignment-passed unique reads | 3,907 |
| Mean alignment identity | 99.695% |
| Top target-window edit | C136, 27.695% substitution signal (26.854% C>T, 6,705/24,968) |
| Base Editing read-level product purity (C>T, 135–144) | 92.05% (6,619 pure C>T, 211 C>T + byproduct, 361 byproduct only) |
| Dominant substitution class | C>T, 12,869 substitution reads (0.793% of all covered C opportunities) |
