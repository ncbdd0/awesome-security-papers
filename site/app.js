"use strict";
const q = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));
const PAGE = document.body.dataset.page;
const state = {
  data: null, byPaper: new Map(), directionById: new Map(),
  paperDetailsByYear: new Map(), paperDetailRequests: new Map(),
  paperSearchIndex: null, paperSearchRequest: null, searchGeneration: 0,
  searchResults: null,
  paperAuthors: null, paperAuthorsRequest: null,
  relatedPapers: null,
  papers: [], page: 0, listToken: 0, paperDialogId: null,
  authorCatalog: null, paperCoauthors: new Map(), authorInstitutions: null,
  directionStats: null, directionMetric: "papers",
  network: { direction: "__all__", authorKey: null, countries: null, geo: null,
             geoLoading: null, countryStats: null, treeOpen: null, treeClosed: null,
             treeCards: null, mapCountry: null, collabPage: 1 },
  trendConference: "", compare: [],
  options: { direction: "", search: "", conference: "", paperFilter: "", methodTag: "", yearFrom: "", yearTo: "", sort: "relevance" },
};
const PAGE_SIZE = 20;
const COLLAB_PAGE_SIZE = 10;
// vivid-illustration「粉彩少女」分类配色。
const conferenceColors = { "ACM CCS": "#E9687A", "IEEE S&P": "#9693B6", "NDSS": "#C6A497", "USENIX Security": "#F1837A" };
const compareColors = ["#E9687A", "#9693B6", "#C6A497"];
const methodTagLabels = { "user-study": "用户研究", "measurement": "大规模测量", "formal-methods": "形式化验证",
  "open-artifact": "公开代码/工件", "vuln-disclosure": "CVE/漏洞披露" };
const safeHref = value => {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) && !url.username ? url.href : ""; }
  catch { return ""; }
};
function link(value, label, className = "", accessibleName = "") {
  const href = safeHref(value);
  return href ? `<a class="${className}" href="${esc(href)}" target="_blank" rel="noopener noreferrer"${accessibleName ? ` aria-label="${esc(accessibleName)}" title="${esc(accessibleName)}"` : ""}>${label}</a>` : "";
}
const doiHref = paper => paper.doi ? `https://doi.org/${paper.doi}` : "";
const dblpHref = paper => `https://dblp.org/search?q=${encodeURIComponent(paper.title)}`;
const scholarHref = paper => `https://scholar.google.com/scholar?q=${encodeURIComponent(paper.title)}`;
// 标题外链优先级：论文专属官方页 > 出版方 DOI 页 > DBLP 检索入口。
const paperHref = paper => safeHref(paper.url) || safeHref(doiHref(paper)) || dblpHref(paper);
const directionName = id => state.directionById.get(id)?.name || id;
const conferenceRank = conference => state.data.meta.conferences.indexOf(conference);
const citationBadge = paper => {
  if (paper.citations === undefined) return "";
  const tier = paper.citations >= 100 ? "high" : paper.citations >= 25 ? "mid" : "";
  return `<span class="badge cite ${tier}" title="${esc(paper.citation_source || 'OpenAlex')} 被引次数">被引 ${paper.citations}</span>`;
};
const methodBadges = paper => (paper.tags || []).map(tag =>
  `<span class="badge method" title="方法与证据标签由摘要规则识别，仅供参考">${esc(methodTagLabels[tag] || tag)}</span>`).join("");
const specialCountryNames = { CN: "中国大陆", HK: "中国香港", MO: "中国澳门", TW: "中国台湾", ZZ: "地区待识别" };
const countryDisplayNames = new Intl.DisplayNames(["zh-CN"], { type: "region" });
const countryLabel = code => {
  if (specialCountryNames[code]) return specialCountryNames[code];
  try { return countryDisplayNames.of(code) || code || "地区待识别"; }
  catch { return code || "地区待识别"; }
};
async function loadJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (!path.endsWith(".gz")) return response.json();
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Some hosts decompress gzip automatically; others serve the compressed file verbatim.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes));
  if (typeof DecompressionStream === "undefined") {
    const fallback = await fetch(path.slice(0, -3));
    if (!fallback.ok) throw new Error("此浏览器不支持解压数据文件");
    return fallback.json();
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text());
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const area = document.createElement("textarea");
    area.value = text; area.style.position = "fixed"; area.style.opacity = "0";
    document.body.appendChild(area); area.select();
    try { document.execCommand("copy"); return true; } catch { return false; }
    finally { area.remove(); }
  }
}

/* ── 自建下拉选择器（替代原生 select：原生弹层在各系统下字号/图标不可控） ── */
const customSelects = [];
function closeAllSelects(except) {
  customSelects.forEach(entry => { if (entry.wrapper !== except) entry.close(); });
}
function upgradeSelect(selectEl) {
  if (!selectEl || selectEl.dataset.cwUpgraded === "1") return;
  selectEl.dataset.cwUpgraded = "1";
  const wrapper = document.createElement("div");
  wrapper.className = "cw-select";
  selectEl.parentNode.insertBefore(wrapper, selectEl);
  wrapper.appendChild(selectEl);
  selectEl.classList.add("cw-native");
  selectEl.setAttribute("tabindex", "-1");
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "cw-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.innerHTML = '<span class="cw-label"></span><span class="cw-caret" aria-hidden="true"></span>';
  const popup = document.createElement("ul");
  popup.className = "cw-popup";
  popup.setAttribute("role", "listbox");
  popup.hidden = true;
  wrapper.append(trigger, popup);
  let activeIndex = -1;
  const syncLabel = () => {
    const option = selectEl.options[selectEl.selectedIndex];
    trigger.querySelector(".cw-label").textContent = option ? option.text : "";
    trigger.disabled = selectEl.disabled;
  };
  const renderList = () => {
    popup.innerHTML = [...selectEl.options].map((option, index) =>
      `<li role="option" class="cw-option${option.selected ? " selected" : ""}" data-index="${index}" aria-selected="${option.selected}">${esc(option.text)}</li>`).join("");
    activeIndex = Math.max(0, selectEl.selectedIndex);
    highlight();
  };
  const highlight = () => {
    [...popup.children].forEach((li, i) => li.classList.toggle("active", i === activeIndex));
  };
  const scrollActive = () => popup.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  const open = () => {
    closeAllSelects(wrapper);
    renderList();
    popup.hidden = false;
    wrapper.classList.add("open");
    trigger.setAttribute("aria-expanded", "true");
    scrollActive();
  };
  const close = () => {
    popup.hidden = true;
    wrapper.classList.remove("open");
    trigger.setAttribute("aria-expanded", "false");
  };
  const choose = index => {
    const option = selectEl.options[index];
    if (!option) return;
    selectEl.value = option.value;
    syncLabel();
    close();
    trigger.focus();
    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
  };
  trigger.addEventListener("click", event => {
    event.stopPropagation();
    popup.hidden ? open() : close();
  });
  trigger.addEventListener("keydown", event => {
    if (popup.hidden) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); open(); }
      return;
    }
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      activeIndex = Math.min(selectEl.options.length - 1, Math.max(0, activeIndex + delta));
      highlight(); scrollActive();
    } else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(activeIndex); }
    else if (event.key === "Tab") close();
  });
  popup.addEventListener("click", event => {
    const option = event.target.closest(".cw-option");
    if (option) choose(Number(option.dataset.index));
  });
  wrapper.addEventListener("click", event => {
    // 点在标签文字上也能展开
    if (event.target === wrapper) { event.stopPropagation(); popup.hidden ? open() : close(); }
  });
  const label = wrapper.closest(".select-item")?.querySelector("span");
  if (label) {
    label.style.cursor = "pointer";
    label.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); popup.hidden ? open() : close(); });
  }
  selectEl.addEventListener("change", syncLabel);
  customSelects.push({ wrapper, close, trigger });
  syncLabel();
}
function upgradeAllSelects() {
  document.querySelectorAll("select:not([data-cw-upgraded='1'])").forEach(upgradeSelect);
}
function refreshSelectLabels() {
  customSelects.forEach(entry => {
    const option = entry.trigger.closest(".cw-select")?.querySelector(".cw-native");
    if (!option) return;
    const selected = option.options[option.selectedIndex];
    entry.trigger.querySelector(".cw-label").textContent = selected ? selected.text : "";
  });
}
document.addEventListener("click", () => closeAllSelects(null));
document.addEventListener("keydown", event => { if (event.key === "Escape") closeAllSelects(null); });

/* ── 论文作者映射（列表作者行 / BibTeX / 作者链接共用） ── */
function loadPaperAuthors() {
  if (state.paperAuthors) return Promise.resolve(state.paperAuthors);
  if (!state.paperAuthorsRequest) {
    state.paperAuthorsRequest = loadJSON("data/paper-authors.json.gz")
      .then(payload => { state.paperAuthors = new Map(Object.entries(payload.papers)); return state.paperAuthors; })
      .catch(error => { state.paperAuthorsRequest = null; throw error; });
  }
  return state.paperAuthorsRequest;
}
function paperAuthorEntries(paperId) {
  return state.paperAuthors?.get(paperId) || [];
}
function authorLine(paperId, limit = 6) {
  const entries = paperAuthorEntries(paperId);
  if (!entries.length) return '<span class="muted">作者名单暂缺</span>';
  const shown = entries.slice(0, limit).map(a => a.k
    ? `<a href="author.html?key=${encodeURIComponent(a.k)}">${esc(a.n)}</a>` : esc(a.n));
  return shown.join(", ") + (entries.length > limit ? ` 等 ${entries.length} 人` : "");
}

/* ── URL 状态（论文库） ── */
function readURL() {
  const params = new URLSearchParams(location.search);
  const o = state.options, meta = state.data.meta;
  o.direction = state.directionById.has(params.get("direction")) ? params.get("direction") : "";
  o.search = params.get("q") || "";
  o.conference = meta.conferences.includes(params.get("conference")) ? params.get("conference") : "";
  o.paperFilter = ["awarded", "original", "overview"].includes(params.get("filter")) ? params.get("filter") : "";
  o.methodTag = Object.keys(methodTagLabels).includes(params.get("method")) ? params.get("method") : "";
  const validSorts = ["relevance", "year_asc", "title_asc", "citations_desc"];
  o.sort = validSorts.includes(params.get("sort")) ? params.get("sort")
    : o.search ? "relevance" : "year_desc";
  const minYear = meta.paper_years[0], maxYear = meta.paper_years.at(-1);
  o.yearFrom = meta.paper_years.includes(Number(params.get("from"))) ? Number(params.get("from")) : minYear;
  o.yearTo = meta.paper_years.includes(Number(params.get("to"))) ? Number(params.get("to")) : maxYear;
  if (o.yearFrom > o.yearTo) [o.yearFrom, o.yearTo] = [o.yearTo, o.yearFrom];
  state.page = Math.max(0, (Number.parseInt(params.get("page"), 10) || 1) - 1);
}
function saveURL(page = "library.html") {
  const params = new URLSearchParams(), o = state.options, years = state.data.meta.paper_years;
  for (const [key, value] of [["direction", o.direction], ["q", o.search], ["conference", o.conference],
    ["filter", o.paperFilter], ["method", o.methodTag]]) {
    if (value) params.set(key, value);
  }
  if (o.yearFrom !== years[0] || o.yearTo !== years.at(-1)) {
    params.set("from", o.yearFrom);
    params.set("to", o.yearTo);
  }
  if (o.sort !== (o.search ? "relevance" : "year_desc")) params.set("sort", o.sort);
  if (state.page) params.set("page", state.page + 1);
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}`);
}
function filterSummary() {
  const o = state.options, years = state.data.meta.paper_years;
  const parts = [];
  if (o.search) parts.push(`检索“${o.search}”`);
  if (o.direction) parts.push(directionName(o.direction));
  if (o.conference) parts.push(o.conference);
  if (o.paperFilter === "awarded") parts.push("获奖论文");
  if (o.paperFilter === "original") parts.push("有原文摘要");
  if (o.paperFilter === "overview") parts.push("有概览图");
  if (o.methodTag) parts.push(methodTagLabels[o.methodTag]);
  parts.push(o.yearFrom === years[0] && o.yearTo === years.at(-1)
    ? `${years[0]}–${years.at(-1)} 年`
    : o.yearFrom === o.yearTo ? `${o.yearFrom} 年` : `${o.yearFrom}–${o.yearTo} 年`);
  return parts.join(" · ");
}
function syncInputs() {
  const mapping = { search: "search", conference: "conference", sort: "sort", paperFilter: "paperFilter", methodFilter: "methodTag" };
  Object.entries(mapping).forEach(([id, key]) => { q(`#${id}`).value = state.options[key] ?? ""; });
  q("#direction").value = state.options.direction;
  updateYearControl();
  renderActiveFilters();
  refreshSelectLabels();
}
function updateYearControl() {
  const years = state.data.meta.paper_years;
  const from = q("#yearFrom"), to = q("#yearTo");
  from.min = to.min = years[0]; from.max = to.max = years.at(-1);
  from.value = state.options.yearFrom; to.value = state.options.yearTo;
  q("#yearStart").textContent = years[0];
  q("#yearEnd").textContent = years.at(-1);
  const range = years.at(-1) - years[0] || 1;
  q("#yearRangeFill").style.left = `${(Number(from.value) - years[0]) / range * 100}%`;
  q("#yearRangeFill").style.width = `${(Number(to.value) - Number(from.value)) / range * 100}%`;
  q("#yearValue").textContent = Number(from.value) === years[0] && Number(to.value) === years.at(-1)
    ? "全部年份" : Number(from.value) === Number(to.value)
      ? `${from.value} 年` : `${from.value}–${to.value} 年`;
}

/* ── 论文库 ── */
function sortPapers(papers, searchResults) {
  const list = [...papers], rank = conferenceRank;
  const scoreOf = id => searchResults?.get(id)?.score ?? 0;
  if (state.options.search && state.options.sort === "relevance" && searchResults)
    list.sort((a, b) => scoreOf(b.id) - scoreOf(a.id) || b.year - a.year || rank(a.conference) - rank(b.conference) || a.title.localeCompare(b.title));
  else if (state.options.sort === "year_asc")
    list.sort((a, b) => a.year - b.year || rank(a.conference) - rank(b.conference) || a.title.localeCompare(b.title));
  else if (state.options.sort === "title_asc")
    list.sort((a, b) => a.title.localeCompare(b.title) || b.year - a.year);
  else if (state.options.sort === "citations_desc")
    list.sort((a, b) => (b.citations ?? -1) - (a.citations ?? -1) || b.year - a.year || a.title.localeCompare(b.title));
  else
    list.sort((a, b) => b.year - a.year || rank(a.conference) - rank(b.conference) || a.title.localeCompare(b.title));
  return list;
}
function renderActiveFilters() {
  const o = state.options;
  const tokens = [];
  if (o.direction) tokens.push(`<button class="filter-token" data-remove="direction">${esc(directionName(o.direction))}<img src="assets/icons/x.svg" alt=""></button>`);
  if (o.paperFilter === "awarded") tokens.push('<button class="filter-token" data-remove="awarded">获奖论文<img src="assets/icons/x.svg" alt=""></button>');
  if (o.paperFilter === "original") tokens.push('<button class="filter-token" data-remove="original">有原文摘要<img src="assets/icons/x.svg" alt=""></button>');
  if (o.paperFilter === "overview") tokens.push('<button class="filter-token" data-remove="overview">有概览图<img src="assets/icons/x.svg" alt=""></button>');
  if (o.methodTag) tokens.push(`<button class="filter-token" data-remove="method">${esc(methodTagLabels[o.methodTag])}<img src="assets/icons/x.svg" alt=""></button>`);
  q("#activeFilters").innerHTML = tokens.join("");
}
const conferenceBadge = paper =>
  `<span class="badge conf" style="--c:${conferenceColors[paper.conference] || "#28549a"}">${esc(paper.conference)}</span>`;
function highlightText(text, terms) {
  const clean = esc(text);
  if (!terms?.length) return clean;
  const pattern = terms.filter(t => t.length > 1).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  if (!pattern) return clean;
  try {
    return clean.replace(new RegExp(`(${pattern})`, "gi"), "<mark>$1</mark>");
  } catch { return clean; }
}
function renderPaperCard(paper, searchHit) {
  const dirs = paper.direction_ids.filter(d => d !== "unclassified").slice(0, 4).map(directionName);
  const terms = searchHit?.fields?.includes("title") ? searchHit.terms : [];
  const fields = searchHit?.fields || [];
  const reason = fields.length
    ? `<span class="hit-reason">命中${fields.map(f => ({ title: "标题", abstract: "摘要", direction: "方向" }[f] || f)).join("、")}</span>` : "";
  const extHref = safeHref(paper.url) || safeHref(doiHref(paper));
  return `<li data-paper="${esc(paper.id)}">
    <div class="paper-card-top"><span class="badge year">${paper.year}</span>${conferenceBadge(paper)}${paper.award ? `<span class="badge award">${esc(paper.award)}</span>` : ""}${citationBadge(paper)}${methodBadges(paper)}${reason}</div>
    <h3 class="paper-title"><a href="paper.html?id=${encodeURIComponent(paper.id)}">${highlightText(paper.title, terms)}</a></h3>
    <p class="paper-authors-line">${authorLine(paper.id)}</p>
    <p class="paper-snippet" data-snippet="${esc(paper.id)}" hidden></p>
    <div class="paper-card-foot">
      <p class="paper-dirs">${dirs.map(d => `<a class="pd-direction" href="direction.html?id=${esc(paper.direction_ids.find(id => directionName(id) === d))}">${esc(d)}</a>`).join(" ") || '<span class="muted">未匹配方向标签</span>'}</p>
      <span class="paper-card-actions">
        ${extHref ? link(extHref, "打开论文 ↗", "text-button ext-open", `打开 ${esc(paper.title)} 官方页面`) : ""}
        <button type="button" class="text-button copy-bib" data-bib="${esc(paper.id)}">复制 BibTeX</button>
        <a class="text-button detail-open" href="paper.html?id=${encodeURIComponent(paper.id)}">查看详情</a>
      </span>
    </div>
  </li>`;
}
function bibtexFor(paper) {
  const authors = paperAuthorEntries(paper.id).map(a => a.n).join(" and ");
  const clean = value => String(value || "").replace(/[{}]/g, "");
  const fields = [`  title = {${clean(paper.title)}}`, `  author = {${clean(authors)}}`,
    `  booktitle = {${clean(paper.conference)}}`, `  year = {${paper.year}}`];
  if (paper.doi) fields.push(`  doi = {${clean(paper.doi)}}`);
  if (paper.url) fields.push(`  url = {${clean(paper.url)}}`);
  return `@inproceedings{${paper.id},\n${fields.join(",\n")}\n}\n`;
}
function downloadBlob(text, filename, type) {
  const href = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = href; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
async function hydratePaperList(pagePapers) {
  const token = ++state.listToken;
  if (!pagePapers.length) return;
  const years = [...new Set(pagePapers.map(paper => paper.year))];
  try {
    await Promise.all(years.map(loadPaperDetails));
    if (token !== state.listToken) return;
    const terms = state.searchResults?.get(pagePapers[0]?.id)?.terms || [];
    pagePapers.forEach(paper => {
      const slot = q(`[data-snippet="${paper.id}"]`);
      if (!slot) return;
      const abstract = state.paperDetailsByYear.get(paper.year)?.[paper.id]?.abstract || "";
      if (abstract && paper.abstract_original) {
        const trimmed = abstract.length > 260 ? abstract.slice(0, 260).replace(/\s+\S*$/, "") + "…" : abstract;
        slot.innerHTML = highlightText(trimmed, terms);
        slot.hidden = false;
      } else {
        slot.innerHTML = '<span class="muted">摘要为根据标题推断的内容，详情页可见。</span>';
        slot.hidden = false;
      }
    });
  } catch (error) {
    console.error("Paper list details load failed", error);
  }
}
async function loadPaperDetails(year) {
  if (state.paperDetailsByYear.has(year)) return state.paperDetailsByYear.get(year);
  if (!state.paperDetailRequests.has(year)) {
    const request = loadJSON(`data/paper-details/${year}.json.gz`)
      .then(details => { state.paperDetailsByYear.set(year, details); return details; })
      .catch(error => { state.paperDetailRequests.delete(year); throw error; });
    state.paperDetailRequests.set(year, request);
  }
  return state.paperDetailRequests.get(year);
}
function render() {
  if (!state.data) return;
  const o = state.options;
  state.searchResults = o.search && state.paperSearchIndex
    ? PaperModel.searchPapers(state.paperSearchIndex, o.search, state.data.papers,
        { directions: state.data.directions, yearFrom: o.yearFrom, yearTo: o.yearTo, conference: o.conference })
    : o.search ? null : null;
  state.papers = PaperModel.selectPapers(state.data, o, state.searchResults);
  const sorted = sortPapers(state.papers, state.searchResults);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  state.page = Math.min(Math.max(0, state.page), totalPages - 1);
  const start = state.page * PAGE_SIZE;
  const pagePapers = sorted.slice(start, start + PAGE_SIZE);
  q("#paperList").innerHTML = pagePapers.map(p => renderPaperCard(p, state.searchResults?.get(p.id))).join("");
  q("#empty").hidden = total > 0;
  const pagination = q("#pagination");
  pagination.hidden = total === 0;
  q("#pageSummary").textContent = `${total ? start + 1 : 0}–${Math.min(start + PAGE_SIZE, total)} / ${total.toLocaleString()} 篇 · 第 ${state.page + 1}/${totalPages} 页`;
  q("#pagePrevious").disabled = state.page === 0;
  q("#pageNext").disabled = state.page >= totalPages - 1;
  const jump = q("#pageJump");
  jump.max = totalPages; jump.value = state.page + 1;
  const first = Math.max(1, Math.min(state.page + 1 - 2, totalPages - 4));
  const last = Math.min(totalPages, first + 4);
  q("#pageNumbers").innerHTML = Array.from({ length: last - first + 1 }, (_, i) => {
    const number = first + i;
    return `<button type="button" class="page-number" data-page-number="${number}" ${number === state.page + 1 ? 'aria-current="page"' : ""} aria-label="第 ${number} 页">${number}</button>`;
  }).join("");
  renderActiveFilters();
  renderTrendPanel(state.papers);
  const countLabel = q("#libraryToolbarCount");
  if (countLabel) countLabel.textContent = `${filterSummary()} · ${total.toLocaleString()} 篇`;
  hydratePaperList(pagePapers);
  refreshSelectLabels();
  saveURL();
}

/* ── 趋势图（篇数 / 占比，2026 快照标识） ── */
function yearIsSnapshot(year) { return state.data.meta.year_status?.[String(year)]; }
function renderTrendPanel(papers, container = "#trendPanel", opts = {}) {
  const years = state.data.meta.paper_years;
  const conferences = state.data.meta.conferences;
  const chartColors = opts.colors || conferenceColors;
  const grid = new Map(years.map(y => [y, Object.fromEntries(conferences.map(c => [c, 0]))]));
  papers.forEach(paper => {
    const row = grid.get(paper.year);
    if (row && row[paper.conference] !== undefined) row[paper.conference]++;
  });
  const totals = years.map(y => conferences.reduce((sum, c) => sum + grid.get(y)[c], 0));
  const values = totals;
  const confValues = years.map(y => Object.fromEntries(conferences.map(c => [c, grid.get(y)[c]])));
  const max = Math.max(1, ...values);
  const W = 780, H = 200, top = 38, bottom = 28, left = 44, right = 8;
  const plotW = W - left - right, plotH = H - top - bottom;
  const slot = plotW / years.length, barW = Math.min(38, slot * 0.62);
  const bars = years.map((year, i) => {
    const x = left + i * slot + (slot - barW) / 2;
    const snapshot = yearIsSnapshot(year);
    let acc = 0;
    const segs = conferences.map(conf => {
      const value = confValues[i][conf];
      if (!value) return "";
      const h = Math.max(1.5, value / max * plotH);
      acc += h;
      return `<rect x="${x.toFixed(1)}" y="${(top + plotH - acc).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${chartColors[conf] || "#28549a"}" stroke="white" stroke-width="0.6"><title>${year} · ${esc(conf)} · ${value} 篇</title></rect>`;
    }).join("");
    const dash = snapshot ? ` stroke-dasharray="3 2.4"` : "";
    const frame = snapshot && totals[i] ? `<rect x="${(x - 1.6).toFixed(1)}" y="${(top + plotH - Math.max(2, values[i] / max * plotH) - 1.6).toFixed(1)}" width="${(barW + 3.2).toFixed(1)}" height="${(Math.max(2, values[i] / max * plotH) + 3.2).toFixed(1)}" fill="none" stroke="#8a641f" stroke-width="1"${dash}/>` : "";
    const label = snapshot ? `<text class="trend-snapshot-tag" x="${(x + barW / 2).toFixed(1)}" y="${(top + plotH - Math.max(2, values[i] / max * plotH) - 7).toFixed(1)}" text-anchor="middle">快照</text>` : "";
    return `<g class="trend-bar${snapshot ? " snapshot" : ""}" data-trend-year="${year}"><title>${year} 年 · 共 ${values[i]} 篇${snapshot ? " · 阶段性快照" : ""} · 点击筛选该年份</title>${segs}${frame}${label}${values[i] ? `<text class="trend-count" x="${(x + barW / 2).toFixed(1)}" y="${(top + plotH - Math.max(2, values[i] / max * plotH) - (snapshot ? 18 : 4)).toFixed(1)}" text-anchor="middle">${totals[i]}</text>` : ""}<text class="trend-axis" x="${(x + barW / 2).toFixed(1)}" y="${H - 9}" text-anchor="middle">${year}</text></g>`;
  }).join("");
  const totalLine = opts.showTotalLine ? `<polyline points="${years.map((_, i) => {
    const x = left + i * slot + slot / 2;
    const y = top + plotH - totals[i] / max * plotH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ")}" fill="none" stroke="#33453e" stroke-width="1.3" opacity=".8" pointer-events="none"/>` : "";
  const directionLabel = opts.title ?? (state.options.direction ? `${directionName(state.options.direction)} · ` : "");
  const head = opts.hideHead ? "" : `<div class="trend-head"><h2>${esc(directionLabel)}年度发文趋势</h2></div>`;
  q(container).innerHTML = `${head}
    <svg class="trend-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(directionLabel)}${years[0]}–${years.at(-1)} 年度发文趋势">
      <line x1="${left}" y1="${top}" x2="${W - right}" y2="${top}" stroke="#e4e9ef"/>
      <line x1="${left}" y1="${top + plotH / 2}" x2="${W - right}" y2="${top + plotH / 2}" stroke="#edf0f4"/>
      <line x1="${left}" y1="${top + plotH}" x2="${W - right}" y2="${top + plotH}" stroke="#d4dce6"/>
      ${[1, 0.5, 0].map(f => `<text class="trend-axis" x="${left - 6}" y="${top + plotH * (1 - f) + 4}" text-anchor="end">${Math.round(max * f)}</text>`).join("")}
      ${bars}
      ${totalLine}
    </svg>
    <div class="trend-legend">${conferences.map(c => `<span><i style="background:${chartColors[c] || "#28549a"}"></i>${esc(c)}</span>`).join("")}</div>
    <div class="year-links">${years.map(y => `<a href="library.html?${opts.direction ? `direction=${encodeURIComponent(opts.direction)}&amp;` : ""}from=${y}&amp;to=${y}">${y}${yearIsSnapshot(y) ? "*" : ""}</a>`).join("")}</div>`;
}
function renderOverallTrend() {
  const selected = state.trendConference;
  const papers = selected ? state.data.papers.filter(p => p.conference === selected) : state.data.papers;
  renderTrendPanel(papers, "#overallTrend", { title: selected ? `${selected} · ` : "四大会整体 · " });
}
function renderTrendCSV() {
  const years = state.data.meta.paper_years;
  const conferences = state.data.meta.conferences;
  const rows = [["年份", ...conferences, "合计"]];
  years.forEach(y => {
    const counts = conferences.map(c => state.data.papers.filter(p => p.year === y && p.conference === c).length);
    const total = counts.reduce((a, b) => a + b, 0);
    rows.push([y, ...counts, total]);
  });
  rows.push([]);
  rows.push(["快照日期", state.data.meta.source_snapshot]);
  rows.push(["口径", "2026 年为阶段性快照，各会议收录进度不同"]);
  downloadBlob(rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"),
    `trend-${state.data.meta.source_snapshot}.csv`, "text/csv;charset=utf-8");
}
function renderCompareChips() {
  const selected = new Set(state.compare);
  q("#compareChips").innerHTML = state.data.directions.map(d =>
    `<button type="button" class="chip${selected.has(d.id) ? " active" : ""}" data-compare="${esc(d.id)}">${esc(d.name)}<small>${d.paper_count.toLocaleString()}</small></button>`).join("");
}
function renderCompareChart() {
  const chosen = state.compare;
  const container = q("#compareChart");
  if (!chosen.length) {
    container.innerHTML = '<p class="library-count">上方点选方向开始对比（最多 3 个）。</p>';
    return;
  }
  const years = state.data.meta.paper_years;
  const series = chosen.map(id => {
    const counts = new Map(years.map(y => [y, 0]));
    state.data.papers.forEach(p => { if (p.direction_ids.includes(id) && counts.has(p.year)) counts.set(p.year, counts.get(p.year) + 1); });
    return { id, name: directionName(id), counts };
  });
  const W = 780, H = 220, top = 18, bottom = 28, left = 44, right = 8;
  const plotW = W - left - right, plotH = H - top - bottom;
  const maxVal = Math.max(1, ...series.flatMap(s => years.map(y => s.counts.get(y))));
  const slot = plotW / years.length, groupW = Math.min(46, slot * 0.7);
  const barW = groupW / Math.max(1, series.length) - 2;
  const bars = years.map((year, yi) => {
    const x0 = left + yi * slot + (slot - groupW) / 2;
    return series.map((s, si) => {
      const raw = s.counts.get(year);
      const h = Math.max(raw ? 1.5 : 0, raw / maxVal * plotH);
      const x = x0 + si * (barW + 2);
      const snapshot = yearIsSnapshot(year);
      return `<g class="trend-bar" data-compare-year="${year}" data-compare-dir="${esc(s.id)}"><title>${year} · ${esc(s.name)} · ${raw} 篇 · 点击查看论文</title><rect x="${x.toFixed(1)}" y="${(top + plotH - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${compareColors[si % compareColors.length]}"${snapshot ? ' stroke="#8a641f" stroke-dasharray="2.6 2"' : ""}/></g>`;
    }).join("");
  }).join("");
  container.innerHTML = `<div class="trend-head"><h2>方向对比 · 发文篇数</h2><span class="trend-note">同一尺度 · 虚线描边为快照年份</span></div>
    <svg class="trend-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="方向对比图">
      <line x1="${left}" y1="${top}" x2="${W - right}" y2="${top}" stroke="#e4e9ef"/>
      <line x1="${left}" y1="${top + plotH}" x2="${W - right}" y2="${top + plotH}" stroke="#d4dce6"/>
      ${[1, 0.5, 0].map(f => `<text class="trend-axis" x="${left - 6}" y="${top + plotH * (1 - f) + 4}" text-anchor="end">${Math.round(maxVal * f)}</text>`).join("")}
      ${bars}
      ${years.map((year, yi) => `<text class="trend-axis" x="${(left + yi * slot + slot / 2).toFixed(1)}" y="${H - 9}" text-anchor="middle">${year}</text>`).join("")}
    </svg>
    <div class="trend-legend">${series.map((s, i) => `<span><i style="background:${compareColors[i % compareColors.length]}"></i>${esc(s.name)}</span>`).join("")}</div>`;
}
function renderHeatmap() {
  const years = state.data.meta.paper_years;
  const rows = state.data.directions.map(d => {
    const counts = new Map(years.map(y => [y, 0]));
    state.data.papers.forEach(p => { if (p.direction_ids.includes(d.id) && counts.has(p.year)) counts.set(p.year, counts.get(p.year) + 1); });
    return { d, counts };
  }).sort((a, b) => b.counts.get(years.at(-2)) - a.counts.get(years.at(-2)));
  const maxCount = Math.max(...rows.flatMap(r => years.map(y => r.counts.get(y))), 1);
  const head = `<thead><tr><th scope="col">方向</th>${years.map(y => `<th scope="col">${y}${yearIsSnapshot(y) ? "*" : ""}</th>`).join("")}<th scope="col">合计</th></tr></thead>`;
  const body = `<tbody>${rows.map(({ d, counts }) => `<tr><th scope="row"><a href="direction.html?id=${esc(d.id)}">${esc(d.name)}</a></th>${years.map(y => {
    const n = counts.get(y);
    const alpha = n / maxCount;
    return `<td><a href="library.html?direction=${esc(d.id)}&amp;from=${y}&amp;to=${y}" title="${d.name} ${y} 年：${n} 篇" style="background:rgba(150,147,182,${(alpha * 0.85).toFixed(3)});color:${alpha > 0.55 ? "#fff" : "inherit"}">${n}</a></td>`;
  }).join("")}<td class="heat-total">${d.paper_count.toLocaleString()}</td></tr>`).join("")}</tbody>`;
  q("#heatmap").innerHTML = head + body;
}

/* ── 研究方向列表页 ── */
function directionShareSparkline(countsByYear, years, grand, cls = "spark") {
  const W = 132, H = 34, pad = 3;
  const shares = years.map(y => (countsByYear.get(y) || 0) / (grand.get(y) || 1));
  const max = Math.max(...shares, 0.01);
  const points = shares.map((v, i) => `${(pad + i * (W - pad * 2) / Math.max(1, years.length - 1)).toFixed(1)},${(H - pad - v / max * (H - pad * 2)).toFixed(1)}`).join(" ");
  const delta = (shares.at(-1) - (shares.at(-2) ?? shares.at(-1))) * 100;
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" role="img" aria-label="占比走势"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><span class="spark-delta ${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "↑" : "↓"}${Math.abs(delta).toFixed(1)}pp</span>`;
}
function renderDirectionRows() {
  const years = state.data.meta.paper_years;
  const lastYear = years.at(-1);
  const grand = new Map(years.map(y => [y, state.data.papers.filter(p => p.year === y).length]));
  const groups = state.data.direction_groups.map(group => {
    const rows = group.direction_ids.map(id => {
      const d = state.directionById.get(id);
      const counts = new Map(years.map(y => [y, 0]));
      state.data.papers.forEach(p => { if (p.direction_ids.includes(id) && counts.has(p.year)) counts.set(p.year, counts.get(p.year) + 1); });
      const share2025 = (counts.get(lastYear) || 0) / (grand.get(lastYear) || 1) * 100;
      return { d, counts, share2025, count: d.paper_count };
    }).sort((a, b) => b.share2025 - a.share2025);
    return { group, rows };
  });
  q("#directionRows").innerHTML = groups.map(({ group, rows }) => `
    <div class="direction-group">
      <h2 class="direction-group-title">${esc(group.name)}<span>${group.paper_count.toLocaleString()} 篇（去重）</span></h2>
      <div class="direction-rows-grid">${rows.map(({ d, counts, share2025, count }) => `
        <a class="direction-row" href="direction.html?id=${esc(d.id)}">
          <span class="direction-row-name">${esc(d.name)}</span>
          <span class="direction-row-keywords">${esc(d.keywords.slice(0, 3).join(" · "))}</span>
          <span class="direction-row-share"><b>${share2025.toFixed(1)}%</b><small>${lastYear} 年占比</small></span>
          ${directionShareSparkline(counts, years, grand)}
          <span class="direction-row-count">${count.toLocaleString()} 篇</span>
        </a>`).join("")}
      </div>
    </div>`).join("");
}

/* ── 方向专题页 ── */
async function loadDirectionStats() {
  if (state.directionStats) return state.directionStats;
  const payload = await loadJSON("data/direction-stats.json.gz");
  state.directionStats = payload;
  return payload;
}
// 单指标柱状图（学者数 / 机构数）：与发文量堆叠图不同的单色柱状。
function renderMetricBars(container, years, values, { title, note = "", accent = "#3d5f56" } = {}) {
  const max = Math.max(1, ...values);
  const W = 780, H = 200, top = 18, bottom = 28, left = 44, right = 8;
  const plotW = W - left - right, plotH = H - top - bottom;
  const slot = plotW / years.length, barW = Math.min(38, slot * 0.62);
  const bars = years.map((year, i) => {
    const x = left + i * slot + (slot - barW) / 2;
    const h = Math.max(values[i] ? 1.5 : 0, values[i] / max * plotH);
    const snapshot = yearIsSnapshot(year);
    const dash = snapshot ? ` stroke-dasharray="3 2.4"` : "";
    const frame = snapshot ? `<rect x="${(x - 1.6).toFixed(1)}" y="${(top + plotH - h - 1.6).toFixed(1)}" width="${(barW + 3.2).toFixed(1)}" height="${(h + 3.2).toFixed(1)}" fill="none" stroke="#8a641f" stroke-width="1"${dash}/>` : "";
    const label = snapshot ? `<text class="trend-snapshot-tag" x="${(x + barW / 2).toFixed(1)}" y="${(top + plotH - h - 7).toFixed(1)}" text-anchor="middle">快照</text>` : "";
    return `<g class="trend-bar${snapshot ? " snapshot" : ""}" data-trend-year="${year}"><title>${year} 年 · ${values[i].toLocaleString()}</title><rect x="${x.toFixed(1)}" y="${(top + plotH - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${accent}"/>${frame}${label}<text class="trend-count" x="${(x + barW / 2).toFixed(1)}" y="${(top + plotH - h - (snapshot ? 18 : 4)).toFixed(1)}" text-anchor="middle">${values[i]}</text><text class="trend-axis" x="${(x + barW / 2).toFixed(1)}" y="${H - 9}" text-anchor="middle">${year}</text></g>`;
  }).join("");
  q(container).innerHTML = `<div class="trend-head"><h2>${esc(title)}</h2>${note ? `<span class="trend-note">${esc(note)}</span>` : ""}</div>
    <svg class="trend-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">
      <line x1="${left}" y1="${top}" x2="${W - right}" y2="${top}" stroke="#e4e9ef"/>
      <line x1="${left}" y1="${top + plotH}" x2="${W - right}" y2="${top + plotH}" stroke="#d4dce6"/>
      ${[1, 0.5, 0].map(f => `<text class="trend-axis" x="${left - 6}" y="${top + plotH * (1 - f) + 4}" text-anchor="end">${Math.round(max * f)}</text>`).join("")}
      ${bars}
    </svg>`;
}
// 方向页会议分布：按指定年份展示四大会各自论文数。
function renderDirectionConferences(id, year) {
  const confs = state.data.meta.conferences;
  const confCounts = new Map(confs.map(c => [c, 0]));
  state.data.papers.forEach(p => {
    if (p.year === year && p.direction_ids.includes(id) && confCounts.has(p.conference)) {
      confCounts.set(p.conference, confCounts.get(p.conference) + 1);
    }
  });
  const confTotal = [...confCounts.values()].reduce((a, b) => a + b, 0);
  q("#dpConfYearNote").textContent = `${year} 年 · 共 ${confTotal} 篇`;
  q("#dpConferences").innerHTML = confs.map(c => {
    const n = confCounts.get(c), pct = confTotal ? n / confTotal * 100 : 0;
    return `<div class="dp-conf-row"><span class="dp-conf-name">${esc(c)}</span>
      <span class="dp-conf-bar"><i style="width:${Math.max(2, pct).toFixed(1)}%;background:${conferenceColors[c]}"></i></span>
      <span class="dp-conf-value">${n} 篇 · ${pct.toFixed(1)}%</span></div>`;
  }).join("") || '<p class="muted">该年份此方向无论文。</p>';
}
async function initDirectionPage() {
  const id = new URLSearchParams(location.search).get("id") || "";
  const d = state.directionById.get(id);
  if (!d) {
    q("#directionHero").innerHTML = '<div class="empty"><h2>未找到方向</h2><a href="directions.html">返回研究方向 →</a></div>';
    return;
  }
  document.title = `${d.name} · 研究方向 · Awesome Security Papers`;
  const years = state.data.meta.paper_years;
  const lastYear = years.at(-1);
  const dirPapers = state.data.papers.filter(p => p.direction_ids.includes(id));
  q("#directionHero").innerHTML = `<h1>${esc(d.name)}：<span>论文与趋势</span></h1>`;
  // 先读：以该方向为主要标签（第一个标签）且被引最高的 3 篇
  const starters = dirPapers.filter(p => p.direction_ids[0] === id && p.citations !== undefined)
    .sort((a, b) => b.citations - a.citations).slice(0, 3);
  const fallback = starters.length ? starters : dirPapers.filter(p => p.citations !== undefined).sort((a, b) => b.citations - a.citations).slice(0, 3);
  q("#dpStarters").innerHTML = fallback.map(featuredItem).join("");
  // 年度统计（发文 / 学者 / 机构），默认发文量用堆叠图，其余用单色柱。
  let dirStats = null;
  const renderMetric = () => {
    const curMetric = state.directionMetric || "papers";
    if (curMetric === "authors" && dirStats) {
      renderMetricBars("#dpTrend", years, dirStats.authors, { title: `${d.name} · 年度学者数`, note: "该方向每年署名学者数（按身份键去重）" });
    } else if (curMetric === "institutions" && dirStats) {
      renderMetricBars("#dpTrend", years, dirStats.institutions, { title: `${d.name} · 年度机构数`, note: "该方向每年参与机构数（按规范名去重）" });
    } else {
      renderTrendPanel(dirPapers, "#dpTrend", { direction: id, hideHead: false, showTotalLine: true, title: `${d.name} · ` });
    }
  };
  // 切换键初始态同步
  document.querySelectorAll("[data-dir-metric]").forEach(button => {
    const active = button.dataset.dirMetric === (state.directionMetric || "papers");
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("active", active);
  });
  loadDirectionStats().then(payload => {
    if (payload.directions[id]) dirStats = payload.directions[id];
    renderMetric();
  }).catch(() => renderMetric());
  renderMetric();
  // 默认会议分布取最近完整年份
  const completeYears = years.filter(y => !yearIsSnapshot(y));
  const defaultConfYear = completeYears.at(-1) ?? lastYear;
  renderDirectionConferences(id, defaultConfYear);
  // 趋势图点击年份 -> 联动右侧会议分布
  q("#dpTrend").onclick = event => {
    const bar = event.target.closest("[data-trend-year]");
    if (bar) {
      renderDirectionConferences(id, Number(bar.dataset.trendYear));
      return;
    }
  };
  // 指标切换键
  document.querySelectorAll("[data-dir-metric]").forEach(button => {
    button.onclick = () => {
      state.directionMetric = button.dataset.dirMetric;
      document.querySelectorAll("[data-dir-metric]").forEach(other => {
        other.setAttribute("aria-pressed", String(other === button));
        other.classList.toggle("active", other === button);
      });
      renderMetric();
    };
  });
  // 获奖 / 最新
  const awarded = dirPapers.filter(p => p.award).sort((a, b) => b.year - a.year).slice(0, 12);
  const latest = [...dirPapers].sort((a, b) => b.year - a.year || a.id.localeCompare(b.id)).filter(p => p.year === lastYear).slice(0, 12);
  q("#dpAwardedTitle").textContent = `获奖论文（${dirPapers.filter(p => p.award).length} 篇）`;
  q("#dpAwarded").innerHTML = compactPaperList(awarded, "该方向暂无官方获奖记录。");
  q("#dpLatest").innerHTML = compactPaperList(latest, "暂无论文。");
  // 相邻方向（共现）
  const co = new Map();
  dirPapers.forEach(p => p.direction_ids.forEach(other => {
    if (other !== id && other !== "unclassified") co.set(other, (co.get(other) || 0) + 1);
  }));
  q("#dpAdjacent").innerHTML = [...co.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([other, n]) =>
    `<a class="chip" href="direction.html?id=${esc(other)}">${esc(directionName(other))}<small>${n} 篇重叠</small></a>`).join("")
    || '<span class="muted">暂无重叠方向。</span>';
}
function compactPaperList(papers, emptyText) {
  if (!papers.length) return `<li class="muted">${esc(emptyText)}</li>`;
  return papers.map(p => `<li data-paper-detail="${esc(p.id)}" class="compact-paper">
    <div class="paper-card-top"><span class="badge year">${p.year}</span>${conferenceBadge(p)}${p.award ? `<span class="badge award">${esc(p.award)}</span>` : ""}${citationBadge(p)}</div>
    <a href="paper.html?id=${encodeURIComponent(p.id)}">${esc(p.title)}</a>
  </li>`).join("");
}
function featuredItem(paper) {
  return `<li class="featured-item" data-paper-detail="${esc(paper.id)}">
    <div class="paper-card-top"><span class="badge year">${paper.year}</span>${conferenceBadge(paper)}${paper.award ? `<span class="badge award">${esc(paper.award)}</span>` : ""}${citationBadge(paper)}</div>
    <h3><a href="paper.html?id=${encodeURIComponent(paper.id)}">${esc(paper.title)}</a></h3>
    <p class="paper-authors-line">${authorLine(paper.id)}</p>
  </li>`;
}

/* ── 论文详情 ── */
async function loadRelated() {
  if (state.relatedPapers) return state.relatedPapers;
  const payload = await loadJSON("data/related.json.gz");
  state.relatedPapers = new Map(Object.entries(payload.related));
  return state.relatedPapers;
}
function authorKeyOverlap(idA, idB) {
  const keysA = new Set(paperAuthorEntries(idA).map(a => a.k).filter(Boolean));
  if (!keysA.size) return 0;
  return paperAuthorEntries(idB).filter(a => a.k && keysA.has(a.k)).length;
}
async function showPaperDetail(paperId, { standalone = false } = {}) {
  if (!standalone) {
    location.href = `paper.html?id=${encodeURIComponent(paperId)}`;
    return;
  }
  const paper = state.byPaper.get(paperId);
  if (!paper) return;
  state.paperDialogId = paperId;
  const dirs = paper.direction_ids.filter(d => d !== "unclassified");
  const officialHref = safeHref(paper.url);
  const doiUrl = safeHref(doiHref(paper));
  const primaryHref = officialHref || doiUrl;
  const primaryLabel = officialHref ? "打开论文官方页 ↗" : doiUrl ? "查看 DOI 出版方页面 ↗" : "DBLP 检索 ↗";
  const primary = safeHref(primaryHref) || dblpHref(paper);
  q("#paperDetail").innerHTML = `<div class="paper-detail">
    <div class="paper-card-top"><span class="badge year">${paper.year}</span>${conferenceBadge(paper)}${paper.award ? `<span class="badge award">${esc(paper.award)}</span>` : ""}${citationBadge(paper)}${methodBadges(paper)}</div>
    <h2 id="paperDetailTitle">${esc(paper.title)}</h2>
    <div class="paper-actions">
      <a class="primary-button" href="${esc(primary)}" target="_blank" rel="noopener noreferrer">${esc(primaryLabel)}</a>
      ${[
        [officialHref && doiUrl && officialHref !== doiUrl ? doiUrl : "", "DOI 出版方页面"],
        [paper.conference_url, "会议论文列表页"],
        [dblpHref(paper), "DBLP 检索"],
        [scholarHref(paper), "Google Scholar 检索"],
      ].filter(([href]) => safeHref(href)).map(([href, label]) => link(href, `${esc(label)} ↗`, "pd-extlink")).join("")}
      <button id="bibPaper" class="ghost" type="button">复制 BibTeX</button>
      <button id="copyPaperLink" class="ghost" type="button">复制单篇链接</button>
    </div>
    <p class="pd-directions">${dirs.map(d => `<a class="pd-direction" href="direction.html?id=${esc(d)}">${esc(directionName(d))}</a>`).join("") || '<span class="muted">未匹配方向标签</span>'}</p>
    <section class="pd-section"><h3>作者与公开署名单位 <small>按论文署名顺序 · 单位为论文公开署名</small></h3>
      <ol class="pd-authors" id="pdAuthors"><li class="muted">加载中…</li></ol></section>
    <section class="pd-section"><h3 id="abstractHeading">摘要</h3><p class="pd-abstract" id="pdAbstract">加载中…</p><p class="pd-abs-source muted" id="pdAbsSource" hidden></p></section>
    <section class="pd-section" id="pdOverview" hidden><h3>论文概览图</h3><figure class="pd-overview"><a id="pdOverviewLink" target="_blank" rel="noopener noreferrer"><img id="pdOverviewImage" loading="lazy" alt="论文概览图，点击查看原图"></a><figcaption id="pdOverviewCaption" class="muted"></figcaption></figure></section>
    <section class="pd-section" id="pdRelatedSection" hidden><h3>相关论文 <small>主题相近由构建期 TF-IDF 计算；“同一作者”按作者身份键核对</small></h3>
      <ol class="pd-related" id="pdRelated"></ol></section>
  </div>`;
  if (!standalone && PAGE !== "paper" && !q("#paperDialog").open) q("#paperDialog").showModal();
  bindPaperActions(paper);
  fillPaperDetail(paper);
}
async function fillPaperDetail(paper) {
  const paperId = paper.id;
  try {
    const [details] = await Promise.all([loadPaperDetails(paper.year), loadPaperAuthors()]);
    if (state.paperDialogId !== paperId) return;
    const det = state.paperDetailsByYear.get(paper.year)?.[paperId] || {};
    const overview = det.overview;
    if (overview?.image && /^data\/overview\/BIG4-\d{4}-\d-\d+\.png$/.test(overview.image)) {
      const img = q("#pdOverviewImage");
      img.src = overview.image;
      img.alt = `${paper.title} 的论文概览图`;
      q("#pdOverviewLink").href = overview.image;
      q("#pdOverviewCaption").textContent = [`序号 ${overview.number}`, overview.figure, overview.page ? `第 ${overview.page} 页` : "", overview.reviewed ? "已独立复审" : "待独立复审"].filter(Boolean).join(" · ");
      img.onerror = () => { q("#pdOverview").hidden = true; };
      q("#pdOverview").hidden = false;
    }
    const affs = det.author_affiliations || [];
    const keyByName = new Map(paperAuthorEntries(paperId).filter(a => a.k).map(a => [a.n, a.k]));
    const plain = det.authors || paperAuthorEntries(paperId).map(a => a.n);
    q("#pdAuthors").innerHTML = plain.length
      ? plain.map(name => {
          const matches = affs.filter(a => a.name === name);
          const institutions = matches.flatMap(a => a.affiliations);
          const names = [...new Set(institutions.map(i => `${i.name}${i.country_code ? `（${countryLabel(i.country_code)}）` : ""}`))];
          const uncertain = matches.some(a => a.mapping_scope && a.mapping_scope !== "author_exact");
          const displayName = keyByName.has(name) ? `<a href="author.html?key=${encodeURIComponent(keyByName.get(name))}">${esc(name)}</a>` : esc(name);
          return `<li><b>${displayName}</b><span class="pd-inst">${esc(names.join("；") || "单位待核对")}${uncertain ? " · 单位映射待核对" : ""}</span></li>`;
        }).join("")
      : '<li class="muted">暂无作者记录。</li>';
    q("#abstractHeading").textContent = det.abstract_original === false ? (det.abstract ? "根据标题推断的内容 · 原文摘要未收录" : "摘要 · 原文摘要未收录") : "摘要";
    q("#pdAbstract").textContent = det.abstract || "暂无摘要。";
    const absSource = q("#pdAbsSource");
    if (absSource) {
      const srcHref = safeHref(det.abstract_source_url);
      const srcLabels = { openalex: "OpenAlex", semantic_scholar: "Semantic Scholar", top4_kb: "Top4 安全知识库", security_kb: "Security Knowledge Base", conference_official: "会议官网", arxiv: "arXiv" };
      if (det.abstract_original !== false && (srcHref || det.abstract_source_ref || srcLabels[det.abstract_source])) {
        const label = det.abstract_source_ref || srcLabels[det.abstract_source] || "公开来源";
        absSource.hidden = false;
        absSource.innerHTML = srcHref ? `摘要来源：<a href="${esc(srcHref)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>` : `摘要来源：${esc(label)}`;
      } else {
        absSource.hidden = true;
        absSource.innerHTML = "";
      }
    }
  } catch (error) {
    console.error("Paper detail load failed", error);
    if (state.paperDialogId !== paperId) return;
    const list = q("#pdAuthors");
    if (list) list.innerHTML = '<li class="muted">作者信息加载失败。</li>';
    const abstract = q("#pdAbstract");
    if (abstract) abstract.textContent = "摘要加载失败。";
  }
  // 相关论文
  try {
    const related = await loadRelated();
    if (state.paperDialogId !== paperId) return;
    const candidates = (related.get(paper.id) || []).map(id => state.byPaper.get(id)).filter(Boolean).slice(0, 5);
    if (candidates.length) {
      q("#pdRelatedSection").hidden = false;
      q("#pdRelated").innerHTML = candidates.map(c => {
        const overlap = authorKeyOverlap(paper.id, c.id);
        const reasons = ['<span class="badge role-first">主题相近</span>'];
        if (overlap) reasons.push(`<span class="badge role-corr">同一作者 ${overlap} 人</span>`);
        return `<li data-paper-detail="${esc(c.id)}" class="compact-paper">
          <div class="paper-card-top"><span class="badge year">${c.year}</span>${conferenceBadge(c)}${reasons.join("")}</div>
          <a href="paper.html?id=${encodeURIComponent(c.id)}">${esc(c.title)}</a>
        </li>`;
      }).join("");
    }
  } catch { /* 相关论文可选 */ }
}
function bindPaperActions(paper) {
  q("#bibPaper").onclick = async () => {
    try {
      await loadPaperAuthors();
      const ok = await copyText(bibtexFor(paper));
      const button = q("#bibPaper");
      button.textContent = ok ? "已复制 BibTeX" : "复制失败，请重试";
      setTimeout(() => { button.textContent = "复制 BibTeX"; }, 1600);
    } catch { q("#bibPaper").textContent = "复制失败，请重试"; }
  };
  const copyLink = q("#copyPaperLink");
  if (copyLink) copyLink.onclick = async () => {
    const url = `${location.origin}${location.pathname.replace(/paper\.html$/, "")}paper.html?id=${encodeURIComponent(paper.id)}`;
    const ok = await copyText(url);
    copyLink.textContent = ok ? "已复制链接" : "复制失败";
    setTimeout(() => { copyLink.textContent = "复制单篇链接"; }, 1600);
  };
}

/* ── 搜索索引 ── */
function loadPaperSearchIndex() {
  if (state.paperSearchIndex) return Promise.resolve(state.paperSearchIndex);
  if (!state.paperSearchRequest) {
    state.paperSearchRequest = loadJSON("data/paper-search-index.json.gz")
      .then(index => {
        const papers = state.data.papers;
        if (index.schema_version !== 1 || index.paper_ids.length !== papers.length
          || index.paper_ids[0] !== papers[0]?.id || index.paper_ids.at(-1) !== papers.at(-1)?.id) {
          throw new Error("Paper search index does not match the dataset");
        }
        state.paperSearchIndex = index;
        return index;
      })
      .catch(error => { state.paperSearchRequest = null; throw error; });
  }
  return state.paperSearchRequest;
}
function preparePaperSearch(query, generation = state.searchGeneration) {
  if (!query) return;
  if (state.paperSearchIndex) {
    if (generation === state.searchGeneration && query === state.options.search) render();
    return;
  }
  q("#search").setAttribute("aria-busy", "true");
  loadPaperSearchIndex().then(() => {
    if (generation !== state.searchGeneration || query !== state.options.search) return;
    q("#search").setAttribute("aria-busy", "false");
    render();
  }).catch(error => {
    console.error("Paper search index load failed", error);
    if (generation !== state.searchGeneration || query !== state.options.search) return;
    q("#search").setAttribute("aria-busy", "false");
    render();
    q("#searchStatus").textContent = "摘要检索加载失败，当前使用标题与方向检索。";
  });
}

/* ── 作者与合作：发文量柱状排行 + 合作节点树 + 单学者合作列表 ── */
// 全部数据都在浏览器端由 authors.json 聚合：论文 → 作者键，再按方向筛选。
const TREE_LIMITS = { seeds: 40, maxDepth: 2, firstLevel: 6, deeperLevel: 4, minShared: 2 };
const RANK_LIMIT = 30;
let coauthorIndex = null;

async function loadAuthorInstitutions() {
  if (state.authorInstitutions) return state.authorInstitutions;
  try {
    const payload = await loadJSON("data/author-institutions.json.gz");
    state.authorInstitutions = new Map(Object.entries(payload.authors || {}));
  } catch {
    state.authorInstitutions = new Map();
  }
  return state.authorInstitutions;
}
async function loadAuthorCatalog() {
  if (state.authorCatalog) return state.authorCatalog;
  const payload = await loadJSON("data/authors.json.gz");
  state.authorCatalog = payload.authors;
  state.paperCoauthors = new Map();
  state.authorCatalog.forEach(author => author.papers.forEach(entry => {
    if (!state.paperCoauthors.has(entry.paper_id)) state.paperCoauthors.set(entry.paper_id, []);
    state.paperCoauthors.get(entry.paper_id).push({ key: author.key, name: author.name });
  }));
  return state.authorCatalog;
}
// paper_id → 作者键数组；方向过滤与配对统计共用这一份索引。
function getCoauthorIndex() {
  if (coauthorIndex) return coauthorIndex;
  const byPaper = new Map();
  (state.authorCatalog || []).forEach(author => author.papers.forEach(entry => {
    if (!byPaper.has(entry.paper_id)) byPaper.set(entry.paper_id, []);
    byPaper.get(entry.paper_id).push(author.key);
  }));
  const byKey = new Map((state.authorCatalog || []).map(author => [author.key, author]));
  coauthorIndex = { byPaper, byKey };
  return coauthorIndex;
}
function inDirection(paper, direction) {
  return !direction || direction === "__all__" || (paper?.direction_ids || []).includes(direction);
}
// 单次遍历同时得到：方向内发文量、方向内配对合著数。
function aggregateCollaboration(direction) {
  const { byPaper } = getCoauthorIndex();
  const counts = new Map();
  const pairCounts = new Map();
  for (const [paperId, keys] of byPaper) {
    if (!inDirection(state.byPaper.get(paperId), direction)) continue;
    for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const [paperId, keys] of byPaper) {
    if (!inDirection(state.byPaper.get(paperId), direction)) continue;
    const core = keys.filter(key => (counts.get(key) || 0) >= TREE_LIMITS.minShared);
    for (let i = 0; i < core.length; i += 1) {
      for (let j = i + 1; j < core.length; j += 1) {
        const a = core[i] < core[j] ? core[i] : core[j];
        const b = core[i] < core[j] ? core[j] : core[i];
        const pairKey = `${a}\u0000${b}`;
        pairCounts.set(pairKey, (pairCounts.get(pairKey) || 0) + 1);
      }
    }
  }
  return { counts, pairCounts };
}
// 合著 ≥2 篇的邻接表；只保留给定节点集合内部的边。
function coauthorAdjacency(pairCounts, nodeSet, minWeight = TREE_LIMITS.minShared) {
  const adjacency = new Map();
  const ensure = key => {
    if (!adjacency.has(key)) adjacency.set(key, new Map());
    return adjacency.get(key);
  };
  nodeSet.forEach(key => ensure(key));
  for (const [pairKey, weight] of pairCounts) {
    if (weight < minWeight) continue;
    const separator = pairKey.indexOf("\u0000");
    const a = pairKey.slice(0, separator), b = pairKey.slice(separator + 1);
    if (!nodeSet.has(a) || !nodeSet.has(b)) continue;
    ensure(a).set(b, weight);
    ensure(b).set(a, weight);
  }
  return adjacency;
}
function authorName(key) {
  return getCoauthorIndex().byKey.get(key)?.name || key;
}
function authorTotal(key) {
  return getCoauthorIndex().byKey.get(key)?.paper_count || 0;
}
// 节点树：每个高产作者各成一棵"个人合作树"，向下展开两层合著关系。
// 一层是主要合作者（按合著数排序），二层是合作者的主要合作者，用来暴露同一课题组的成员。
// 同一作者只出现在一棵树里（先出现的树优先占用），避免重复阅读。
function buildCollaborationForest(direction) {
  const { counts, pairCounts } = aggregateCollaboration(direction);
  const ranked = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || authorTotal(b[0]) - authorTotal(a[0]) || authorName(a[0]).localeCompare(authorName(b[0])));
  if (!ranked.length) return { forest: [], counts, ranked };
  const adjacency = coauthorAdjacency(pairCounts, new Set(ranked.map(([key]) => key)));
  const placed = new Set();
  const forest = [];
  for (const [seedKey, seedPapers] of ranked.slice(0, TREE_LIMITS.seeds)) {
    if (placed.has(seedKey)) continue;
    const children = new Map();
    const depth = new Map([[seedKey, 0]]);
    const members = [seedKey];
    placed.add(seedKey);
    let frontier = [seedKey];
    for (let level = 1; level <= TREE_LIMITS.maxDepth; level += 1) {
      const nextFrontier = [];
      for (const parentKey of frontier) {
        const breadth = level === 1 ? TREE_LIMITS.firstLevel : TREE_LIMITS.deeperLevel;
        const kids = [...(adjacency.get(parentKey) || new Map()).entries()]
          .filter(([neighbor, weight]) => weight >= TREE_LIMITS.minShared && !depth.has(neighbor))
          .sort((a, b) => b[1] - a[1] || (counts.get(b[0]) - counts.get(a[0])))
          .slice(0, breadth)
          .map(([neighbor, weight]) => ({ key: neighbor, weight }));
        children.set(parentKey, kids);
        for (const kid of kids) {
          depth.set(kid.key, level);
          placed.add(kid.key);
          members.push(kid.key);
          nextFrontier.push(kid.key);
        }
      }
      frontier = nextFrontier;
      if (!frontier.length) break;
    }
    const papers = members.reduce((sum, member) => sum + (counts.get(member) || 0), 0);
    const hidden = members.reduce((sum, member) => {
      const known = (adjacency.get(member) || new Map()).size;
      return sum + Math.max(0, known - (children.get(member) || []).length - (depth.get(member) ? 1 : 0));
    }, 0);
    forest.push({ root: seedKey, children, depth, size: members.length, papers, count: seedPapers, hidden });
  }
  return { forest, counts, ranked, adjacency };
}
function renderNetworkDirectionChips() {
  const direction = state.network.direction;
  const chips = [`<button type="button" class="chip${direction === "__all__" ? " active" : ""}" data-network-direction="__all__">全部方向</button>`];
  state.data.directions.forEach(item => {
    chips.push(`<button type="button" class="chip${direction === item.id ? " active" : ""}" data-network-direction="${esc(item.id)}">${esc(item.name)}</button>`);
  });
  q("#networkDirections").innerHTML = chips.join("");
}
function renderAuthorSuggestions(query) {
  const list = q("#authorSuggestions");
  if (!list) return;
  if (!state.authorCatalog || !query) { list.hidden = true; return; }
  const keyword = query.normalize("NFKC").toLocaleLowerCase();
  const matches = state.authorCatalog
    .filter(author => author.name.toLocaleLowerCase().includes(keyword))
    .sort((a, b) => b.paper_count - a.paper_count)
    .slice(0, 12);
  list.innerHTML = matches.map(author => `<button type="button" role="option" data-author-key="${esc(author.key)}">
      <b>${esc(displayName(author))}</b><span>${author.paper_count} 篇 · 一作 ${author.first_count} · 末位 ${author.last_count}</span></button>`).join("")
    || '<p class="suggestion-note">没有匹配的作者</p>';
  list.hidden = false;
}
function saveNetworkURL() {
  const params = new URLSearchParams();
  if (state.network.direction !== "__all__") params.set("direction", state.network.direction);
  if (state.network.authorKey) params.set("author", state.network.authorKey);
  const page = NETWORK_PAGE ? "network.html" : "genealogy.html";
  history.replaceState(null, "", `${page}${params.size ? `?${params}` : ""}`);
}
function displayName(author) {
  return author.name + (author.ambiguous ? "（同名待消歧）" : "");
}
const NETWORK_PAGE = PAGE === "network";
function networkDirectionLabel() {
  return state.network.direction === "__all__" ? "全部方向" : directionName(state.network.direction);
}
function networkHead({ kicker, title, meta, note, actions = "" }) {
  return `<div class="network-head">
      <div class="network-head-text">
        ${kicker ? `<p class="network-kicker">${esc(kicker)}</p>` : ""}
        <h2>${esc(title)}</h2>
        <p class="network-sub">${esc(meta)}</p>
        ${note ? `<p class="network-note">${note}</p>` : ""}
      </div>
      ${actions}
    </div>`;
}
// 发文量排行：横向柱状图，柱长按最大值归一，数值用等宽数字。
function renderRankBarChart(direction) {
  const { counts, ranked } = buildCollaborationForest(direction);
  const rows = ranked.slice(0, RANK_LIMIT);
  if (!rows.length) return "";
  const max = rows[0][1];
  const bars = rows.map(([key, count], index) => {
    const width = Math.max(2, (count / max) * 100);
    return `<li class="rank-row" data-author-jump="${esc(key)}" tabindex="0" role="button"
        aria-label="${esc(authorName(key))}：该方向 ${count} 篇论文，查看合作列表">
        <span class="rank-index">${index + 1}</span>
        <span class="rank-name">${esc(authorName(key))}</span>
        <span class="rank-track"><i style="width:${width.toFixed(1)}%"></i></span>
        <span class="rank-count">${count}</span>
      </li>`;
  }).join("");
  return `<section class="rank-panel" aria-labelledby="rankTitle">
      <div class="rank-head">
        <h3 id="rankTitle">${esc(networkDirectionLabel())} · 发文量排行</h3>
        <p class="rank-note">按该方向论文数排序，取前 ${rows.length} 位；数字为该方向内署名论文数。</p>
      </div>
      <ol class="rank-list">${bars}</ol>
    </section>`;
}
// 节点树：每位高产作者一棵个人合作树。树卡默认收起，展开后只铺开第一层合作者，
// 再点合作者才展开第二层——逐层披露，避免一屏铺满几百行。
const TREE_CARD_DEFAULT_OPEN = 3;
function renderTreeNode(node, childrenMap, depthMap, counts, openSet, closedSet) {
  const kids = childrenMap.get(node.key) || [];
  const nodeDepth = depthMap.get(node.key) || 0;
  const defaultOpen = nodeDepth === 0;
  const expanded = kids.length
    ? (openSet.has(node.key) ? true : closedSet.has(node.key) ? false : defaultOpen)
    : false;
  const total = counts.get(node.key) || 0;
  const toggle = kids.length
    ? `<button type="button" class="tree-toggle" data-tree-toggle="${esc(node.key)}"
        aria-expanded="${expanded}" aria-label="${expanded ? "收起" : "展开"} ${esc(authorName(node.key))} 的 ${kids.length} 位合作者"
        title="${expanded ? "收起" : `展开 ${kids.length} 位合作者`}"><span aria-hidden="true">${expanded ? "−" : "+"}</span></button>`
    : '<span class="tree-toggle tree-toggle-empty" aria-hidden="true"></span>';
  const row = `<li class="tree-node${kids.length ? " has-children" : ""}${expanded ? " is-open" : ""}">
      <div class="tree-row" style="--depth:${nodeDepth}">
        ${toggle}
        <button type="button" class="tree-label" data-author-jump="${esc(node.key)}" title="查看 ${esc(authorName(node.key))} 的合作者列表">
          <span class="tree-name">${esc(authorName(node.key))}</span>
          <span class="tree-count">${total}</span>
        </button>
        ${node.weight ? `<span class="tree-weight" title="与该树上级作者的合著论文数">合著 ${node.weight}</span>` : '<span class="tree-root-tag">树根</span>'}
      </div>`;
  if (!kids.length) return `${row}</li>`;
  const childRows = kids.map(kid => renderTreeNode(kid, childrenMap, depthMap, counts, openSet, closedSet)).join("");
  return `${row}<ul class="tree-children">${childRows}</ul></li>`;
}
function renderForestTrees(direction) {
  const { forest, counts } = buildCollaborationForest(direction);
  if (!forest.length) return "";
  const openSet = state.network.treeOpen || (state.network.treeOpen = new Set());
  const closedSet = state.network.treeClosed || (state.network.treeClosed = new Set());
  const cardOpen = state.network.treeCards || (state.network.treeCards = new Set(forest.slice(0, TREE_CARD_DEFAULT_OPEN).map(tree => tree.root)));
  const cards = forest.map((tree, index) => {
    const isOpen = cardOpen.has(tree.root);
    const markup = renderTreeNode({ key: tree.root, weight: 0 }, tree.children, tree.depth, counts, openSet, closedSet);
    const collaborators = tree.size - 1;
    return `<article class="tree-card${isOpen ? " is-open" : ""}">
        <details data-tree-card="${esc(tree.root)}"${isOpen ? " open" : ""}>
          <summary class="tree-card-head">
            <span class="tree-index">${index + 1}</span>
            <span class="tree-card-name">${esc(authorName(tree.root))}</span>
            <span class="tree-card-meta">${tree.count} 篇 · ${collaborators > 0 ? `${collaborators} 位合作者` : "暂无稳定合作者"}</span>
            <span class="tree-card-caret" aria-hidden="true"></span>
          </summary>
          <ul class="tree-root">${markup}</ul>
          <p class="tree-card-foot"><button type="button" class="tree-card-link" data-author-jump="${esc(tree.root)}">查看 ${esc(authorName(tree.root))} 的完整合作者列表 →</button></p>
        </details>
      </article>`;
  }).join("");
  return `<div class="tree-wrap">${cards}</div>`;
}
function renderNetwork() {
  const direction = state.network.direction;
  if (state.network.authorKey) {
    const author = state.authorCatalog?.find(item => item.key === state.network.authorKey);
    if (author) { renderCollaboratorList(author); return; }
    state.network.authorKey = null;
  }
  const empty = q("#genealogyEmpty");
  if (empty) empty.hidden = true;
  const scholarSlot = q("#scholarCard");
  if (scholarSlot) scholarSlot.hidden = true;
  const { ranked } = buildCollaborationForest(direction);
  if (!ranked.length) {
    q("#network").innerHTML = '<p class="empty">该方向暂无可用的作者数据。</p>';
    return;
  }
  q("#network").innerHTML = `${networkHead({
    kicker: "作者与合作",
    title: `${networkDirectionLabel()}：发文排行与合著树`,
    meta: `${ranked.length.toLocaleString()} 位作者在该方向署名 ≥2 篇 · 排行取前 ${Math.min(RANK_LIMIT, ranked.length)} 位 · 合著树取前 ${Math.min(TREE_LIMITS.seeds, ranked.length)} 位`,
    note: "点击作者名查看他的全部合作者列表（按合著次数排序）。节点数字为该方向内的署名论文数。",
    actions: `<div class="network-head-actions">
        <a class="ghost small" href="map.html${direction !== "__all__" ? `?direction=${encodeURIComponent(direction)}` : ""}" target="_blank" rel="noopener noreferrer">打开合作地图 ↗</a>
        <span class="network-hint">地图在新页面打开，点击国家查看发文数</span>
      </div>`,
  })}
    <div class="network-grid">
      ${renderRankBarChart(direction)}
      <section class="tree-panel" aria-labelledby="treeTitle">
        <div class="tree-panel-head">
          <div>
            <h3 id="treeTitle">${esc(networkDirectionLabel())} · 合著节点树</h3>
            <p class="tree-note">每棵树以一位高产作者为根：第一层是他的主要合作者，第二层是那些合作者的主要合作者，通常对应同一课题组。展开是逐层的，不会一次铺满。</p>
          </div>
          <div class="tree-panel-tools">
            <button type="button" class="ghost small" data-tree-all="open">展开全部树</button>
            <button type="button" class="ghost small" data-tree-all="close">全部收起</button>
          </div>
        </div>
        ${renderForestTrees(direction)}
      </section>
    </div>`;
}
// 单学者的合作网络：列表形式，按合著次数从多到少排列，可展开合著论文。
function collaboratorEntries(author, direction) {
  const { byPaper } = getCoauthorIndex();
  const entries = new Map();
  for (const entry of author.papers) {
    const paper = state.byPaper.get(entry.paper_id);
    if (!paper || !inDirection(paper, direction)) continue;
    entries.set(entry.paper_id, { entry, paper });
  }
  const collaborators = new Map();
  for (const { entry, paper } of entries.values()) {
    for (const co of byPaper.get(paper.id) || []) {
      if (co === author.key) continue;
      const record = collaborators.get(co) || { key: co, count: 0, papers: [] };
      record.count += 1;
      record.papers.push({ paper, position: entry.position, paperLast: entry.paper_last });
      collaborators.set(co, record);
    }
  }
  return { selfCount: entries.size, ownPapers: [...entries.values()], list: [...collaborators.values()] };
}
function renderCollaboratorList(author) {
  const direction = state.network.direction;
  const { selfCount, ownPapers, list } = collaboratorEntries(author, direction);
  list.sort((a, b) => b.count - a.count || authorTotal(b.key) - authorTotal(a.key) || authorName(a.key).localeCompare(authorName(b.key)));
  const first = ownPapers.filter(item => item.entry.position === 1).length;
  const last = ownPapers.filter(item => item.entry.position === item.entry.paper_last).length;
  const corr = ownPapers.filter(item => item.entry.corresponding).length;
  const withTwice = list.filter(item => item.count >= 2).length;
  const max = list.length ? list[0].count : 1;
  const head = networkHead({
    kicker: "学者合作列表",
    title: `${displayName(author)}`,
    meta: `${networkDirectionLabel()}：${selfCount} 篇论文 · 一作 ${first} · 末位 ${last} · 通讯标注 ${corr} · 合作者 ${list.length} 人（其中合著 ≥2 篇 ${withTwice} 人）`,
    note: `列表按与你合作次数从高到低排序；点击任一合作者切换到他的合作列表。`,
    actions: `<div class="network-head-actions">
        <button type="button" class="ghost small" data-back-hubs>← 返回总览</button>
        <a class="ghost small" href="author.html?key=${encodeURIComponent(author.key)}">完整作者画像 →</a>
      </div>`,
  });
  const totalPages = Math.max(1, Math.ceil(list.length / COLLAB_PAGE_SIZE));
  const curPage = Math.min(Math.max(1, state.network.collabPage || 1), totalPages);
  state.network.collabPage = curPage;
  const startIndex = (curPage - 1) * COLLAB_PAGE_SIZE;
  const pageItems = list.slice(startIndex, startIndex + COLLAB_PAGE_SIZE);
  const rows = pageItems.map((item, i) => {
    const globalRank = startIndex + i + 1;
    const width = Math.max(2, (item.count / max) * 100);
    const papers = [...item.papers]
      .sort((a, b) => b.paper.year - a.paper.year)
      .slice(0, 8)
      .map(({ paper }) => `<li data-paper-detail="${esc(paper.id)}"><span class="cl-year">${paper.year}</span><span class="cl-conf">${esc(paper.conference)}</span><span class="cl-title">${esc(paper.title)}</span></li>`)
      .join("");
    return `<li class="collab-item">
        <details class="collab-details">
          <summary class="collab-summary">
            <span class="collab-rank">${globalRank}</span>
            <span class="collab-name">${esc(authorName(item.key))}</span>
            <span class="collab-track"><i style="width:${width.toFixed(1)}%"></i></span>
            <span class="collab-count">${item.count} 篇</span>
            <span class="collab-caret" aria-hidden="true"></span>
          </summary>
          <div class="collab-body">
            <p class="collab-note">合著 ${item.count} 篇${item.count >= 2 ? "（多次合作）" : ""} · 该作者全部 ${authorTotal(item.key)} 篇</p>
            <ol class="collab-papers">${papers}</ol>
            <div class="collab-actions">
              <button type="button" class="ghost small" data-author-jump="${esc(item.key)}">查看他的合作列表 →</button>
              <a class="ghost small" href="author.html?key=${encodeURIComponent(item.key)}">作者画像</a>
            </div>
          </div>
        </details>
      </li>`;
  }).join("");
  const pageNumbers = (() => {
    const parts = [];
    const windowSize = 5;
    let from = Math.max(1, curPage - Math.floor(windowSize / 2));
    let to = Math.min(totalPages, from + windowSize - 1);
    from = Math.max(1, to - windowSize + 1);
    if (from > 1) parts.push(`<button type="button" class="collab-page-btn" data-collab-page="1">1</button>${curPage - windowSize > 1 ? '<span class="collab-page-ellipsis">…</span>' : ""}`);
    for (let p = from; p <= to; p += 1) {
      parts.push(`<button type="button" class="collab-page-btn${p === curPage ? " active" : ""}" data-collab-page="${p}"${p === curPage ? ' aria-current="page"' : ""}>${p}</button>`);
    }
    if (to < totalPages) parts.push(`${totalPages - curPage > windowSize ? '<span class="collab-page-ellipsis">…</span>' : ""}<button type="button" class="collab-page-btn" data-collab-page="${totalPages}">${totalPages}</button>`);
    return parts.join("");
  })();
  const pager = totalPages > 1
    ? `<nav class="collab-pagination" aria-label="合作者分页">
        <button type="button" class="ghost small" data-collab-page="${curPage - 1}"${curPage <= 1 ? " disabled" : ""}>‹ 上一页</button>
        <span class="collab-pager-pages">${pageNumbers}</span>
        <button type="button" class="ghost small" data-collab-page="${curPage + 1}"${curPage >= totalPages ? " disabled" : ""}>下一页 ›</button>
      </nav>`
    : "";
  const ownList = ownPapers
    .sort((a, b) => b.paper.year - a.paper.year)
    .slice(0, 12)
    .map(({ entry, paper }) => `<li data-paper-detail="${esc(paper.id)}"><span class="cl-year">${paper.year}</span><span class="cl-conf">${esc(paper.conference)}</span><span class="cl-title">${esc(paper.title)}</span>${entry.position === 1 ? '<span class="badge role-first">一作</span>' : entry.position === entry.paper_last ? '<span class="badge role-last">末位</span>' : ""}</li>`)
    .join("");
  q("#network").innerHTML = `${head}
    <div class="collab-layout">
      <section class="collab-panel" aria-labelledby="collabTitle">
        <div class="collab-panel-head">
          <h3 id="collabTitle">合作者（按合著次数）</h3>
          <span class="collab-hint">${list.length} 人 · 每页 ${COLLAB_PAGE_SIZE} 人 · 点击展开合著论文</span>
        </div>
        ${list.length ? `<ol class="collab-list">${rows}</ol>${pager}` : '<p class="empty">该方向下没有其他合作者。</p>'}
      </section>
      <aside class="collab-side">
        <h3>其论文（最近 ${Math.min(12, selfCount)} 篇）</h3>
        <ol class="collab-papers side-papers">${ownList || '<li class="muted">暂无记录</li>'}</ol>
      </aside>
    </div>`;
  if (NETWORK_PAGE) renderScholarCard(author, ownPapers, direction);
}
// 学者资料卡：方向内论文数、角色计数、署名机构、方向分布与最近论文。
async function renderScholarCard(author, ownPapers, direction) {
  const slot = q("#scholarCard");
  if (!slot) return;
  const institutions = (await loadAuthorInstitutions()).get(author.key) || [];
  const directionCounts = new Map();
  ownPapers.forEach(({ paper }) => paper.direction_ids.forEach(id => {
    if (id !== "unclassified") directionCounts.set(id, (directionCounts.get(id) || 0) + 1);
  }));
  const first = ownPapers.filter(item => item.entry.position === 1).length;
  const last = ownPapers.filter(item => item.entry.position === item.entry.paper_last).length;
  const corr = ownPapers.filter(item => item.entry.corresponding).length;
  const recent = [...ownPapers].sort((a, b) => b.paper.year - a.paper.year).slice(0, 5);
  const instRows = institutions.length
    ? institutions.map(([name, code, count]) => `<li><span>${esc(name)}${code ? `（${esc(countryLabel(code))}）` : ""}</span><b>${count} 篇</b></li>`).join("")
    : '<li class="muted">署名机构明细暂缺</li>';
  slot.hidden = false;
  slot.innerHTML = `<div class="scholar-card">
      <div class="scholar-card-head">
        <h2>${esc(author.name)}${author.ambiguous ? '<span class="badge warn">同名待消歧</span>' : ""}</h2>
        <p class="scholar-id">${author.key.startsWith("A") ? "OpenAlex 作者 ID" : "规范化姓名（无 OpenAlex ID）"} · ${esc(author.key.replace(/^[AN]:/, "").slice(0, 12))}</p>
      </div>
      <div class="scholar-stats">
        <div><strong>${ownPapers.length}</strong><span>${esc(networkDirectionLabel())}论文</span></div>
        <div><strong>${author.paper_count}</strong><span>全部论文</span></div>
        <div><strong>${first}</strong><span>一作</span></div>
        <div><strong>${last}</strong><span>末位作者</span></div>
        <div><strong>${corr}</strong><span>通讯标注</span></div>
      </div>
      <section class="scholar-section"><h3>署名机构</h3><ul class="scholar-institutions">${instRows}</ul></section>
      <section class="scholar-section"><h3>方向分布</h3><div class="direction-chips">${[...directionCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, count]) =>
        `<a class="chip" href="direction.html?id=${esc(id)}">${esc(directionName(id))}<small>${count} 篇</small></a>`).join("") || '<span class="muted">暂无方向标签</span>'}</div></section>
      <section class="scholar-section"><h3>最近论文</h3><ol class="scholar-papers">${recent.map(({ entry, paper }) => `
        <li data-paper-detail="${esc(paper.id)}" style="cursor:pointer">
          <div class="paper-card-top"><span class="badge year">${paper.year}</span>${conferenceBadge(paper)}${entry.position === 1 ? '<span class="badge role-first">一作</span>' : entry.position === entry.paper_last ? '<span class="badge role-last">末位</span>' : ""}</div>
          <p class="scholar-paper-title">${esc(paper.title)}</p>
        </li>`).join("")}</ol></section>
      <a class="primary-button scholar-more" href="author.html?key=${encodeURIComponent(author.key)}">查看完整作者画像 →</a>
    </div>`;
}

/* ── 合作地图页（map.html）：点选国家查看发文数 ── */
function loadGeoData() {
  if (state.network.countries && state.network.geo) return Promise.resolve();
  if (!state.network.geoLoading) {
    state.network.geoLoading = Promise.all([
      loadJSON("data/countries.json.gz"),
      loadJSON("data/geo-collaboration.json.gz"),
      loadJSON("data/country-stats.json.gz"),
    ]).then(([countries, geo, stats]) => {
      state.network.countries = countries;
      state.network.geo = geo;
      state.network.countryStats = stats;
    }).catch(error => {
      state.network.geoLoading = null;
      throw error;
    });
  }
  return state.network.geoLoading;
}
// 对数色阶：0 篇用底色，其余按 log(count)/log(max) 映射到深绿。
const mapFill = (count, max) => {
  if (!count) return "#eceae4";
  const t = Math.min(1, Math.log(count) / Math.log(Math.max(2, max)));
  const mix = (a, b) => Math.round(a + (b - a) * t);
  return `rgb(${mix(238, 42)}, ${mix(242, 92)}, ${mix(236, 78)})`;
};
const MAP_LEGEND_STEPS = [1, 5, 25, 100, 500];
function instHref(name) {
  return `institution.html?id=${encodeURIComponent(name)}`;
}
function countryStatsFor(direction) {
  const payload = state.network.countryStats;
  if (!payload) return { papers: 0, countries: [] };
  return payload.directions[direction] || payload.directions.__all__ || { papers: 0, countries: [] };
}
// 国家名统一走站内的 countryLabel（含中国大陆/香港/澳门/台湾的写法），
// 轮廓数据里的英文名只作兜底，避免同一份列表里中英文混排。
function countryNameOf(iso2) {
  const label = countryLabel(iso2);
  if (label && label !== iso2) return label;
  const found = (state.network.countries?.countries || []).find(country => country.iso2 === iso2);
  return found?.name || iso2;
}
// 合作机构 Top：按机构参与的边（跨国 + 区域内部）加权求和，衡量机构合作强度。
function topInstitutionPartners(geo) {
  const strength = new Map();
  const edgeCount = new Map();
  const crossCount = new Map();
  const allEdges = [...(geo.cross_edges || [])];
  allEdges.forEach(([i, j, w]) => {
    strength.set(i, (strength.get(i) || 0) + w);
    strength.set(j, (strength.get(j) || 0) + w);
    edgeCount.set(i, (edgeCount.get(i) || 0) + 1);
    edgeCount.set(j, (edgeCount.get(j) || 0) + 1);
    crossCount.set(i, (crossCount.get(i) || 0) + 1);
    crossCount.set(j, (crossCount.get(j) || 0) + 1);
  });
  Object.values(geo.region_edges || {}).flat().forEach(([i, j, w]) => {
    strength.set(i, (strength.get(i) || 0) + w);
    strength.set(j, (strength.get(j) || 0) + w);
    edgeCount.set(i, (edgeCount.get(i) || 0) + 1);
    edgeCount.set(j, (edgeCount.get(j) || 0) + 1);
  });
  return [...strength.entries()]
    .map(([idx, s]) => {
      const inst = geo.institutions[idx];
      if (!inst) return null;
      return { inst, idx, strength: s, edges: edgeCount.get(idx) || 0, cross: crossCount.get(idx) || 0 };
    })
    .filter(Boolean)
    .sort((a, b) => b.strength - a.strength || b.inst.papers - a.inst.papers)
    .slice(0, 10);
}
// 地图 SVG：国家底色 + 机构间连线 + 机构点位。
function buildMapSvg(geo, countries, selected = null) {
  const fill = geo.country_fill || {};
  const fillMax = Math.max(1, ...Object.values(fill));
  const countryPaths = countries.map(country => {
    const count = fill[country.iso2] || 0;
    const isSelected = selected === country.iso2;
    return `<path class="map-country${count ? " has-data" : ""}${isSelected ? " is-selected" : ""}"
        d="${country.d}" fill="${mapFill(count, fillMax)}" data-country="${esc(country.iso2)}"
        tabindex="${count ? 0 : -1}" role="${count ? "button" : "img"}"
        aria-label="${esc(countryNameOf(country.iso2))}"><title>${esc(countryNameOf(country.iso2))}${count ? ` · ${count.toLocaleString()} 篇合作论文` : ""}</title></path>`;
  }).join("");
  const institutions = geo.institutions || [];
  const maxPapers = Math.max(1, ...institutions.map(i => i.papers));
  const renderEdge = ([i, j, w], scope) => {
    const a = institutions[i], b = institutions[j];
    if (!a || !b) return "";
    return `<line class="map-partner-line" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
        stroke-width="${Math.min(4, 0.5 + w * 0.18).toFixed(1)}"><title>${esc(a.name)} × ${esc(b.name)}：合著 ${w} 篇（${scope}）</title></line>`;
  };
  const crossLines = (geo.cross_edges || []).map(e => renderEdge(e, "跨国")).join("");
  const regionLines = Object.entries(geo.region_edges || {}).flatMap(([region, edges]) =>
    edges.map(e => renderEdge(e, region === "NA" ? "北美内部" : region === "EA" ? "东亚内部" : "欧洲内部"))).join("");
  const dots = institutions.map(inst => {
    const r = 1.6 + 3.7 * Math.pow(inst.papers / maxPapers, 0.5);
    const color = inst.yellow ? "#f0b429" : "#7a3b1e";
    const stroke = inst.yellow ? "#8a641f" : "#5e2d13";
    const loc = inst.city ? ` · ${esc(inst.city)}` : "";
    return `<circle class="map-inst" cx="${inst.x}" cy="${inst.y}" r="${r.toFixed(1)}"
        fill="${color}" stroke="${stroke}" stroke-width="0.5"
        data-inst="${esc(inst.name)}" data-cc="${esc(inst.cc)}" style="cursor:pointer">
        <title>${esc(inst.name)}（${esc(countryNameOf(inst.cc))}${loc}） · 发文 ${inst.papers} 篇 · 覆盖 ${inst.years} 个年份${inst.yellow ? " · 长期持续产出" : ""} · 点击查看机构画像</title></circle>`;
  }).join("");
  return { countryPaths, edges: crossLines + regionLines, dots };
}
// 某国家的机构合作详情：机构列表 + 跨国/跨机构合作。
function renderCountryDetail(geo, cc) {
  const name = countryNameOf(cc);
  const insts = geo.institutions.map((inst, idx) => ({ inst, idx })).filter(x => x.inst.cc === cc);
  if (!insts.length) {
    return `<div class="map-detail-empty">
        <p class="map-detail-kicker">${esc(name)}</p>
        <h3>当前方向没有该国的机构节点</h3>
        <p>可切换到「全部方向」查看。</p>
      </div>`;
  }
  const instByIdx = new Map(insts.map(x => [x.idx, x.inst]));
  let crossPairs = 0, internalPairs = 0;
  (geo.cross_edges || []).forEach(([i, j]) => { if (instByIdx.has(i) || instByIdx.has(j)) crossPairs += 1; });
  Object.values(geo.region_edges || {}).flat().forEach(([i, j]) => { if (instByIdx.has(i) || instByIdx.has(j)) internalPairs += 1; });
  const totalPapers = insts.reduce((sum, x) => sum + x.inst.papers, 0);
  const instList = [...insts].sort((a, b) => b.inst.papers - a.inst.papers).slice(0, 12).map(({ inst }) =>
    `<li><a href="${instHref(inst.name)}">${esc(inst.name)}</a><b>${inst.papers} 篇 · ${inst.years} 年</b></li>`).join("");
  return `<div class="map-detail-head">
      <p class="map-detail-kicker">国家/地区</p>
      <h3>${esc(name)}<span class="map-detail-code">${esc(cc)}</span></h3>
      <p class="map-detail-note">${esc(networkDirectionLabel())}</p>
    </div>
    <dl class="map-detail-stats">
      <div><dt>机构数</dt><dd>${insts.length.toLocaleString()}</dd></div>
      <div><dt>发文合计</dt><dd>${totalPapers.toLocaleString()}</dd></div>
      <div><dt>跨国合作</dt><dd>${crossPairs.toLocaleString()}</dd></div>
      <div><dt>跨机构合作</dt><dd>${(crossPairs + internalPairs).toLocaleString()}</dd></div>
    </dl>
    <section class="map-detail-block"><h4>该国机构（按发文量）</h4>
      <ul class="cd-insts">${instList || '<li class="muted">暂无机构明细</li>'}</ul>
    </section>`;
}
function renderMapPage() {
  const hint = q("#genealogyHint");
  if (!state.network.countries) {
    if (hint) hint.textContent = "加载合作地图数据中…";
    loadGeoData().then(renderMapPage).catch(error => {
      console.error("Geo data load failed", error);
      if (hint) hint.textContent = "合作地图数据加载失败。";
    });
    return;
  }
  const direction = state.network.direction;
  const geo = state.network.geo.directions[direction]
    || { institutions: [], cross_edges: [], region_edges: {}, country_fill: {}, top_pairs: [], papers: 0, institutions_total: 0 };
  const countries = state.network.countries.countries;
  const selected = state.network.mapCountry || null;
  if (hint) {
    hint.textContent = `合作地图 · ${networkDirectionLabel()} · ${(geo.papers || 0).toLocaleString()} 篇论文 · ${geo.institutions.length.toLocaleString()} 家机构节点 · 连线 = 机构间合著`;
  }
  const { countryPaths, edges, dots } = buildMapSvg(geo, countries, selected);
  const top = topInstitutionPartners(geo);
  const maxStrength = top.length ? top[0].strength : 1;
  const ranking = `<ol class="map-rank-list">${top.map((item, index) => `
      <li class="map-rank">
        <button type="button" data-inst="${esc(item.inst.name)}">
          <span class="map-rank-index">${index + 1}</span>
          <span class="map-rank-name">${esc(item.inst.name)}</span>
          <span class="map-rank-track"><i style="width:${Math.max(2, (item.strength / maxStrength) * 100).toFixed(1)}%"></i></span>
          <span class="map-rank-count">${item.edges}</span>
        </button>
      </li>`).join("")}</ol>`;
  const detail = selected
    ? renderCountryDetail(geo, selected)
    : `<div class="map-detail-empty">
        <p class="map-detail-kicker">尚未选择国家</p>
        <h3>点击地图上的任意国家</h3>
        <p>查看该国机构发文量与跨国、跨机构合作关系；也可悬停地图节点查看机构发文量，点击节点进入机构画像。</p>
      </div>`;
  q("#network").innerHTML = `<div class="map-layout">
      <div class="map-main map-main-wide">
        <div class="map-toolbar">
          <span class="map-toolbar-note">连线 = 机构间合著（≥2 篇）· 黄点 = 长期持续产出机构 · 悬停节点查看发文量</span>
        </div>
        <div class="map-canvas" id="mapCanvas">
          <svg class="map-world" viewBox="0 0 ${state.network.countries.meta.width} ${state.network.countries.meta.height}"
              role="img" aria-label="${esc(networkDirectionLabel())}机构合作网络地图">${countryPaths}${edges}${dots}</svg>
        </div>
        <p class="map-footnote">机构点位优先使用 ROR 公开坐标，缺失时采用国家范围内的示意位置。当前方向共 ${geo.institutions.length.toLocaleString()} 家机构节点、${geo.cross_edges.length.toLocaleString()} 条跨国合作边。</p>
      </div>
      <div class="map-side">
        <div class="map-detail" id="mapDetail">${detail}</div>
        <div class="map-rank">
          <h3>合作机构 Top ${top.length}</h3>
          ${ranking}
        </div>
      </div>
    </div>`;
  bindMapEvents();
}
function bindMapEvents() {
  const canvas = q("#mapCanvas");
  const root = q("#network");
  const select = code => {
    state.network.mapCountry = state.network.mapCountry === code ? null : code;
    const params = new URLSearchParams(location.search);
    if (state.network.mapCountry) params.set("country", state.network.mapCountry);
    else params.delete("country");
    history.replaceState(null, "", `map.html${params.size ? `?${params}` : ""}`);
    renderMapPage();
  };
  canvas.onclick = event => {
    const inst = event.target.closest("[data-inst]");
    if (inst) { location.href = instHref(inst.dataset.inst); return; }
    const target = event.target.closest("[data-country]");
    if (target) select(target.dataset.country);
  };
  canvas.onkeydown = event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const inst = event.target.closest("[data-inst]");
    if (inst) { location.href = instHref(inst.dataset.inst); return; }
    const target = event.target.closest("[data-country]");
    if (!target) return;
    event.preventDefault();
    select(target.dataset.country);
  };
  root.querySelector(".map-rank").onclick = event => {
    const inst = event.target.closest("[data-inst]");
    if (inst) { location.href = instHref(inst.dataset.inst); return; }
    const target = event.target.closest("[data-country]");
    if (target) select(target.dataset.country);
  };
}
/* ── 作者画像页 ── */
/* ── 作者画像页 ── */
async function initAuthorPage() {
  const key = new URLSearchParams(location.search).get("key") || "";
  try {
    const payload = await loadJSON("data/authors.json.gz");
    const author = payload.authors.find(a => a.key === key);
    if (!author) { q("#authorNotFound").hidden = false; return; }
    document.title = `${author.name} · 作者画像 · Awesome Security Papers`;
    state.authorCatalog = payload.authors;
    state.paperCoauthors = new Map();
    state.authorCatalog.forEach(a => a.papers.forEach(entry => {
      if (!state.paperCoauthors.has(entry.paper_id)) state.paperCoauthors.set(entry.paper_id, []);
      state.paperCoauthors.get(entry.paper_id).push({ key: a.key, name: a.name });
    }));
    const entries = author.papers.map(entry => ({ ...entry, paper: state.byPaper.get(entry.paper_id) })).filter(e => e.paper);
    const years = [...new Set(entries.map(e => e.paper.year))].sort();
    const dirCounts = new Map();
    entries.forEach(e => e.paper.direction_ids.forEach(d => { if (d !== "unclassified") dirCounts.set(d, (dirCounts.get(d) || 0) + 1); }));
    const collaborators = new Map();
    entries.forEach(entry => (state.paperCoauthors.get(entry.paper_id) || []).forEach(co => {
      if (co.key === author.key) return;
      const rec = collaborators.get(co.key) || { name: co.name, count: 0 };
      rec.count += 1; collaborators.set(co.key, rec);
    }));
    const topCollaborators = [...collaborators.entries()].map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.count - a.count).slice(0, 12);
    q("#authorProfile").hidden = false;
    q("#authorProfile").innerHTML = `
      <h1>作者：<span>${esc(author.name)}</span>${author.ambiguous ? '<span class="badge warn">同名待消歧</span>' : ""}</h1>
      <div class="hero-actions">
        <a class="ghost" href="genealogy.html?author=${encodeURIComponent(author.key)}">在合作网络中查看 →</a>
        <a class="ghost" href="library.html?q=${encodeURIComponent(author.name)}">站内检索同名论文</a>
      </div>
      <div class="profile-stats">
        <div><strong>${author.paper_count}</strong><span>篇论文</span></div>
        <div><strong>${years.length}</strong><span>个年份跨度<br>${years[0]}–${years.at(-1)}</span></div>
        <div><strong>${dirCounts.size}</strong><span>个方向标签</span></div>
        <div><strong>${collaborators.size}</strong><span>位合作者</span></div>
      </div>
      <div class="profile-blocks">
        <div class="profile-block"><h2>主要方向</h2><div class="direction-chips">${[...dirCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) =>
          `<a class="chip" href="direction.html?id=${esc(id)}">${esc(directionName(id))}<small>${n} 篇</small></a>`).join("")}</div></div>
        <div class="profile-block"><h2>主要合作者</h2><div class="direction-chips">${topCollaborators.map(co =>
          `<a class="chip" href="author.html?key=${encodeURIComponent(co.key)}">${esc(co.name)}<small>${co.count} 篇</small></a>`).join("")}</div></div>
      </div>`;
    // 论文列表
    const listSection = document.createElement("section");
    listSection.className = "dp-section";
    listSection.innerHTML = `<div class="section-head"><h2>论文列表</h2></div>
      <ol class="panel-papers profile-papers">${[...entries].sort((a, b) => b.paper.year - a.paper.year).slice(0, 60).map(entry => `<li data-paper-detail="${esc(entry.paper.id)}" style="cursor:pointer">
        <div class="paper-card-top"><span class="badge year">${entry.paper.year}</span>${conferenceBadge(entry.paper)}${entry.paper.citations !== undefined ? `<span class="badge cite${entry.paper.citations >= 100 ? " high" : entry.paper.citations >= 25 ? " mid" : ""}">被引 ${entry.paper.citations}</span>` : ""}${entry.position === 1 ? '<span class="badge role-first">一作</span>' : entry.position === entry.paper_last ? '<span class="badge role-last">末位</span>' : ""}${entry.corresponding ? '<span class="badge role-corr">通讯标注</span>' : ""}</div>
        <p class="panel-paper-title">${esc(entry.paper.title)}</p>
      </li>`).join("")}${entries.length > 60 ? `<li class="muted">其余 ${entries.length - 60} 篇见合作网络或论文库。</li>` : ""}</ol>`;
    q("#authorProfile").after(listSection);
    // 署名单位轨迹（按需加载年度详情）
    const button = document.createElement("button");
    button.type = "button"; button.className = "ghost"; button.textContent = "加载署名单位轨迹";
    q("#authorDetailSection").hidden = false;
    q("#authorDetailSection .section-head").appendChild(button);
    const nameByKey = new Map(state.authorCatalog.flatMap(a => a.papers.map(entry => [`${entry.paper_id}::${a.key}`, a.name])));
    button.onclick = async () => {
      button.disabled = true; button.textContent = "加载中…";
      try {
        const yearsNeeded = [...new Set(entries.map(e => e.paper.year))];
        await Promise.all(yearsNeeded.map(loadPaperDetails));
        const rows = [...entries].sort((a, b) => a.paper.year - b.paper.year || a.position - b.position).map(entry => {
          const det = state.paperDetailsByYear.get(entry.paper.year)?.[entry.paper.id] || {};
          const ownName = nameByKey.get(`${entry.paper_id}::${author.key}`) || det.authors?.[entry.position - 1] || "";
          const affs = (det.author_affiliations || []).filter(a => a.name === ownName);
          const insts = [...new Set(affs.flatMap(a => a.affiliations).map(i => `${i.name}${i.country_code ? `（${countryLabel(i.country_code)}）` : ""}`))];
          return `<div class="timeline-row"><span class="badge year">${entry.paper.year}</span><span class="timeline-title">${esc(entry.paper.title)}</span><span class="pd-inst">${esc(insts.join("；") || "单位待核对")}</span></div>`;
        });
        q("#authorTimeline").innerHTML = rows.join("") || '<p class="muted">暂无署名单位明细。</p>';
        button.textContent = "已加载";
      } catch {
        button.textContent = "加载失败，请重试"; button.disabled = false;
      }
    };
  } catch (error) {
    console.error("Author profile load failed", error);
    q("#authorNotFound").hidden = false;
  }
}

/* ── 机构画像页 ── */
async function initInstitutionPage() {
  const key = new URLSearchParams(location.search).get("id") || "";
  try {
    const payload = await loadJSON("data/institutions.json.gz");
    const wanted = decodeURIComponent(key).trim().toLowerCase();
    const inst = payload.institutions.find(x => x.key === key || x.id === key)
      || payload.institutions.find(x => x.name.toLowerCase() === wanted);
    if (!inst) { q("#instNotFound").hidden = false; return; }
    document.title = `${inst.name} · 机构画像 · Awesome Security Papers`;
    const yearsMap = new Map(Object.entries(inst.years || {}).map(([y, n]) => [Number(y), n]));
    const years = [...yearsMap.keys()].sort();
    const maxYearCount = Math.max(1, ...yearsMap.values());
    const papers = inst.papers.map(id => state.byPaper.get(id)).filter(Boolean).sort((a, b) => b.year - a.year);
    q("#instProfile").hidden = false;
    q("#instProfile").innerHTML = `
      <h1>机构：<span>${esc(inst.name)}</span></h1>
      <p class="hero-sub">${inst.country ? esc(countryLabel(inst.country)) : ""}${inst.ror ? ` · <a href="https://ror.org/${esc(inst.ror)}" target="_blank" rel="noopener noreferrer">ROR 登记页 ↗</a>` : ""}</p>
      <div class="profile-stats">
        <div><strong>${inst.paper_count}</strong><span>篇论文（含该机构署名）</span></div>
        <div><strong>${inst.directions ? Object.keys(inst.directions).length : 0}</strong><span>个方向标签</span></div>
        <div><strong>${inst.partners.length}</strong><span>家合作机构（≥1 篇共享署名）</span></div>
      </div>
      <div class="profile-blocks">
        <div class="profile-block"><h2>主要方向</h2><div class="direction-chips">${Object.entries(inst.directions || {}).slice(0, 6).map(([id, n]) =>
          `<a class="chip" href="direction.html?id=${esc(id)}">${esc(directionName(id))}<small>${n} 篇</small></a>`).join("")}</div></div>
        <div class="profile-block"><h2>合作最多的机构</h2><div class="direction-chips">${inst.partners.map(p =>
          `<a class="chip" href="institution.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}<small>${p.count} 篇</small></a>`).join("")}</div></div>
        <div class="profile-block"><h2>高频署名作者</h2><div class="direction-chips">${(inst.authors || []).map(name =>
          `<a class="chip" href="library.html?q=${encodeURIComponent(name)}">${esc(name)}</a>`).join("") || '<span class="muted">暂无</span>'}</div></div>
      </div>
      <div class="inst-years"><h2>分年论文数</h2><div class="observation-bars">${years.map(y =>
        `<span title="${y} 年 ${yearsMap.get(y)} 篇"><span>${yearsMap.get(y)}</span><i style="height:${Math.max(5, yearsMap.get(y) / maxYearCount * 86)}px"></i><small>${y}</small></span>`).join("")}</div></div>`;
    const listSection = document.createElement("section");
    listSection.className = "dp-section";
    listSection.innerHTML = `<div class="section-head"><h2>论文列表（最近 ${Math.min(40, papers.length)} 篇）</h2></div>
      <ol class="compact-list">${compactPaperList(papers.slice(0, 40), "暂无论文记录。")}</ol>`;
    q("#instProfile").after(listSection);
  } catch (error) {
    console.error("Institution profile load failed", error);
    q("#instNotFound").hidden = false;
  }
}

/* ── 首页 ── */
function renderDirectionTopicCards() {
  q("#directionTopicCards").innerHTML = state.data.direction_groups.map(group => {
    const directions = group.direction_ids.map(id => state.directionById.get(id)).filter(Boolean);
    return `<div class="topic-group">
      <h3 class="topic-group-title">${esc(group.name)}</h3>
      <div class="topic-pills">${directions.map(direction => `
        <a class="topic-pill" href="direction.html?id=${encodeURIComponent(direction.id)}">
          <span>${esc(direction.name)}</span><small>${direction.paper_count.toLocaleString()}</small>
        </a>`).join("")}
      </div>
    </div>`;
  }).join("");
}

/* ── 论文库事件绑定 ── */
function bindLibrary() {
  let searchTimer;
  let yearRenderTimer;
  window.cancelLibraryTimers = () => { clearTimeout(searchTimer); clearTimeout(yearRenderTimer); };
  const updateYearRange = changedSide => {
    let from = Number(q("#yearFrom").value);
    let to = Number(q("#yearTo").value);
    if (from > to) {
      if (changedSide === "from") to = from;
      else from = to;
    }
    state.options.yearFrom = from;
    state.options.yearTo = to;
    state.page = 0;
    updateYearControl();
    clearTimeout(yearRenderTimer);
    yearRenderTimer = setTimeout(render, 90);
  };
  q("#yearFrom").oninput = () => updateYearRange("from");
  q("#yearTo").oninput = () => updateYearRange("to");
  q(".year-slider-box").onclick = event => {
    if (event.target.matches('input[type="range"]')) return;
    const box = event.currentTarget.getBoundingClientRect();
    const min = Number(q("#yearFrom").min), max = Number(q("#yearFrom").max);
    const inset = 7;
    const ratio = Math.max(0, Math.min(1, (event.clientX - box.left - inset) / Math.max(1, box.width - inset * 2)));
    const year = Math.round(min + ratio * (max - min));
    const from = Number(q("#yearFrom").value), to = Number(q("#yearTo").value);
    const side = Math.abs(year - from) <= Math.abs(year - to) ? "from" : "to";
    q(side === "from" ? "#yearFrom" : "#yearTo").value = year;
    updateYearRange(side);
  };
  q("#search").oninput = event => {
    clearTimeout(searchTimer);
    q("#searchStatus").textContent = "";
    state.options.search = event.target.value.trim();
    state.page = 0;
    const generation = ++state.searchGeneration;
    if (!state.options.search) {
      if (state.options.sort === "relevance") { state.options.sort = "year_desc"; q("#sort").value = "year_desc"; }
      q("#search").setAttribute("aria-busy", "false");
      render();
      return;
    }
    if (state.options.sort === "year_desc") { state.options.sort = "relevance"; q("#sort").value = "relevance"; }
    if (state.paperSearchIndex) { render(); return; }
    searchTimer = setTimeout(() => preparePaperSearch(state.options.search, generation), 160);
  };
  q("#direction").onchange = event => { state.options.direction = event.target.value; state.page = 0; render(); };
  q("#paperFilter").onchange = event => { state.options.paperFilter = event.target.value; state.page = 0; render(); };
  q("#methodFilter").onchange = event => { state.options.methodTag = event.target.value; state.page = 0; render(); };
  q("#conference").onchange = event => { state.options.conference = event.target.value; state.page = 0; render(); };
  q("#sort").onchange = event => { state.options.sort = event.target.value; state.page = 0; render(); };
  q("#reset").onclick = q("#emptyReset").onclick = reset;
  q("#retry").onclick = load;
  q("#activeFilters").onclick = event => {
    const token = event.target.closest("[data-remove]");
    if (!token) return;
    const kind = token.dataset.remove;
    if (kind === "direction") { state.options.direction = ""; q("#direction").value = ""; }
    if (["awarded", "original", "overview"].includes(kind)) state.options.paperFilter = "";
    if (kind === "method") { state.options.methodTag = ""; q("#methodFilter").value = ""; }
    state.page = 0;
    render();
  };
  q("#trendPanel").onclick = event => {
    const bar = event.target.closest("[data-trend-year]");
    if (!bar) return;
    const year = Number(bar.dataset.trendYear);
    const years = state.data.meta.paper_years;
    if (state.options.yearFrom === year && state.options.yearTo === year) {
      state.options.yearFrom = years[0];
      state.options.yearTo = years.at(-1);
    } else {
      state.options.yearFrom = year;
      state.options.yearTo = year;
    }
    state.page = 0;
    updateYearControl();
    render();
  };
  q("#paperList").onclick = async event => {
    if (event.target.closest("a")) return;
    const bib = event.target.closest("[data-bib]");
    if (bib) {
      const paper = state.byPaper.get(bib.dataset.bib);
      await loadPaperAuthors();
      const ok = await copyText(bibtexFor(paper));
      bib.textContent = ok ? "已复制" : "复制失败";
      setTimeout(() => { bib.textContent = "复制 BibTeX"; }, 1500);
      return;
    }
    const detail = event.target.closest("[data-paper-detail]");
    if (detail) { showPaperDetail(detail.dataset.paperDetail); return; }
    const card = event.target.closest("[data-paper]");
    if (card) showPaperDetail(card.dataset.paper);
  };
  q("#pageNumbers").onclick = event => {
    const button = event.target.closest("[data-page-number]");
    if (!button) return;
    state.page = Number(button.dataset.pageNumber) - 1;
    render();
    q("#paperList").scrollIntoView({ block: "start" });
  };
  q("#pagePrevious").onclick = () => { if (state.page > 0) { state.page--; render(); } };
  q("#pageNext").onclick = () => { state.page++; render(); };
  q("#pageJump").onchange = event => {
    const totalPages = Math.max(1, Math.ceil(state.papers.length / PAGE_SIZE));
    const value = Math.min(totalPages, Math.max(1, Number(event.target.value) || 1));
    state.page = value - 1;
    render();
  };
  // 导出与分享
  const exportNote = () => {
    const meta = state.data.meta;
    return [`# Awesome Security Papers 导出`, `# 快照日期 ${meta.source_snapshot} · 生成时间 ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
      `# 筛选条件：${filterSummary()} · 共 ${state.papers.length} 篇`, ""].join("\n");
  };
  q("#copyLink").onclick = async () => {
    const ok = await copyText(location.href);
    const button = q("#copyLink");
    button.textContent = ok ? "已复制" : "复制失败";
    setTimeout(() => { button.textContent = "复制筛选链接"; }, 1500);
  };
  q("#exportBib").onclick = async () => {
    await loadPaperAuthors();
    const text = exportNote() + state.papers.map(bibtexFor).join("");
    downloadBlob(text, `security-papers-${state.papers.length}.bib`, "application/x-bibtex;charset=utf-8");
  };
  q("#exportRis").onclick = () => {
    const rows = state.papers.map(p => {
      const authors = paperAuthorEntries(p.id).map(a => a.n);
      const lines = ["TY  - CONF", `TI  - ${p.title}`, ...authors.map(a => `AU  - ${a}`),
        `T2  - ${p.conference}`, `PY  - ${p.year}`];
      if (p.doi) lines.push(`DO  - ${p.doi}`);
      if (p.url) lines.push(`UR  - ${p.url}`);
      lines.push("ER  - ");
      return lines.join("\n");
    });
    downloadBlob(exportNote() + rows.join("\n"), `security-papers-${state.papers.length}.ris`, "application/x-research-info-systems;charset=utf-8");
  };
  q("#exportCsv").onclick = () => {
    const rows = [["paper_id", "年份", "会议", "标题", "方向", "获奖", "被引", "DOI", "官方页"]];
    state.papers.forEach(p => rows.push([p.id, p.year, p.conference, p.title,
      p.direction_ids.map(d => directionName(d)).join("; "), p.award || "", p.citations ?? "", p.doi || "", p.url || ""]));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    downloadBlob(exportNote() + csv, `security-papers-${state.papers.length}.csv`, "text/csv;charset=utf-8");
  };
}
function reset() {
  state.page = 0;
  window.cancelLibraryTimers?.();
  state.searchGeneration++;
  const years = state.data.meta.paper_years;
  Object.assign(state.options, { direction: "", search: "", conference: "", paperFilter: "", methodTag: "",
    yearFrom: years[0], yearTo: years.at(-1), sort: "year_desc" });
  if (q("#search")) q("#search").value = "";
  syncInputs();
  render();
}
async function renderSourceContent() {
  const meta = state.data.meta;
  let authorCount = null;
  let institutionCount = null;
  try {
    const [authors, institutions] = await Promise.all([
      loadJSON("data/authors.json.gz"),
      loadJSON("data/institutions.json.gz"),
    ]);
    authorCount = authors.meta?.authors;
    institutionCount = institutions.institutions?.length;
  } catch (_) { /* 数字缺失时退回描述性文案 */ }
  const authorLine = authorCount ? `${authorCount.toLocaleString()} 位作者` : "作者";
  const instLine = institutionCount ? `${institutionCount.toLocaleString()} 家机构` : "机构";
  q("#sourceContent").innerHTML = `
    <article class="source-item"><h2>论文范围</h2>
      <p>收录 IEEE S&amp;P、ACM CCS、USENIX Security 和 NDSS 的 ${meta.paper_years[0]}–${meta.paper_years.at(-1)} 年论文，共 ${meta.papers.toLocaleString()} 篇。2026 年为阶段性快照，各会议收录进度不同。</p></article>
    <article class="source-item"><h2>数据规模</h2>
      <p>${meta.papers.toLocaleString()} 篇论文，${meta.direction_count} 个研究方向（归入 ${meta.direction_group_count} 个方向组），${meta.awarded_papers.toLocaleString()} 篇获奖论文（排除 Honorable Mention）。方向按标题与摘要分类，部分由模型辅助归类。</p></article>
    <article class="source-item"><h2>摘要覆盖</h2>
      <p>${(meta.papers_with_abstract_original ?? 0).toLocaleString()} 篇收录原文摘要；其余按标题推断并单独标注。摘要按公开来源补充或订正（Top4 安全知识库、会议官网、Crossref、OpenAlex、Semantic Scholar、arXiv 等），来源与出处见论文详情页。</p></article>
    <article class="source-item"><h2>外链覆盖</h2>
      <p>${meta.papers_with_official_url.toLocaleString()} 篇附论文官方页（按出版方 Crossref primary URL 补充），${meta.papers_with_doi.toLocaleString()} 篇附 DOI，其中 ${(meta.papers_with_doi_preprint ?? 0).toLocaleString()} 篇为 arXiv 预印本 DOI。USENIX Security 会议本身不注册 DOI，未命中论文标注 verified_no_doi。论文详情另提供 DBLP 和 Google Scholar 检索入口。</p></article>
    <article class="source-item"><h2>论文概览图</h2>
      <p>${(meta.papers_with_overview ?? 0).toLocaleString()} 篇论文收录概览图，其中 ${(meta.papers_with_reviewed_overview ?? 0).toLocaleString()} 篇已通过独立复审。图像与复审状态可在论文详情中查看。</p></article>
    <article class="source-item"><h2>作者与机构</h2>
      <p>${authorLine}按 OpenAlex ID 或规范化姓名聚合，${instLine}按 ROR ID 或清洗后的规范名聚合。单位为论文署名单位，不一定是作者当前任职单位；同名作者可能需进一步核对。</p></article>
    <p class="source-date">数据快照 ${esc(meta.source_snapshot)} · 整理 ${esc(meta.generated_at)}</p>`;
}

/* ── 谱系页事件 ── */
function initNetworkPageCommon() {
  Promise.all([loadAuthorCatalog(), loadAuthorInstitutions()]).then(([catalog]) => {
    const hint = q("#genealogyHint");
    if (hint) hint.textContent = `作者目录 ${catalog.length.toLocaleString()} 条 · 点选方向或搜索作者`;
    const params = new URLSearchParams(location.search);
    const dir = params.get("direction");
    if (dir !== null && (dir === "__all__" || state.directionById.has(dir))) state.network.direction = dir;
    const authorKey = params.get("author");
    if (authorKey && state.authorCatalog.some(a => a.key === authorKey)) state.network.authorKey = authorKey;
    renderNetworkDirectionChips();
    renderNetwork();
  }).catch(error => {
    console.error("Collaboration data load failed", error);
    const hint = q("#genealogyHint");
    if (hint) hint.textContent = "合作网络数据加载失败。";
  });
  const search = q("#authorSearch");
  if (search) {
    search.oninput = event => renderAuthorSuggestions(event.target.value.trim());
    const suggestions = q("#authorSuggestions");
    suggestions.onclick = event => {
      const option = event.target.closest("[data-author-key]");
      if (!option) return;
      suggestions.hidden = true;
      state.network.authorKey = option.dataset.authorKey;
      state.network.collabPage = 1;
      saveNetworkURL();
      renderNetwork();
    };
    document.addEventListener("click", event => {
      if (!event.target.closest(".genealogy-search") && !suggestions.hidden) suggestions.hidden = true;
    });
  }
  const chips = q("#networkDirections");
  if (chips) chips.onclick = event => {
    const chip = event.target.closest("[data-network-direction]");
    if (!chip) return;
    state.network.direction = chip.dataset.networkDirection;
    state.network.authorKey = null;
    state.network.collabPage = 1;
    renderNetworkDirectionChips();
    renderNetwork();
    saveNetworkURL();
  };
  const root = q("#network");
  if (!root) return;
  const openAuthor = key => {
    state.network.authorKey = key;
    state.network.collabPage = 1;
    saveNetworkURL();
    renderNetwork();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  root.onclick = event => {
    const pageBtn = event.target.closest("[data-collab-page]");
    if (pageBtn && !pageBtn.disabled) {
      state.network.collabPage = Number(pageBtn.dataset.collabPage);
      renderNetwork();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const toggle = event.target.closest("[data-tree-toggle]");
    if (toggle) {
      const key = toggle.dataset.treeToggle;
      const openSet = state.network.treeOpen || (state.network.treeOpen = new Set());
      const closedSet = state.network.treeClosed || (state.network.treeClosed = new Set());
      if (toggle.getAttribute("aria-expanded") === "true") { openSet.delete(key); closedSet.add(key); }
      else { closedSet.delete(key); openSet.add(key); }
      renderNetwork();
      return;
    }
    const bulk = event.target.closest("[data-tree-all]");
    if (bulk) {
      const openSet = state.network.treeOpen || (state.network.treeOpen = new Set());
      const closedSet = state.network.treeClosed || (state.network.treeClosed = new Set());
      const { forest } = buildCollaborationForest(state.network.direction);
      const cardSet = state.network.treeCards || (state.network.treeCards = new Set());
      if (bulk.dataset.treeAll === "open") {
        forest.forEach(tree => cardSet.add(tree.root));
      } else {
        cardSet.clear();
        openSet.clear();
        closedSet.clear();
      }
      renderNetwork();
      return;
    }
    if (event.target.closest("[data-back-hubs]")) {
      state.network.authorKey = null;
      saveNetworkURL();
      renderNetwork();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const jump = event.target.closest("[data-author-jump]");
    if (jump) { openAuthor(jump.dataset.authorJump); return; }
    const paperNode = event.target.closest("[data-paper-detail]");
    if (paperNode) showPaperDetail(paperNode.dataset.paperDetail);
  };
  root.onkeydown = event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const jump = event.target.closest("[data-author-jump]");
    if (!jump) return;
    event.preventDefault();
    openAuthor(jump.dataset.authorJump);
  };
  root.addEventListener("toggle", event => {
    const details = event.target.closest("[data-tree-card]");
    if (!details) return;
    const cardSet = state.network.treeCards || (state.network.treeCards = new Set());
    if (details.open) cardSet.add(details.dataset.treeCard); else cardSet.delete(details.dataset.treeCard);
  }, true);
  const scholar = q("#scholarCard");
  if (scholar) scholar.onclick = event => {
    const paperNode = event.target.closest("[data-paper-detail]");
    if (paperNode) showPaperDetail(paperNode.dataset.paperDetail);
  };
}
function initGenealogy() { initNetworkPageCommon(); }
function initNetworkPage() { initNetworkPageCommon(); }

/* ── 合作地图页（map.html） ── */
function initMapPage() {
  loadGeoData().then(() => {
    const params = new URLSearchParams(location.search);
    const dir = params.get("direction");
    if (dir !== null && (dir === "__all__" || state.directionById.has(dir))) state.network.direction = dir;
    const country = params.get("country");
    if (country) state.network.mapCountry = country.toUpperCase();
    renderMapDirectionChips();
    renderMapPage();
  }).catch(error => {
    console.error("Geo data load failed", error);
    const hint = q("#genealogyHint");
    if (hint) hint.textContent = "合作地图数据加载失败。";
  });
  const chips = q("#mapDirections");
  if (chips) chips.onclick = event => {
    const chip = event.target.closest("[data-map-direction]");
    if (!chip) return;
    state.network.direction = chip.dataset.mapDirection;
    state.network.mapCountry = null;
    const params = new URLSearchParams(location.search);
    if (state.network.direction !== "__all__") params.set("direction", state.network.direction);
    else params.delete("direction");
    params.delete("country");
    history.replaceState(null, "", `map.html${params.size ? `?${params}` : ""}`);
    renderMapDirectionChips();
    renderMapPage();
  };
}
function renderMapDirectionChips() {
  const direction = state.network.direction;
  const payload = state.network.countryStats;
  const chips = [`<button type="button" class="chip${direction === "__all__" ? " active" : ""}" data-map-direction="__all__">全部方向<small>${(payload?.directions.__all__?.papers || 0).toLocaleString()}</small></button>`];
  state.data.directions.forEach(item => {
    const papers = payload?.directions[item.id]?.papers || 0;
    chips.push(`<button type="button" class="chip${direction === item.id ? " active" : ""}" data-map-direction="${esc(item.id)}">${esc(item.name)}<small>${papers.toLocaleString()}</small></button>`);
  });
  q("#mapDirections").innerHTML = chips.join("");
}

/* ── 趋势页事件 ── */
function initTrendsPage() {
  const conferenceSelect = q("#trendConference");
  conferenceSelect.innerHTML = '<option value="">全部四大会</option>' + state.data.meta.conferences.map(c => `<option>${esc(c)}</option>`).join("");
  conferenceSelect.onchange = () => { state.trendConference = conferenceSelect.value; renderOverallTrend(); refreshSelectLabels(); };
  q("#downloadTrend").onclick = renderTrendCSV;
  renderOverallTrend();
  renderCompareChips();
  renderCompareChart();
  renderHeatmap();
  refreshSelectLabels();
  q("#compareChips").onclick = event => {
    const chip = event.target.closest("[data-compare]");
    if (!chip) return;
    const id = chip.dataset.compare;
    const index = state.compare.indexOf(id);
    if (index >= 0) state.compare.splice(index, 1);
    else if (state.compare.length < 3) state.compare.push(id);
    renderCompareChips();
    renderCompareChart();
  };
  q("#compareChart").onclick = event => {
    const bar = event.target.closest("[data-compare-year]");
    if (!bar) return;
    location.href = `library.html?direction=${bar.dataset.compareDir}&from=${bar.dataset.compareYear}&to=${bar.dataset.compareYear}`;
  };
}

/* ── 启动 ── */
async function load() {
  upgradeAllSelects();
  try {
    const data = await loadJSON("data/data.json.gz");
    if (data.meta?.schema_version !== 1) throw new Error("Unexpected dataset schema");
    state.data = data;
    state.byPaper = new Map(data.papers.map(p => [p.id, p]));
    state.directionById = new Map(data.directions.map(d => [d.id, d]));
    if (PAGE === "sources") await renderSourceContent();
    await loadPaperAuthors();
    if (PAGE === "home") {
      q("#homePaperCount").textContent = data.meta.papers.toLocaleString();
      q("#homeDirectionCount").textContent = data.meta.direction_count.toLocaleString();
      q("#homeAwardCount").textContent = (data.meta.awarded_papers || 0).toLocaleString();
      q("#homeYearRange").textContent = `${data.meta.paper_years[0]}–${data.meta.paper_years.at(-1)}`;
      const confCounts = {};
      data.papers.forEach(p => { confCounts[p.conference] = (confCounts[p.conference] || 0) + 1; });
      document.querySelectorAll("[data-conf-count]").forEach(el => {
        el.textContent = `${(confCounts[el.dataset.confCount] || 0).toLocaleString()} 篇`;
      });
      renderDirectionTopicCards();
    }
    if (PAGE === "directions") renderDirectionRows();
    if (PAGE === "trends") initTrendsPage();
    if (PAGE === "library") {
      readURL();
      q("#direction").innerHTML = '<option value="">全部方向</option>' + data.directions.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("");
      q("#conference").innerHTML = '<option value="">全部四大会</option>' + data.meta.conferences.map(c => `<option>${esc(c)}</option>`).join("");
      syncInputs();
      render();
      refreshSelectLabels();
      if (state.options.search) preparePaperSearch(state.options.search);
    }
    if (PAGE === "genealogy") initGenealogy();
    if (PAGE === "network") initNetworkPage();
    if (PAGE === "map") initMapPage();
    if (PAGE === "direction") initDirectionPage();
    if (PAGE === "author") initAuthorPage();
    if (PAGE === "institution") initInstitutionPage();
    if (PAGE === "paper") {
      const id = new URLSearchParams(location.search).get("id");
      if (state.byPaper.has(id)) {
        const paper = state.byPaper.get(id);
        document.title = `${paper.title} · ${paper.conference} ${paper.year} · Awesome Security Papers`;
        const metaDesc = document.createElement("meta");
        metaDesc.name = "description";
        document.head.appendChild(metaDesc);
        loadPaperDetails(paper.year).then(details => {
          const abstract = details[paper.id]?.abstract || "";
          metaDesc.content = abstract.slice(0, 160);
        }).catch(() => {});
        showPaperDetail(id, { standalone: true });
      } else {
        q("#paperDetail").innerHTML = '<div class="empty"><h2>未找到论文</h2><a href="library.html">返回论文库</a></div>';
      }
      if (document.referrer) {
        const previous = new URL(document.referrer);
        if (previous.origin === location.origin && previous.pathname.endsWith("/library.html")) {
          q("#backToLibrary").onclick = event => { event.preventDefault(); history.back(); };
        }
      }
    }
    q("#loadError")?.setAttribute("hidden", "");
  } catch (error) {
    console.error("Dataset load failed", error);
    if (q("#loadError")) q("#loadError").hidden = false;
  }
}
if (q("#closePaperDialog")) q("#closePaperDialog").onclick = () => q("#paperDialog").close();
if (PAGE === "library") bindLibrary();
document.addEventListener("click", event => {
  const detail = event.target.closest("[data-paper-detail]");
  if (detail && !event.target.closest("a")) showPaperDetail(detail.dataset.paperDetail);
});
load();
