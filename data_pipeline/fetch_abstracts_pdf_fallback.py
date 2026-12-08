# -*- coding: utf-8 -*-
"""NDSS 2016 论文 PDF 摘要提取兜底（2026-12-07）。

OpenAlex/S2/Crossref/NDSS 官网均无这些论文的摘要元数据，但官方 PDF 的首页
含 Abstract 段。用 pymupdf 抽取首页文本，定位 Abstract 与 Keywords/Introduction
边界，清洗后并入 abstract_fixes.json（仅处理尚未修复的论文）。
"""
from __future__ import annotations

import json
import re
import sys
import urllib.request
from pathlib import Path

import fitz  # pymupdf

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
OUT = HERE / "abstract_fixes.json"
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"}

MIN_LEN = 200
SPLIT = re.compile(
    r"\b(keywords|categories and subject descriptors|ccs concepts|index terms|"
    r"1\s+introduction|introduction\b|1\s+Introduction|general terms|permission to|"
    r"\d\s+introduction)\b", re.I)


def first_page_text(pdf_bytes):
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    text = doc[0].get_text("text")
    doc.close()
    return text


def extract_abstract(text):
    m = re.search(r"\bABSTRACT\b|\bAbstract\b", text)
    if not m:
        return ""
    rest = text[m.end():]
    # 首页可能分两栏，抽取命中位置后 3000 字符内找边界
    cut = SPLIT.search(rest[:3000])
    body = rest[:cut.start()] if cut else rest[:2000]
    body = re.sub(r"-\s*\n\s*", "", body)          # 断词连字符
    body = re.sub(r"\s+", " ", body).strip()
    return body


def main():
    data = json.load(open(OUT, encoding="utf-8"))
    fixes = data["fixes"]
    targets = set(json.load(open("/tmp/missing_abstract_ids.json")))
    remaining = sorted(targets - set(fixes))

    dataset_csv = Path("/Users/quan/11/学界与工业界安全研究变化/数据集/01_D1_四大会论文主表/01_全球四大会论文主表.csv")
    import csv
    pdf_urls = {}
    with open(dataset_csv, encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            pid = row["paper_id"].strip()
            if pid in remaining and row["论文链接"].strip().lower().endswith(".pdf"):
                url = row["论文链接"].strip()
                # 旧域名 wp.internetsociety.org 已 502，PDF 已迁至 ndss-symposium.org
                if "wp.internetsociety.org/ndss/wp-content" in url:
                    url = url.replace("http://wp.internetsociety.org/ndss/wp-content",
                                      "https://www.ndss-symposium.org/wp-content")
                    url = url.replace("https://wp.internetsociety.org/ndss/wp-content",
                                      "https://www.ndss-symposium.org/wp-content")
                    url = url.replace("/uploads/sites/25/", "/uploads/")
                pdf_urls[pid] = url

    fixed = 0
    for pid, url in sorted(pdf_urls.items()):
        if pid in fixes:
            continue
        try:
            req = urllib.request.Request(url, headers=UA)
            raw = urllib.request.urlopen(req, timeout=60).read()
            text = first_page_text(raw)
            abstract = extract_abstract(text)
            if len(abstract) >= MIN_LEN:
                fixes[pid] = {
                    "abstract": abstract,
                    "source": "conference_official",
                    "source_ref": "NDSS 官方论文 PDF（首页摘要段）",
                    "source_url": url,
                    "match": "pdf_extract",
                }
                fixed += 1
                print(f"OK {pid} len={len(abstract)} | {abstract[:90]}...")
            else:
                print(f"SKIP {pid}: abstract too short ({len(abstract)})")
        except Exception as exc:
            print(f"ERR {pid}: {type(exc).__name__}: {exc}")

    if fixed:
        data["generated_at"] = data.get("generated_at")
        tmp = OUT.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(OUT)
    print(f"DONE fixed={fixed}, total={len(fixes)}")


if __name__ == "__main__":
    main()
