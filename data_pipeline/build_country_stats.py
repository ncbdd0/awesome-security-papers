# -*- coding: utf-8 -*-
"""构建国家维度统计（供 map.html 独立地图页使用）。

产出 site/data/country-stats.json.gz：
- meta：投影尺寸、快照、口径说明
- directions[dir] = { papers, countries: [ {cc, papers, intl, institutions, years:{y:n}, top_institutions:[{name, papers}] } ] }

口径：
- papers = 该方向下至少有一家署名机构落在该国的论文数（一篇论文可计入多个国家）；
- intl   = 其中同时包含另一国家署名机构的论文数（跨国合作）；
- institutions = 该方向下该国出现的署名机构数；
- 论文→机构的对应来自站内已生成的 institutions.json.gz，不读取外部数据集。

输入：site/data/institutions.json.gz、site/data/data.json.gz
"""
from __future__ import annotations

import gzip
import json
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
SITE = HERE.parent / "site" / "data"
TOP_INSTITUTIONS = 6


def read_json_gz(path: Path):
    with gzip.open(path, "rt", encoding="utf-8") as f:
        return json.load(f)


def write_json_gz(path: Path, value):
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.write_bytes(payload)
    with gzip.GzipFile(filename="", fileobj=open(str(path) + ".gz", "wb"), mode="wb",
                       compresslevel=9, mtime=0) as f:
        f.write(payload)
    return len(payload), (path.parent / (path.name + ".gz")).stat().st_size


def main():
    data = read_json_gz(SITE / "data.json.gz")
    institutions = read_json_gz(SITE / "institutions.json.gz")["institutions"]

    paper_by_id = {paper["id"]: paper for paper in data["papers"]}
    direction_ids = [d["id"] for d in data["directions"]]

    # paper_id -> {country code: [institution names]}
    paper_countries: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for inst in institutions:
        cc = (inst.get("country") or "").strip()
        if not cc:
            continue
        for paper_id in inst.get("papers", []):
            if paper_id in paper_by_id:
                paper_countries[paper_id][cc].append(inst["name"])

    year_of = {pid: paper["year"] for pid, paper in paper_by_id.items()}

    def build(direction: str):
        wanted = None if direction == "__all__" else direction
        papers = [paper for paper in data["papers"]
                  if wanted is None or wanted in paper["direction_ids"]]
        stats: dict[str, dict] = {}
        for paper in papers:
            countries = paper_countries.get(paper["id"], {})
            if not countries:
                continue
            multi = len(countries) > 1
            for cc, inst_names in countries.items():
                entry = stats.setdefault(cc, {
                    "papers": 0, "intl": 0,
                    "institutions": set(),
                    "years": Counter(),
                    "inst_papers": Counter(),
                })
                entry["papers"] += 1
                if multi:
                    entry["intl"] += 1
                entry["institutions"].update(inst_names)
                entry["years"][paper["year"]] += 1
                for name in set(inst_names):
                    entry["inst_papers"][name] += 1
        rows = []
        for cc, entry in stats.items():
            years = {str(y): n for y, n in sorted(entry["years"].items())}
            rows.append({
                "cc": cc,
                "papers": entry["papers"],
                "intl": entry["intl"],
                "institutions": len(entry["institutions"]),
                "years": years,
                "top_institutions": [
                    {"name": name, "papers": count}
                    for name, count in entry["inst_papers"].most_common(TOP_INSTITUTIONS)
                ],
            })
        rows.sort(key=lambda row: (-row["papers"], row["cc"]))
        return {"papers": len(papers), "countries": rows}

    directions = {"__all__": build("__all__")}
    for direction in direction_ids:
        directions[direction] = build(direction)

    payload = {
        "generated_at": date.today().isoformat(),
        "source": "站内 institutions.json（署名机构→国家）+ data.json（论文方向与年份）",
        "rule": "papers = 该方向下至少一家署名机构位于该国的论文数；一篇论文可计入多个国家；"
                "intl = 其中同时含另一国家署名机构的论文数",
        "snapshot": data["meta"].get("source_snapshot", ""),
        "directions": directions,
    }
    raw, gz = write_json_gz(SITE / "country-stats.json", payload)
    sample = directions["__all__"]["countries"]
    print(f"country-stats.json：{raw / 1024:.1f}KB raw / {gz / 1024:.1f}KB gz")
    print(f"全部方向：{directions['__all__']['papers']} 篇论文 · {len(sample)} 个国家/地区")
    print("Top6：", [(row["cc"], row["papers"], row["intl"], row["institutions"]) for row in sample[:6]])


if __name__ == "__main__":
    main()
