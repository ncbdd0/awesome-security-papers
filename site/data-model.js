(function (root) {
  "use strict";
  function normText(text) {
    return (text || "").normalize("NFKC").toLocaleLowerCase();
  }
  function matchesPaperText(paper, query, directions) {
    if (!query) return true;
    const names = new Map(directions.map(d => [d.id, d.name]));
    const text = [paper.title, paper.conference, String(paper.year), paper.award || "",
      ...paper.direction_ids.map(id => names.get(id) || id)].join(" ").normalize("NFKC").toLocaleLowerCase();
    return text.includes(normText(query));
  }
  // 论文库筛选：年份、会议、方向（单选）、方法标签、关键词（向量索引或文本兜底）。
  function selectPapers(data, options, searchResults = null) {
    return data.papers.filter(paper => {
      if (options.conference && paper.conference !== options.conference) return false;
      if (options.yearFrom && paper.year < Number(options.yearFrom)) return false;
      if (options.yearTo && paper.year > Number(options.yearTo)) return false;
      if (options.direction && !paper.direction_ids.includes(options.direction)) return false;
      if (options.paperFilter === "awarded" && !paper.award) return false;
      if (options.paperFilter === "original" && !paper.abstract_original) return false;
      if (options.paperFilter === "overview" && !paper.has_overview) return false;
      if (options.methodTag && !(paper.tags || []).includes(options.methodTag)) return false;
      if (options.search) {
        if (searchResults) {
          if (!searchResults.has(paper.id)) return false;
        } else if (!matchesPaperText(paper, options.search, data.directions)) return false;
      }
      return true;
    });
  }
  function directionCounts(papers) {
    const counts = {};
    papers.forEach(paper => paper.direction_ids.forEach(id => {
      if (id !== "unclassified") counts[id] = (counts[id] || 0) + 1;
    }));
    return counts;
  }
  function yearTotals(papers, years) {
    const totals = new Map(years.map(y => [y, 0]));
    papers.forEach(paper => { if (totals.has(paper.year)) totals.set(paper.year, totals.get(paper.year) + 1); });
    return years.map(y => totals.get(y));
  }
  function tokenizeQuery(query) {
    const terms = new Map();
    const addTerm = (term, weight = 1) => terms.set(term, Math.min(4, (terms.get(term) || 0) + weight));
    const normalized = normText(query);
    for (const part of normalized.match(/[a-z0-9]+|[\u3400-\u9fff]+/g) || []) {
      if (/^[\u3400-\u9fff]+$/.test(part)) {
        if (part.length === 1) addTerm(part);
        else for (let i = 0; i < part.length - 1; i++) addTerm(part.slice(i, i + 2));
      } else if (part.length > 1) addTerm(part);
    }
    return terms;
  }
  // TF-IDF 向量检索（与学者站一致）：返回 Map(paper_id -> {score, fields, terms})。
  // fields 标明命中位置：title / direction / abstract，供结果列表显示"命中理由"。
  function searchPapers(index, query, papers, options = {}) {
    const empty = new Map();
    if (!index || index.schema_version !== 1 || !query) return empty;
    if (index.paper_ids.length !== papers.length
      || index.paper_ids[0] !== papers[0]?.id
      || index.paper_ids.at(-1) !== papers.at(-1)?.id) return empty;
    const exact = normText(query).trim().replace(/^https?:\/\/doi\.org\//, "");
    const results = new Map();
    const exactPapers = papers.filter(p => normText(p.id) === exact || normText(p.title) === exact || normText(p.doi || "") === exact);
    if (exactPapers.length) {
      exactPapers.forEach(p => results.set(p.id, { score: 2, fields: ["title"], terms: [query] }));
      return results;
    }
    const queryTerms = tokenizeQuery(query);
    if (!queryTerms.size) return empty;
    const documentCount = index.paper_ids.length;
    const queryVector = new Map();
    let queryNormSquared = 0;
    for (const [term, weight] of queryTerms) {
      const posting = index.postings[term];
      if (!posting?.length) continue;
      const inverseFrequency = Math.log((documentCount + 1) / (posting.length / 2 + 1)) + 1;
      const vectorWeight = weight * inverseFrequency;
      queryVector.set(term, { posting, inverseFrequency, vectorWeight });
      queryNormSquared += vectorWeight * vectorWeight;
    }
    if (!queryVector.size) return empty;
    const termHits = new Map();      // docIndex -> Set(term)
    const scores = new Map();
    for (const [term, { posting, inverseFrequency, vectorWeight }] of queryVector) {
      for (let i = 0; i < posting.length; i += 2) {
        const documentIndex = posting[i];
        const termFrequency = posting[i + 1];
        const documentWeight = (1 + Math.log(termFrequency)) * inverseFrequency;
        scores.set(documentIndex, (scores.get(documentIndex) || 0) + vectorWeight * documentWeight);
        if (!termHits.has(documentIndex)) termHits.set(documentIndex, new Set());
        termHits.get(documentIndex).add(term);
      }
    }
    const queryNorm = Math.sqrt(queryNormSquared);
    const minimumSimilarity = queryVector.size === 1 ? 0.075 : 0.055;
    const directionNames = new Map((options.directions || []).map(d => [d.id, d.name]));
    for (const [documentIndex, dotProduct] of scores) {
      const similarity = dotProduct / (queryNorm * (index.norms[documentIndex] || 1));
      if (similarity < minimumSimilarity) continue;
      const paper = papers[documentIndex];
      if (!paper || paper.id !== index.paper_ids[documentIndex]) continue;
      if (options.yearFrom && paper.year < Number(options.yearFrom)) continue;
      if (options.yearTo && paper.year > Number(options.yearTo)) continue;
      if (options.conference && paper.conference !== options.conference) continue;
      const hits = termHits.get(documentIndex) || new Set();
      const fields = [];
      const titleText = normText(paper.title);
      const dirText = normText([...paper.direction_ids].map(id => directionNames.get(id) || "").join(" "));
      for (const term of hits) {
        if (titleText.includes(term)) { fields.push("title"); break; }
      }
      if (!fields.length) {
        for (const term of hits) {
          if (dirText.includes(term)) { fields.push("direction"); break; }
        }
      }
      if (!fields.length) fields.push("abstract");
      results.set(paper.id, { score: similarity, fields, terms: [...hits] });
    }
    return results;
  }
  const api = { selectPapers, directionCounts, yearTotals, searchPapers, searchPaperIds: legacySearchIds, matchesPaperText };
  // 兼容旧签名：返回 Set
  function legacySearchIds(index, query, papers, options = {}) {
    return new Set(searchPapers(index, query, papers, options).keys());
  }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PaperModel = api;
})(typeof window !== "undefined" ? window : globalThis);
