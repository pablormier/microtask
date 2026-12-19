---
id: 2026-01-02-092300-benchmark-architecture
title: Benchmark architecture · Schema & artifact flow (Graphviz DOT)
kind: note
priority: none
project: Folding Benchmark
topic: research/evaluation
created: '2026-01-02T09:00:00'
updated: '2026-01-05T09:30:00'
tags:
- benchmark
- architecture
- graphviz
---
Field-level dataflow and artifact dependencies for the folding benchmark. This note uses **Graphviz DOT** (`dot` and `neato`) for features that go beyond basic flowcharts: port-to-port record tables, nested clusters, semantic shapes, and spring-model homology graphs.

## Artifact & field-level dataflow (`dot`)

```dot
digraph BenchmarkArchitecture {
  rankdir=TB;
  compound=true;
  splines=spline;
  nodesep=0.5;
  ranksep=0.55;
  node [fontname="sans-serif", fontsize=11];
  edge [fontname="sans-serif", fontsize=10];

  subgraph cluster_inputs {
    label="1. Frozen Inputs";
    style="rounded,dashed";
    color="#3b82f6";
    bgcolor="#3b82f612";

    pdb [
      label="PDB Mirror\n(mmCIF)",
      shape=cylinder,
      style=filled,
      fillcolor="#dbeafe",
      color="#2563eb",
      fontcolor="#1e3a8a"
    ];

    manifest [
      shape=plain,
      label=<
        <TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="6" BGCOLOR="#ffffff">
          <TR><TD COLSPAN="2" BGCOLOR="#1d4ed8"><FONT COLOR="#ffffff"><B>  manifest.parquet  </B></FONT></TD></TR>
          <TR><TD ALIGN="LEFT"><FONT COLOR="#1b2230">target_id</FONT></TD><TD PORT="id" ALIGN="LEFT"><FONT COLOR="#475569">PK</FONT></TD></TR>
          <TR><TD ALIGN="LEFT"><FONT COLOR="#1b2230">split_fold</FONT></TD><TD PORT="split" ALIGN="LEFT"><FONT COLOR="#475569">enum</FONT></TD></TR>
          <TR><TD ALIGN="LEFT"><FONT COLOR="#1b2230">chain_len</FONT></TD><TD PORT="len" ALIGN="LEFT"><FONT COLOR="#475569">int</FONT></TD></TR>
          <TR><TD ALIGN="LEFT"><FONT COLOR="#1b2230">sha256</FONT></TD><TD PORT="hash" ALIGN="LEFT"><FONT COLOR="#475569">lock</FONT></TD></TR>
        </TABLE>
      >
    ];

    gate [
      label="Leakage\n< 30% id?",
      shape=diamond,
      style=filled,
      fillcolor="#fef3c7",
      color="#d97706",
      fontcolor="#78350f"
    ];

    pdb -> gate [label="MMseqs2"];
    gate -> manifest:id [label="pass", color="#15803d", fontcolor="#15803d", penwidth=1.6];
  }

  subgraph cluster_eval {
    label="2. Inference & Scoring";
    style="rounded,dashed";
    color="#16a34a";
    bgcolor="#16a34a12";

    worker [
      label="GPU Folding\nWorker",
      shape=component,
      style=filled,
      fillcolor="#e0e7ff",
      color="#4f46e5",
      fontcolor="#312e81"
    ];

    scores [
      shape=plain,
      label=<
        <TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="6" BGCOLOR="#ffffff">
          <TR><TD COLSPAN="2" BGCOLOR="#15803d"><FONT COLOR="#ffffff"><B>  per_target_scores  </B></FONT></TD></TR>
          <TR><TD PORT="id" ALIGN="LEFT"><FONT COLOR="#1b2230">target_id</FONT></TD><TD ALIGN="LEFT"><FONT COLOR="#475569">FK</FONT></TD></TR>
          <TR><TD PORT="tm" ALIGN="LEFT"><FONT COLOR="#1b2230">tm_score</FONT></TD><TD PORT="tm_out" ALIGN="LEFT"><FONT COLOR="#475569">float</FONT></TD></TR>
          <TR><TD PORT="plddt" ALIGN="LEFT"><FONT COLOR="#1b2230">mean_plddt</FONT></TD><TD PORT="cal_out" ALIGN="LEFT"><FONT COLOR="#475569">float</FONT></TD></TR>
        </TABLE>
      >
    ];

    worker -> scores:tm [label="TM-align", penwidth=1.6];
    worker -> scores:plddt [label="confidence", style=dashed];
  }

  readout [
    label="Lab Readout\n& Calibration",
    shape=note,
    style=filled,
    fillcolor="#dcfce7",
    color="#15803d",
    fontcolor="#14532d"
  ];

  manifest:split -> worker [label="batch", penwidth=1.6, color="#2563eb"];
  manifest:hash -> scores:id [label="verify lock", style=dotted, arrowhead=odot];
  pdb -> scores:tm [label="ground truth", style=dashed];
  scores:tm_out -> readout [label="macro avg", penwidth=1.6, color="#15803d"];
  scores:cal_out -> readout [label="reliability bins", style=dashed, color="#0d9488"];
}
```

## Homology neighborhood (`neato` spring layout)

Non-hierarchical force-directed layout highlighting why train/test targets must be clustered at 30% sequence identity before splitting:

```neato
graph HomologyClusters {
  overlap=false;
  splines=true;
  node [shape=ellipse, style=filled, fontname="sans-serif", fontsize=10];
  edge [fontname="sans-serif", fontsize=9, len=1.8];

  T101 [label="T101\n(train)", fillcolor="#dbeafe", color="#2563eb", fontcolor="#1e3a8a"];
  T104 [label="T104\n(train)", fillcolor="#dbeafe", color="#2563eb", fontcolor="#1e3a8a"];
  T109 [label="T109\n(train)", fillcolor="#dbeafe", color="#2563eb", fontcolor="#1e3a8a"];
  V201 [label="V201\n(val)",   fillcolor="#fef3c7", color="#d97706", fontcolor="#78350f"];
  V205 [label="V205\n(val)",   fillcolor="#dcfce7", color="#15803d", fontcolor="#14532d"];
  V208 [label="V208\n(val)",   fillcolor="#dcfce7", color="#15803d", fontcolor="#14532d"];

  T101 -- T104 [label=" 64%", penwidth=2.2, color="#2563eb"];
  T104 -- T109 [label=" 52%", penwidth=1.8, color="#2563eb"];
  T101 -- T109 [label=" 48%", penwidth=1.5, color="#2563eb"];
  T104 -- V201 [label=" 38% leak!", len=2.4, penwidth=2.0, style=dashed, color="#ef4444", fontcolor="#ef4444"];
  V205 -- V208 [label=" 58%", penwidth=2.0, color="#15803d"];
  T109 -- V205 [label=" 14%", len=2.1, style=dotted];
}
```
