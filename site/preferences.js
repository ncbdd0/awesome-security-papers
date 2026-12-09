/* Display preferences are local to this browser; paper metadata stays in its original language. */
(() => {
  "use strict";
  const translations = {
    "首页": "Home", "研究方向": "Topics", "论文库": "Papers", "年度趋势": "Trends", "作者与合作": "Authors & collaborations", "数据来源": "Sources",
    "站点导航": "Site navigation", "安全四大会论文：": "Security papers: ", "研究与发现": "Research & discovery",
    "按研究方向组织安全四大会的论文，每篇论文的摘要、作者与署名单位、DOI、获奖记录和概览图均标注来源。": "Papers from the four major security conferences, organized by research topic, with abstracts, authors, affiliations, DOIs, award records and overview figures each linked to their source.",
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
  Object.assign(translations, {
    // 作者与合作：发文排行 + 合著节点树
    "作者与合作：": "Authors & collaborations: ",
    "发文排行与合著关系": "Publication ranking & co-authorship",
    "发文排行与合著树": "Publication ranking & co-authorship tree",
    "合著节点树": "Co-authorship tree",
    "合作节点树": "Co-authorship tree",
    "发文量排行": "Publication ranking",
    "按该方向论文数排序，取前 30 位；数字为该方向内署名论文数。": "Ranked by papers in this topic, top 30. Numbers are papers in this topic.",
    "位作者在该方向署名 ≥2 篇 · 排行取前 30 位 · 合著树取前 40 位各成一棵": "authors with at least two papers in this topic · top 30 ranked · top 40 each get a tree",
    "点击作者名查看他的全部合作者列表（按合著次数排序）。节点数字为该方向内的署名论文数。": "Select an author to see all their collaborators, ordered by number of co-authored papers. Numbers are papers in this topic.",
    "每棵树以一位高产作者为根：第一层是他的主要合作者，第二层是那些合作者的主要合作者，通常对应同一课题组。展开是逐层的，不会一次铺满。": "Each tree is rooted at a prolific author. The first level holds their main collaborators; the second level holds those collaborators' main collaborators, usually the same group. Expansion is one level at a time.",
    "展开全部树": "Expand all trees",
    "全部收起": "Collapse all",
    "位合作者": "collaborators",
    "暂无稳定合作者": "no stable collaborators yet",
    "篇 ·": "papers ·",
    "树根": "root",
    "与该树上级作者的合著论文数": "Co-authored papers with the parent node in this tree",
    "合著": "Co-authored",
    "展开": "Expand",
    "收起": "Collapse",
    "查看": "View",
    "的完整合作者列表 →": "'s full collaborator list →",
    "的合作者列表": "'s collaborator list",
    "打开合作地图 ↗": "Open collaboration map ↗",
    "地图在新页面打开，点击国家查看发文数": "The map opens in a new tab; select a country to see its paper count",
    "按方向筛选": "Filter by topic",
    "搜索作者，打开他的合作者列表": "Search for an author to open their collaborator list",
    "搜索作者，切换中心学者": "Search for an author to switch the centre",
    "加载作者数据中…": "Loading author data…",
    "合作网络数据加载失败。": "Could not load collaboration data.",
    "返回作者与合作": "Back to authors & collaborations",
    "返回总览": "Back to overview",
    "完整作者画像 →": "Full author profile →",
    "学者合作列表": "Collaborator list",
    "按合著次数排序": "Ordered by co-authored papers",
    "合作者（按合著次数）": "Collaborators (by co-authored papers)",
    "人 · 点击展开合著论文": "people · select to expand co-authored papers",
    "该方向下没有其他合作者。": "No other collaborators in this topic.",
    "其论文（最近": "Their papers (latest",
    "篇）": ")",
    "（多次合作）": " (repeated collaboration)",
    "该作者全部": "author total",
    "查看他的合作列表 →": "View their collaborator list →",
    "作者画像": "Author profile",
    "暂无记录": "No records",
    "返回": "Back",
    "核心网络": "core network",
    // 合作地图页
    "合作地图：": "Collaboration map: ",
    "国家发文分布": "Papers by country",
    "地图按论文署名机构所在的国家着色，颜色越深表示该国参与的论文越多。点击任意国家，右侧显示该国的发文数、跨国合作论文数、机构数与逐年分布。": "The map colours countries by the affiliations listed on papers; darker means more papers. Select a country to see its paper count, international collaborations, institutions and yearly distribution.",
    "加载世界轮廓与国家统计中…": "Loading world outlines and country statistics…",
    "合作地图数据加载失败。": "Could not load map data.",
    "点击地图或右侧列表查看该国发文数": "select a country on the map or in the list",
    "点击地图上的任意国家": "Select any country on the map",
    "尚未选择国家": "No country selected",
    "或从右侧排行里选一个，查看该国在该方向的发文数、跨国合作论文数、机构数与逐年分布。": "or pick one from the ranking to see paper counts, international collaborations, institutions and yearly distribution.",
    "当前方向没有该国的论文记录": "No papers from this country in this topic",
    "可以切换到“全部方向”再看。": "Try switching to all topics.",
    "国家/地区": "Country/region",
    "国家/地区发文量排行": "Countries by paper count",
    "相对最高国家的": "of the top country",
    "发文数": "Papers",
    "跨国合作": "International",
    "机构数": "Institutions",
    "逐年发文": "Papers by year",
    "主要机构": "Top institutions",
    "暂无年份分布": "No yearly data",
    "暂无机构明细": "No institution details",
    "论文按署名机构所在国家计入，一篇论文可同时计入多个国家。当前方向共": "Papers are counted by the country of each listed affiliation; one paper can count for several countries. In this topic,",
    "篇论文有可定位的国家信息。": "papers have a locatable country.",
    "颜色越深表示该国参与的论文越多（对数色阶）": "Darker means more papers (log scale)",
    "全部方向": "All topics"
  });
  Object.assign(translations, {
    "作者与合作：": "Authors & collaborations: ",
    "先看哪个方向产出最多的人，再看这些人彼此怎么合作。排行榜给出该方向的发文量高位作者，节点树把合著关系展开成可折叠的层级；点任意作者名，进入他的合作者列表。机构之间的跨国合作单独放在合作地图里。": "Start with who publishes most in a topic, then see how they work together. The ranking shows the most prolific authors; the tree expands their co-authorship into foldable levels. Select any name to open their collaborator list. Cross-country collaboration between institutions lives on the collaboration map.",
    "上方选择一个研究方向，或搜索作者打开其合作者列表。": "Pick a topic above, or search for an author to open their collaborator list.",
    "地图按论文署名机构所在的国家着色，颜色越深表示该国参与的论文越多。点击任意国家，右侧显示该国的发文数、跨国合作论文数、机构数与逐年分布。": "Countries are shaded by the affiliations listed on papers; darker means more papers. Select a country to see its paper count, international collaborations, institutions and yearly distribution.",
    "未选择作者": "No author selected",
    "在上方搜索作者，或从作者与合作页的排行进入。": "Search for an author above, or enter from the ranking on the authors page."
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
        .replace(/^数据快照 (.+) · 整理 (.+)$/, "Data snapshot $1 · Compiled $2")
        .replace(/^(\S+?)：发文排行与合著树$/, (match, name) => `${translations[name] || name}: publication ranking & co-authorship tree`)
        .replace(/^(\d[\d,]*) 位作者在该方向署名 ≥2 篇 · 排行取前 (\d+) 位 · 合著树取前 (\d+) 位各成一棵$/, "$1 authors with at least two papers in this topic · top $2 ranked · top $3 each get a tree")
        .replace(/^(\d[\d,]*) authors with at least two papers in this topic · 排行取前 (\d+) 位 · 合著树取前 (\d+) 位各成一棵$/, "$1 authors with at least two papers · top $2 ranked · top $3 get trees")
        .replace(/^(\d+) 篇 · (\d+) 位合作者$/, "$1 papers · $2 collaborators")
        .replace(/^(\d+) 篇 · 暂无稳定合作者$/, "$1 papers · no stable collaborators yet")
        .replace(/^合著 (\d+)$/, "Co-authored $1")
        .replace(/^查看 (.+) 的完整合作者列表 →$/, "View $1's full collaborator list →")
        .replace(/^(\S+?) · 合著节点树$/, (match, name) => `${translations[name] || name} · co-authorship tree`)
        .replace(/^(\S+?) · 发文量排行$/, (match, name) => `${translations[name] || name} · publication ranking`)
        .replace(/^根节点是该合作团体里合作面最广的作者.*$/, "The root is the most connected author in that group; ×N is the number of co-authored papers with the parent node.")
        .replace(/^(\d[\d,]*) 篇论文 · 一作 (\d+) · 末位 (\d+) · 通讯标注 (\d+) · 合作者 (\d+) 人（其中合著 ≥2 篇 (\d+) 人）$/, "$1 papers · $2 first-author · $3 last-author · $4 corresponding-marked · $5 collaborators ($6 with two or more co-authored papers)")
        .replace(/^(\S+)：(\d+) 篇论文 · 一作 (\d+) · 末位 (\d+) · 通讯标注 (\d+) · 合作者 (\d+) 人（其中合著 ≥2 篇 (\d+) 人）$/, "$1: $2 papers · $3 first-author · $4 last-author · $5 corresponding · $6 collaborators ($7 with 2+ co-authored papers)")
        .replace(/^合著 (\d+) 篇（多次合作） · 该作者全部 (\d+) 篇$/, "Co-authored $1 papers (repeated) · $2 papers in total")
        .replace(/^合著 (\d+) 篇 · 该作者全部 (\d+) 篇$/, "Co-authored $1 papers · $2 papers in total")
        .replace(/^点击地图或右侧列表查看该国发文数$/, "select a country on the map or in the list")
        .replace(/^(\S+)：([\d,]+) 篇论文 · (\d+) 个国家\/地区 · 点击地图或右侧列表查看该国发文数$/, "$1: $2 papers · $3 countries · select a country on the map or in the list")
        .replace(/^(\S+) · 点击筛选该年份$/, "$1 · select to filter this year")
        .replace(/^(\d+) 篇$/, "$1 papers")
        .replace(/^其论文（最近 (\d+) 篇）$/, "Their papers (latest $1)")
        .replace(/^合作者（按合著次数）$/, "Collaborators (by co-authored papers)")
        .replace(/^(\d+) 人 · 点击展开合著论文$/, "$1 people · select to expand co-authored papers")
        .replace(/^相对最高国家的 (\d+)%$/, "$1% of the top country")
        .replace(/^全部方向：([\d,]+) 篇论文 · (\d+) 个国家\/地区 · 点击地图或右侧列表查看该国发文数$/, "All topics: $1 papers · $2 countries · select a country on the map or in the list")
        .replace(/^(\S+?)：([\d,]+) 篇论文 · (\d+) 个国家\/地区 · 点击地图或右侧列表查看该国发文数$/, (match, name, papers, countries) => `${translations[name] || name}: ${papers} papers · ${countries} countries · select a country on the map or in the list`)
        // 动态拼接的中文碎片：整句规则没命中时逐段替换，保证英文模式不夹中文。
        .replace(/([\d,]+) 位合作者/g, "$1 collaborators")
        // 通用「N 篇」规则可能已把「篇」换成 papers，因此两种写法都要吃掉。
        .replace(/([\d,]*)\s*位作者在该方向署名 ≥2 (?:篇|papers)/g, "$1 authors with at least two papers in this topic")
        .replace(/排行取前 ([\d,]+) 位/g, "top $1 ranked")
        .replace(/合著树取前 ([\d,]+) 位/g, "top $1 get trees")
        .replace(/([\d,]+) 个国家\/地区/g, "$1 countries")
        .replace(/点击地图或右侧列表查看该国发文数/g, "select a country on the map or in the list")
        .replace(/篇文章/g, "papers")
        .replace(/([\d,]+) 篇论文/g, "$1 papers");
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
