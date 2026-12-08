# -*- coding: utf-8 -*-
"""为合作地图上的机构补抓 ROR 坐标（外部网络：ror.org API）。

输入：site/data/geo-collaboration.json 的 institutions（跨机构合作地图 Top 319 家）。
输出：data_pipeline/ror_coords.json {institution_name -> {lat, lng, ror, city, country}}。
坐标用于把地图上的机构点位从"国家内示意散布"升级为真实地理位置。
失败或未匹配的机构保持原示意位置，不影响构建。
"""
from __future__ import annotations

import gzip
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).resolve().parent
GEO = HERE.parent / "site" / "data" / "geo-collaboration.json.gz"
OUT = HERE / "ror_coords.json"


def norm(text):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", (text or "").lower())).strip()


def http_json(url, timeout=30):
    request = urllib.request.Request(url, headers={"User-Agent": "AwesomeSecPapers-geo/1.0 (mailto:quan@local)"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code in (404, 400, 422):
                return None
            time.sleep(2 * (attempt + 1))
        except Exception:
            if attempt == 2:
                return None
            time.sleep(2 * (attempt + 1))
    return None


def pick(result):
    for item in result.get("items") or []:
        org = item
        locations = org.get("locations") or []
        if not locations:
            continue
        geonames = locations[0].get("geonames_details") or {}
        lat, lng = geonames.get("lat"), geonames.get("lng")
        if lat is None or lng is None:
            continue
        names = org.get("names") or []
        display = next((n.get("value") for n in names if "ror_display" in (n.get("types") or [])), "") \
            or next((n.get("value") for n in names if "label" in (n.get("types") or [])), "")
        return {
            "lat": float(lat), "lng": float(lng),
            "ror": (org.get("id") or "").rsplit("/", 1)[-1],
            "city": geonames.get("name") or "",
            "country": geonames.get("country_code") or "",
            "display": display,
        }
    return None


def main():
    with gzip.open(GEO, "rt", encoding="utf-8") as f:
        geo = json.load(f)
    names = sorted({i["name"] for d in geo["directions"].values() for i in d.get("institutions", [])})
    print(f"目标机构 {len(names)} 家", flush=True)
    coords = json.loads(OUT.read_text()) if OUT.exists() else {}
    cache = {norm(k): v for k, v in coords.items()}
    fetched, failed = 0, 0
    for index, name in enumerate(names):
        key = norm(name)
        if key in cache:
            continue
        result = http_json("https://api.ror.org/v2/organizations?" + urllib.parse.urlencode({"query": name}))
        found = pick(result) if result else None
        if found:
            coords[name] = found
            cache[key] = found
            fetched += 1
        else:
            failed += 1
        if index % 20 == 0:
            print(f"  {index + 1}/{len(names)}，+{fetched}，缺 {failed}", flush=True)
        time.sleep(0.25)
    OUT.write_text(json.dumps(coords, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"完成：新增 {fetched}，未匹配 {failed}，合计 {len(coords)} 条 → {OUT}", flush=True)


if __name__ == "__main__":
    main()
