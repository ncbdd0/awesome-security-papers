#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Apply the 2026-12-09 supplement to the external master dataset (in place, with backup).

Updates only: 论文摘要, 摘要来源, 摘要是否原文, DOI, 论文链接.
"""
import csv, shutil, json
from pathlib import Path
import pandas as pd

DATASET_DIR = Path("/Users/quan/11/学界与工业界安全研究变化/数据集/01_D1_四大会论文主表")
MASTER = DATASET_DIR / "01_全球四大会论文主表.csv"
BACKUP = DATASET_DIR / "01_全球四大会论文主表_更新前_20261209.bak.csv"
SUPP = Path(__file__).resolve().parent


def main():
    df = pd.read_csv(MASTER, encoding="utf-8-sig", dtype=str, keep_default_na=False)
    cols_before = list(df.columns)
    if not BACKUP.exists():
        shutil.copy2(MASTER, BACKUP)
    report = {"updated_abstracts": 0, "updated_doi": 0, "updated_url": 0, "skipped": 0,
              "rows": len(df)}

    # ---- abstracts (official crawl, 392 ok) ----
    off = pd.read_csv(SUPP / "01_摘要补充" / "abstracts_official.csv", encoding="utf-8-sig", dtype=str,
                      keep_default_na=False)
    abs_idx = df.set_index("paper_id")
    for _, r in off.iterrows():
        pid = r["paper_id"]
        text = (r.get("摘要") or "").strip()
        if r.get("状态") != "ok" or len(text) < 200 or pid not in abs_idx.index:
            report["skipped"] += 1
            continue
        i = abs_idx.index.get_loc(pid)
        if isinstance(i, slice) or hasattr(i, "__len__"):
            i = i[0]
        old = str(df.at[i, "论文摘要"]).strip()
        real = str(df.at[i, "摘要是否原文"]).strip().lower() == "yes"
        if real and len(old) >= 300 and len(text) < 0.9 * len(old) - 100:
            report["skipped"] += 1
            continue
        method = (r.get("提取方式") or "").strip()
        df.at[i, "论文摘要"] = text
        df.at[i, "摘要来源"] = "supplement_20261209:" + (method or "official")
        df.at[i, "摘要是否原文"] = "yes"
        if old != text:
            report["updated_abstracts"] += 1

    # ---- DOI / official page ----
    link = pd.read_csv(SUPP / "02_DOI与官方页补充" / "linkfill_mapping_supplement.csv",
                       encoding="utf-8-sig", dtype=str, keep_default_na=False)
    for _, r in link.iterrows():
        pid = r["paper_id"]
        if pid not in abs_idx.index:
            continue
        i = abs_idx.index.get_loc(pid)
        if isinstance(i, slice) or hasattr(i, "__len__"):
            i = i[0]
        doi = (r.get("补充DOI") or "").strip()
        src = (r.get("DOI来源") or "").strip()
        url = (r.get("补充官方页") or "").strip()
        if doi and not src.lower().startswith(("fail", "none", "unfindable", "verified")) \
                and not str(df.at[i, "DOI"]).strip():
            df.at[i, "DOI"] = doi
            report["updated_doi"] += 1
        if url and str(df.at[i, "论文链接"]).strip() != url:
            df.at[i, "论文链接"] = url
            report["updated_url"] += 1

    df.to_csv(MASTER, index=False, encoding="utf-8-sig")
    assert list(df.columns) == cols_before
    report["note"] = ("master updated in place; backup at " + BACKUP.name)
    Path(SUPP / "master_update_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1),
                                                        encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
