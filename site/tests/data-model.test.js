const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { selectPapers, directionCounts, yearTotals, searchPaperIds, searchPapers, matchesPaperText } = require("../data-model.js");
const { gunzipSync } = require("node:zlib");

const data = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/data.json"), "utf8"));
const readGz = name => JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname, "../data", name))).toString("utf8"));
const base = { direction: "", search: "", conference: "", yearFrom: data.meta.paper_years[0], yearTo: data.meta.paper_years.at(-1) };

test("概览图筛选与详情清单一致且可组合会议筛选", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data_pipeline/overview_manifest.json"), "utf8")).papers;
  const ids = new Set(Object.entries(manifest).filter(([, item]) => item.image).map(([id]) => id));
  const selected = selectPapers(data, { ...base, paperFilter: "overview" });
  assert.equal(selected.length, data.meta.papers_with_overview);
  assert.deepEqual(new Set(selected.map(paper => paper.id)), ids);
  const ndss = selectPapers(data, { ...base, paperFilter: "overview", conference: "NDSS" });
  assert.ok(ndss.length > 0 && ndss.every(paper => paper.conference === "NDSS" && ids.has(paper.id)));
});

test("全量筛选覆盖全部论文", () => {
  assert.equal(selectPapers(data, base).length, data.meta.papers);
});

test("方向筛选只保留命中方向的论文", () => {
  const direction = data.directions.find(d => d.id !== "unclassified");
  const papers = selectPapers(data, { ...base, direction: direction.id });
  assert.equal(papers.length, direction.paper_count);
  assert.ok(papers.every(p => p.direction_ids.includes(direction.id)));
});

test("会议与年份筛选保持一致", () => {
  const papers = selectPapers(data, { ...base, conference: "NDSS", yearFrom: 2024, yearTo: 2026 });
  assert.ok(papers.length > 0);
  assert.ok(papers.every(p => p.conference === "NDSS" && p.year >= 2024 && p.year <= 2026));
});

test("方向论文计数与元数据一致", () => {
  const counts = directionCounts(data.papers);
  for (const d of data.directions) assert.equal(counts[d.id], d.paper_count, d.id);
});

test("年度趋势合计等于论文数", () => {
  const totals = yearTotals(data.papers, data.meta.paper_years);
  assert.equal(totals.reduce((a, b) => a + b, 0), data.meta.papers);
});

test("每篇论文至少有一个可用外链或检索入口", () => {
  for (const paper of data.papers) {
    const hasRealLink = Boolean(paper.url || paper.doi || paper.conference_url);
    const hasSearchEntry = Boolean(paper.title);
    assert.ok(hasRealLink || hasSearchEntry, paper.id);
  }
});

test("获奖徽标不包含 Honorable Mention 口径", () => {
  for (const paper of data.papers) {
    if (paper.award) assert.ok(!/honorable mention/i.test(paper.award), paper.id);
  }
});

test("引用量字段为非负整数或缺失", () => {
  for (const paper of data.papers) {
    if (paper.citations !== undefined) {
      assert.ok(Number.isInteger(paper.citations) && paper.citations >= 0, paper.id);
    }
  }
  assert.ok(data.meta.papers_with_citations > 0, "引用标签应覆盖部分论文");
});

test("合作地图数据：国家路径、跨国边与区域小图结构完整", async () => {
  const { gunzipSync } = require("node:zlib");
  const countries = JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname, "../data/countries.json.gz"))).toString("utf8"));
  const geo = JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname, "../data/geo-collaboration.json.gz"))).toString("utf8"));
  assert.ok(countries.countries.length > 150, "世界轮廓应覆盖多数国家");
  const all = geo.directions.__all__;
  assert.ok(all.cross_edges.length > 50, "跨国合作边应达到一定规模");
  for (const [i, j] of all.cross_edges) {
    assert.ok(all.institutions[i] && all.institutions[j], "跨国边端点必须在机构表中");
    assert.notEqual(all.institutions[i].cc, all.institutions[j].cc, "跨国边两端国家必须不同");
  }
  for (const key of ["NA", "EA", "EU"]) {
    assert.ok(Array.isArray(all.region_edges[key]), `区域 ${key} 边数组存在`);
  }
  assert.ok(Object.keys(all.country_fill).length > 30, "国家填充应覆盖多数有产出的国家");
});

test("搜索索引与论文表逐条对齐", () => {
  const index = readGz("paper-search-index.json.gz");
  assert.equal(index.schema_version, 1);
  assert.deepEqual(index.paper_ids, data.papers.map(p => p.id));
  assert.equal(index.norms.length, data.papers.length);
  const hits = searchPapers(index, "rowhammer", data.papers, { directions: data.directions });
  assert.ok(hits.size > 0, "rowhammer 应有向量检索命中");
  const best = [...hits.entries()].sort((a, b) => b[1].score - a[1].score)[0];
  assert.ok(best[1].score > 0 && best[1].fields.length > 0, "检索结果应带分数与命中位置");
});

test("相关度检索返回 Map 且带命中字段，兼容旧 Set 接口", () => {
  const index = readGz("paper-search-index.json.gz");
  const results = searchPapers(index, "fuzzing", data.papers, { directions: data.directions });
  assert.ok(results instanceof Map && results.size > 10);
  for (const [id, hit] of results) {
    assert.ok(state_byPaper_has(id), `命中 ID 应在论文表中：${id}`);
    assert.ok(["title", "abstract", "direction"].some(f => hit.fields.includes(f)), id);
  }
  const legacy = searchPaperIds(index, "fuzzing", data.papers);
  assert.ok(legacy instanceof Set && legacy.size === results.size);
});
function state_byPaper_has(id) {
  return data.papers.some(p => p.id === id);
}

test("模型辅助归类：全部论文只引用合法方向 id，未命中桶为空", () => {
  const valid = new Set(data.directions.map(d => d.id));
  const unclassified = data.papers.filter(p => p.direction_ids.includes("unclassified"));
  assert.equal(unclassified.length, 0, "716 篇未命中论文应由 unclassified_assignments.json 覆盖");
  for (const paper of data.papers) {
    for (const id of paper.direction_ids) assert.ok(valid.has(id), `${paper.id}: ${id}`);
    assert.ok(paper.direction_ids.length >= 1 && paper.direction_ids.length <= 8, paper.id);
  }
});

test("论文作者映射与论文表对齐，作者可带画像链接", () => {
  const payload = readGz("paper-authors.json.gz");
  const entries = Object.entries(payload.papers);
  assert.ok(entries.length > 7900, "作者映射应覆盖绝大多数论文");
  for (const [pid, authors] of entries) {
    assert.ok(data.papers.some(p => p.id === pid), pid);
    assert.ok(Array.isArray(authors) && authors.every(a => typeof a.n === "string"), pid);
  }
});

test("相关论文近邻表对齐且规模合理", () => {
  const payload = readGz("related.json.gz");
  const ids = new Set(data.papers.map(p => p.id));
  assert.equal(Object.keys(payload.related).length, data.papers.length);
  for (const [pid, related] of Object.entries(payload.related)) {
    assert.ok(ids.has(pid), pid);
    assert.ok(related.length <= 5 && related.every(id => ids.has(id) && id !== pid), pid);
  }
});

test("机构画像数据结构完整", () => {
  const payload = readGz("institutions.json.gz");
  assert.ok(payload.institutions.length > 3000, "机构应基本覆盖数据集规范名");
  const top = payload.institutions[0];
  assert.ok(top.paper_count >= 100 && top.name, "头部机构应有足够论文量");
  for (const inst of payload.institutions) {
    assert.ok(Array.isArray(inst.papers) && inst.papers.every(id => typeof id === "string"), inst.name);
    assert.ok(Array.isArray(inst.partners), inst.name);
  }
});

test("方法与证据标签使用受控词表", () => {
  const valid = new Set(["user-study", "measurement", "formal-methods", "open-artifact", "vuln-disclosure"]);
  const tagged = data.papers.filter(p => Array.isArray(p.tags) && p.tags.length);
  assert.ok(tagged.length > 800, "方法标签应覆盖相当数量论文");
  for (const paper of tagged) {
    for (const tag of paper.tags) assert.ok(valid.has(tag), `${paper.id}: ${tag}`);
    assert.ok(paper.abstract_original, "标签只应出现在原文摘要论文上");
  }
});

test("引用量覆盖率达标且来源可信", () => {
  const covered = data.papers.filter(p => p.citations !== undefined).length;
  assert.ok(covered / data.papers.length >= 0.88, `引用覆盖应 ≥88%，当前 ${(covered / data.papers.length * 100).toFixed(1)}%`);
  for (const paper of data.papers) {
    if (paper.citations !== undefined) assert.ok(["OpenAlex", "Semantic Scholar"].includes(paper.citation_source), paper.id);
  }
});

test("matchesPaperText 支持标题与方向命中", () => {
  const paper = data.papers.find(p => p.direction_ids.length > 1);
  assert.equal(matchesPaperText(paper, paper.title.slice(0, 12), data.directions), true);
  assert.equal(matchesPaperText(paper, "绝不存在的词组xyzq", data.directions), false);
});

test("方向主题计数按论文去重，获奖和原文摘要筛选使用数据字段", () => {
  for (const group of data.direction_groups) {
    const count = data.papers.filter(p => p.direction_ids.some(id => group.direction_ids.includes(id))).length;
    assert.equal(group.paper_count, count, group.name);
  }
  const awarded = selectPapers(data, { ...base, paperFilter: "awarded" });
  const original = selectPapers(data, { ...base, paperFilter: "original" });
  assert.equal(awarded.length, data.meta.awarded_papers);
  assert.ok(original.length > 0 && original.length < data.papers.length);
  assert.ok(original.every(p => p.abstract_original));
});

test("论文 ID 和 DOI 精确检索，以及合作论文与地图年份计数", () => {
  const index = readGz("paper-search-index.json.gz");
  const paper = data.papers.find(p => p.doi);
  assert.deepEqual([...searchPaperIds(index, paper.id, data.papers)], [paper.id]);
  assert.deepEqual([...searchPaperIds(index, paper.doi, data.papers)], [paper.id]);
  const authors = readGz("authors.json.gz").authors;
  const associatedIds = new Set(authors.flatMap(author => author.papers.map(entry => entry.paper_id)));
  assert.equal(readGz("collaboration.json.gz").directions.__all__.papers, associatedIds.size);
  const geo = readGz("geo-collaboration.json.gz");
  for (const direction of Object.values(geo.directions)) {
    for (const institution of direction.institutions) assert.ok(institution.years <= data.meta.paper_years.length);
  }
});

test("作者目录已剔除机构名噪声并支持末位作者统计", () => {
  const payload = readGz("authors.json.gz");
  const noise = /universit|institute|school of|department|academy of|ministry|csiro|data61|helmholtz/i;
  const offenders = payload.authors.filter(a => noise.test(a.name));
  assert.equal(offenders.length, 0, `作者目录不应含机构名：${offenders.slice(0, 3).map(a => a.name).join(", ")}`);
  for (const author of payload.authors) {
    assert.ok(Number.isInteger(author.last_count) && author.last_count >= 0, author.name);
    if (author.ambiguous) assert.ok(author.paper_count > 0, author.name);
  }
});
