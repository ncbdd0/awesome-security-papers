# -*- coding: utf-8 -*-
"""引用量五轮补齐（2026-12-05）：Semantic Scholar 兜底。

剩余 ~878 篇无被引数的论文主要是 USENIX 2016–2021（OpenAlex source 索引不全）
与 2025/2026（索引滞后）。OpenAlex 配额已耗尽，本轮用 Semantic Scholar
/paper/search 兜底：标题相似 ≥0.90 且年份 ±1 才采纳，2 秒间隔，429 退避。
结果 via = "semantic_scholar_p5"。
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "site" / "data" / "data.json"
WORKS = HERE / "openalex_works.json"


def norm(text):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\u3400-\u9fff]+", " ", (text or "").lower())).strip()


def http_json(url, timeout=30):
    request = urllib.request.Request(url, headers={"User-Agent": "AwesomeSecPapers-citations/1.0 (mailto:quan@local)"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code == 429:
                if attempt == 5:
                    raise RuntimeError("S2 rate limited")
                time.sleep(4 + attempt * 6)
                continue
            if error.code in (404, 400):
                return {"data": []}
            if attempt == 5:
                raise
            time.sleep(2 * (attempt + 1))
        except Exception:
            if attempt == 5:
                raise
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("unreachable")


def main():
    data = json.load(open(DATA, encoding="utf-8"))
    papers = data["papers"]
    payload = json.load(open(WORKS, encoding="utf-8"))
    works = payload["works"]
    remaining = [p for p in papers if p["id"] not in works]
    print(f"五轮目标：{len(remaining)} 篇 · {dict(Counter(p['conference'] for p in remaining))}", flush=True)
    added = 0
    consecutive_fail = 0
    for index, p in enumerate(remaining):
        if consecutive_fail >= 40:
            print("连续失败过多，判定服务不可用，提前结束。", flush=True)
            break
        query = urllib.parse.quote(p["title"][:180])
        url = ("https://api.semanticscholar.org/graph/v1/paper/search?"
               f"query={query}&limit=5&fields=title,year,citationCount,externalIds")
        try:
            page = http_json(url)
            consecutive_fail = 0
        except Exception as error:
            print(f"  查询失败 {p['id']}: {str(error)[:60]}", flush=True)
            consecutive_fail += 1
            continue
        best, score = None, 0.0
        for work in (page or {}).get("data") or []:
            ratio = SequenceMatcher(None, norm(p["title"]), norm(work.get("title"))).ratio()
            if ratio > score:
                best, score = work, ratio
        if best and score >= 0.90 and (best.get("year") is None or abs((best.get("year") or 0) - p["year"]) <= 1):
            works[p["id"]] = {
                "openalex_id": None,
                "cited_by_count": int(best.get("citationCount") or 0),
                "via": "semantic_scholar_p5",
                "title": best.get("title") or "",
                "authorships": [],
                "s2_id": (best.get("externalIds") or {}).get("CorpusId"),
                "ratio": round(score, 3),
            }
            added += 1
        if index % 50 == 0:
            print(f"  {index + 1}/{len(remaining)}，+{added}", flush=True)
        time.sleep(2.0)
    covered = len(works)
    print(f"\n五轮后覆盖 {covered} / {len(papers)} 篇（{covered / len(papers):.1%}）；本轮新增 {added}", flush=True)
    payload["works"] = works
    payload["papers_covered"] = covered
    payload["updated_at"] = date.today().isoformat()
    WORKS.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"已写回 {WORKS}", flush=True)


if __name__ == "__main__":
    main()
