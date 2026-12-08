#!/usr/bin/env python3
"""按本站字段导出待补充的论文专属官方页和 DOI。"""
import csv
import json
from pathlib import Path
from urllib.parse import quote_plus

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site" / "data"
OUT = ROOT / "data_pipeline" / "link_review"


def main():
    papers = json.loads((SITE / "data.json").read_text(encoding="utf-8"))["papers"]
    details = {}
    for path in (SITE / "paper-details").glob("*.json"):
        details.update(json.loads(path.read_text(encoding="utf-8")))
    fields = ["paper_id", "序号", "会议", "年份", "论文标题", "作者", "现有论文专属页", "现有DOI", "会议列表页", "缺失字段", "DBLP检索", "GoogleScholar检索", "补充论文官方页", "补充DOI", "核验来源", "核验备注"]
    buckets = {"missing_official_page.csv": [], "missing_doi.csv": [], "missing_both.csv": []}
    for paper in papers:
        official, doi = paper.get("url", "").strip(), paper.get("doi", "").strip()
        if official and doi:
            continue
        detail = details.get(paper["id"], {})
        title = paper["title"]
        row = {"paper_id": paper["id"], "序号": detail.get("overview", {}).get("number", ""),
               "会议": paper["conference"], "年份": paper["year"], "论文标题": title,
               "作者": "; ".join(detail.get("authors", [])), "现有论文专属页": official,
               "现有DOI": doi, "会议列表页": paper.get("conference_url", ""),
               "缺失字段": "；".join(name for name, missing in (("论文专属官方页", not official), ("DOI", not doi)) if missing),
               "DBLP检索": "https://dblp.org/search?q=" + quote_plus(title),
               "GoogleScholar检索": "https://scholar.google.com/scholar?q=" + quote_plus(title)}
        if not official:
            buckets["missing_official_page.csv"].append(row)
        if not doi:
            buckets["missing_doi.csv"].append(row)
        if not official and not doi:
            buckets["missing_both.csv"].append(row)
    OUT.mkdir(exist_ok=True)
    for filename, rows in buckets.items():
        with (OUT / filename).open("w", encoding="utf-8-sig", newline="") as file:
            writer = csv.DictWriter(file, fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows)
        print(f"{filename}: {len(rows)}")


if __name__ == "__main__":
    main()
