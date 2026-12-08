# -*- coding: utf-8 -*-
"""构建合作地图数据（网站自建数据，不写数据集）。

产出：
- site/data/countries.json.gz   世界国家轮廓（等距圆柱投影，ISO3/ISO2/路径/包围盒/中心）
- site/data/geo-collaboration.json.gz  按研究方向聚合的合作地图数据：
    institutions（国家内确定性的伪随机散布位置，长期产出机构标 yellow）、
    cross_edges（跨国机构合作对，权 ≥2）、region_edges（NA/EA/EU 区域内部对）、
    country_fill（ISO2 → 涉及该国的合作论文数）、top_pairs（Top10）。

输入：数据集 02_作者单位地区.csv（机构→国家多数票）、site/data/data.json（论文方向标签）。
"""
from __future__ import annotations

import csv
import gzip
import hashlib
import json
import math
import sys
from collections import Counter, defaultdict
from datetime import date
from itertools import combinations
from pathlib import Path
from build_data import affiliation_locations

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
DATASET = Path("/Users/quan/11/学界与工业界安全研究变化/数据集")
SITE = HERE.parent / "site" / "data"
GEOJSON = HERE / "world-countries.geo.json"

W, LAT_TOP, LAT_BOTTOM = 1000, 84.0, -56.0
H = round((LAT_TOP - LAT_BOTTOM) / 180 * W / 2)  # 等距圆柱：纬度跨度对应高度
REGION_KEYS = {"North America": "NA", "East Asia": "EA", "Europe": "EU"}
INSTITUTION_CAP = 150
EDGE_CAP = 250
EDGE_MIN_WEIGHT = 2
INSET_EDGE_CAP = 80
TOP_PAIRS = 10

ISO3_TO_ISO2 = {
    "AFG": "AF", "ALB": "AL", "DZA": "DZ", "AGO": "AO", "ARG": "AR", "ARM": "AM", "AUS": "AU",
    "AUT": "AT", "AZE": "AZ", "BGD": "BD", "BLR": "BY", "BEL": "BE", "BIH": "BA", "BRA": "BR",
    "BGR": "BG", "CAN": "CA", "CHL": "CL", "CHN": "CN", "COL": "CO", "CRI": "CR", "HRV": "HR",
    "CUB": "CU", "CYP": "CY", "CZE": "CZ", "DNK": "DK", "DOM": "DO", "ECU": "EC", "EGY": "EG",
    "EST": "EE", "ETH": "ET", "FIN": "FI", "FRA": "FR", "GEO": "GE", "DEU": "DE", "GHA": "GH",
    "GRC": "GR", "HKG": "HK", "HUN": "HU", "ISL": "IS", "IND": "IN", "IDN": "ID", "IRN": "IR",
    "IRQ": "IQ", "IRL": "IE", "ISR": "IL", "ITA": "IT", "JPN": "JP", "JOR": "JO", "KAZ": "KZ",
    "KEN": "KE", "KGZ": "KG", "KWT": "KW", "LBN": "LB", "LIE": "LI", "LTU": "LT", "LUX": "LU",
    "LVA": "LV", "MAC": "MO", "MDA": "MD", "MYS": "MY", "MLT": "MT", "MUS": "MU", "MEX": "MX",
    "MNG": "MN", "MNE": "ME", "MAR": "MA", "MMR": "MM", "NAM": "NA", "NPL": "NP", "NLD": "NL",
    "NZL": "NZ", "NGA": "NG", "MKD": "MK", "NOR": "NO", "OMN": "OM", "PAK": "PK", "PAN": "PA",
    "PER": "PE", "PHL": "PH", "POL": "PL", "PRT": "PT", "PRK": "KP", "QAT": "QA", "ROU": "RO",
    "RUS": "RU", "RWA": "RW", "SAU": "SA", "SGP": "SG", "SVK": "SK", "SVN": "SI", "ZAF": "ZA",
    "KOR": "KR", "ESP": "ES", "LKA": "LK", "PSE": "PS", "SWE": "SE", "CHE": "CH", "SYR": "SY",
    "TWN": "TW", "TJK": "TJ", "TZA": "TZ", "THA": "TH", "TUN": "TN", "TUR": "TR", "TKM": "TM",
    "UKR": "UA", "ARE": "AE", "GBR": "GB", "USA": "US", "URY": "UY", "UZB": "UZ", "VEN": "VE",
    "VNM": "VN", "YEM": "YE", "SRB": "RS", "MNE": "ME", "CIV": "CI", "GRL": "GL", "KOS": "XK",
    "BHR": "BH", "BRN": "BN", "BTN": "BT", "BDI": "BI", "KHM": "KH", "CMR": "CM", "CAF": "CF",
    "TCD": "TD", "COD": "CD", "COG": "CG", "GMB": "GM", "GIN": "GN", "GNB": "GW", "GUY": "GY",
    "HTI": "HT", "HND": "HN", "JAM": "JM", "LAO": "LA", "LBR": "LR", "LBY": "LY", "MDG": "MG",
    "MWI": "MW", "MLI": "ML", "MRT": "MR", "MOZ": "MZ", "NAM": "NA", "NER": "NE", "NGA": "NG",
    "RWA": "RW", "SEN": "SN", "SLE": "SL", "SOM": "SO", "SSD": "SS", "SUR": "SR", "SWZ": "SZ",
    "TGO": "TG", "TTO": "TT", "UGA": "UG", "ZMB": "ZM", "ZWE": "ZW", "ATA": "AQ", "FJI": "FJ",
    "PNG": "PG", "SLB": "SB", "VUT": "VU", "NCL": "NC", "BOL": "BO", "PRY": "PY", "GUF": "GF",
    "BMU": "BM", "BLZ": "BZ", "BHS": "BS", "BRB": "BB", "ATG": "AG", "DMA": "DM", "GRD": "GD",
    "LCA": "LC", "VCT": "VC", "ATC": None, "SDN": "SD", "ERI": "ER", "DJI": "DJ", "CAF": "CF",
}


def write_json_gz(path, value):
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.write_bytes(payload)
    with open(str(path) + ".gz", "wb") as raw:
        with gzip.GzipFile(filename="", fileobj=raw, mode="wb", compresslevel=9, mtime=0) as f:
            f.write(payload)
    return len(payload), path.with_suffix(".gz").stat().st_size if False else (path.parent / (path.name + ".gz")).stat().st_size


def project(lon, lat):
    x = (lon + 180.0) / 360.0 * W
    lat = max(LAT_BOTTOM, min(LAT_TOP, lat))
    y = (LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM) * H
    return x, y


def ring_path(ring):
    parts = []
    for i, (lon, lat) in enumerate(ring):
        x, y = project(lon, lat)
        parts.append(f"{'M' if i == 0 else 'L'}{x:.1f} {y:.1f}")
    return "".join(parts) + "Z"


def build_countries():
    data = json.load(open(GEOJSON, encoding="utf-8"))
    countries = []
    for feature in data["features"]:
        iso3 = feature.get("id") or ""
        if not iso3 or iso3 == "ATA":  # 南极洲不绘制
            continue
        geometry = feature["geometry"]
        polygons = geometry["coordinates"]
        if geometry["type"] == "Polygon":
            polygons = [polygons]
        path = "".join(ring_path(ring) for poly in polygons for ring in poly)
        # 代表 bbox/中心取面积最大的 polygon（美国≠阿拉斯加、俄罗斯≠楚科奇）
        best_area, bbox, cx, cy = -1.0, [0, 0, 0, 0], 0.0, 0.0
        for poly in polygons:
            xs, ys = [], []
            for lon, lat in poly[0]:
                x, y = project(lon, lat)
                xs.append(x)
                ys.append(y)
            area = (max(xs) - min(xs)) * (max(ys) - min(ys))
            if area > best_area:
                best_area = area
                bbox = [round(min(xs), 1), round(min(ys), 1), round(max(xs), 1), round(max(ys), 1)]
                cx, cy = round(sum(xs) / len(xs), 1), round(sum(ys) / len(ys), 1)
        countries.append({
            "iso3": iso3,
            "iso2": ISO3_TO_ISO2.get(iso3, ""),
            "name": feature.get("properties", {}).get("name", iso3),
            "d": path,
            "bbox": bbox,
            "cx": cx,
            "cy": cy,
        })
    payload = {"meta": {"projection": "equirectangular", "width": W, "height": H,
                        "lat_top": LAT_TOP, "lat_bottom": LAT_BOTTOM},
               "countries": countries}
    raw, gz = write_json_gz(SITE / "countries.json", payload)
    print(f"countries.json：{len(countries)} 国，{raw / 1024:.0f}KB raw / {gz / 1024:.0f}KB gz")
    return payload


def institution_jitter(name, bbox):
    digest = hashlib.md5(name.encode("utf-8")).digest()
    fx = 0.22 + (digest[0] / 255) * 0.56
    fy = 0.22 + (digest[1] / 255) * 0.56
    x0, y0, x1, y1 = bbox
    return (x0 + fx * (x1 - x0), y0 + fy * (y1 - y0))


def load_ror_coords():
    """ROR 坐标（fetch_ror_coords.py 抓取）：机构名 → {lat,lng}。用于真实点位。"""
    path = HERE / "ror_coords.json"
    if not path.exists():
        return {}
    try:
        return json.load(open(path, encoding="utf-8"))
    except Exception:
        return {}


def main():
    countries_payload = build_countries()
    by_iso2 = {c["iso2"]: c for c in countries_payload["countries"] if c["iso2"]}
    ror_coords = load_ror_coords()
    ror_by_norm = {}
    for name, coord in ror_coords.items():
        ror_by_norm[name.casefold().strip()] = coord

    with open(DATASET / "01_D1_四大会论文主表" / "02_全球四大会作者单位地区.csv", encoding="utf-8-sig", newline="") as f:
        affs = list(csv.DictReader(f))
    site_data = json.load(open(SITE / "data.json", encoding="utf-8"))
    papers = site_data["papers"]

    # 机构 → 多数票国家 / 大区 / 论文年份集合
    inst_votes, inst_regions, inst_years = defaultdict(Counter), defaultdict(Counter), defaultdict(set)
    paper_year = {p["id"]: p["year"] for p in papers}
    for row in affs:
        for inst, code, region in affiliation_locations(row):
            inst_votes[inst][code] += 1
            inst_regions[inst][region] += 1
            if row["paper_id"] in paper_year:
                inst_years[inst].add(paper_year[row["paper_id"]])
    inst_info = {}
    for inst, votes in inst_votes.items():
        code = votes.most_common(1)[0][0]
        geo = by_iso2.get(code)
        if not geo:
            continue
        inst_info[inst] = {"cc": code, "region": inst_regions[inst].most_common(1)[0][0], "geo": geo}
    print(f"可定位机构：{len(inst_info)} / {len(inst_votes)}（无国家轮廓匹配的跳过）")

    paper_insts = defaultdict(set)
    for row in affs:
        for inst, _, _ in affiliation_locations(row):
            if inst in inst_info:
                paper_insts[row["paper_id"]].add(inst)

    total_years = len(site_data["meta"]["paper_years"])
    direction_keys = ["__all__"] + [d["id"] for d in site_data["directions"]]
    out = {}
    for key in direction_keys:
        dir_papers = [p for p in papers if key == "__all__" or key in p["direction_ids"]]
        pair_weight = Counter()
        country_fill = defaultdict(set)
        for paper in dir_papers:
            insts = sorted(paper_insts.get(paper["id"], ()))
            if len(insts) < 2:
                continue
            for a, b in combinations(insts, 2):
                pair_weight[(a, b)] += 1
            seen_cc = set()
            for inst in insts:
                cc = inst_info[inst]["cc"]
                if cc not in seen_cc:
                    seen_cc.add(cc)
                    country_fill[cc].add(paper["id"])
        # 跨国对与国内对分开排序截断，避免高权重国内对挤掉跨国边
        cross_candidates, domestic_candidates = [], []
        for (a, b), w in pair_weight.items():
            if w < EDGE_MIN_WEIGHT:
                continue
            (cross_candidates if inst_info[a]["cc"] != inst_info[b]["cc"] else domestic_candidates).append((a, b, w))
        cross_candidates.sort(key=lambda item: (-item[2], item[0], item[1]))
        kept_pairs = cross_candidates[:EDGE_CAP]
        region_selected = {}
        for region_name, region_key in REGION_KEYS.items():
            same = [item for item in domestic_candidates
                    if inst_info[item[0]]["region"] == region_name == inst_info[item[1]]["region"]]
            same.sort(key=lambda item: (-item[2], item[0], item[1]))
            region_selected[region_key] = same[:INSET_EDGE_CAP]
        participation = Counter()
        for a, b, _ in kept_pairs:
            participation[a] += 1
            participation[b] += 1
        dir_counts = Counter()
        for paper in dir_papers:
            for inst in paper_insts.get(paper["id"], ()):
                dir_counts[inst] += 1
        inst_names = {inst for pair in kept_pairs for inst in pair[:2]}
        inst_names |= {inst for pairs in region_selected.values() for pair in pairs for inst in pair[:2]}
        inst_names |= {inst for inst, _ in dir_counts.most_common(INSTITUTION_CAP)}
        inst_list = sorted(inst_names,
                           key=lambda inst: (-max(participation[inst], dir_counts[inst]), inst))
        index_of = {inst: i for i, inst in enumerate(inst_list)}
        years_span = max((len(inst_years[inst]) for inst in inst_list), default=0)
        yellow_threshold = max(10, total_years - 1)
        institutions = []
        real_points = 0
        for inst in inst_list:
            info = inst_info[inst]
            coord = ror_by_norm.get(inst.casefold().strip())
            if coord and coord.get("lat") is not None:
                jx, jy = project(coord["lng"], coord["lat"])
                real_points += 1
                source = "ror"
            else:
                jx, jy = institution_jitter(inst, info["geo"]["bbox"])
                source = "jitter"
            institutions.append({
                "name": inst, "cc": info["cc"], "region": info["region"],
                "x": round(jx, 1), "y": round(jy, 1),
                "papers": dir_counts[inst],
                "years": len(inst_years[inst]),
                "yellow": len(inst_years[inst]) >= yellow_threshold,
                "pos": source,
                "city": (coord or {}).get("city", ""),
            })
        cross = [[index_of[a], index_of[b], w] for a, b, w in kept_pairs]
        region_edges = {region_key: [[index_of[a], index_of[b], w] for a, b, w in pairs]
                        for region_key, pairs in region_selected.items()}
        pairs_top10 = []
        for (a, b), w in sorted(pair_weight.items(), key=lambda kv: (-kv[1], kv[0])):
            if inst_info[a]["cc"] != inst_info[b]["cc"]:
                pairs_top10.append({"a": a, "b": b, "w": w})
            if len(pairs_top10) >= TOP_PAIRS:
                break
        out[key] = {
            "papers": len(dir_papers),
            "institutions_total": len({inst for paper in dir_papers for inst in paper_insts.get(paper["id"], ())}),
            "institutions": institutions,
            "cross_edges": cross,
            "region_edges": region_edges,
            "country_fill": {cc: len(ids) for cc, ids in country_fill.items()},
            "top_pairs": pairs_top10,
        }

    payload = {
        "generated_at": date.today().isoformat(),
        "source": "数据集作者单位明细（机构→国家多数票 + ROR 坐标或确定性国内散布）+ 世界轮廓投影",
        "map": {"width": W, "height": H},
        "yellow_rule": f"机构论文覆盖 ≥{yellow_threshold} 个不同年份",
        "directions": out,
    }
    raw, gz = write_json_gz(SITE / "geo-collaboration.json", payload)
    sample = out["__all__"]
    real = sum(1 for i in sample["institutions"] if i["pos"] == "ror")
    print(f"geo-collaboration.json：{raw / 1048576:.1f}MB raw / {gz / 1048576:.1f}MB gz")
    print(f"全部方向：edges {len(sample['cross_edges'])}, institutions {len(sample['institutions'])}（ROR 真实点位 {real}），"
          f"fills {len(sample['country_fill'])}, yellow {sum(1 for i in sample['institutions'] if i['yellow'])}")
    print("Top10:", [(p["a"][:18], p["b"][:18], p["w"]) for p in sample["top_pairs"][:5]])


if __name__ == "__main__":
    main()
