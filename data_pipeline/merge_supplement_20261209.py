#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Merge 补充采集数据集_摘要与DOI官方页_20261209 into the site build inputs.

Inputs (copied under data_pipeline/supplement_20261209/):
  01_摘要补充/supplement_missing_abstracts.csv   (24, 12 filled)
  01_摘要补充/supplement_suspect_abstracts.csv   (370, 369 corrected)
  02_DOI与官方页补充/linkfill_mapping_supplement.csv (8048)

Outputs:
  data_pipeline/link_fixes_20261209.json   (paper_id -> doi/url overrides + sources)
  data_pipeline/abstract_fixes.json        (merged fixes; backup kept)
  data_pipeline/supplement_20261209/merge_report.json
"""
import csv, json, shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SUPP = HERE / "supplement_20261209"
DATASET = Path("/Users/quan/11/学界与工业界安全研究变化/数据集/01_D1_四大会论文主表/01_全球四大会论文主表.csv")
ABSTRACT_FIXES = HERE / "abstract_fixes.json"
LINK_FIXES = HERE / "link_fixes_20261209.json"

BAD_DOI_SOURCES = {"fail:URLError", "none", "unfindable", "verified_no_doi", ""}
BAD_DOI_PREFIX = ("fail", "none", "unfindable", "verified")


def read_csv(path):
    return list(csv.DictReader(open(path, encoding="utf-8-sig")))


def load_master():
    rows = read_csv(DATASET)
    return {r["paper_id"]: r for r in rows}


def main():
    master = load_master()
    report = {"generated_at": "2026-12-09", "source": "补充采集数据集_摘要与DOI官方页_20261209.zip"}

    # ---- DOI / official page overrides ----
    link_rows = read_csv(SUPP / "02_DOI与官方页补充" / "linkfill_mapping_supplement.csv")
    fixes = {}
    for r in link_rows:
        pid = r["paper_id"].strip()
        if pid not in master:
            continue
        m = master[pid]
        doi = r.get("补充DOI", "").strip()
        src = (r.get("DOI来源") or "").strip()
        url = r.get("补充官方页", "").strip()
        entry = {}
        if doi and src not in BAD_DOI_SOURCES and not src.lower().startswith(BAD_DOI_PREFIX):
            master_doi = m.get("DOI", "").strip()
            if not master_doi:
                entry["doi"] = doi
                entry["doi_source"] = src
                entry["doi_is_preprint"] = src.startswith("arxiv")
                entry["doi_note"] = (r.get("备注") or "").strip()[:160]
        if url:
            entry["url"] = url
            entry["url_source"] = (r.get("官方页来源") or "").strip() or "crossref"
        if entry:
            fixes[pid] = entry
    # 8 "missing both" rows may carry DOI/page that the mapping also has; keep the richest
    for r in read_csv(SUPP / "02_DOI与官方页补充" / "supplement_missing_both.csv"):
        pid = r["paper_id"].strip()
        if pid not in master:
            continue
        e = fixes.setdefault(pid, {})
        if r.get("补充DOI", "").strip() and "doi" not in e and not master[pid].get("DOI", "").strip():
            e["doi"] = r["补充DOI"].strip()
            e["doi_source"] = "missing_both_supplement"
            e["doi_is_preprint"] = False
        if r.get("补充论文官方页", "").strip() and "url" not in e:
            e["url"] = r["补充论文官方页"].strip()
            e["url_source"] = "missing_both_supplement"
    LINK_FIXES.write_text(json.dumps({"generated_at": "2026-12-09", "source": report["source"],
                                      "fixes": fixes}, ensure_ascii=False, indent=1), encoding="utf-8")
    report["link_fixes"] = {
        "total": len(fixes),
        "doi": sum(1 for v in fixes.values() if v.get("doi")),
        "url": sum(1 for v in fixes.values() if v.get("url")),
        "doi_preprint": sum(1 for v in fixes.values() if v.get("doi_is_preprint")),
        "doi_by_source": {},
        "url_by_source": {},
    }
    for v in fixes.values():
        if v.get("doi"):
            report["link_fixes"]["doi_by_source"][v["doi_source"]] = \
                report["link_fixes"]["doi_by_source"].get(v["doi_source"], 0) + 1
        if v.get("url"):
            report["link_fixes"]["url_by_source"][v["url_source"]] = \
                report["link_fixes"]["url_by_source"].get(v["url_source"], 0) + 1

    # ---- abstracts ----
    payload = json.loads(ABSTRACT_FIXES.read_text(encoding="utf-8"))
    af = payload.setdefault("fixes", {})
    bak = ABSTRACT_FIXES.with_suffix(".json.bak_20261209")
    if not bak.exists():
        shutil.copy2(ABSTRACT_FIXES, bak)

    def gate(pid):
        m = master.get(pid)
        if not m:
            return None
        return {"expected_title": m["论文标题"].strip(), "expected_year": int(float(m["年份"])),
                "expected_conference": m["会议"].strip(), "expected_doi": m.get("DOI", "").strip().lower()}

    def too_short(pid, text):
        """Skip corrections whose length is far below the existing full abstract (truncated crawl)."""
        old = (af.get(pid, {}) or {}).get("abstract") or master[pid].get("论文摘要") or ""
        old_real = master[pid].get("摘要是否原文", "").strip().lower() == "yes"
        if old_real and len(old) >= 300 and len(text) < 0.9 * len(old) - 100:
            return True
        return False

    added = updated = skipped = 0
    for r in read_csv(SUPP / "01_摘要补充" / "supplement_suspect_abstracts.csv"):
        pid = r["paper_id"].strip()
        if r.get("校正状态") != "已校正":
            skipped += 1
            continue
        text = (r.get("校正后摘要") or "").strip()
        if len(text) < 200:
            skipped += 1
            continue
        g = gate(pid)
        if not g:
            skipped += 1
            continue
        if too_short(pid, text):
            skipped += 1
            continue
        fix = {"abstract": text, "replace_existing": True,
               "source": "supplement_20261209_suspect_fix",
               "source_ref": (r.get("校正来源") or "").strip(),
               "source_url": (r.get("官方链接") or r.get("来源链接") or "").strip(),
               "note": (r.get("原问题") or "").strip()[:160],
               **g}
        if pid in af and (af[pid].get("abstract") or "").strip() == text:
            skipped += 1
            continue
        if pid in af:
            updated += 1
        else:
            added += 1
        af[pid] = fix

    for r in read_csv(SUPP / "01_摘要补充" / "supplement_missing_abstracts.csv"):
        pid = r["paper_id"].strip()
        if r.get("摘要状态") != "已补全":
            skipped += 1
            continue
        text = (r.get("补充摘要") or "").strip()
        if len(text) < 200:
            skipped += 1
            continue
        g = gate(pid)
        if not g:
            skipped += 1
            continue
        if too_short(pid, text):
            skipped += 1
            continue
        fix = {"abstract": text, "replace_existing": True,
               "source": "supplement_20261209_missing_fill",
               "source_ref": (r.get("补充来源") or "").strip(),
               "source_url": (r.get("论文链接") or "").strip(),
               "note": (r.get("核验备注") or "").strip()[:160],
               **g}
        if pid in af and (af[pid].get("abstract") or "").strip() == text:
            skipped += 1
            continue
        if pid in af:
            updated += 1
        else:
            added += 1
        af[pid] = fix

    payload["updated_at"] = "2026-12-09"
    ABSTRACT_FIXES.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    report["abstract_fixes"] = {"added": added, "updated": updated, "skipped": skipped,
                                "total_fixes": len(af)}

    (SUPP / "merge_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1),
                                            encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1)[:1200])


if __name__ == "__main__":
    main()
