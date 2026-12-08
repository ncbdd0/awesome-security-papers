/* Display preferences are local to this browser; paper metadata stays in its original language. */
(() => {
  "use strict";
  const translations = {
    "首页": "Home", "研究方向": "Topics", "论文库": "Papers", "年度趋势": "Trends", "作者与合作": "Authors & collaborations", "数据来源": "Sources",
    "站点导航": "Site navigation", "安全四大会论文：": "Security papers: ", "研究与发现": "Research & discovery",
    "本站整理了 2016–2026 年安全四大会的论文数据，包括标题、摘要、作者、署名单位和论文链接。你可以按方向检索论文，查看各领域的年度变化，以及作者和机构之间的合作关系。": "A collection of papers from the four major security conferences, 2016–2026, with titles, abstracts, authors, affiliations and links. Browse research topics, explore publication trends, and discover collaborations between authors and institutions.",
    "收录会议": "Included conferences", "检索论文": "Browse papers", "篇论文": "papers", "研究方向总览": "Research topics", "查看全部方向": "View all topics",
    "软件与系统安全": "Software & systems security", "网络与应用安全": "Network & application security", "密码与隐私": "Cryptography & privacy", "AI 与模型安全": "AI & model security", "视觉、语音与多媒体": "Vision, speech & multimedia", "物联网与场景安全": "IoT & applied security", "人因与安全治理": "Human factors & governance",
    "漏洞挖掘与软件测试": "Vulnerability discovery & software testing", "程序分析与形式化方法": "Program analysis & formal methods", "软件供应链与开源安全": "Software supply chain & open source security", "恶意软件分析与检测": "Malware analysis & detection", "操作系统与云安全": "Operating systems & cloud security", "硬件安全与可信计算": "Hardware security & trusted computing", "网络协议与通信安全": "Network protocols & communication security", "Web 与移动应用安全": "Web & mobile security", "网络攻防与流量分析": "Network attacks, defense & traffic analysis", "区块链与分布式安全": "Blockchain & distributed security", "密码学与安全证明": "Cryptography & security proofs", "安全计算与隐私计算": "Secure & privacy-preserving computation", "数据隐私与保护": "Data privacy & protection", "身份认证与访问控制": "Authentication & access control", "机器学习安全": "Machine learning security", "大模型与智能体安全": "LLM & agent security", "计算机视觉与图像安全": "Computer vision & image security", "语音与音频安全": "Speech & audio security", "生物特征与内容鉴伪": "Biometrics & content authentication", "物联网与嵌入式设备": "IoT & embedded devices", "汽车与自动驾驶安全": "Automotive & autonomous driving security", "工控与网络物理系统": "Industrial control & cyber-physical systems", "机器人与无人机安全": "Robotics & drone security", "可用安全与社会工程": "Usable security & social engineering", "数字取证与攻击溯源": "Digital forensics & attack attribution", "内容安全与网络治理": "Content safety & internet governance",
    "论文库：": "Papers: ", "检索与筛选": "Search & filter", "研究方向：": "Topics: ", "主题与论文": "Topics & papers", "年度趋势：": "Trends: ", "论文数量变化": "Publication counts", "作者与合作：": "Authors & collaborations: ", "合著网络": "Co-authorship network", "数据来源：": "Sources: ", "收录与署名": "Coverage & affiliations", "合作网络：": "Collaboration network: ", "作者关系": "Author connections", "论文与趋势": "Papers & trends",
    "筛选条件": "Filters", "搜索标题、摘要、方向，或粘贴 DOI": "Search titles, abstracts, topics or DOI", "搜索论文标题、摘要、研究方向和会议": "Search paper titles, abstracts, topics and conferences", "方向": "Topic", "会议": "Conference", "论文": "Papers", "方法": "Method", "排序": "Sort", "全部方向": "All topics", "全部四大会": "All conferences", "全部论文": "All papers", "获奖论文": "Award-winning papers", "有原文摘要": "Original abstract available", "全部方法": "All methods", "用户研究": "User study", "大规模测量": "Large-scale measurement", "形式化验证": "Formal verification", "公开代码/工件": "Open code/artifact", "CVE/漏洞披露": "CVE/vulnerability disclosure", "按相关度": "Relevance", "年份从新到旧": "Newest first", "年份从旧到新": "Oldest first", "被引从高到低": "Most cited", "标题 A–Z": "Title A–Z", "重置筛选": "Reset filters", "重置": "Reset", "导出与分享": "Export & share", "复制筛选链接": "Copy filter link", "导出 BibTeX": "Export BibTeX", "导出 RIS": "Export RIS", "导出 CSV": "Export CSV", "发表年份": "Publication year", "全部年份": "All years", "发表年份筛选": "Filter by year", "发表年份起始": "Start year", "发表年份结束": "End year", "查看当前结果的年度趋势": "Show publication trends for these results", "上一页": "Previous", "下一页": "Next", "跳至": "Go to", "页": "", "页码": "Page", "论文分页": "Paper pages", "没有符合条件的论文": "No matching papers", "当前年份、会议、方向或关键词组合下没有匹配论文。可逐项松开筛选再试。": "No papers match these filters. Try broadening your search.", "数据加载失败": "Could not load data", "请通过本地网站地址访问。": "Open the site through a local web server.", "重新加载": "Retry", "查看详情": "Details", "打开论文 ↗": "Open paper ↗", "复制 BibTeX": "Copy BibTeX", "未匹配方向标签": "No matching topic",
    "方向对比": "Compare topics", "各方向年度发文分布": "Publications by topic and year", "下载数据 (CSV)": "Download data (CSV)", "选择对比方向": "Select topics to compare", "先读这三篇": "Start with these papers", "会议分布": "Conference distribution", "获奖与最新论文": "Award-winning & recent papers", "最新论文": "Recent papers", "相邻方向": "Related topics", "网络缩略图": "Network overview", "合作地图": "Collaboration map", "视图切换": "Switch view", "按方向筛选网络": "Filter network by topic", "搜索作者，在新页面展开其合作网络": "Search authors to explore their collaboration network", "搜索作者，以其为中心展开合作网络": "Search authors to explore their collaboration network", "搜索作者": "Search authors", "加载合作网络数据中…": "Loading collaboration data…", "未选择方向或作者": "No topic or author selected", "← 返回缩略视图": "← Back to overview", "← 返回论文库": "← Back to papers", "返回论文库": "Back to papers", "未找到论文": "Paper not found", "未找到方向": "Topic not found", "未找到作者": "Author not found", "未找到机构": "Institution not found", "论文范围": "Paper coverage", "数据规模": "Dataset", "外链覆盖": "External links", "作者与机构": "Authors & institutions", "正在加载数据。": "Loading data.", "论文列表": "Papers", "署名单位轨迹": "Affiliation history", "摘要": "Abstract", "作者": "Authors", "署名单位": "Affiliations", "相关论文": "Related papers", "关闭详情": "Close details", "全部": "All", "暂无": "None available", "加载中…": "Loading…", "加载失败，请重试": "Loading failed. Please retry"
  };
  Object.assign(translations, {
    "有概览图": "Overview figure available",
    "论文概览图": "Paper overview figures",
    "模糊测试与自动测试": "Fuzzing & automated testing", "漏洞挖掘与利用": "Vulnerability discovery & exploitation", "程序分析与形式化验证": "Program analysis & formal verification", "二进制分析与逆向": "Binary analysis & reverse engineering", "内存安全": "Memory safety", "软件供应链与开源生态": "Software supply chains & open source", "恶意软件与勒索软件": "Malware & ransomware", "操作系统与内核安全": "Operating systems & kernel security", "云计算与容器安全": "Cloud & container security", "可信执行与机密计算": "Trusted execution & confidential computing", "侧信道与故障注入": "Side channels & fault injection", "处理器与微架构安全": "Processor & microarchitecture security", "协议与通信安全": "Protocol & communication security", "DNS、路由与互联网基础设施": "DNS, routing & internet infrastructure", "无线、蜂窝与 5G 安全": "Wireless, cellular & 5G security", "Web 与浏览器安全": "Web & browser security", "移动应用与 Android 安全": "Mobile app & Android security", "验证码与反自动化": "CAPTCHAs & anti-automation", "流量分析与入侵检测": "Traffic analysis & intrusion detection", "拒绝服务与 DDoS 防御": "Denial of service & DDoS defense", "区块链与智能合约安全": "Blockchain & smart contract security", "拜占庭容错与分布式共识": "Byzantine fault tolerance & consensus", "密码协议与安全证明": "Cryptographic protocols & proofs", "后量子密码": "Post-quantum cryptography", "零知识证明": "Zero-knowledge proofs", "多方计算与安全聚合": "Multiparty computation & secure aggregation", "同态加密": "Homomorphic encryption", "隐私集合运算与不经意传输": "Private set operations & oblivious transfer", "数据隐私与匿名化": "Data privacy & anonymization", "差分隐私": "Differential privacy", "加密数据库与可搜索加密": "Encrypted databases & searchable encryption", "认证、口令与访问控制": "Authentication, passwords & access control", "成员推断与模型反演": "Membership inference & model inversion", "对抗样本与模型鲁棒性": "Adversarial examples & model robustness", "模型后门与数据投毒": "Model backdoors & data poisoning", "大模型安全与越狱": "LLM security & jailbreaks", "提示注入与智能体安全": "Prompt injection & agent security", "人脸与生物特征安全": "Face & biometric security", "深度伪造与内容鉴伪": "Deepfakes & content authentication", "物联网与智能家居": "IoT & smart homes", "固件与嵌入式安全": "Firmware & embedded security", "可穿戴与健康设备": "Wearables & health devices", "汽车、车联网与自动驾驶": "Automotive, connected & autonomous vehicles", "工控与关键基础设施": "Industrial control & critical infrastructure", "传感器与网络物理系统": "Sensors & cyber-physical systems", "机器人与无人机": "Robotics & drones", "可用安全与用户行为": "Usable security & user behavior", "钓鱼、诈骗与社会工程": "Phishing, fraud & social engineering", "数字取证与威胁情报": "Digital forensics & threat intelligence", "安全日志与攻击溯源": "Security logs & attack attribution", "内容安全与网络滥用": "Content safety & online abuse",
    "年度发文趋势": "Annual publications", "四大会整体 · 年度发文趋势": "All conferences · Annual publications", "连线 = 合著 ≥2 篇，粗细为合著数 · 点击学者查看署名机构与论文信息": "Edges represent at least two co-authored papers; thickness indicates the number. Select an author to see affiliations and papers.", "点击任一学者查看其署名机构、角色与最近论文。": "Select an author to view affiliations, roles and recent papers.", "快照": "Snapshot", "合计": "Total", "上方点选方向开始对比（最多 3 个）。": "Select up to three topics above to compare.", "摘要为根据标题推断的内容，详情页可见。": "The abstract is inferred from the title; see details.", "作者按 OpenAlex ID 或姓名聚合，机构按 ROR ID 或规范名聚合。单位为论文署名单位，同名作者可能需要进一步核对。": "Authors are grouped by OpenAlex ID or name; institutions by ROR ID or normalized name. Affiliations are those listed on papers, and authors with the same name may require further verification.",
    "连线 = 合著 ≥2 篇 · 点击节点可在新页面定位该学者": "Edges connect authors with at least two co-authored papers. Select a node to open the author in a new page.", "放大查看 ↗": "Expand network ↗", "在新页面打开完整网络": "Open the full network in a new page", "节点大小 = 该方向发文量": "Node size = publications in this topic", "连线粗细 = 合著论文数（≥2）": "Edge thickness = co-authored papers (≥2)", "点击“放大查看”在新页面浏览完整网络。": "Select ‘Expand network’ to explore it in a new page."
  });
  Object.assign(translations, {
    "查看 DOI 出版方页面 ↗": "View DOI publisher page ↗", "打开论文官方页 ↗": "Open official paper page ↗", "复制单篇链接": "Copy paper link", "作者与公开署名单位": "Authors & listed affiliations", "按论文署名顺序 · 单位为论文公开署名": "In author order · Affiliations as listed on the paper", "单位待核对": "Affiliation needs verification", "单位映射待核对": "Affiliation mapping needs verification", "主题相近由构建期 TF-IDF 计算；“同一作者”按作者身份键核对": "Topic similarity is computed using TF-IDF; shared authors are matched by author identity.", "主题相近": "Similar topic", "论文外链": "External links", "官方页 / 出版方 / 检索入口": "Official page / publisher / search", "论文官方页 ↗": "Official paper page ↗", "DOI 出版方页面 ↗": "DOI publisher page ↗", "会议论文列表页 ↗": "Conference paper list ↗", "DBLP 检索 ↗": "Search DBLP ↗", "Google Scholar 检索 ↗": "Search Google Scholar ↗", "暂无作者记录。": "No author records available.", "暂无摘要。": "No abstract available.", "根据标题推断的内容 · 原文摘要未收录": "Inferred from the title · Original abstract unavailable", "作者信息加载失败。": "Could not load author information.", "摘要加载失败。": "Could not load the abstract.",
    "国家底色 = 涉及该国的合作论文数（对数色阶）": "Country shading = collaborative papers involving that country (log scale)", "机构点位优先使用 ROR 公开坐标": "Institution locations use ROR coordinates when available", "跨机构合作地图": "Inter-institution collaboration map", "线宽 = 合著论文数": "Line width = co-authored papers", "黄点 = 长期持续产出（≥10 个年份）": "Yellow dots = publications over at least 10 years", "国家底色 · 合作论文数（对数）": "Country shading · collaborative papers (log scale)", "直线 = 跨国机构合作（合著 ≥2 篇）": "Lines = international collaborations (≥2 papers)", "圆点 = 机构位置（ROR 坐标优先，其余为国家内示意）": "Dots = institutional locations (ROR coordinates where available; otherwise approximate)", "黄点 = 长期持续产出机构": "Yellow dots = institutions with sustained output", "合著论文数": "Co-authored papers"
  });
  Object.assign(translations, {
    "机构": "Institution", "个年份跨度": "years covered", "个方向标签": "research topics", "位合作者": "co-authors", "主要方向": "Main topics", "主要合作者": "Main collaborators", "末位": "Last author", "一作": "First author", "加载署名单位轨迹": "Load affiliation history", "篇论文（含该机构署名）": "papers listing this institution", "家合作机构（≥1 篇共享署名）": "partner institutions (≥1 shared paper)", "合作最多的机构": "Top partner institutions", "高频署名作者": "Frequent authors", "分年论文数": "Papers by year", "机构画像": "Institution profile", "作者画像": "Author profile", "未找到机构": "Institution not found", "机构按 ROR ID 或清洗后的规范名聚合。": "Institutions are grouped by ROR ID or normalized name.", "作者目录按 OpenAlex ID 或规范化姓名聚合。": "Authors are grouped by OpenAlex ID or normalized name.", "去合作地图查看机构 →": "Explore institutions on the collaboration map →", "去合作网络搜索作者 →": "Search authors in the collaboration network →"
  });
  const regionNames = new Map([["中国大陆", "China"], ["中国香港", "Hong Kong"], ["中国澳门", "Macao"], ["中国台湾", "Taiwan"], ["地区待识别", "Region unknown"]]);
  try {
    const zhNames = new Intl.DisplayNames(["zh-CN"], { type: "region" });
    const enNames = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b), zh = zhNames.of(code), en = enNames.of(code);
      if (zh && en && zh !== code) regionNames.set(zh, en);
    }
  } catch {}
  const textRecords = new WeakMap();
  const attrRecords = new WeakMap();
  const attrs = ["placeholder", "aria-label", "title"];
  let language = read("asp-language") === "en" ? "en" : "zh";
  let theme = read("asp-theme") === "dark" ? "dark" : "light";
  function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function save(key, value) { try { localStorage.setItem(key, value); } catch {} }
  function translate(value) {
    const trimmed = value.trim();
    if (!trimmed) return value;
    let translated = translations[trimmed] ?? regionNames.get(trimmed);
    if (translated === undefined) {
      translated = trimmed.split(" · ").map(part => translations[part] ?? regionNames.get(part) ?? part).join(" · ")
        .replace(/^(.+)：$/, (_, name) => (translations[name] || name) + ": ")
        .replace(/^(.+) ·$/, (match, name) => (regionNames.get(name) || name) + " ·")
        .replace(/^(\d[\d,]*) 篇（去重）$/, "$1 papers (deduplicated)")
        .replace(/^(\d{4}) 年占比$/, "$1 share")
        .replace(/^(\d{4}–\d{4}) 年 · (\d[\d,]*) 篇$/, "$1 · $2 papers")
        .replace(/等 (\d+) 人$/, "et al. ($1 authors)")
        .replace(/^收录 IEEE S&P、ACM CCS、USENIX Security 和 NDSS 的 (\d{4}–\d{4}) 年论文。2026 年为阶段性快照。$/, "Papers from IEEE S&P, ACM CCS, USENIX Security and NDSS, $1. The 2026 data is a partial snapshot.")
        .replace(/^(\d[\d,]*) 篇论文，(\d+) 个研究方向，(\d[\d,]*) 篇获奖论文。方向按标题和摘要分类，部分由模型辅助归类。$/, "$1 papers, $2 research topics and $3 award-winning papers. Topics are classified using titles and abstracts, partly with model assistance.")
        .replace(/^(\d[\d,]*) 篇附论文官方页，(\d[\d,]*) 篇附 DOI。论文详情另提供 DBLP 和 Google Scholar 检索入口。$/, "$1 papers link to an official page and $2 include a DOI. Paper details also link to DBLP and Google Scholar searches.")
        .replace(/^(\d[\d,]*) 篇论文收录概览图，其中 (\d[\d,]*) 篇已通过独立复审。图像与复审状态可在论文详情中查看。$/, "$1 papers include an overview figure, of which $2 have been independently reviewed. Figures and review status are shown in paper details.")
        .replace(/^作者目录 (\d[\d,]*) 条 · 点选方向或搜索作者$/, "$1 authors · Select a topic or search for an author")
        .replace(/^(.+) · 核心合作网络$/, "$1 · Core collaboration network")
        .replace(/^(\d[\d,]*) 篇论文 · (\d[\d,]*) 位作者 · 缩略图展示发文量最高的 (\d+) 人$/, "$1 papers · $2 authors · Overview shows the $3 most prolific authors")
        .replace(/^(\d[\d,]*) 篇论文 · (\d[\d,]*) 位作者 · 展示发文量最高的 (\d+) 人$/, "$1 papers · $2 authors · Showing the $3 most prolific authors")
        .replace(/^Top (\d+) 机构对$/, "Top $1 institution pairs")
        .replace(/^其余 (\d+) 篇见合作网络或论文库。$/, "See the collaboration network or paper library for the remaining $1 papers.")
        .replace(/^论文列表（最近 (\d+) 篇）$/, "Papers (latest $1)")
        .replace(/^(\d[\d,]*) 篇论文 · 涉及 (\d[\d,]*) 家机构 · 绘制 (\d+) 家（合作强度 Top）$/, "$1 papers · $2 institutions · Showing $3 by collaboration strength")
        .replace(/（([^（）]+)）/g, (match, name) => regionNames.has(name) ? ` (${regionNames.get(name)})` : match)
        .replace(/(\d[\d,]*) 篇重叠/g, "$1 overlapping papers")
        .replace(/(\d[\d,]*) 篇(?=\s|$)/g, "$1 papers")
        .replace(/^被引 (\d+)$/, "Cited $1")
        .replace(/^获奖论文（(\d+) 篇）$/, "Award-winning papers ($1)")
        .replace(/^(\d[\d,]*)–(\d[\d,]*) \/ (\d[\d,]*) 篇 · 第 (\d+)\/(\d+) 页$/, "$1–$2 / $3 papers · Page $4/$5")
        .replace(/^数据快照 (.+) · 整理 (.+)$/, "Data snapshot $1 · Compiled $2");
    }
    return value.replace(trimmed, translated);
  }
  function updateText(node) {
    if (!node.parentElement || node.parentElement.closest("script, style, textarea, .site-preferences")) return;
    const old = textRecords.get(node);
    let source = old && node.nodeValue === old.rendered ? old.source : node.nodeValue;
    const rendered = language === "en" ? translate(source) : source;
    textRecords.set(node, { source, rendered });
    if (node.nodeValue !== rendered) node.nodeValue = rendered;
  }
  function updateElement(el) {
    if (el.closest(".site-preferences")) return;
    let record = attrRecords.get(el) || {};
    for (const attr of attrs) {
      if (!el.hasAttribute(attr)) continue;
      const current = el.getAttribute(attr), previous = record[attr];
      const source = previous && current === previous.rendered ? previous.source : current;
      const rendered = language === "en" ? translate(source) : source;
      record[attr] = { source, rendered };
      if (current !== rendered) el.setAttribute(attr, rendered);
    }
    attrRecords.set(el, record);
  }
  function updateTree(root) {
    if (root.nodeType === Node.TEXT_NODE) return updateText(root);
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    updateElement(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (walker.currentNode.nodeType === Node.TEXT_NODE) updateText(walker.currentNode);
      else updateElement(walker.currentNode);
    }
  }
  const preferences = document.createElement("div");
  preferences.className = "site-preferences";
  preferences.innerHTML = '<div class="language-switch" role="group" aria-label="Language / 语言"><button type="button" data-language="en" lang="en">EN</button><button type="button" data-language="zh" lang="zh-CN">中文</button></div><button type="button" class="preference-button theme-toggle"></button>';
  document.querySelector(".topbar").append(preferences);
  const languageButtons = preferences.querySelectorAll("[data-language]");
  const themeButton = preferences.querySelector(".theme-toggle");
  function apply() {
    document.documentElement.lang = language === "en" ? "en" : "zh-CN";
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    languageButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.language === language)));
    themeButton.innerHTML = theme === "light" ? '<span aria-hidden="true">☾</span> Dark' : '<span aria-hidden="true">☼</span> Light';
    themeButton.setAttribute("aria-label", theme === "light" ? (language === "zh" ? "切换到深色主题" : "Switch to dark theme") : (language === "zh" ? "切换到浅色主题" : "Switch to light theme"));
    themeButton.title = themeButton.getAttribute("aria-label");
    updateTree(document.body);
    // The app copies the selected option into a separate custom control.
    document.querySelectorAll(".cw-select").forEach(wrapper => {
      const select = wrapper.querySelector("select"), label = wrapper.querySelector(".cw-label");
      if (select && label) label.textContent = select.selectedOptions[0]?.text || "";
    });
  }
  languageButtons.forEach(button => button.addEventListener("click", () => {
    language = button.dataset.language;
    save("asp-language", language);
    apply();
  }));
  themeButton.addEventListener("click", () => { theme = theme === "light" ? "dark" : "light"; save("asp-theme", theme); apply(); });
  apply();
  const observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (mutation.type === "characterData") updateText(mutation.target);
      else if (mutation.type === "attributes") updateElement(mutation.target);
      else for (const node of mutation.addedNodes) updateTree(node);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attrs });
})();
