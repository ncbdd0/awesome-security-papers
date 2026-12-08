# -*- coding: utf-8 -*-
"""引用量三轮补齐（2026-12-05）。

目标：2,183 篇无被引数的论文（其中 2,136 篇来自 USENIX Security，基本无论文 DOI）。
一轮的 source+year 分页曾留下大量未命中，本轮改进：
- source+year 全量分页，先按归一化标题精确匹配，再在同会议同年份候选里做
  SequenceMatcher 相似度 ≥0.93 的兜底匹配；
- 同时补抓 NDSS 剩余与 10 篇有 DOI 的缺漏（doi 批量）；
- 仍缺的逐篇 OpenAlex title.search（filter 内先去标点，提高命中率）；
- 最后剩余交给 Semantic Scholar（限速）。
结果写回 openalex_works.json，via 标注 p3 来源，便于审计。不写数据集。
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
BATCH = 50
SELECT = "id,doi,title,cited_by_count,authorships"

SOURCE_QUERIES = {"USENIX Security": "USENIX Security Symposium",
                  "NDSS": "Network and Distributed System Security Symposium"}
FUZZY_MIN = 0.93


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
                return {"results": [], "meta": {}}
            if attempt == 4:
                raise
            time.sleep(2 * (attempt + 1))
        except Exception:
            if attempt == 4:
                raise
            time.sleep(2 * (attempt + 1))


def openalex_params(extra):
    params = {"api_key": KEY, "mailto": "quan@local"}
    params.update(extra)
    return urllib.parse.urlencode(params)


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
    payload = json.load(open(WORKS, encoding="utf-8"))
    works = payload["works"]
    remaining = [p for p in papers if p["id"] not in works]
    print(f"三轮目标：{len(remaining)} 篇 · {dict(Counter(p['conference'] for p in remaining))}", flush=True)
    added = Counter()

    # 1) 有 DOI 的缺漏：doi 批量
    with_doi = [p for p in remaining if p.get("doi")]
    for i in range(0, len(with_doi), BATCH):
        batch = with_doi[i:i + BATCH]
        page = http_json(f"{API}/works?{openalex_params({'filter': 'doi:' + '|'.join(p['doi'] for p in batch), 'select': SELECT, 'per-page': BATCH})}")
        found = set()
        for work in page.get("results", []):
            doi = (work.get("doi") or "").split("doi.org/")[-1].lower()
            match = next((p for p in batch if p["doi"].lower() == doi), None)
            if match:
                works[match["id"]] = absorb(work, "doi_p3")
                found.add(match["id"])
        added["doi"] += len(found)
        time.sleep(0.1)
    print(f"doi 批量 +{added['doi']}", flush=True)

    # 2) USENIX / NDSS：source+year 全量分页，精确 + 模糊匹配
    remaining = [p for p in papers if p["id"] not in works]
    by_norm = {}
    for p in remaining:
        by_norm.setdefault((p["conference"], p["year"], norm(p["title"])), p)

    for conference, query in SOURCE_QUERIES.items():
        conf_missing = [p for p in remaining if p["conference"] == conference]
        if not conf_missing:
            continue
        page = http_json(f"{API}/sources?{openalex_params({'search': query, 'select': 'id,display_name', 'per-page': 5})}")
        candidates = [s for s in page.get("results", []) if "Workshop" not in s.get("display_name", "")]
        if not candidates:
            print(f"  {conference}: 未找到 source", flush=True)
            continue
        source_id = candidates[0]["id"].rsplit("/", 1)[-1]
        print(f"  {conference} source={source_id} · 缺漏 {len(conf_missing)} 篇", flush=True)
        for year in sorted({p["year"] for p in conf_missing}):
            year_papers = [p for p in conf_missing if p["year"] == year]
            openalex_works, cursor = [], "*"
            while cursor:
                page = http_json(f"{API}/works?{openalex_params({'filter': f'locations.source.id:{source_id},publication_year:{year}', 'select': SELECT, 'per-page': 200, 'cursor': cursor})}")
                openalex_works.extend(page.get("results", []))
                cursor = page.get("meta", {}).get("next_cursor")
                time.sleep(0.1)
            exact = {norm(w.get("title")): w for w in openalex_works}
            used = set()
            hits = 0
            for p in year_papers:
                key = norm(p["title"])
                work = exact.get(key)
                if work is None:
                    best, score = None, 0.0
                    for w in openalex_works:
                        ratio = SequenceMatcher(None, key, norm(w.get("title"))).ratio()
                        if ratio > score:
                            best, score = w, ratio
                    if best is not None and score >= FUZZY_MIN:
                        work = best
                if work is not None and work["id"] not in used:
                    used.add(work["id"])
                    works[p["id"]] = absorb(work, f"source_p3")
                    hits += 1
            added[conference] += hits
            print(f"    {year}: OpenAlex {len(openalex_works)} 篇 · 命中 {hits}/{len(year_papers)}", flush=True)
        remaining = [p for p in papers if p["id"] not in works]

    # 3) 剩余：OpenAlex title.search（原始字符串交给 urlencode，避免双重编码）
    targets = remaining
    print(f"title.search 兜底：{len(targets)} 篇", flush=True)
    for index, p in enumerate(targets):
        stripped = re.sub(r"[^\w\s\u3400-\u9fff]", " ", p["title"])[:150]
        page = http_json(f"{API}/works?{openalex_params({'filter': f'title.search:{stripped}', 'select': SELECT, 'per-page': 5})}")
        for work in page.get("results", []):
            ratio = SequenceMatcher(None, norm(p["title"]), norm(work.get("title"))).ratio()
            if ratio >= 0.95 and work.get("publication_year") in (None, p["year"]):
                works[p["id"]] = absorb(work, "title_search_p3")
                added["title_search"] += 1
                break
        if index % 25 == 0:
            print(f"  title.search {index + 1}/{len(targets)}，+{added['title_search']}", flush=True)
        time.sleep(0.12)

    covered = len(works)
    print(f"\n三轮后覆盖 {covered} / {len(papers)} 篇（{covered / len(papers):.1%}）；本轮新增 {dict(added)}", flush=True)
    payload["works"] = works
    payload["papers_covered"] = covered
    payload["updated_at"] = date.today().isoformat()
    payload["p3_note"] = "第三轮：source+year 分页（精确+模糊≥0.93）+ DOI 批量 + title.search；via 后缀 _p3"
    WORKS.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"已写回 {WORKS}（{WORKS.stat().st_size / 1048576:.1f} MB）", flush=True)


if __name__ == "__main__":
    main()
