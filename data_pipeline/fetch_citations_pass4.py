# -*- coding: utf-8 -*-
"""引用量四轮补齐（2026-12-05）：修复三轮 title.search 的双重编码问题。

三轮的 openalex_params 会对已 quote 的查询再 urlencode 一次（%20 -> %2520），
导致 title.search 全部空转。本轮直接传原始字符串交给 urlencode，并：
- 匹配阈值 ratio >= 0.95，年份允许 ±1（会议年 vs 在线年的差异）；
- 结果 via = "title_search_p4"。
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
API = "https://api.openalex.org"
KEY = "Cq7old6kDOq1LXf6fydurm"
SELECT = "id,doi,title,cited_by_count,publication_year,authorships"


def norm(text):
    text = re.sub(r"[^a-z0-9\u3400-\u9fff]+", " ", (text or "").lower())
    return re.sub(r"\s+", " ", text).strip()


def http_json(url, timeout=45):
    request = urllib.request.Request(url, headers={"User-Agent": "AwesomeSecPapers-citations/1.0 (mailto:quan@local)"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code in (404, 400):
                return {"results": []}
            if attempt == 4:
                raise
            time.sleep(2 * (attempt + 1))
        except Exception:
            if attempt == 4:
                raise
            time.sleep(2 * (attempt + 1))


def slim_authorships(work):
    result = []
    for a in work.get("authorships") or []:
        author = a.get("author") or {}
        raw_id = author.get("id")
        result.append({
            "author_id": raw_id.rsplit("/", 1)[-1] if isinstance(raw_id, str) else None,
            "name": author.get("display_name") or "",
            "position": a.get("author_position") or "",
            "corresponding": bool(a.get("is_corresponding")),
        })
    return result


def main():
    data = json.load(open(DATA, encoding="utf-8"))
    papers = data["papers"]
    payload = json.load(open(WORKS, encoding="utf-8"))
    works = payload["works"]
    remaining = [p for p in papers if p["id"] not in works]
    print(f"四轮目标：{len(remaining)} 篇 · {dict(Counter(p['conference'] for p in remaining))}", flush=True)
    added = 0
    for index, p in enumerate(remaining):
        stripped = re.sub(r"[^\w\s\u3400-\u9fff]", " ", p["title"])[:150]
        params = urllib.parse.urlencode({
            "api_key": KEY, "mailto": "quan@local",
            "filter": f"title.search:{stripped}",
            "select": SELECT, "per-page": 5,
        })
        try:
            page = http_json(f"{API}/works?{params}")
        except Exception as error:
            print(f"  查询失败 {p['id']}: {error}", flush=True)
            continue
        for work in page.get("results", []):
            ratio = SequenceMatcher(None, norm(p["title"]), norm(work.get("title"))).ratio()
            year = work.get("publication_year")
            if ratio >= 0.95 and (year is None or abs((year or 0) - p["year"]) <= 1):
                works[p["id"]] = {
                    "openalex_id": (work.get("id") or "").rsplit("/", 1)[-1],
                    "cited_by_count": int(work.get("cited_by_count") or 0),
                    "via": "title_search_p4",
                    "title": work.get("title") or "",
                    "authorships": slim_authorships(work),
                    "ratio": round(ratio, 3),
                }
                added += 1
                break
        if index % 40 == 0:
            print(f"  {index + 1}/{len(remaining)}，+{added}", flush=True)
        time.sleep(0.4)
    covered = len(works)
    print(f"\n四轮后覆盖 {covered} / {len(papers)} 篇（{covered / len(papers):.1%}）；本轮新增 {added}", flush=True)
    payload["works"] = works
    payload["papers_covered"] = covered
    payload["updated_at"] = date.today().isoformat()
    WORKS.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"已写回 {WORKS}", flush=True)


if __name__ == "__main__":
    main()
