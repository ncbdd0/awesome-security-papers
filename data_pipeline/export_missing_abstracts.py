#!/usr/bin/env python3
"""从站点当前详情导出摘要缺失与待核对的论文，不改动论文原始数据。"""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site" / "data"
OUT = ROOT / "data_pipeline" / "abstract_review"


def classify(detail):
    text = (detail.get("abstract") or "").strip()
    if not text:
        return "缺失", "摘要为空"
    if detail.get("abstract_original") is False or text.startswith("标题推断"):
        return "缺失", "标题推断，未收录原文摘要"
    if re.match(r"(?i)^(international audience|no description supplied|abstract not provided|contains fulltext|s\.\d)", text):
        return "缺失", "摘要字段为占位文字或页码"
    if len(text) < 110:
        return "待核对", "摘要过短，可能缺失或不完整"
    names = detail.get("authors") or []
    if len(names) >= 2 and text.casefold().startswith(names[0].casefold()) and names[1].casefold() in text[:350].casefold():
        return "待核对", "摘要开头疑似混入作者及单位"
    if re.match(r"(?i)^this paper is under embargo", text):
        return "待核对", "摘要开头包含历史 embargo 提示"
    return "", ""


def main():
    papers = json.loads((SITE / "data.json").read_text(encoding="utf-8"))["papers"]
    details = {}
    for path in (SITE / "paper-details").glob("*.json"):
        details.update(json.loads(path.read_text(encoding="utf-8")))
    OUT.mkdir(exist_ok=True)
    fields = ["paper_id", "序号", "会议", "年份", "论文标题", "DOI", "论文链接", "会议列表页", "摘要状态", "问题", "当前摘要来源", "当前摘要", "补充摘要", "补充来源", "核验备注"]
    rows = {"缺失": [], "待核对": []}
    for paper in papers:
        detail = details.get(paper["id"], {})
        state, reason = classify(detail)
        if not state:
            continue
        rows[state].append({"paper_id": paper["id"], "序号": detail.get("overview", {}).get("number", ""),
            "会议": paper["conference"], "年份": paper["year"], "论文标题": paper["title"],
            "DOI": paper.get("doi", ""), "论文链接": paper.get("url", ""),
            "会议列表页": paper.get("conference_url", ""), "摘要状态": state, "问题": reason,
            "当前摘要来源": detail.get("abstract_source", ""),
            "当前摘要": detail.get("abstract") or detail.get("artifact_description", "")})
    for state, name in (("缺失", "missing_abstracts.csv"), ("待核对", "suspect_abstracts.csv")):
        with (OUT / name).open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows[state])
        print(f"{state}: {len(rows[state])}")


if __name__ == "__main__":
    main()
