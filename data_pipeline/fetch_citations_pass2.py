# -*- coding: utf-8 -*-
"""引用量二轮补齐（2026-12-04）。

一轮（fetch_citations.py，OpenAlex）覆盖 5,817/8,049。二轮：
- 非 USENIX 剩余（NDSS/CCS/S&P）：OpenAlex title.search 逐篇（用户 key，量小）；
- USENIX 剩余：Semantic Scholar /paper/search（免费，限速 ~0.6s/次），标题相似 ≥0.90 且年份一致才采纳。
结果合并写入 openalex_works.json（via 标注来源），不写数据集。
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "site" / "data" / "data.json"
WORKS = HERE / "openalex_works.json"
API = "https://api.openalex.org"
KEY = "Cq7old6kDOq1LXf6fydurm"


def norm(text):
    text = re.sub(r"[^a-z0-9\u3400-\u9fff]+", " ", (text or "").lower())
    return re.sub(r"\s+", " ", text).strip()


def http_json(url, timeout=40):
    request = urllib.request.Request(url, headers={"User-Agent": "AwesomeSecPapers-citations/1.0 (mailto:quan@local)"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code in (404, 400):
                return {"results": []}
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))
        except Exception as error:
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))


def openalex_title_search(title):
    page = http_json(f"{API}/works?filter=title.search:{urllib.parse.quote(title)}&select=id,title,cited_by_count,authorships&per-page=3&api_key={KEY}")
    for work in page.get("results", []):
        if norm(work.get("title")) == norm(title):
            return work
    return None


def semantic_scholar_search(title, year):
    page = http_json("https://api.semanticscholar.org/graph/v1/paper/search?"
                     f"query={urllib.parse.quote(title[:180])}&limit=5"
                     "&fields=title,year,citationCount,externalIds")
    best, score = None, 0.0
    from difflib import SequenceMatcher
    for work in page.get("data") or []:
        ratio = SequenceMatcher(None, norm(title), norm(work.get("title"))).ratio()
        if ratio > score:
            best, score = work, ratio
    if best and score >= 0.90 and (best.get("year") in (None, year)):
        return best, score
    return None, score


def main():
    data = json.load(open(DATA, encoding="utf-8"))
    works = json.load(open(WORKS, encoding="utf-8"))["works"]
    papers = data["papers"]
    remaining = [p for p in papers if p["id"] not in works]
    print(f"二轮目标：{len(remaining)} 篇（{Counter(p['conference'] for p in remaining)}）", flush=True)

    added = Counter()
    # 1) 非 USENIX：OpenAlex title.search
    non_usenix = [p for p in remaining if p["conference"] != "USENIX Security"]
    for index, p in enumerate(non_usenix):
        work = openalex_title_search(p["title"])
        if work:
            authorships = []
            for a in work.get("authorships") or []:
                author = a.get("author") or {}
                raw_id = author.get("id")
                authorships.append({
                    "author_id": raw_id.rsplit("/", 1)[-1] if isinstance(raw_id, str) else None,
                    "name": author.get("display_name") or "",
                    "position": a.get("author_position") or "",
                    "corresponding": bool(a.get("is_corresponding")),
                })
            works[p["id"]] = {
                "openalex_id": (work.get("id") or "").rsplit("/", 1)[-1],
                "cited_by_count": int(work.get("cited_by_count") or 0),
                "via": "title_search_p2",
                "title": work.get("title") or "",
                "authorships": authorships,
            }
            added["openalex"] += 1
        if index % 20 == 0:
            print(f"  OpenAlex {index + 1}/{len(non_usenix)}，+{added['openalex']}", flush=True)
        time.sleep(0.12)

    # 2) Semantic Scholar（免费限速）：处理全部剩余论文，自适应节奏
    targets = [p for p in remaining if p["id"] not in works]
    print(f"S2 目标：{len(targets)} 篇", flush=True)
    slow_streak = 0
    for index, p in enumerate(targets):
        try:
            work, score = semantic_scholar_search(p["title"], p["year"])
            slow_streak = max(0, slow_streak - 1)
        except Exception as error:
            print(f"  S2 失败 {p['id']}: {error}", flush=True)
            work, score = None, 0
            slow_streak += 1
        if work:
            works[p["id"]] = {
                "openalex_id": None,
                "cited_by_count": int(work.get("citationCount") or 0),
                "via": "semantic_scholar",
                "title": work.get("title") or "",
                "authorships": [],
                "s2_id": (work.get("externalIds") or {}).get("CorpusId"),
                "ratio": round(score, 3),
            }
            added["semantic_scholar"] += 1
        if index % 50 == 0:
            print(f"  S2 {index + 1}/{len(targets)}，+{added['semantic_scholar']}", flush=True)
        time.sleep(0.9 + min(4.0, slow_streak * 1.5))

    covered = len(works) / len(papers)
    print(f"\n二轮后覆盖 {len(works)} / {len(papers)} 篇（{covered:.1%}）；本轮新增 {dict(added)}", flush=True)
    payload = json.load(open(WORKS, encoding="utf-8"))
    payload["works"] = works
    payload["papers_covered"] = len(works)
    payload["updated_at"] = "2026-12-04"
    WORKS.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"已写回 {WORKS}", flush=True)


if __name__ == "__main__":
    main()
