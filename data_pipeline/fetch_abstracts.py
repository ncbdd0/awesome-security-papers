# -*- coding: utf-8 -*-
"""摘要补抓（2026-12-07）：为数据集中"标题推断"摘要的论文补抓真实摘要。

目标：主表摘要来源 = title_inference 的论文（801 篇），来源优先级：
  1. top4 KB 快照（sihatafnan.github.io/top4，2018-2026 NDSS/S&P、2018-2025 USENIX/CCS），
     按归一化标题 + 会议 + 年份匹配，ratio >= 0.90；
  2. OpenAlex 批量按已知 openalex_id / DOI 取 abstract_inverted_index；
  3. USENIX 官网论文页抓取（/presentation/ URL，field-paper-description 字段）；
  4. Semantic Scholar 按 DOI 兜底（ACM 2026 等被 OpenAlex 漏收的论文）；
  5. OpenAlex title.search（ratio >= 0.95，年份 ±1）；
  6. Semantic Scholar title.search（ratio >= 0.90，年份 ±1）。

结果写 data_pipeline/abstract_fixes.json（网站自建数据，不改数据集），
由 build_data.py 合并：仅替换 abstract_source=title_inference 的论文。
支持断点续跑：已存在的 fixes 不重抓（--force 全部重来）。
"""
from __future__ import annotations

import csv
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from difflib import SequenceMatcher
from html import unescape
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
DATASET = Path("/Users/quan/11/学界与工业界安全研究变化/数据集")
DATASET_CSV = DATASET / "01_D1_四大会论文主表" / "01_全球四大会论文主表.csv"
KB_DIR = HERE / "top4_kb"
WORKS = HERE / "openalex_works.json"
OUT = HERE / "abstract_fixes.json"

API_OA = "https://api.openalex.org"
API_S2 = "https://api.semanticscholar.org/graph/v1"
KEY = "Cq7old6kDOq1LXf6fydurm"
UA = "AwesomeSecPapers-abstracts/1.0 (mailto:quan@local)"

VENUE_KEYS = {"USENIX Security": "kb_uss", "NDSS": "kb_ndss", "IEEE S&P": "kb_sp", "ACM CCS": "kb_ccs"}
FUZZY_KB = 0.90
FUZZY_OA = 0.95
FUZZY_S2 = 0.90
MIN_ABSTRACT_LEN = 80
OA_INTERVAL = 0.15
S2_INTERVAL = 1.6
USENIX_INTERVAL = 0.4

BAD_ABSTRACT = re.compile(r"^\s*(no abstract|abstract not available|n/?a)\b", re.I)


def norm(text):
    text = re.sub(r"[^a-z0-9\u3400-\u9fff]+", " ", (text or "").lower())
    return re.sub(r"\s+", " ", text).strip()


def ratio(a, b):
    return SequenceMatcher(None, norm(a), norm(b)).ratio()


def http_get(url, timeout=45, retries=5):
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code in (404, 400):
                return None
            if attempt == retries - 1:
                print(f"    HTTP {error.code} giving up: {url[:100]}")
                return None
            time.sleep(2 * (attempt + 1))
        except Exception as exc:
            if attempt == retries - 1:
                print(f"    {type(exc).__name__} giving up: {url[:100]}")
                return None
            time.sleep(2 * (attempt + 1))
    return None


def http_json(url, timeout=45, retries=5):
    raw = http_get(url, timeout=timeout, retries=retries)
    if raw is None:
        return None
    try:
        return json.loads(raw.decode("utf-8", "ignore"))
    except Exception:
        return None


def clean_abstract(text):
    text = unescape((text or "")).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    # USENIX 页面可能保留 embargo 前言（"...released to the public on ... --> 真实摘要"）
    if "embargo" in text.lower() and "-->" in text:
        text = text.split("-->", 1)[1].strip()
    if len(text) < MIN_ABSTRACT_LEN or BAD_ABSTRACT.match(text):
        return ""
    return text


def recon_openalex(inv):
    if not inv:
        return ""
    pos = {}
    for word, idxs in inv.items():
        for i in idxs:
            pos[i] = word
    return " ".join(pos[i] for i in sorted(pos))


def load_targets():
    """主表中摘要来源=title_inference 的论文。"""
    targets = {}
    with open(DATASET_CSV, encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            if row["摘要来源"].strip() != "title_inference":
                continue
            pid = row["paper_id"].strip()
            targets[pid] = {
                "title": row["论文标题"].strip(),
                "conference": row["会议"].strip(),
                "year": int(row["年份"]),
                "doi": row["DOI"].strip(),
                "url": row["论文链接"].strip(),
            }
    return targets


def load_fixes():
    if OUT.exists() and "--force" not in sys.argv:
        data = json.load(open(OUT, encoding="utf-8"))
        print(f"  断点续跑：已有 {len(data.get('fixes', {}))} 条修复")
        return data
    return {"generated_at": None, "note": "title_inference 论文真实摘要补抓", "fixes": {}}


def save_fixes(data):
    data["generated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(OUT)


def match_top4_kb(targets, missing):
    """Phase 1：top4 KB 快照按 标题+会议+年份 匹配。"""
    kb_index = {}
    for venue, fname in VENUE_KEYS.items():
        path = KB_DIR / f"{fname}.json"
        if not path.exists():
            print(f"  缺少快照 {path}，跳过")
            continue
        kb_data = json.load(open(path, encoding="utf-8"))
        by_year = {}
        for p in kb_data.get("papers", []):
            if not (p.get("abstract") or "").strip():
                continue
            by_year.setdefault(p.get("year"), []).append(p)
        kb_index[venue] = by_year

    fixed = 0
    still = []
    for pid in missing:
        t = targets[pid]
        by_year = kb_index.get(t["conference"], {})
        candidates = by_year.get(t["year"], [])
        if not candidates:
            # KB 年份边界宽松 ±1（会议年 vs 官网在线年差异）
            for dy in (-1, 1):
                candidates.extend(by_year.get(t["year"] + dy, []))
        if not candidates:
            still.append(pid)
            continue
        n_title = norm(t["title"])
        exact = [p for p in candidates if norm(p["title"]) == n_title]
        pick = None
        if len(exact) == 1:
            pick = exact[0]
        elif len(exact) > 1:
            # 同标题同年多篇：比作者重合度，无作者信息则放弃
            still.append(pid)
            continue
        else:
            best, best_r = None, 0.0
            for p in candidates:
                r = ratio(t["title"], p["title"])
                if r > best_r:
                    best, best_r = p, r
            if best is not None and best_r >= FUZZY_KB:
                pick = best
        if pick is None:
            still.append(pid)
            continue
        abstract = clean_abstract(pick.get("abstract"))
        if not abstract:
            still.append(pid)
            continue
        data["fixes"][pid] = {
            "abstract": abstract,
            "source": "top4_kb",
            "source_ref": "sihatafnan.github.io/top4 (Security Knowledge Base)",
            "source_url": pick.get("url") or "",
            "match": "kb_title_year",
            "match_ratio": round(ratio(t["title"], pick["title"]), 4),
            "s2_id": pick.get("s2"),
        }
        fixed += 1
    print(f"  Phase1 top4 KB: fixed={fixed}, remaining={len(still)}")
    return still


def openalex_batch_ids(pids, targets, known_ids):
    """按 openalex_id 批量取摘要（每批 50 个，pipe OR）。"""
    got = {}
    id_list = [known_ids[p] for p in pids if p in known_ids]
    for i in range(0, len(id_list), 50):
        chunk = id_list[i:i + 50]
        url = (f"{API_OA}/works?filter=openalex_id:{'|'.join(chunk)}"
               f"&select=id,doi,title,publication_year,abstract_inverted_index&per-page=50"
               f"&api_key={KEY}&mailto=quan@local")
        data = http_json(url)
        for w in (data or {}).get("results", []):
            got[w["id"].rsplit("/", 1)[-1]] = w
        time.sleep(OA_INTERVAL)
        print(f"    batch {i // 50 + 1}/{(len(id_list) + 49) // 50}: cumulative works={len(got)}", flush=True)
    return got


def phase_openalex_ids(targets, missing, known_ids):
    fixed = 0
    still = []
    oa_id_to_pid = {known_ids[p]: p for p in missing if p in known_ids}
    works = openalex_batch_ids(missing, targets, known_ids)
    for oa_id, w in works.items():
        pid = oa_id_to_pid.get(oa_id)
        if pid is None:
            continue
        abstract = clean_abstract(recon_openalex(w.get("abstract_inverted_index")))
        if abstract:
            data["fixes"][pid] = {
                "abstract": abstract,
                "source": "openalex",
                "source_ref": f"OpenAlex {oa_id}",
                "source_url": w.get("doi") and f"https://doi.org/{w['doi'].replace('https://doi.org/', '')}" or "",
                "match": "known_openalex_id",
            }
            fixed += 1
    still = [p for p in missing if p not in data["fixes"]]
    print(f"  Phase2 OpenAlex by id: fixed={fixed}, remaining={len(still)}")
    return still


def phase_openalex_doi(targets, missing):
    fixed = 0
    for pid in list(missing):
        doi = targets[pid]["doi"]
        if not doi:
            continue
        doi = doi.strip()
        if doi.lower().startswith("https://doi.org/"):
            doi = doi[len("https://doi.org/"):]
        url = f"{API_OA}/works/doi:{doi}?select=doi,title,publication_year,abstract_inverted_index&api_key={KEY}&mailto=quan@local"
        w = http_json(url)
        time.sleep(OA_INTERVAL)
        abstract = clean_abstract(recon_openalex((w or {}).get("abstract_inverted_index")))
        if abstract and ratio(targets[pid]["title"], w.get("title") or "") >= FUZZY_KB:
            data["fixes"][pid] = {
                "abstract": abstract,
                "source": "openalex",
                "source_ref": f"OpenAlex doi:{doi}",
                "source_url": f"https://doi.org/{doi}",
                "match": "doi",
            }
            fixed += 1
    still = [p for p in missing if p not in data["fixes"]]
    print(f"  Phase3 OpenAlex by doi: fixed={fixed}, remaining={len(still)}")
    return still


def scrape_usenix(url):
    raw = http_get(url)
    if raw is None:
        return ""
    html = raw.decode("utf-8", "ignore")
    m = re.search(r'field-name-field-paper-description.*?<div class="field-item[^"]*">(.*?)</div>', html, re.S)
    if not m:
        return ""
    body = m.group(1)
    body = re.sub(r"<[^>]+>", " ", body)
    return clean_abstract(body)


def phase_usenix_official(targets, missing):
    fixed = 0
    for pid in list(missing):
        t = targets[pid]
        if t["conference"] != "USENIX Security" or "usenix.org" not in t["url"]:
            continue
        abstract = scrape_usenix(t["url"])
        time.sleep(USENIX_INTERVAL)
        if abstract:
            data["fixes"][pid] = {
                "abstract": abstract,
                "source": "conference_official",
                "source_ref": "usenix.org 论文页",
                "source_url": t["url"],
                "match": "official_page",
            }
            fixed += 1
    still = [p for p in missing if p not in data["fixes"]]
    print(f"  Phase4 USENIX official: fixed={fixed}, remaining={len(still)}")
    return still


def phase_s2_doi(targets, missing):
    fixed = 0
    for pid in list(missing):
        doi = targets[pid]["doi"]
        if not doi:
            continue
        if doi.lower().startswith("https://doi.org/"):
            doi = doi[len("https://doi.org/"):]
        w = http_json(f"{API_S2}/paper/DOI:{doi}?fields=title,abstract,year", timeout=30)
        time.sleep(S2_INTERVAL)
        abstract = clean_abstract((w or {}).get("abstract"))
        if abstract and ratio(targets[pid]["title"], (w or {}).get("title") or "") >= FUZZY_S2:
            data["fixes"][pid] = {
                "abstract": abstract,
                "source": "semantic_scholar",
                "source_ref": f"Semantic Scholar DOI:{doi}",
                "source_url": f"https://doi.org/{doi}",
                "match": "s2_doi",
            }
            fixed += 1
    still = [p for p in missing if p not in data["fixes"]]
    print(f"  Phase5 S2 by doi: fixed={fixed}, remaining={len(still)}")
    return still


def phase_openalex_title(targets, missing):
    fixed = 0
    for pid in list(missing):
        t = targets[pid]
        query = re.sub(r"[^\w\s]", " ", t["title"])
        query = re.sub(r"\s+", " ", query).strip()
        y0, y1 = t["year"] - 1, t["year"] + 1
        url = (f"{API_OA}/works?filter=title.search:{urllib.parse.quote(query)},"
               f"publication_year:{y0}-{y1}&select=id,doi,title,publication_year,abstract_inverted_index"
               f"&per-page=10&api_key={KEY}&mailto=quan@local")
        data_oa = http_json(url)
        time.sleep(OA_INTERVAL)
        best, best_r = None, 0.0
        for w in (data_oa or {}).get("results", []):
            r = ratio(t["title"], w.get("title") or "")
            if r > best_r:
                best, best_r = w, r
        if best is not None and best_r >= FUZZY_OA:
            abstract = clean_abstract(recon_openalex(best.get("abstract_inverted_index")))
            if abstract:
                data["fixes"][pid] = {
                    "abstract": abstract,
                    "source": "openalex",
                    "source_ref": f"OpenAlex {best['id'].rsplit('/', 1)[-1]} (title.search)",
                    "source_url": f"https://doi.org/{best.get('doi')}" if best.get("doi") else "",
                    "match": "title_search",
                    "match_ratio": round(best_r, 4),
                }
                fixed += 1
    still = [p for p in missing if p not in data["fixes"]]
    print(f"  Phase6 OpenAlex title.search: fixed={fixed}, remaining={len(still)}")
    return still


def phase_s2_title(targets, missing):
    fixed = 0
    for pid in list(missing):
        t = targets[pid]
        query = urllib.parse.quote(t["title"])
        url = f"{API_S2}/paper/search?query={query}&fields=title,abstract,year,externalIds&limit=10"
        res = None
        for attempt in range(4):
            res = http_json(url, timeout=30, retries=1)
            if res is not None:
                break
            time.sleep(20 + attempt * 25)  # S2 限流冷却（404 也只会多等两轮）
        time.sleep(S2_INTERVAL)
        best, best_r = None, 0.0
        for w in (res or {}).get("data") or []:
            r = ratio(t["title"], w.get("title") or "")
            year_ok = abs((w.get("year") or 0) - t["year"]) <= 1
            if r > best_r and year_ok:
                best, best_r = w, r
        if best is not None and best_r >= FUZZY_S2:
            abstract = clean_abstract(best.get("abstract"))
            if abstract:
                s2id = best.get("externalIds", {}).get("CorpusId", "")
                data["fixes"][pid] = {
                    "abstract": abstract,
                    "source": "semantic_scholar",
                    "source_ref": f"Semantic Scholar title.search (CorpusId:{s2id})",
                    "source_url": f"https://www.semanticscholar.org/paper/{s2id}" if s2id else "",
                    "match": "s2_title_search",
                    "match_ratio": round(best_r, 4),
                }
                fixed += 1
    still = [p for p in missing if p not in data["fixes"]]
    print(f"  Phase7 S2 title.search: fixed={fixed}, remaining={len(still)}")
    return still


def main():
    global data
    targets = load_targets()
    print(f"targets (title_inference): {len(targets)}")
    data = load_fixes()
    known_ids = {}
    if WORKS.exists():
        for pid, w in json.load(open(WORKS, encoding="utf-8")).get("works", {}).items():
            if w.get("openalex_id"):
                known_ids[pid] = w["openalex_id"]

    missing = [pid for pid in targets if pid not in data["fixes"]]
    print(f"to fetch: {len(missing)}")

    for phase in (match_top4_kb, phase_openalex_ids, phase_openalex_doi, phase_usenix_official,
                  phase_s2_doi, phase_openalex_title, phase_s2_title):
        if not missing:
            break
        print(f"  Phase: {phase.__name__} …", flush=True)
        try:
            args = [targets, missing] + ([known_ids] if phase.__code__.co_argcount == 3 else [])
            missing = phase(*args)
        except Exception as exc:
            print(f"    phase error: {type(exc).__name__}: {exc}")
        save_fixes(data)

    save_fixes(data)
    by_source = Counter(f["source"] for f in data["fixes"].values())
    print(f"DONE fixed={len(data['fixes'])} / {len(targets)} by_source={dict(by_source)}")
    if missing:
        print("unmatched:")
        for pid in missing[:60]:
            t = targets[pid]
            print(f"  {pid} | {t['conference']} {t['year']} | {t['title'][:70]}")


if __name__ == "__main__":
    main()
