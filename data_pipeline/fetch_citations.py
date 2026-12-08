# -*- coding: utf-8 -*-
"""为 8,049 篇论文抓取 OpenAlex 引用量与作者署名角色（2026-12-04）。

产出 data_pipeline/openalex_works.json（网站自建数据，不写入数据集）：
  paper_id -> { cited_by_count, openalex_id, via,
                authorships: [{author_id, name, position, corresponding}] }

策略：
- 有 DOI 的论文：filter=doi:A|B|...（每批 50）批量取 cited_by_count + authorships；
- USENIX Security / NDSS（无论文 DOI）：按 source+年份分页拉取，规范化标题匹配（限同会议同年）；
- 其余个别论文：title.search 逐篇兜底。
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter
from datetime import date
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "site" / "data" / "data.json"
OUT = HERE / "openalex_works.json"
API = "https://api.openalex.org"
KEY = "Cq7old6kDOq1LXf6fydurm"
BATCH = 50
SELECT = "id,doi,title,cited_by_count,authorships"


def get(path, params, timeout=60):
    params = dict(params)
    params["api_key"] = KEY
    params.setdefault("mailto", "quan@local")
    url = f"{API}{path}?{urllib.parse.urlencode(params)}"
    request = urllib.request.Request(url, headers={"User-Agent": "AwesomeSecPapers-citations/1.0 (mailto:quan@local)"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.load(response)
        except Exception as error:
            if attempt == 3:
                raise
            print(f"  retry {attempt + 1}: {error}", flush=True)
            time.sleep(2 * (attempt + 1))


def norm(text):
    text = re.sub(r"[^a-z0-9\u3400-\u9fff]+", " ", (text or "").lower())
    return re.sub(r"\s+", " ", text).strip()


def slim_authorships(work):
    result = []
    for a in work.get("authorships") or []:
        author = a.get("author") or {}
        result.append({
            "author_id": (author.get("id") or "").rsplit("/", 1)[-1] or None,
            "name": author.get("display_name") or "",
            "position": a.get("author_position") or "",
            "corresponding": bool(a.get("is_corresponding")),
        })
    return result


def absorb(work, via):
    return {
        "openalex_id": (work.get("id") or "").rsplit("/", 1)[-1],
        "cited_by_count": int(work.get("cited_by_count") or 0),
        "via": via,
        "title": work.get("title") or "",
        "authorships": slim_authorships(work),
    }


def main():
    data = json.load(open(DATA, encoding="utf-8"))
    papers = data["papers"]
    by_norm = {}
    for p in papers:
        by_norm.setdefault((p["conference"], p["year"], norm(p["title"])), p)

    works = {}
    requests_used = 0

    # 1) DOI 批量
    with_doi = [p for p in papers if p.get("doi")]
    print(f"DOI 批量：{len(with_doi)} 篇，每批 {BATCH}", flush=True)
    missing_after_doi = []
    for i in range(0, len(with_doi), BATCH):
        batch = with_doi[i:i + BATCH]
        doi_filter = "|".join(p["doi"] for p in batch)
        page = get("/works", {"filter": f"doi:{doi_filter}", "select": SELECT, "per-page": BATCH})
        requests_used += 1
        found = set()
        for work in page.get("results", []):
            doi = (work.get("doi") or "").split("doi.org/")[-1].lower()
            match = next((p for p in batch if p["doi"].lower() == doi), None)
            if match:
                works[match["id"]] = absorb(work, "doi")
                found.add(match["id"])
        missing_after_doi.extend(p for p in batch if p["id"] not in found)
        if (i // BATCH) % 10 == 0:
            print(f"  DOI 批次 {i // BATCH + 1}/{(len(with_doi) - 1) // BATCH + 1}，累计 {len(works)}", flush=True)
        time.sleep(0.1)
    print(f"DOI 命中 {len(works)} / {len(with_doi)}", flush=True)

    # 2) USENIX / NDSS 按 source+年份拉取（剩余无论文 DOI 的论文主要来自这两个会议）
    remaining = [p for p in papers if p["id"] not in works]
    by_conference = Counter(p["conference"] for p in remaining)
    print(f"剩余 {len(remaining)} 篇，会议分布 {dict(by_conference)}", flush=True)
    source_queries = {"USENIX Security": "USENIX Security Symposium",
                      "NDSS": "Network and Distributed System Security Symposium"}
    source_ids = {}
    for conference, query in source_queries.items():
        page = get("/sources", {"search": query, "select": "id,display_name", "per-page": 5})
        requests_used += 1
        candidates = [s for s in page.get("results", []) if "Workshop" not in s["display_name"]]
        if candidates:
            source_ids[conference] = candidates[0]["id"].rsplit("/", 1)[-1]
            print(f"  {conference} source = {source_ids[conference]} ({candidates[0]['display_name']})", flush=True)
        time.sleep(0.1)

    unmatched = []
    for conference, source_id in source_ids.items():
        conf_papers = [p for p in remaining if p["conference"] == conference]
        for year in sorted({p["year"] for p in conf_papers}):
            cursor = "*"
            while True:
                page = get("/works", {"filter": f"locations.source.id:{source_id},publication_year:{year}",
                                      "select": SELECT, "per-page": 200, "cursor": cursor})
                requests_used += 1
                results = page.get("results", [])
                for work in results:
                    key = (conference, year, norm(work.get("title")))
                    paper = by_norm.get(key)
                    if paper and paper["id"] not in works:
                        works[paper["id"]] = absorb(work, f"source_page")
                cursor = page.get("meta", {}).get("next_cursor")
                if not cursor or not results:
                    break
                time.sleep(0.1)
            print(f"  {conference} {year}: 累计 {len(works)}", flush=True)
        time.sleep(0.1)

    # 3) 逐篇兜底（title.search）
    still = [p for p in papers if p["id"] not in works]
    print(f"逐篇兜底：{len(still)} 篇", flush=True)
    for p in still[:120]:
        try:
            page = get("/works", {"filter": f"title.search:{p['title']}",
                                  "select": SELECT, "per-page": 3})
            requests_used += 1
        except Exception as error:
            print(f"  查询失败 {p['id']}: {error}")
            continue
        for work in page.get("results", []):
            if norm(work.get("title")) == norm(p["title"]) and work.get("cited_by_count") is not None:
                works[p["id"]] = absorb(work, "title_search")
                break
        time.sleep(0.12)

    covered = len(works) / len(papers)
    print(f"\n覆盖 {len(works)} / {len(papers)} 篇（{covered:.1%}），OpenAlex 请求 {requests_used} 次", flush=True)
    print("via 分布:", Counter(w["via"] for w in works.values()), flush=True)

    payload = {
        "generated_at": date.today().isoformat(),
        "source": "OpenAlex (api.openalex.org)",
        "papers_total": len(papers),
        "papers_covered": len(works),
        "works": works,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"已写入 {OUT}（{OUT.stat().st_size / 1048576:.1f} MB）", flush=True)


if __name__ == "__main__":
    main()
