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

Current reproduced result (Amplicon Analyzer v2.0.0) with an 80% minimum alignment identity threshold and 25% minimum reference coverage threshold:

| Metric | Value |
| --- | ---: |
| QC-passed reads | 25,000 |
| Alignment-passed reads | 24,971 |
| Low-identity reads excluded | 27 |
| Low-coverage reads excluded | 2 |
| Alignment-passed unique reads | 3,910 |
| Mean alignment identity | 99.675% |
| Top target-window edit | C136, 27.716% substitution signal (26.871% C>T, 6,710/24,971) |
| Dominant substitution class | C>T, 12,881 substitution reads (0.794% of all covered C opportunities) |
