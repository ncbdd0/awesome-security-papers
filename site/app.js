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
  network: { direction: "__all__", authorKey: null, view: "network", collaboration: null,
             countries: null, geo: null, geoLoading: null },
  trendConference: "", compare: [],
  options: { direction: "", search: "", conference: "", paperFilter: "", methodTag: "", yearFrom: "", yearTo: "", sort: "relevance" },
};
const PAGE_SIZE = 20;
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
    const request = fetch(`data/paper-details/${year}.json.gz`)
      .then(response => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json(); })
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
  // 趋势
  renderTrendPanel(dirPapers, "#dpTrend", { direction: id, hideHead: true, showTotalLine: true });
  q("#dpTrend").onclick = event => {
    const bar = event.target.closest("[data-trend-year]");
    if (bar) location.href = `library.html?direction=${encodeURIComponent(id)}&from=${bar.dataset.trendYear}&to=${bar.dataset.trendYear}`;
  };
  // 会议分布（2021–2025）
  const confs = state.data.meta.conferences;
  const confCounts = new Map(confs.map(c => [c, 0]));
  dirPapers.forEach(p => { if (p.year >= 2021 && p.year <= 2025 && confCounts.has(p.conference)) confCounts.set(p.conference, confCounts.get(p.conference) + 1); });
  const confTotal = [...confCounts.values()].reduce((a, b) => a + b, 0);
  q("#dpConferences").innerHTML = confs.map(c => {
    const n = confCounts.get(c), pct = confTotal ? n / confTotal * 100 : 0;
    return `<div class="dp-conf-row"><span class="dp-conf-name">${esc(c)}</span>
      <span class="dp-conf-bar"><i style="width:${Math.max(2, pct).toFixed(1)}%;background:${conferenceColors[c]}"></i></span>
      <span class="dp-conf-value">${n} 篇 · ${pct.toFixed(1)}%</span></div>`;
  }).join("");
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

/* ── 合作关系网络（力导向图）：缩略图 + 放大页 + 学者卡片 ── */
const NETWORK_SIZES = {
  thumb: { width: 900, height: 300, showLabels: false, maxNodes: 36 },
  big: { width: 1360, height: 760, showLabels: true, maxNodes: 36 },
  ego: { width: 1360, height: 800, showLabels: true, maxNodes: 26 },
};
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
function renderNetworkDirectionChips() {
  const dir = state.network.direction;
  const chips = [`<button type="button" class="chip${dir === "__all__" ? " active" : ""}" data-network-direction="__all__">全部方向<small>${(state.network.collaboration.__all__?.papers || 0).toLocaleString()}</small></button>`];
  state.data.directions.forEach(d => {
    chips.push(`<button type="button" class="chip${dir === d.id ? " active" : ""}" data-network-direction="${esc(d.id)}">${esc(d.name)}<small>${(state.network.collaboration[d.id]?.papers || 0).toLocaleString()}</small></button>`);
  });
  q("#networkDirections").innerHTML = chips.join("");
}
function renderAuthorSuggestions(query) {
  const list = q("#authorSuggestions");
  if (!list) return;
  if (!state.authorCatalog || !query) { list.hidden = true; return; }
  const keyword = query.normalize("NFKC").toLocaleLowerCase();
  const matches = state.authorCatalog.filter(a => a.name.toLocaleLowerCase().includes(keyword)).slice(0, 12);
  list.innerHTML = matches.map(a => `<button type="button" role="option" data-author-key="${esc(a.key)}">
      <b>${esc(displayName(a))}</b><span>${a.paper_count} 篇 · 一作 ${a.first_count} · 末位 ${a.last_count} · 通讯标注 ${a.corresponding_count}</span></button>`).join("")
    || '<p class="suggestion-note">没有匹配的作者</p>';
  list.hidden = false;
}
function saveNetworkURL() {
  const params = new URLSearchParams();
  if (state.network.direction !== "__all__") params.set("direction", state.network.direction);
  if (state.network.authorKey) params.set("author", state.network.authorKey);
  if (NETWORK_PAGE) history.replaceState(null, "", `network.html${params.size ? `?${params}` : ""}`);
  else history.replaceState(null, "", `genealogy.html${params.size ? `?${params}` : ""}`);
}
async function loadCollaboration() {
  if (state.network.collaboration) return state.network.collaboration;
  const payload = await loadJSON("data/collaboration.json.gz");
  state.network.collaboration = payload.directions;
  return state.network.collaboration;
}
function displayName(author) {
  return author.name + (author.ambiguous ? "（同名待消歧）" : "");
}
// 简单力导向布局：斥力 + 弹簧 + 向心力；中心节点（若有）钉住。
function forceLayout(nodes, edges, { width, height, pinnedId = null, iterations = 320 }) {
  const cx = width / 2, cy = height / 2;
  const N = nodes.length;
  nodes.forEach((node, i) => {
    const angle = -Math.PI / 2 + i * 2 * Math.PI / Math.max(1, N);
    node.x = cx + (width * 0.3) * Math.cos(angle);
    node.y = cy + (height * 0.3) * Math.sin(angle);
  });
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  for (let iter = 0; iter < iterations; iter++) {
    const cooling = 1 - iter / iterations;
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const a = nodes[i], b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y;
        let dist2 = dx * dx + dy * dy;
        if (dist2 < 1) { dx = (i - j) * 0.7 + 0.4; dy = 0.5; dist2 = dx * dx + dy * dy; }
        const minDist = (a.r + b.r + 14) ** 2;
        const force = Math.min(3600, 26000 / dist2) + (dist2 < minDist ? 2.2 : 0);
        const dist = Math.sqrt(dist2);
        const fx = dx / dist * force, fy = dy / dist * force;
        a.fx += fx; a.fy += fy; b.fx -= fx; b.fy -= fy;
      }
    }
    for (const edge of edges) {
      const a = nodes[index.get(edge.a)], b = nodes[index.get(edge.b)];
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const rest = 88 + 60 / Math.sqrt(edge.w);
      const force = (dist - rest) * 0.045;
      const fx = dx / dist * force, fy = dy / dist * force;
      a.fx += fx; a.fy += fy; b.fx -= fx; b.fy -= fy;
    }
    for (const node of nodes) {
      if (node.id === pinnedId) { node.x = cx; node.y = cy; node.fx = node.fy = 0; continue; }
      node.fx += (cx - node.x) * 0.012;
      node.fy += (cy - node.y) * 0.012;
      const step = Math.min(14, Math.hypot(node.fx, node.fy)) * cooling;
      const len = Math.max(0.001, Math.hypot(node.fx, node.fy));
      node.x += node.fx / len * step;
      node.y += node.fy / len * step;
      node.x = Math.max(node.r + 6, Math.min(width - node.r - 6, node.x));
      node.y = Math.max(node.r + 6, Math.min(height - node.r - 6, node.y));
      node.fx = node.fy = 0;
    }
  }
  return nodes;
}
const NETWORK_PAGE = PAGE === "network";
function networkDirectionLabel() {
  return state.network.direction === "__all__" ? "全部方向" : directionName(state.network.direction);
}
function sharedTooltip(papers) {
  return papers.map(p => `${p.paper.year} · ${p.paper.title.slice(0, 40)}${p.paper.citations !== undefined ? `（被引 ${p.paper.citations}）` : ""}`).join("\n");
}
function networkExpandHref() {
  const params = new URLSearchParams();
  if (state.network.direction !== "__all__") params.set("direction", state.network.direction);
  if (state.network.authorKey) params.set("author", state.network.authorKey);
  return `network.html${params.size ? `?${params}` : ""}`;
}
function renderNetworkHead({ title, meta, expandable, note }) {
  return `<div class="network-head">
      <div class="network-head-text">
        <h2>${esc(title)}</h2>
        <p class="network-sub">${esc(meta)}</p>
        <p class="network-note">${note}</p>
      </div>
      ${expandable ? `<div class="network-head-actions">
        <a class="primary-button" href="${networkExpandHref()}" target="_blank" rel="noopener noreferrer">放大查看 ↗</a>
        <span class="network-hint">在新页面打开完整网络</span>
      </div>` : ""}
    </div>`;
}
function renderNetwork() {
  if (state.network.view === "map" && !NETWORK_PAGE) { renderMapNetwork(); return; }
  if (state.network.authorKey) {
    const author = state.authorCatalog?.find(a => a.key === state.network.authorKey);
    if (author) { renderEgoNetwork(author); return; }
    state.network.authorKey = null;
  }
  renderForceNetwork();
}
function renderForceNetwork() {
  const dir = state.network.direction;
  const data = state.network.collaboration[dir] || { hubs: [], pairs: [], papers: 0, authors: 0 };
  const size = NETWORK_PAGE ? NETWORK_SIZES.big : NETWORK_SIZES.thumb;
  const empty = q("#genealogyEmpty");
  if (empty) empty.hidden = data.hubs.length > 0 || NETWORK_PAGE;
  const panel = q("#authorPanel");
  if (panel) panel.hidden = true;
  const scholarSlot = q("#scholarCard");
  if (scholarSlot) scholarSlot.hidden = true;
  if (!data.hubs.length) { q("#network").innerHTML = ""; return; }
  const maxCount = Math.max(...data.hubs.map(h => h.paper_count), 1);
  const radiusOf = count => NETWORK_PAGE
    ? 12 + 26 * Math.pow(count / maxCount, 0.55)
    : 6 + 14 * Math.pow(count / maxCount, 0.5);
  const nodes = data.hubs.slice(0, size.maxNodes).map(hub => ({
    id: hub.key, name: hub.name, count: hub.paper_count,
    r: radiusOf(hub.paper_count), fx: 0, fy: 0,
  }));
  const ids = new Set(nodes.map(n => n.id));
  const edges = data.pairs.filter(p => ids.has(p.a) && ids.has(p.b)).map(p => ({ a: p.a, b: p.b, w: p.weight }));
  forceLayout(nodes, edges, { width: size.width, height: size.height,
    iterations: NETWORK_PAGE ? 420 : 260 });
  const index = new Map(nodes.map(n => [n.id, n]));
  const edgeSvg = edges.map(edge => {
    const a = index.get(edge.a), b = index.get(edge.b);
    if (!a || !b) return "";
    return `<line class="net-spoke" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke-width="${Math.min(4.5, 0.8 + edge.w * 0.65).toFixed(1)}"><title>${esc(a.name)} × ${esc(b.name)}：合著 ${edge.w} 篇</title></line>`;
  }).join("");
  const nodeSvg = nodes.map(node => {
    const label = node.name.length > 14 ? `${node.name.slice(0, 13)}…` : node.name;
    const labelSvg = size.showLabels
      ? `<text class="net-node-label" x="${node.x.toFixed(1)}" y="${(node.y + node.r + 15).toFixed(1)}" text-anchor="middle">${esc(label)}</text>`
      : "";
    return `<g class="net-hub" data-author-key="${esc(node.id)}" style="cursor:pointer">
      <title>${esc(node.name)} · 该方向 ${node.count} 篇 · 点击查看学者信息</title>
      <circle cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${node.r.toFixed(1)}" class="net-hub-circle"/>
      <text class="net-hub-count" x="${node.x.toFixed(1)}" y="${(node.y + 4).toFixed(1)}" text-anchor="middle">${node.count}</text>
      ${labelSvg}
    </g>`;
  }).join("");

  const head = NETWORK_PAGE
    ? renderNetworkHead({
        title: `${networkDirectionLabel()} · 核心合作网络`,
        meta: `${data.papers.toLocaleString()} 篇论文 · ${data.authors.toLocaleString()} 位作者 · 展示发文量最高的 ${nodes.length} 人`,
        expandable: false,
        note: "连线 = 合著 ≥2 篇，粗细为合著数 · 点击学者查看署名机构与论文信息",
      })
    : renderNetworkHead({
        title: `${networkDirectionLabel()} · 核心合作网络`,
        meta: `${data.papers.toLocaleString()} 篇论文 · ${data.authors.toLocaleString()} 位作者 · 缩略图展示发文量最高的 ${nodes.length} 人`,
        expandable: true,
        note: "连线 = 合著 ≥2 篇 · 点击节点可在新页面定位该学者",
      });
  q("#network").innerHTML = `${head}
    <svg class="lineage-chart${NETWORK_PAGE ? " lineage-chart-lg" : " lineage-chart-thumb"}" viewBox="0 0 ${size.width} ${size.height}" role="img" aria-label="${esc(networkDirectionLabel())}核心合作网络（力导向图）">
      ${edgeSvg}${nodeSvg}
    </svg>
    <div class="lineage-legend">
      <span><i class="lg-hub"></i>节点大小 = 该方向发文量</span>
      <span><i class="lg-chord"></i>连线粗细 = 合著论文数（≥2）</span>
      <span class="muted">${NETWORK_PAGE ? "点击任一学者查看其署名机构、角色与最近论文。" : "点击“放大查看”在新页面浏览完整网络。"}</span>
    </div>`;
}
// 作者中心的自我网络（星形力导向）。
function renderEgoNetwork(author) {
  const dir = state.network.direction;
  const size = NETWORK_PAGE ? NETWORK_SIZES.ego : NETWORK_SIZES.thumb;
  const entries = author.papers
    .map(entry => ({ ...entry, paper: state.byPaper.get(entry.paper_id) }))
    .filter(entry => entry.paper && (dir === "__all__" || entry.paper.direction_ids.includes(dir)));
  const collaboratorCount = new Map();
  entries.forEach(entry => {
    (state.paperCoauthors.get(entry.paper_id) || []).forEach(co => {
      if (co.key === author.key) return;
      const record = collaboratorCount.get(co.key) || { name: co.name, count: 0, papers: [] };
      record.count += 1;
      record.name = co.name;
      record.papers.push(entry);
      collaboratorCount.set(co.key, record);
    });
  });
  const collaborators = [...collaboratorCount.entries()].map(([key, value]) => ({ key, ...value }))
    .sort((a, b) => b.count - a.count || b.name.localeCompare(a.name));
  const shown = collaborators.slice(0, NETWORK_PAGE ? 24 : 16);
  const authorPapers = entries.length;
  const firstCount = entries.filter(e => e.position === 1).length;
  const lastCount = entries.filter(e => e.position === e.paper_last).length;
  const corrCount = entries.filter(e => e.corresponding).length;
  const center = { id: author.key, name: author.name, r: NETWORK_PAGE ? 54 : 22, fx: 0, fy: 0 };
  const maxCo = Math.max(...shown.map(co => co.count), 1);
  const nodes = [center, ...shown.map(co => ({
    id: co.key, name: co.name, count: co.count,
    r: NETWORK_PAGE ? 12 + 20 * Math.pow(co.count / maxCo, 0.6) : 6 + 11 * Math.pow(co.count / maxCo, 0.6),
    fx: 0, fy: 0,
  }))];
  const edges = shown.map(co => ({ a: author.key, b: co.key, w: co.count }));
  forceLayout(nodes, edges, { width: size.width, height: size.height, pinnedId: author.key,
    iterations: NETWORK_PAGE ? 420 : 240 });
  const coNodes = nodes.slice(1);
  const edgeSvg = coNodes.map(node => `<line class="net-spoke${node.count >= 2 ? " strong" : ""}" x1="${center.x.toFixed(1)}" y1="${center.y.toFixed(1)}" x2="${node.x.toFixed(1)}" y2="${node.y.toFixed(1)}" stroke-width="${Math.min(4.5, 0.9 + node.count * 0.8).toFixed(1)}"><title>${esc(node.name)}：合著 ${node.count} 篇</title></line>`).join("");
  const coSvg = coNodes.map(node => {
    const label = node.name.length > 14 ? `${node.name.slice(0, 13)}…` : node.name;
    const shared = collaboratorCount.get(node.id);
    const labelSvg = size.showLabels
      ? `<text class="net-node-label" x="${node.x.toFixed(1)}" y="${(node.y + node.r + 15).toFixed(1)}" text-anchor="middle">${esc(label)}</text>`
      : "";
    return `<g class="net-co" data-author-key="${esc(node.id)}" style="cursor:pointer">
      <title>${esc(node.name)}：合著 ${node.count} 篇（该方向）\n${sharedTooltip(shared.papers.slice(0, 6))}</title>
      <circle cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${node.r.toFixed(1)}" class="net-co-circle"/>
      <text class="net-hub-count" x="${node.x.toFixed(1)}" y="${(node.y + 4).toFixed(1)}" text-anchor="middle">${node.count}</text>
      ${labelSvg}
    </g>`;
  }).join("");
  const head = renderNetworkHead({
    title: `${displayName(author)} · 合作网络`,
    meta: `${networkDirectionLabel()}：${authorPapers} 篇论文 · 一作 ${firstCount} · 末位 ${lastCount} · 通讯标注 ${corrCount} · 合作作者 ${collaborators.length} 人`,
    expandable: !NETWORK_PAGE,
    note: "点击相邻节点切换中心；点击“放大查看”在新页面浏览",
  });
  q("#network").innerHTML = `${head}
    <svg class="lineage-chart${NETWORK_PAGE ? " lineage-chart-lg" : " lineage-chart-thumb"}" viewBox="0 0 ${size.width} ${size.height}" role="img" aria-label="${esc(displayName(author))} 在${esc(networkDirectionLabel())}的合作网络">
      ${edgeSvg}
      <g class="net-center"><circle cx="${center.x.toFixed(1)}" cy="${center.y.toFixed(1)}" r="${center.r}" class="net-center-circle"/>
        <text class="net-center-name" x="${center.x.toFixed(1)}" y="${(center.y - 2).toFixed(1)}" text-anchor="middle">${esc(author.name.length > 9 ? `${author.name.slice(0, 8)}…` : author.name)}</text>
        <text class="net-center-sub" x="${center.x.toFixed(1)}" y="${(center.y + 18).toFixed(1)}" text-anchor="middle">${authorPapers} 篇</text></g>
      ${coSvg}
    </svg>
    <div class="lineage-legend">
      <span><i class="lg-hub"></i>合作者节点大小 = 合著论文数</span>
      <span><i class="lg-chord"></i>连线粗细 = 合著论文数</span>
      <span class="muted">悬停查看合著论文；点击合作者切换中心。</span>
    </div>
    <div class="network-back"><button type="button" class="ghost small" data-back-hubs>返回${esc(networkDirectionLabel())}核心网络</button>
      <a class="ghost small" href="author.html?key=${encodeURIComponent(author.key)}">完整作者画像 →</a></div>`;
  if (NETWORK_PAGE) renderScholarCard(author, entries, dir);
}
// 学者卡片：参考 SecFaculty 的学者资料卡（署名机构 / 角色 / 方向 / 最近论文）
async function renderScholarCard(author, entries, dir) {
  const slot = q("#scholarCard");
  if (!slot) return;
  const insts = (await loadAuthorInstitutions()).get(author.key) || [];
  const dirCounts = new Map();
  entries.forEach(e => e.paper.direction_ids.forEach(id => {
    if (id !== "unclassified") dirCounts.set(id, (dirCounts.get(id) || 0) + 1);
  }));
  const first = entries.filter(e => e.position === 1).length;
  const last = entries.filter(e => e.position === e.paper_last).length;
  const corr = entries.filter(e => e.corresponding).length;
  const recent = [...entries].sort((a, b) => b.paper.year - a.paper.year).slice(0, 5);
  const instRows = insts.length
    ? insts.map(([name, code, count]) => `<li><span>${esc(name)}${code ? `（${esc(countryLabel(code))}）` : ""}</span><b>${count} 篇</b></li>`).join("")
    : '<li class="muted">署名机构明细暂缺</li>';
  slot.hidden = false;
  slot.innerHTML = `<div class="scholar-card">
      <div class="scholar-card-head">
        <h2>${esc(author.name)}${author.ambiguous ? '<span class="badge warn">同名待消歧</span>' : ""}</h2>
        <p class="scholar-id">${author.key.startsWith("A") ? "OpenAlex 作者 ID" : "规范化姓名（无 OpenAlex ID）"} · ${esc(author.key.replace(/^[AN]:/, "").slice(0, 12))}</p>
      </div>
      <div class="scholar-stats">
        <div><strong>${entries.length}</strong><span>${esc(networkDirectionLabel())}论文</span></div>
        <div><strong>${author.paper_count}</strong><span>全部论文</span></div>
        <div><strong>${first}</strong><span>一作</span></div>
        <div><strong>${last}</strong><span>末位作者</span></div>
        <div><strong>${corr}</strong><span>通讯标注</span></div>
      </div>
      <section class="scholar-section"><h3>署名机构</h3><ul class="scholar-institutions">${instRows}</ul></section>
      <section class="scholar-section"><h3>方向分布</h3><div class="direction-chips">${[...dirCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) =>
        `<a class="chip" href="direction.html?id=${esc(id)}">${esc(directionName(id))}<small>${n} 篇</small></a>`).join("") || '<span class="muted">暂无方向标签</span>'}</div></section>
      <section class="scholar-section"><h3>最近论文</h3><ol class="scholar-papers">${recent.map(e => `
        <li data-paper-detail="${esc(e.paper.id)}" style="cursor:pointer">
          <div class="paper-card-top"><span class="badge year">${e.paper.year}</span>${conferenceBadge(e.paper)}${e.position === 1 ? '<span class="badge role-first">一作</span>' : e.position === e.paper_last ? '<span class="badge role-last">末位</span>' : ""}</div>
          <p class="scholar-paper-title">${esc(e.paper.title)}</p>
        </li>`).join("")}</ol></section>
      <a class="primary-button scholar-more" href="author.html?key=${encodeURIComponent(author.key)}">查看完整作者画像 →</a>

    </div>`;
  const root = q("#network");
  if (root && NETWORK_PAGE) root.classList.add("has-scholar-card");
}
/* ── 合作地图 ── */
/* ── 合作地图 ── */
function loadGeoData() {
  if (state.network.countries && state.network.geo) return Promise.resolve();
  if (!state.network.geoLoading) {
    state.network.geoLoading = Promise.all([
      loadJSON("data/countries.json.gz"),
      loadJSON("data/geo-collaboration.json.gz"),
    ]).then(([countries, geo]) => {
      state.network.countries = countries;
      state.network.geo = geo;
    }).catch(error => {
      state.network.geoLoading = null;
      throw error;
    });
  }
  return state.network.geoLoading;
}
const fillColor = (count, max) => {
  if (!count) return "#f1f3f1";
  const t = Math.log(count) / Math.log(Math.max(2, max));
  const mix = (a, b) => Math.round(a + (b - a) * t);
  return `rgb(${mix(236, 15)}, ${mix(242, 62)}, ${mix(248, 105)})`;
};
const REGION_TITLES = { NA: "North America · internal network",
  EA: "East Asia · internal network", EU: "Europe · internal network" };
function instHref(name) {
  return `institution.html?id=${encodeURIComponent(name)}`;
}
function renderMapNetwork() {
  q("#authorPanel").hidden = true;
  q("#genealogyEmpty").hidden = true;
  if (!state.network.countries) {
    q("#genealogyHint").textContent = "合作地图数据加载中…";
    loadGeoData().then(renderMapNetwork).catch(error => {
      console.error("Geo data load failed", error);
      q("#genealogyHint").textContent = "合作地图数据加载失败。";
    });
    return;
  }
  q("#genealogyHint").textContent = "合作地图 · 国家底色 = 涉及该国的合作论文数（对数色阶）· 机构点位优先使用 ROR 公开坐标";
  const dir = state.network.direction;
  const geo = state.network.geo.directions[dir] || { institutions: [], cross_edges: [], region_edges: {}, country_fill: {}, top_pairs: [], papers: 0 };
  const mapMeta = state.network.countries.meta;
  const countries = state.network.countries.countries;
  const fill = geo.country_fill, fillMax = Math.max(1, ...Object.values(fill));
  const countryPaths = countries.map(country => {
    const count = fill[country.iso2] || 0;
    return `<path d="${country.d}" fill="${fillColor(count, fillMax)}" stroke="#c9d3cc" stroke-width="0.4"><title>${esc(country.name)}${count ? ` · ${count} 篇合作论文` : ""}</title></path>`;
  }).join("");
  const institutions = geo.institutions;
  const cross = geo.cross_edges.map(([i, j, w]) => {
    const a = institutions[i], b = institutions[j];
    if (!a || !b) return "";
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="net-geo-edge" stroke-width="${Math.min(4.5, 0.8 + w * 0.4).toFixed(1)}"><title>${esc(a.name)} × ${esc(b.name)}：合著 ${w} 篇</title></line>`;
  }).join("");
  const dots = institutions.map(inst => {
    const color = inst.yellow ? "#f0b429" : "#7a3b1e";
    const stroke = inst.yellow ? "#8a641f" : "#5e2d13";
    const r = inst.pos === "ror" ? 3 : 2.4;
    const loc = inst.city ? ` · ${esc(inst.city)}` : "";
    return `<circle cx="${inst.x}" cy="${inst.y}" r="${r}" fill="${color}" stroke="${stroke}" stroke-width="0.5" data-inst="${esc(inst.name)}" style="cursor:pointer"><title>${esc(inst.name)}（${esc(countryLabel(inst.cc))}${loc}）· ${inst.papers} 篇 · ${inst.years} 个年份${inst.yellow ? " · 长期持续产出" : ""} · 点击机构画像</title></circle>`;
  }).join("");
  q("#network").innerHTML = `<div class="lineage-head">
      <div class="lineage-author-summary"><strong>${esc(networkDirectionLabel())} · 跨机构合作地图</strong>
        <span>${geo.papers.toLocaleString()} 篇论文 · 涉及 ${geo.institutions_total.toLocaleString()} 家机构 · 绘制 ${institutions.length} 家（合作强度 Top）</span></div>
      <span class="trend-note">线宽 = 合著论文数 · 黄点 = 长期持续产出（≥10 个年份）</span>
    </div>
    <svg class="lineage-chart net-map" viewBox="0 0 ${mapMeta.width} ${mapMeta.height}" role="img" aria-label="${esc(networkDirectionLabel())}跨机构合作地图">${countryPaths}${cross}${dots}</svg>
    <div class="map-insets">${Object.keys(REGION_TITLES).map(key => drawGeoInset(key, geo, institutions)).join("")}</div>
    <div class="lineage-legend">
      <span class="net-scale"><i class="net-scale-bar"></i>国家底色 · 合作论文数（对数）</span>
      <span><i class="lg-edge"></i>直线 = 跨国机构合作（合著 ≥2 篇）</span>
      <span><i class="lg-dot"></i>圆点 = 机构位置（ROR 坐标优先，其余为国家内示意）</span>
      <span><i class="lg-yellow"></i>黄点 = 长期持续产出机构</span>
    </div>`;
  const panel = q("#authorPanel");
  const maxW = Math.max(1, ...(geo.top_pairs || []).map(p => p.w));
  panel.innerHTML = `<h3>Top ${geo.top_pairs.length} 机构对</h3><p class="panel-sub">${esc(networkDirectionLabel())} · 合著论文数</p>
    <ol class="pair-list">${geo.top_pairs.map((pair, index) => `<li>
      <span class="pair-rank">${index + 1}</span>
      <span class="pair-names"><a href="${instHref(pair.a)}">${esc(pair.a)}</a><small>×</small><a href="${instHref(pair.b)}">${esc(pair.b)}</a></span>
      <span class="pair-bar-track"><i style="width:${Math.max(6, pair.w / maxW * 100).toFixed(0)}%"></i></span>
      <b>${pair.w}</b></li>`).join("") || '<li class="muted">当前方向无跨国合作对。</li>'}</ol>
    <p class="panel-sub">色阶范围 ${Math.min(...Object.values(fill) || [0])} – ${fillMax} 篇（对数）</p>`;
  panel.hidden = false;
}
function drawGeoInset(regionKey, geo, institutions) {
  const members = institutions.map((inst, index) => ({ ...inst, index }))
    .filter(inst => inst.region === { NA: "North America", EA: "East Asia", EU: "Europe" }[regionKey]
      || geo.region_edges[regionKey].some(([i, j]) => i === inst.index || j === inst.index));
  const used = new Set(geo.region_edges[regionKey].flatMap(([i, j]) => [i, j]));
  const nodes = institutions.map((inst, index) => ({ ...inst, index })).filter(inst => used.has(inst.index));
  const points = nodes.length ? nodes : members;
  if (!points.length) return `<figure class="map-inset"><figcaption>${REGION_TITLES[regionKey]}</figcaption><div class="map-inset-empty">该方向无内部合作对</div></figure>`;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const pad = 4;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const x1 = Math.max(...xs) + pad, y1 = Math.max(...ys) + pad;
  const width = Math.max(6, x1 - x0), height = Math.max(6, y1 - y0);
  const countries = state.network.countries.countries
    .filter(country => country.bbox[2] >= x0 && country.bbox[0] <= x1 && country.bbox[3] >= y0 && country.bbox[1] <= y1);
  const fill = geo.country_fill, fillMax = Math.max(1, ...Object.values(fill));
  const paths = countries.map(country =>
    `<path d="${country.d}" fill="${fillColor(fill[country.iso2] || 0, fillMax)}" stroke="#c9d3cc" stroke-width="0.4"><title>${esc(country.name)}</title></path>`).join("");
  const edges = geo.region_edges[regionKey].map(([i, j, w]) => {
    const a = institutions[i], b = institutions[j];
    return a && b ? `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="net-geo-edge" stroke-width="${Math.min(2.4, 0.5 + w * 0.15).toFixed(1)}"><title>${esc(a.name)} × ${esc(b.name)}：合著 ${w} 篇</title></line>` : "";
  }).join("");
  const dots = nodes.map(inst => `<circle cx="${inst.x}" cy="${inst.y}" r="${Math.min(2.8, 1.3 + inst.papers * 0.045).toFixed(1)}" fill="${inst.yellow ? "#f0b429" : "#7a3b1e"}" stroke="#5e2d13" stroke-width="0.4"><title>${esc(inst.name)} · ${inst.papers} 篇${inst.yellow ? " · 长期持续产出" : ""}</title></circle>`).join("");
  return `<figure class="map-inset"><figcaption>${REGION_TITLES[regionKey]}</figcaption>
    <svg viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}" class="map-inset-svg" role="img" aria-label="${esc(REGION_TITLES[regionKey])}">${paths}${edges}${dots}</svg></figure>`;
}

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
function renderSourceContent() {
  const meta = state.data.meta;
  q("#sourceContent").innerHTML = `
    <article class="source-item"><h2>论文范围</h2>
      <p>收录 IEEE S&amp;P、ACM CCS、USENIX Security 和 NDSS 的 ${meta.paper_years[0]}–${meta.paper_years.at(-1)} 年论文。2026 年为阶段性快照。</p></article>
    <article class="source-item"><h2>数据规模</h2>
      <p>${meta.papers.toLocaleString()} 篇论文，${meta.direction_count} 个研究方向，${meta.awarded_papers.toLocaleString()} 篇获奖论文。方向按标题和摘要分类，部分由模型辅助归类。</p></article>
    <article class="source-item"><h2>摘要覆盖</h2>
      <p>摘要按公开来源补充或订正（Top4 安全知识库、会议官网、OpenAlex、Semantic Scholar、arXiv 等）；论文详情页显示已记录的来源和可用的出处链接。仍未收录原文摘要的论文按原口径标注。</p></article>
    <article class="source-item"><h2>论文概览图</h2>
      <p>${(meta.papers_with_overview ?? 0).toLocaleString()} 篇论文收录概览图，其中 ${(meta.papers_with_reviewed_overview ?? 0).toLocaleString()} 篇已通过独立复审。图像与复审状态可在论文详情中查看。</p></article>
    <article class="source-item"><h2>外链覆盖</h2>
      <p>${meta.papers_with_official_url.toLocaleString()} 篇附论文官方页，${meta.papers_with_doi.toLocaleString()} 篇附 DOI。论文详情另提供 DBLP 和 Google Scholar 检索入口。</p></article>
    <article class="source-item"><h2>作者与机构</h2>
      <p>作者按 OpenAlex ID 或姓名聚合，机构按 ROR ID 或规范名聚合。单位为论文署名单位，同名作者可能需要进一步核对。</p></article>
    <p class="source-date">数据快照 ${esc(meta.source_snapshot)} · 整理 ${esc(meta.generated_at)}</p>`;
}

/* ── 谱系页事件 ── */
function initNetworkPageCommon({ mapView = false } = {}) {
  Promise.all([loadAuthorCatalog(), loadCollaboration(), loadAuthorInstitutions()]).then(([catalog]) => {
    const hint = q("#genealogyHint");
    if (hint) hint.textContent = `作者目录 ${catalog.length.toLocaleString()} 条 · 点选方向或搜索作者`;
    renderNetworkDirectionChips();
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
    renderNetworkDirectionChips();
    renderNetwork();
    saveNetworkURL();
  };
  if (mapView) {
    document.querySelectorAll("[data-network-view]").forEach(button => {
      button.onclick = () => {
        state.network.view = button.dataset.networkView;
        document.querySelectorAll("[data-network-view]").forEach(other =>
          other.setAttribute("aria-pressed", String(other === button)));
        renderNetwork();
      };
    });
  }
  q("#network").onclick = event => {
    if (event.target.closest("[data-back-hubs]")) {
      state.network.authorKey = null;
      saveNetworkURL();
      renderNetwork();
      return;
    }
    const node = event.target.closest("[data-author-key]");
    if (node) {
      if (NETWORK_PAGE) {
        state.network.authorKey = node.dataset.authorKey;
        saveNetworkURL();
        renderNetwork();
      } else {
        const target = new URLSearchParams();
        if (state.network.direction !== "__all__") target.set("direction", state.network.direction);
        target.set("author", node.dataset.authorKey);
        window.open(`network.html?${target}`, "_blank", "noopener");
      }
      return;
    }
    const paperNode = event.target.closest("[data-paper-detail]");
    if (paperNode) showPaperDetail(paperNode.dataset.paperDetail);
    const instNode = event.target.closest("[data-inst]");
    if (instNode) location.href = instHref(instNode.dataset.inst);
  };
  const scholar = q("#scholarCard");
  if (scholar) scholar.onclick = event => {
    const paperNode = event.target.closest("[data-paper-detail]");
    if (paperNode) showPaperDetail(paperNode.dataset.paperDetail);
  };
  const panel = q("#authorPanel");
  if (panel && mapView) panel.onclick = event => {
    const paperNode = event.target.closest("[data-paper-detail]");
    if (paperNode) showPaperDetail(paperNode.dataset.paperDetail);
  };
}
function initGenealogy() { initNetworkPageCommon({ mapView: true }); }
function initNetworkPage() { initNetworkPageCommon({ mapView: false }); }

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
    if (PAGE === "sources") renderSourceContent();
    await loadPaperAuthors();
    if (PAGE === "home") {
      q("#homePaperCount").textContent = data.meta.papers.toLocaleString();
      q("#homeDirectionCount").textContent = data.meta.direction_count.toLocaleString();
      q("#homeYearRange").textContent = `${data.meta.paper_years[0]}–${data.meta.paper_years.at(-1)}`;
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
