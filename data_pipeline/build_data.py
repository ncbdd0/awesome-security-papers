# -*- coding: utf-8 -*-
"""Awesome Security Papers 数据构建：安全四大会 D1 数据集 -> 论文方向库静态数据。

- 论文 = 主表 + 方向分类（标题+摘要，本地 taxonomy 规则）+ 官方获奖徽标（排除 Honorable Mention）；
- 外链三层次：论文专属页 url / 出版方 DOI / 通用会议列表页 conference_url（诚实地分开标注）；
- 年度详情（摘要、作者、逐作者公开署名单位）按年拆分为按需加载文件；
- 论文检索 = 本地 TF-IDF 索引（标题、摘要、细分主题）。
"""
from __future__ import annotations

import csv
import gzip
import json
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import date
from itertools import combinations
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.stdout.reconfigure(encoding="utf-8")

from website_taxonomy import classify, aggregate_directions, direction_definitions, direction_group_definitions, RULES

DATASET = Path("/Users/quan/11/学界与工业界安全研究变化/数据集")
SITE = HERE.parent / "site" / "data"
LISTING_PAT = re.compile(r"accepted-papers|/schedule|/program/|awards\.html|technical-sessions/?$", re.I)
HONORABLE_MENTION = "honorable mention"
MODEL_ASSIGNMENTS = HERE / "unclassified_assignments.json"
ABSTRACT_FIXES = HERE / "abstract_fixes.json"
LINK_FIXES = HERE / "link_fixes_20261209.json"
OVERVIEW_MANIFEST = HERE / "overview_manifest.json"

# 摘要证据标签（规则识别，站点上仅作筛选参考并明确标注）
METHOD_PATTERNS = [
    ("user-study", re.compile(r"\buser stud(?:y|ies)\b|\b\d+ participants\b|\bIRB\b|institutional review board", re.I)),
    ("measurement", re.compile(r"\bmeasurement (?:study|of)\b|\bwe (?:measure|measured|collected|collect)\b|\bin the wild\b|\blarge[- ]scale (?:measurement|empirical|field) (?:study|experiment)", re.I)),
    ("formal-methods", re.compile(r"\bformal (?:verification|proof|analys[ei]s|model)\b|\btheorem prov(?:er|ing)\b|\bmechanized proof\b|\bcoq\b|\bisabelle\b|\btamarin\b|\bproverif\b|\beasycrypt\b", re.I)),
    ("open-artifact", re.compile(r"github\.com|gitlab\.com|open[- ]sourc(?:e|ed) (?:code|artifact|tool|prototype|implementation)|artifact (?:is |will be )?available|publicly available (?:code|artifact|tool|implementation)", re.I)),
    ("vuln-disclosure", re.compile(r"\bCVE-\d{4}-\d+\b|\bresponsible disclosure\b|\bcoordinated vulnerability disclosure\b|\bzero[- ]day\b", re.I)),
]

# 作者目录清洗：剔除机构名与解析噪声（显示层作者名单不受影响，来自主表）
AUTHOR_NAME_BLOCK = re.compile(
    r"\b(universit|institute|college|school|department|academ|laborator|centr|center|ministr|compan|"
    r"hospital|foundation|council|agenc|bureau|observator|polytechnic|facult|inc\.|ltd|llc|gmbh|corp|"
    r"helmholtz|cnrs|inria|csic|max planck|chinese academy|data61|csiro|fraunhofer|united states|"
    r"national university|key laborator|state key)", re.I)

COUNTRY_SUFFIXES = {
    "united states", "usa", "u.s.a", "us", "china", "germany", "france", "switzerland", "united kingdom", "uk",
    "japan", "korea", "south korea", "canada", "australia", "netherlands", "singapore", "israel", "india",
    "italy", "spain", "sweden", "austria", "belgium", "denmark", "finland", "norway", "ireland", "poland",
    "portugal", "greece", "russia", "brazil", "mexico", "taiwan", "hong kong", "saudi arabia",
    "united arab emirates", "uae", "qatar", "luxembourg", "czech republic", "czechia", "hungary", "romania",
    "estonia", "new zealand", "spain", "turkey", "pakistan", "lebanon", "chile",
}


def clean_inst_name(name):
    """去掉机构规范名末尾粘连的国家片段（如 'EPFL,Switzerland'）。"""
    name = re.sub(r"\s+", " ", (name or "").strip()).rstrip(",").strip()
    for _ in range(3):
        match = re.search(r"[,，]\s*([A-Za-zÀ-ž .\-']+)$", name)
        if not match:
            break
        tail = match.group(1).strip().lower()
        if tail in COUNTRY_SUFFIXES:
            name = name[:match.start()].rstrip(", ").strip()
            continue
        break
    return name


def is_noise_author_name(name):
    name = (name or "").strip()
    if not name or len(name) > 48 or len(name) < 2:
        return True
    if AUTHOR_NAME_BLOCK.search(name):
        return True
    if re.search(r"\d{3,}", name):
        return True
    if re.search(r"\bin (?:19|20)\d\d\b|in this paper", name, re.I):
        return True
    return False



def read_csv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def h12(text):
    import hashlib
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]


def write_json(path, value):
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.write_bytes(payload)
    with open(str(path) + ".gz", "wb") as raw:
        with gzip.GzipFile(filename="", fileobj=raw, mode="wb", compresslevel=9, mtime=0) as f:
            f.write(payload)
    return len(payload), (path.stat().st_size + 0)


def paper_award(row):
    if row["是否获奖"].strip().lower() != "yes":
        return ""
    award = row["奖项"].strip()
    if not award or HONORABLE_MENTION in award.lower():
        return ""
    return award


def paper_links(row, shared_urls):
    """url = 论文专属页；conference_url = 通用会议列表页；doi = 规范 DOI（裸）。"""
    url = row["论文链接"].strip()
    conference_url = ""
    if url and (shared_urls.get(url, 0) > 1 or LISTING_PAT.search(url)):
        conference_url, url = url, ""
    doi = row["DOI"].strip()
    if url.lower().startswith(("https://doi.org/", "http://doi.org/")):
        doi = doi or url.split("doi.org/", 1)[1].strip()
        url = ""
    if doi:
        doi = doi.split("doi.org/")[-1].strip()
        if doi.lower() in url.lower():
            url = ""
    return url, conference_url, doi


def build_search_index(papers, details_by_year):
    """紧凑 TF-IDF 索引（标题、摘要、方向与主题名），与学者站实现一致。"""
    import math
    import unicodedata
    token_re = re.compile(r"[a-z0-9]+|[\u3400-\u9fff]+")
    stop = set("""a about above after again against all am an and any are as at be because been before being below
    between both but by can could did do does doing down during each few for from further had has have having he her
    here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not of off
    on once only or other our ours ourselves out over own same she should so some such than that the their theirs
    them themselves then there these they this those through to too under until up very was we were what when where
    which while who whom why will with would you your yours yourself yourselves using use used based proposed
    present paper papers method methods approach""".split())
    topic_names = {topic_id: name for topic_id, name, _, _ in RULES}
    direction_names = {d["id"]: d["name"] for d in papers_direction_names_cache["directions"]}

    def tokens(text):
        normalized = unicodedata.normalize("NFKC", text or "").casefold()
        result = []
        for part in token_re.findall(normalized):
            if "\u3400" <= part[0] <= "\u9fff":
                if len(part) == 1:
                    result.append(part)
                else:
                    result.extend(part[i:i + 2] for i in range(len(part) - 1))
            elif len(part) > 1 and part not in stop:
                result.append(part)
        return result

    documents, document_terms, document_frequency = [], [], Counter()
    for paper in papers:
        detail = details_by_year.get(paper["year"], {}).get(paper["id"], {})
        abstract = detail.get("abstract", "")
        topic_ids = classify(paper["title"], abstract)
        counter = Counter()
        for token in tokens(paper["title"]):
            counter[token] += 4
        for token in tokens(abstract):
            counter[token] += 1
        for token in tokens(" ".join(direction_names.get(d, "") for d in paper["direction_ids"])):
            counter[token] += 2
        for token in tokens(" ".join(topic_names.get(t, "") for t in topic_ids)):
            counter[token] += 3
        document_terms.append(counter)
        document_frequency.update(counter.keys())
        documents.append(paper["id"])

    total = max(1, len(documents))
    postings, norms = defaultdict(list), []
    for index, counter in enumerate(document_terms):
        weighted = []
        for term, frequency in counter.items():
            idf = math.log((total + 1) / (document_frequency[term] + 1)) + 1
            weighted.append(((1 + math.log(frequency)) * idf, term, frequency))
        if len(weighted) > 160:
            weighted = sorted(weighted, reverse=True)[:160]
        norms.append(round(math.sqrt(sum(w * w for w, _, _ in weighted)), 5))
        for _, term, frequency in weighted:
            postings[term].extend((index, frequency))

    payload = {"schema_version": 1, "paper_ids": documents, "norms": norms,
               "postings": {term: pairs for term, pairs in sorted(postings.items())}}
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    target = SITE / "paper-search-index.json.gz"
    with target.open("wb") as raw:
        with gzip.GzipFile(filename="", fileobj=raw, mode="wb", compresslevel=9, mtime=0) as f:
            f.write(encoded)
    return target.stat().st_size, documents, document_terms, postings, document_frequency


papers_direction_names_cache = {"directions": []}


def norm_name(text):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\u3400-\u9fff]+", " ", (text or "").lower())).strip()


def build_author_catalog(papers_raw, affs_by_paper, openalex_works):
    """论文谱系作者目录：OpenAlex 作者 ID 为跨论文主键（缺失时退回规范化姓名）。
    角色：一作 = 数据集署名顺序 1；通讯 = OpenAlex is_corresponding。共一（等同贡献）
    在数据集与 OpenAlex 中均无标注字段，无法可靠推导，页面如实说明。"""
    from difflib import SequenceMatcher
    people = {}

    def person(key, name):
        p = people.get(key)
        if p is None:
            p = people[key] = {"key": key, "openalex_id": key if key.startswith("A") and not key.startswith("N:") else "",
                               "names": Counter(), "papers": []}
        p["names"][name] += 1
        return p

    for r in papers_raw:
        pid = r["paper_id"]
        rows = sorted(affs_by_paper.get(pid, []),
                      key=lambda x: int(x["作者顺序"]) if x["作者顺序"].strip().isdigit() else 999)
        entries, seen = [], set()
        for row in rows:
            name = row["作者姓名"].strip()
            if not name or name in seen:
                continue
            seen.add(name)
            insts = []
            for inst, code, _ in affiliation_locations(row):
                inst_name = clean_inst_name(inst)
                if inst_name:
                    insts.append((inst_name, code or ""))
            entries.append({"name": name,
                            "order": int(row["作者顺序"]) if row["作者顺序"].strip().isdigit() else 999,
                            "insts": insts})
        oa = (openalex_works.get(pid) or {}).get("authorships") or []
        matched = {}
        if len(oa) == len(entries) and oa:
            for entry, authorship in zip(entries, oa):
                matched[entry["name"]] = authorship
        elif oa:
            used = set()
            for entry in entries:
                best, score = None, 0.0
                for index, authorship in enumerate(oa):
                    if index in used:
                        continue
                    ratio = SequenceMatcher(None, norm_name(entry["name"]), norm_name(authorship.get("name"))).ratio()
                    if ratio > score:
                        best, score = index, ratio
                if best is not None and score >= 0.75:
                    matched[entry["name"]] = oa[best]
                    used.add(best)
        # 论文级信息：总署名数与是否已有任何官方通讯标注（供“末位推定通讯”做诚实区分）
        paper_last = max((e["order"] for e in entries), default=0)
        paper_corr_known = any(bool((a or {}).get("corresponding")) for a in matched.values())
        for entry in entries:
            authorship = matched.get(entry["name"])
            author_id = (authorship or {}).get("author_id")
            key = author_id if author_id else "N:" + norm_name(entry["name"])
            p = person(key, entry["name"])
            p["papers"].append({"paper_id": pid, "position": entry["order"],
                                "corresponding": bool((authorship or {}).get("corresponding")),
                                "paper_last": paper_last, "paper_corr_known": paper_corr_known})
            for inst_name, code in entry.get("insts", []):
                p.setdefault("insts", Counter())[(inst_name, code)] += 1

    catalog = []
    for p in people.values():
        if not p["papers"]:
            continue
        display = p["names"].most_common(1)[0][0]
        catalog.append({"key": p["key"], "openalex_id": p["openalex_id"],
                        "name": display,
                        "paper_count": len(p["papers"]),
                        "first_count": sum(1 for x in p["papers"] if x["position"] == 1),
                        "last_count": sum(1 for x in p["papers"] if x["position"] == x["paper_last"]),
                        "corresponding_count": sum(1 for x in p["papers"] if x["corresponding"]),
                        "papers": sorted(p["papers"], key=lambda x: x["paper_id"])})
    # 清洗：剔除机构名/解析噪声条目（这些"作者"是单位解析失败混进来的）
    dropped = [c for c in catalog if is_noise_author_name(c["name"])]
    catalog = [c for c in catalog if not is_noise_author_name(c["name"])]
    # 同名合并（保守 + 合作者证据）：
    # 1) 展示名完全一致的同名组里，用"是否共享合著者"做并查集；
    # 2) 有重叠的簇合并到组内最大条目（同一人被 OpenAlex 拆分 / 未覆盖的姓名键）；
    # 3) 合并后组内仍剩 ≥2 个簇 → 确有多人同名，全部条目标记 ambiguous。
    paper_keys = defaultdict(list)
    for c in catalog:
        for e in c["papers"]:
            paper_keys[e["paper_id"]].append(c["key"])

    def co_overlap(a, b):
        pool = set()
        for e in a["papers"]:
            pool.update(k for k in paper_keys[e["paper_id"]] if k != a["key"])
        for e in b["papers"]:
            if any(k != b["key"] and k in pool for k in paper_keys[e["paper_id"]]):
                return True
        return False

    by_display = defaultdict(list)
    for c in catalog:
        by_display[norm_name(c["name"])].append(c)
    merged_count = 0
    for entries in by_display.values():
        if len(entries) < 2:
            continue
        parent = list(range(len(entries)))

        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        for i in range(len(entries)):
            for j in range(i + 1, len(entries)):
                if find(i) != find(j) and co_overlap(entries[i], entries[j]):
                    parent[find(i)] = find(j)
        clusters = defaultdict(list)
        for i, c in enumerate(entries):
            clusters[find(i)].append(c)
        if len(clusters) == 1:
            target = max(entries, key=lambda c: (c["key"].startswith("A"), len(c["papers"])))
            for other in entries:
                if other is not target:
                    target["papers"].extend(other["papers"])
                    other["merged_into"] = target["key"]
                    merged_count += 1
        else:
            # 多簇：姓名键条目若与某个簇有合著重叠，并入该簇（仍保守）
            for i, c in enumerate(entries):
                if c["key"].startswith("A"):
                    continue
                for root, cluster in clusters.items():
                    if any(co_overlap(c, other) for other in cluster if other["key"].startswith("A")):
                        biggest = max(cluster, key=lambda x: len(x["papers"]))
                        biggest["papers"].extend(c["papers"])
                        c["merged_into"] = biggest["key"]
                        merged_count += 1
                        break
    merged_keys = {c["key"] for c in catalog if c.get("merged_into")}
    catalog = [c for c in catalog if c["key"] not in merged_keys]
    for c in catalog:
        c["paper_count"] = len(c["papers"])
        c["first_count"] = sum(1 for x in c["papers"] if x["position"] == 1)
        c["last_count"] = sum(1 for x in c["papers"] if x["position"] == x["paper_last"])
        c["corresponding_count"] = sum(1 for x in c["papers"] if x["corresponding"])
        c["papers"] = sorted(c["papers"], key=lambda x: x["paper_id"])
    by_display = defaultdict(list)
    for c in catalog:
        by_display[norm_name(c["name"])].append(c)
    for entries in by_display.values():
        if len({c["key"] for c in entries}) >= 2:
            for c in entries:
                c["ambiguous"] = True
    catalog.sort(key=lambda p: (-p["paper_count"], p["name"]))
    author_insts = {}
    for p in people.values():
        if not p.get("insts"):
            continue
        top = p["insts"].most_common(3)
        author_insts[p["key"]] = [[name, code, count] for (name, code), count in top]
    # 合并/清洗后的 key 仍保留机构（被并条目沿用目标 key）
    merged_keep = {c["key"] for c in catalog}
    author_insts = {k: v for k, v in author_insts.items() if k in merged_keep}
    return catalog, dropped, merged_count, author_insts


def build_collaboration(papers, catalog):
    """按研究方向聚合合作关系网络（网站自建数据，不写数据集）。

    对每个方向（含全部）：
    - hubs：该方向发文量最高的作者（ capped 36，供弦图布局）；
    - pairs：hub 之间的合著对（共享论文数 ≥2，按权重排序，capped 160）。
    """
    from itertools import combinations
    key_info = {a["key"]: {"name": a["name"]} for a in catalog}
    paper_authors = defaultdict(list)
    for a in catalog:
        for entry in a["papers"]:
            paper_authors[entry["paper_id"]].append(a["key"])
    per_dir_counts = defaultdict(Counter)
    per_dir_pairs = defaultdict(Counter)
    for p in papers:
        authors = paper_authors.get(p["id"]) or []
        dirs = ["__all__"] + [d for d in p["direction_ids"] if d != "unclassified"]
        for d in dirs:
            for key in authors:
                per_dir_counts[d][key] += 1
            for key_a, key_b in combinations(sorted(set(authors)), 2):
                if key_a in key_info and key_b in key_info:
                    per_dir_pairs[d][(key_a, key_b)] += 1
    directions_out = {}
    for d, counts in per_dir_counts.items():
        hubs = sorted(counts.items(), key=lambda kv: (-kv[1], key_info[kv[0]]["name"]))[:36]
        hub_keys = {key for key, _ in hubs}
        pairs = [(*pair, weight) for pair, weight in per_dir_pairs[d].items()
                 if pair[0] in hub_keys and pair[1] in hub_keys and weight >= 2]
        pairs.sort(key=lambda item: (-item[2], item[0], item[1]))
        directions_out[d] = {
            "papers": sum(1 for p in papers if (d == "__all__" or d in p["direction_ids"]) and paper_authors.get(p["id"])),
            "authors": len(counts),
            "hubs": [{"key": key, "name": key_info[key]["name"], "paper_count": count} for key, count in hubs],
            "pairs": [{"a": pair[0], "b": pair[1], "weight": pair[2]} for pair in pairs[:160]],
        }
    return {"generated_at": date.today().isoformat(),
            "source": "数据集署名聚合（OpenAlex 作者 ID / 规范化姓名）",
            "directions": directions_out}


def paper_author_names(row):
    """丢弃被误拼入作者列、且与摘要开头完全一致的长段落。"""
    names = [name.strip() for name in row["全部作者"].split(";") if name.strip()]
    abstract = row["论文摘要"].strip().casefold()
    for index, name in enumerate(names):
        candidate = name.casefold()
        if len(candidate) >= 80 and len(candidate.split()) >= 12 and abstract.startswith(candidate):
            return names[:index]
    return names


def build_paper_authors(papers_raw, catalog):
    """paper_id -> [{n,k}]（主表署名顺序；k 为谱系作者目录 key，可为 null）。
    列表页作者行、BibTeX、作者链接共用这一个轻量文件，避免按年拉详情。"""
    key_by_name = defaultdict(list)
    for a in catalog:
        key_by_name[norm_name(a["name"])].append(a["key"])
    out = {}
    for r in papers_raw:
        pid = r["paper_id"]
        names = paper_author_names(r)
        entries = []
        for name in names:
            keys = key_by_name.get(norm_name(name)) or []
            # 同名多 key 时不猜身份，key 留空（详情页按论文署名单位展示）
            entries.append({"n": name, "k": keys[0] if len(keys) == 1 else None})
        if names:
            out[pid] = entries
    return out


def build_institutions(papers, affs_rows, catalog):
    """机构画像数据：ROR 优先聚合；无 ROR 的行按清洗后规范名回查已知的 ROR 键，
    避免同一机构因 ROR 覆盖不全被拆分。含分年论文、方向、主要作者、合作机构。"""
    # 第一遍：规范名 → ROR 键（取出现最多的 ROR）
    def ror_id(value):
        return (value or "").replace("https://ror.org/", "").replace("http://ror.org/", "").strip("/ ").strip()

    name_to_ror = defaultdict(Counter)
    for r in affs_rows:
        raws = [x.strip() for x in r["institution_canonical"].split(";") if x.strip()]
        rors = [ror_id(x) for x in r["ror_id"].split(";") if x.strip()]
        for i, raw in enumerate(raws):
            name = clean_inst_name(raw)
            if name and len(name) >= 3 and i < len(rors) and rors[i]:
                name_to_ror[norm_name(name)][rors[i]] += 1
    preferred = {name: rors.most_common(1)[0][0] for name, rors in name_to_ror.items()}

    def key_for(raw, ror):
        name = clean_inst_name(raw)
        if ror:
            return f"R:{ror}", name
        known = preferred.get(norm_name(name))
        if known:
            return f"R:{known}", name
        return f"N:{norm_name(name)}", name

    inst_papers = defaultdict(set)      # key -> set(paper_id)
    inst_names = defaultdict(Counter)   # key -> cleaned name counter
    inst_meta = {}                      # key -> {cc, ror, type}
    inst_authors = defaultdict(Counter)
    paper_insts = defaultdict(list)     # paper_id -> [key]
    for r in affs_rows:
        raws = [x.strip() for x in r["institution_canonical"].split(";") if x.strip()]
        codes = [x.strip().upper() for x in r["country_code"].split(";") if x.strip()]
        rors = [ror_id(x) for x in r["ror_id"].split(";") if x.strip()]
        types = [x.strip() for x in r["institution_type"].split(";") if x.strip()]
        pid = r["paper_id"]
        for i, raw in enumerate(raws):
            name = clean_inst_name(raw)
            if not name or len(name) < 3:
                continue
            ror = rors[i] if i < len(rors) else ""
            key, name = key_for(raw, ror)
            inst_papers[key].add(pid)
            inst_names[key][name] += 1
            meta = inst_meta.setdefault(key, {"cc": Counter(), "ror": "", "type": Counter()})
            if i < len(codes) and codes[i]:
                meta["cc"][codes[i].split(";")[0]] += 1
            if ror and not meta["ror"]:
                meta["ror"] = ror
            if i < len(types) and types[i]:
                meta["type"][types[i].split(";")[0]] += 1
            author = r["作者姓名"].strip()
            if author and not is_noise_author_name(author):
                inst_authors[key][author] += 1
            if key not in paper_insts[pid]:
                paper_insts[pid].append(key)
    # 合作机构对（同一篇论文内的不同机构）
    pair_counts = Counter()
    for pid, keys in paper_insts.items():
        uniq = list(dict.fromkeys(keys))[:12]
        for a, b in combinations(sorted(set(uniq)), 2):
            pair_counts[(a, b)] += 1
    inst_partners = defaultdict(list)
    for (a, b), count in pair_counts.items():
        inst_partners[a].append((b, count))
        inst_partners[b].append((a, count))
    paper_by_id = {p["id"]: p for p in papers}
    out = []
    for key, pset in inst_papers.items():
        meta = inst_meta.get(key, {"cc": Counter(), "ror": "", "type": Counter()})
        name = inst_names[key].most_common(1)[0][0]
        years = Counter(paper_by_id[pid]["year"] for pid in pset if pid in paper_by_id)
        dirs = Counter()
        for pid in pset:
            paper = paper_by_id.get(pid)
            if paper:
                for d in paper["direction_ids"]:
                    if d != "unclassified":
                        dirs[d] += 1
        partners = sorted(inst_partners.get(key, []), key=lambda kv: -kv[1])[:8]
        out.append({
            "id": "R:" + meta["ror"] if meta["ror"] else "N:" + norm_name(name),
            "key": key,
            "name": name,
            "country": meta["cc"].most_common(1)[0][0] if meta["cc"] else "",
            "ror": meta["ror"],
            "type": meta["type"].most_common(1)[0][0] if meta["type"] else "",
            "paper_count": len(pset),
            "years": dict(sorted(years.items())),
            "directions": dict(dirs.most_common()),
            "authors": [n for n, _ in inst_authors[key].most_common(10)],
            "partners": [{"id": other, "name": "", "count": count} for other, count in partners],
            "papers": sorted(pset),
        })
    out.sort(key=lambda x: (-x["paper_count"], x["name"]))
    # 合作机构名回填
    name_by_key = {x["key"]: x["name"] for x in out}
    for x in out:
        for partner in x["partners"]:
            partner["name"] = name_by_key.get(partner["id"], partner["id"].split(":", 1)[-1])
    return out


def build_related(document_terms, postings, document_frequency, paper_ids, cap=5, df_limit=1200):
    """每篇论文的 TF-IDF 近邻（构建期预计算，详情页'相关论文'用）。
    跳过 df 过高的通用词控制耗时。"""
    import heapq
    import math
    total = len(paper_ids)
    idf = {t: math.log((total + 1) / (df + 1)) + 1 for t, df in document_frequency.items()}
    doc_weight = []
    for counter in document_terms:
        weights = {}
        for term, tf in counter.items():
            if document_frequency[term] > df_limit:
                continue
            weights[term] = (1 + math.log(tf)) * idf[term]
        norm = math.sqrt(sum(w * w for w in weights.values())) or 1.0
        doc_weight.append((weights, norm))
    related = []
    for index in range(total):
        weights, norm_self = doc_weight[index]
        scores = defaultdict(float)
        for term, w in weights.items():
            pairs = postings.get(term) or []
            for pos in range(0, len(pairs), 2):
                other = pairs[pos]
                if other != index:
                    other_w = doc_weight[other][0].get(term)
                    if other_w:
                        scores[other] += w * other_w
        top = []
        for other, dot in scores.items():
            sim = dot / (norm_self * doc_weight[other][1])
            if sim > 0.08:
                top.append((sim, other))
        best = heapq.nlargest(cap, top)
        related.append([paper_ids[other] for _, other in best])
    return related


def load_model_assignments():
    """模型辅助归类的覆盖表：paper_id -> [direction_id,...]（只用于未命中论文）。"""
    if not MODEL_ASSIGNMENTS.exists():
        return {}
    payload = json.load(open(MODEL_ASSIGNMENTS, encoding="utf-8"))
    return payload.get("assignments", {})


def load_abstract_fixes():
    """补抓的真实摘要覆盖表：paper_id -> {abstract, source, source_ref, source_url,...}。

    默认补齐主表中"标题推断"（title_inference）摘要；显式标记
    replace_existing 的修订项可覆盖已收录但错误的摘要。
    """
    if not ABSTRACT_FIXES.exists():
        return {}
    payload = json.load(open(ABSTRACT_FIXES, encoding="utf-8"))
    return payload.get("fixes", {})


def load_link_fixes():
    """补采的 DOI / 官方页覆盖表：paper_id -> {doi, doi_source, doi_is_preprint, url, url_source}。"""
    if not LINK_FIXES.exists():
        return {}
    payload = json.load(open(LINK_FIXES, encoding="utf-8"))
    return payload.get("fixes", {})


def load_title_fixes():
    """经过人工核对的论文标题修订：paper_id -> {title, expected_*, ...}。"""
    if not ABSTRACT_FIXES.exists():
        return {}
    payload = json.load(open(ABSTRACT_FIXES, encoding="utf-8"))
    return payload.get("title_fixes", {})


def curated_fix_matches_row(fix, row):
    """防止人工修订意外应用到数据集后来更换的 paper_id。"""
    expected = {
        "expected_title": row["论文标题"].strip(),
        "expected_year": row["年份"].strip(),
        "expected_conference": row["会议"].strip(),
        "expected_doi": row["DOI"].strip().lower(),
    }
    for key, actual in expected.items():
        if key not in fix:
            continue
        wanted = str(fix[key]).strip().lower() if key == "expected_doi" else str(fix[key]).strip()
        if key == "expected_doi" and not wanted:
            continue  # empty expectation = no DOI at collection time; later supplements may fill it
        if wanted != actual:
            return False
    return True


def paper_method_tags(abstract):
    return sorted(name for name, pattern in METHOD_PATTERNS if pattern.search(abstract or ""))


def is_artifact_description(text):
    """识别误收录为摘要的仓库或工件简介。"""
    return bool(re.match(
        r"(?i)^(this (?:repository|artifact|item) contains\b|"
        r"this repository provides (?:the )?(?:code|artifact)\b|"
        r"rust implementation accompanying\b)", (text or "").strip()))


def meta_citation_note(papers):
    total = len(papers)
    with_cit = sum(1 for p in papers if p.get("citations") is not None)
    recent_missing = sum(1 for p in papers if p.get("citations") is None and p["year"] >= 2022)
    return f"{with_cit}/{total} 篇（{with_cit / total:.0%}，2022 年后缺 {recent_missing} 篇）"


def year_status_from_dataset():
    """数据集 05 号目录的年度状态（完整年度 / 阶段性快照）。"""
    path = DATASET / "05_D1_年度汇总与主题分类" / "04_四大会逐年主题判断_2016-2026.csv"
    status = {}
    if path.exists():
        for r in read_csv(path):
            year = int(r["年份"])
            label = r["年度状态"].strip()
            if label and label != "完整年度":
                status[year] = label
    return status


def main():
    papers_raw = read_csv(DATASET / "01_D1_四大会论文主表" / "01_全球四大会论文主表.csv")
    affs = read_csv(DATASET / "01_D1_四大会论文主表" / "02_全球四大会作者单位地区.csv")
    awards = {r["paper_id"]: r for r in read_csv(DATASET / "03_D1_获奖论文" / "01_全球四大会议获奖论文.csv")}

    affs_by_paper = defaultdict(list)
    for row in affs:
        affs_by_paper[row["paper_id"]].append(row)
    shared_urls = Counter(r["论文链接"].strip() for r in papers_raw if r["论文链接"].strip())

    # OpenAlex 抓取结果（引用量 + 作者署名角色；网站自建数据，不写回数据集）
    openalex_works = {}
    openalex_path = HERE / "openalex_works.json"
    if openalex_path.exists():
        openalex_works = json.load(open(openalex_path, encoding="utf-8")).get("works", {})

    papers, details_by_year = [], defaultdict(dict)
    model_assignments = load_model_assignments()
    model_assigned = 0
    abstract_fixes = load_abstract_fixes()
    link_fixes = load_link_fixes()
    title_fixes = load_title_fixes()
    overview = json.loads(OVERVIEW_MANIFEST.read_text(encoding="utf-8")).get("papers", {}) if OVERVIEW_MANIFEST.exists() else {}
    fixed_abstracts = 0
    fixed_kb_abstracts = 0
    imported_abstracts = 0
    fixed_titles = 0
    for r in papers_raw:
        pid = r["paper_id"]
        year = int(r["年份"])
        # 题目与摘要的人工校对项必须仍匹配其原始数据集记录。
        title_fix = title_fixes.get(pid)
        use_title_fix = (bool(title_fix) and (title_fix.get("title") or "").strip()
                         and curated_fix_matches_row(title_fix, r))
        paper_title = title_fix["title"].strip() if use_title_fix else r["论文标题"].strip()
        if use_title_fix:
            fixed_titles += 1

        # 摘要补抓：默认只替换标题推断摘要；显式标记的校对项可订正已有摘要。
        fix = abstract_fixes.get(pid)
        fix_matches = bool(fix) and curated_fix_matches_row(fix, r)
        use_fix = (fix_matches and (fix.get("abstract") or "").strip()
                   and (r["摘要来源"].strip() == "title_inference" or fix.get("replace_existing")))
        if use_fix:
            abstract_original = True
            abstract_text = fix["abstract"].strip()
            fixed_abstracts += 1
            if fix.get("import_file") == "摘要补充数据集_20261208.zip":
                imported_abstracts += 1
            if fix.get("source") == "security_kb":
                fixed_kb_abstracts += 1
        else:
            abstract_original = r["摘要是否原文"].strip().lower() == "yes"
            abstract_text = r["论文摘要"].strip()
        artifact_description = ""
        if is_artifact_description(abstract_text):
            artifact_description, abstract_text, abstract_original = abstract_text, "", False
        topics = classify(paper_title, abstract_text)
        dirs = [d for d in aggregate_directions(topics) if d != "unclassified"]
        if not dirs and topics == ["unclassified"] and use_fix:
            # 真实摘要未命中任何规则时回退主表原摘要（标题+占位文本）的分类，避免方向归类倒退
            fallback_topics = classify(paper_title, r["论文摘要"])
            dirs = [d for d in aggregate_directions(fallback_topics) if d != "unclassified"]
        if not dirs and topics == ["unclassified"]:
            dirs = ["unclassified"]
        # 模型辅助归类：规则未命中的论文用模型按标题与摘要分配方向
        if dirs == ["unclassified"] and pid in model_assignments:
            valid = [d for d in model_assignments[pid]
                     if d in {x["id"] for x in direction_definitions()} and d != "unclassified"]
            if valid:
                dirs = valid[:3]
                model_assigned += 1
        url, conference_url, doi = paper_links(r, shared_urls)
        link_fix = link_fixes.get(pid, {})
        doi_source = ""
        url_source = ""
        if link_fix:
            if not doi and link_fix.get("doi"):
                doi = link_fix["doi"]
                doi_source = link_fix.get("doi_source", "")
            if not url and link_fix.get("url"):
                url = link_fix["url"]
                url_source = link_fix.get("url_source", "")
        paper = {"id": pid, "title": paper_title, "conference": r["会议"].strip(),
                 "year": year, "url": url, "direction_ids": dirs,
                 "abstract_original": abstract_original}
        if overview.get(pid, {}).get("image"):
            paper["has_overview"] = True
        if use_title_fix:
            paper["title_corrected"] = True
        if conference_url:
            paper["conference_url"] = conference_url
        if url and url_source:
            paper["url_source"] = url_source
        if doi:
            paper["doi"] = doi
            if doi_source:
                paper["doi_source"] = doi_source
            if link_fix.get("doi_is_preprint"):
                paper["doi_is_preprint"] = True
        award_row = awards.get(pid)
        award = (award_row.get("奖项", "").strip() if award_row else "") or paper_award(r)
        if HONORABLE_MENTION in award.lower():
            award = ""
        if award:
            paper["award"] = award
            if award_row:
                paper["award_source"] = award_row.get("来源", "")
        work = openalex_works.get(pid)
        if work:
            paper["citations"] = int(work.get("cited_by_count") or 0)
            paper["citation_source"] = "Semantic Scholar" if work.get("via") == "semantic_scholar" else "OpenAlex"
            paper["citation_match"] = work.get("via", "")
        if paper["abstract_original"]:
            tags = paper_method_tags(abstract_text)
            if tags:
                paper["tags"] = tags
        papers.append(paper)
        detail = {"abstract": abstract_text,
                  "abstract_source": (fix.get("source") or r["摘要来源"].strip()) if use_fix else r["摘要来源"].strip(),
                  "abstract_original": abstract_original,
                  "authors": paper_author_names(r)}
        if pid in overview:
            detail["overview"] = overview[pid]
        if doi_source:
            detail["doi_source"] = doi_source
        if url_source:
            detail["url_source"] = url_source
        if artifact_description:
            detail["artifact_description"] = artifact_description
        if use_fix:
            if fix.get("source_url"):
                detail["abstract_source_url"] = fix["source_url"]
            if fix.get("source_ref"):
                detail["abstract_source_ref"] = fix["source_ref"]
        if use_title_fix:
            detail["title_source"] = title_fix.get("source", "")
            if title_fix.get("source_ref"):
                detail["title_source_ref"] = title_fix["source_ref"]
            if title_fix.get("source_url"):
                detail["title_source_url"] = title_fix["source_url"]
        entries, seen = [], set()
        for row in sorted(affs_by_paper.get(pid, []),
                          key=lambda x: int(x["作者顺序"]) if x["作者顺序"].strip().isdigit() else 999):
            name = row["作者姓名"].strip()
            if not name:
                continue
            insts = []
            for inst, code, _ in affiliation_locations(row):
                inst = clean_inst_name(inst)
                if inst:
                    insts.append({"name": inst, "country_code": code or ""})
            if insts and (name, tuple(i["name"] for i in insts)) not in seen:
                seen.add((name, tuple(i["name"] for i in insts)))
                entries.append({"name": name, "affiliations": insts,
                                "mapping_scope": row.get("作者单位映射范围", "")})
        if entries:
            detail["author_affiliations"] = entries
        details_by_year[year][pid] = detail

    papers.sort(key=lambda p: (p["year"], p["id"]))
    # unclassified 只是“未命中任何方向”的兜底桶，不作为可浏览方向暴露
    directions = [d for d in direction_definitions() if d["id"] != "unclassified"]
    groups = direction_group_definitions()
    for d in directions:
        d["paper_count"] = sum(1 for p in papers if d["id"] in p["direction_ids"])
    for g in groups:
        g["paper_count"] = sum(1 for p in papers if set(p["direction_ids"]).intersection(g["direction_ids"]))

    country_names = None
    year_status = year_status_from_dataset()
    remaining_unclassified = sum(1 for p in papers if p["direction_ids"] == ["unclassified"])
    meta = {
        "generated_at": date.today().isoformat(),
        "source_snapshot": "2026-12-04",
        "schema_version": 1,
        "source_dataset": "学界与工业界安全研究变化/数据集（D1 论文主表与作者单位明细）",
        "papers": len(papers),
        "paper_years": sorted({p["year"] for p in papers}),
        "conferences": sorted({p["conference"] for p in papers}),
        "direction_count": len(directions),
        "direction_group_count": len(groups),
        "awarded_papers": sum(1 for p in papers if p.get("award")),
        "papers_with_doi": sum(1 for p in papers if p.get("doi")),
        "papers_with_doi_preprint": sum(1 for p in papers if p.get("doi_is_preprint")),
        "papers_with_official_url": sum(1 for p in papers if p.get("url")),
        "papers_with_abstract_original": sum(1 for p in papers if p.get("abstract_original")),
        "papers_with_overview": sum(1 for p in papers if overview.get(p["id"], {}).get("image")),
        "papers_with_reviewed_overview": sum(1 for p in papers if overview.get(p["id"], {}).get("image") and overview[p["id"]].get("reviewed")),
        "papers_with_citations": sum(1 for p in papers if p.get("citations") is not None),
        "year_status": {str(k): v for k, v in sorted(year_status.items())},
        "method_tags": {
            "user-study": "含用户研究/参与者实验", "measurement": "大规模测量/实证",
            "formal-methods": "形式化验证/安全证明", "open-artifact": "公开代码或工件",
            "vuln-disclosure": "CVE 或漏洞披露",
        },
        "notes": [
            "论文数据来源：安全四大会（IEEE S&P、ACM CCS、USENIX Security、NDSS）2016—2026 主表快照 2026-12-04。",
            "研究方向由本地分类规则对论文标题与摘要打标（多标签），是站点分析标签而非作者自述；"
            f"{remaining_unclassified} 篇仍未命中，另有 {model_assigned} 篇未命中论文由模型按标题与摘要辅助归类"
            "（人工抽查，明细见 data_pipeline/unclassified_assignments.json）。",
            f"摘要补抓与订正：{fixed_abstracts - fixed_kb_abstracts} 篇摘要采用公开来源"
            "（top4 安全知识库、会议官网、OpenAlex、Semantic Scholar、arXiv 等，明细与溯源见 paper-details 的 abstract_source 字段）。",
            "2026-12-09 合并补充采集：392 篇摘要补充/校正；1,899 篇补充 DOI（其中 673 篇为 arXiv 预印本 DOI）、4,115 篇补充出版商官方页（Crossref）。",
            f"2026-12-08 摘要补充数据集合并 {imported_abstracts} 篇；部分截断内容经会议页面或论文 PDF 核对恢复，"
            "逐条变更记录见 data_pipeline/abstract_review/abstract_import_20261208.json。",
            f"安全知识库订正：{fixed_kb_abstracts} 篇错误、残缺或缺失摘要，{fixed_titles} 篇题目经核对后订正；"
            "来源链接与原始标题校验信息保存在论文详情和 data_pipeline/abstract_fixes.json。",
            "方法与证据标签由摘要规则识别，仅供筛选参考，不代表论文全部特征。",
            f"被引数覆盖 {meta_citation_note(papers)}；来源与抓取时间见论文标签。",
            "获奖徽标来自官方核验获奖主表，按数据集口径排除 Honorable Mention；2026 年为阶段性快照。",
            "外链分层：论文专属官方页 > 出版方 DOI 页 > 通用会议列表页；任何论文均可经 DBLP / Google Scholar 检索入口查找全文。",
            "作者与署名单位为论文公开署名信息，不代表作者当前任职或国籍。",
        ],
        "site_view": "按研究方向浏览安全四大会论文（2016—2026）",
    }
    data = {"meta": meta, "papers": papers, "directions": directions, "direction_groups": groups}
    SITE.mkdir(parents=True, exist_ok=True)
    size, _ = write_json(SITE / "data.json", data)

    # 论文谱系作者目录（独立文件，谱系页按需加载；已剔除机构名/解析噪声并标记同名）
    catalog, dropped_authors, merged_author_count, author_insts = build_author_catalog(papers_raw, affs_by_paper, openalex_works)
    author_meta = {
        "generated_at": meta["generated_at"],
        "source": "数据集署名顺序 + OpenAlex authorships（is_corresponding / author id）",
        "authors": len(catalog),
        "dropped_noise": len(dropped_authors),
        "merged_entries": merged_author_count,
        "ambiguous": sum(1 for a in catalog if a.get("ambiguous")),
        "notes": ["作者身份以 OpenAlex 作者 ID 跨论文聚合，未覆盖论文退回规范化姓名聚合。",
                  "一作取数据集署名顺序第 1 位；末位作者按署名顺序标注；通讯仅取 OpenAlex is_corresponding 明确标注。",
                  "通讯作者仅显示 OpenAlex 的明确标注，未标注不代表没有通讯作者。",
                  "共一（等同贡献）在数据集与 OpenAlex 中均无标注字段，不作推断。",
                  "同名条目标记 ambiguous，作者页会提示'同名待消歧'。",
                  f"已剔除 {len(dropped_authors)} 条机构名/解析噪声条目（如 'University of California' 被当作作者）。"],
    }
    write_json(SITE / "authors.json", {"meta": author_meta, "authors": catalog})

    # 作者机构表（学者卡片显示署名机构与篇数）
    write_json(SITE / "author-institutions.json",
               {"generated_at": meta["generated_at"], "authors": author_insts})

    # 论文级作者映射（列表作者行 / BibTeX / 作者链接共用）
    paper_authors = build_paper_authors(papers_raw, catalog)
    write_json(SITE / "paper-authors.json",
               {"generated_at": meta["generated_at"], "papers": paper_authors})

    # 机构画像数据（ROR 优先聚合）
    institutions = build_institutions(papers, affs, catalog)
    write_json(SITE / "institutions.json",
               {"generated_at": meta["generated_at"], "institutions": institutions})

    # 合作关系网络（按方向聚合的 hub 与合著对，谱系页网络图用）
    collaboration = build_collaboration(papers, catalog)
    write_json(SITE / "collaboration.json", collaboration)

    # 方向年度统计：发文数 / 学者数 / 机构数（方向专题页年度变化切换）
    direction_stats = build_direction_stats(papers, catalog, affs_by_paper,
                                            [d["id"] for d in directions])
    write_json(SITE / "direction-stats.json", direction_stats)

    for path in SITE.glob("paper-details/*.json*"):
        path.unlink()
    detail_dir = SITE / "paper-details"
    detail_dir.mkdir(exist_ok=True)
    for year, details in sorted(details_by_year.items()):
        write_json(detail_dir / f"{year}.json", details)

    papers_direction_names_cache["directions"] = directions
    index_size, related_paper_ids, document_terms, postings, document_frequency = build_search_index(papers, details_by_year)
    related = build_related(document_terms, postings, document_frequency, related_paper_ids)
    write_json(SITE / "related.json",
               {"generated_at": meta["generated_at"], "related": dict(zip(related_paper_ids, related))})
    print(f"OK papers={len(papers)} directions={len(directions)} awarded={meta['awarded_papers']} "
          f"doi={meta['papers_with_doi']} official_url={meta['papers_with_official_url']} "
          f"model_assigned={model_assigned} unclassified={remaining_unclassified} "
        f"abstracts_fixed={fixed_abstracts} kb_abstracts_corrected={fixed_kb_abstracts} titles_corrected={fixed_titles} "
          f"data={size / 1048576:.1f}MB search_index={index_size / 1048576:.2f}MB gzip")


def build_direction_stats(papers, catalog, affs_by_paper, direction_ids):
    """按方向 × 年份聚合：发文数、学者数、机构数（方向页年度变化切换用）。"""
    years = sorted({p["year"] for p in papers})
    dirs = ["__all__"] + list(direction_ids)
    stats = {d: {"papers": {y: 0 for y in years},
                 "authors": {y: set() for y in years},
                 "institutions": {y: set() for y in years}} for d in dirs}
    paper_by_id = {p["id"]: p for p in papers}
    for p in papers:
        buckets = [d for d in dirs if d == "__all__" or d in p["direction_ids"]]
        for d in buckets:
            stats[d]["papers"][p["year"]] += 1
    for author in catalog:
        seen = set()
        for entry in author["papers"]:
            p = paper_by_id.get(entry["paper_id"])
            if not p or p["year"] not in stats["__all__"]["authors"]:
                continue
            for d in ("__all__", *p["direction_ids"]):
                key = (d, p["year"])
                if key not in seen:
                    seen.add(key)
                    stats[d]["authors"][p["year"]].add(author["key"])
    for pid, rows in affs_by_paper.items():
        p = paper_by_id.get(pid)
        if not p:
            continue
        insts = set()
        for row in rows:
            for inst in [x.strip() for x in row["institution_canonical"].split(";") if x.strip()]:
                insts.add(inst)
        if not insts:
            continue
        for d in ("__all__", *p["direction_ids"]):
            stats[d]["institutions"][p["year"]] |= insts
    out = {}
    for d in dirs:
        out[d] = {
            "papers": [stats[d]["papers"][y] for y in years],
            "authors": [len(stats[d]["authors"][y]) for y in years],
            "institutions": [len(stats[d]["institutions"][y]) for y in years],
        }
    return {"generated_at": date.today().isoformat(), "years": years, "directions": out}


def affiliation_locations(row):
    institutions = [x.strip() for x in row["institution_canonical"].split(";") if x.strip()]
    codes = [x.strip().upper() for x in row["country_code"].split(";") if x.strip()]
    regions = [x.strip() for x in row["region"].split(";") if x.strip()]
    for i, institution in enumerate(institutions):
        code = codes[i] if len(codes) == len(institutions) else codes[0] if len(codes) == 1 else ""
        yield institution, code, regions[i] if len(regions) == len(institutions) else regions[0] if len(regions) == 1 else ""


if __name__ == "__main__":
    main()
