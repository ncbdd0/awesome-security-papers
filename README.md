# Awesome Security Papers · 安全四大会论文方向库

[中文](README.md) | [English](README.en.md)

本项目是面向安全研究者、研究生和本科生的论文数据浏览与分析工具，整理 IEEE Symposium on Security and Privacy（IEEE S&P）、ACM Conference on Computer and Communications Security（ACM CCS）、USENIX Security Symposium 和 Network and Distributed System Security Symposium（NDSS）的论文记录。读者可以检索论文、浏览研究主题，并从年度、作者和机构等角度探索数据。本站不是会议官方数据库。

## 数据概览

以下数字根据当前 [`site/data/data.json`](site/data/data.json) 和按年拆分的论文详情核对。论文主表基础快照为 **2026-12-04**，摘要/DOI/官方页补充采集与站点数据生成日期为 **2026-12-09**；其他补充数据的采集时间可能不同。2026 年数据是阶段性快照，各会议的收录进度可能不同，不能视为完整年度。

| 项目 | 当前记录及口径 |
| --- | --- |
| 论文与会议 | 8,049 篇；IEEE S&P、ACM CCS、USENIX Security、NDSS |
| 发表年份 | 2016—2026 年；2026 年为阶段性快照 |
| 研究主题 | 26 个方向，归入 7 个方向组；论文可属于多个方向 |
| 获奖论文 | 348 篇；来自获奖主表或论文主表的奖项字段，排除 Honorable Mention |
| DOI | 6,015 篇记录包含 DOI，其中 673 篇为 arXiv 预印本 DOI；USENIX Security 会议本身不注册 DOI，未命中论文标注 verified_no_doi |
| 论文专属官方页 | 8,040 篇记录包含论文专属页面（按出版方 Crossref primary URL 补充），不含通用会议列表页 |
| 引用量 | 7,193 篇记录包含 OpenAlex 或 Semantic Scholar 的抓取时点引用量，含零引用 |
| 原文摘要标记 | 8,047 篇标记为收录原文摘要；该标记不保证内容完整无误 |
| 概览图 | 4,120 篇收录图片，其中 4,099 篇标记为已独立复审 |

DOI 和论文专属官方页是不同字段，可能重叠，不能直接相加。多标签分类使各方向论文数之和可能大于论文总数。字段缺失只表示当前记录未收录，不代表论文实际不存在摘要、DOI 或专属页面。

## 主要功能

- **首页与研究方向**：从首页进入论文库或方向总览；按方向组浏览主题、关键词和数量，在方向页查看推荐论文、年度变化、会议分布、获奖及最新论文和相邻方向。方向页年度趋势支持在发文量、学者数、机构数之间切换，点击某一年份即可在右侧查看该年份四大会各自的论文分布。
- **论文库**：检索标题、摘要和方向，支持论文 ID 或 DOI 精确查找；可按方向、会议、年份区间、获奖、原文摘要、概览图及方法标签筛选，按相关度、年份、引用量或标题排序。结果包含作者、标签及摘要片段，获奖论文单独标注。可分享包含筛选条件和页码的链接，将当前筛选结果导出为 BibTeX、RIS 或 CSV。
- **论文详情**：论文库中的标题和“查看详情”均打开站内独立论文页；单独的“打开论文”链接指向论文专属页或 DOI 页面（如有）。详情展示摘要、作者及可用的署名单位、概览图及其复审状态、相关论文和外部链接，并支持复制 BibTeX 和单篇链接。相关论文按文本相似度预计算，并标记可识别的共同作者。
- **年度趋势**：按会议查看年度发文量，对比最多三个方向，查看方向与年份的分布表，并下钻至论文库或下载年度汇总 CSV。快照年份会单独标识。
- **作者与合作**：按方向查看发文量排行（横向柱状图，取该方向署名论文数靠前的作者）与合著节点树（每位高产作者一棵树，第一层是主要合作者、第二层是合作者的主要合作者，逐层可折叠）。点任意作者名进入其合作者列表：按合著次数从高到低分页列出（每页 10 人），可展开查看共同署名的论文，并切换到任一合作者。作者画像展示署名统计、主题、合作者、论文及可用的署名单位轨迹；机构画像汇总论文、年份、主题、合作者和合作机构。合作地图为独立页面：按国家着色，点击国家显示该国发文数、跨国合作论文数、机构数与逐年分布，也可从国家排行进入。
- **显示偏好**：支持中英文界面切换及深浅色主题，并在浏览器中保存选择。英文覆盖导航和部分界面文字，尚非完整翻译；论文原始标题、摘要和作者姓名不作翻译。

## 数据来源与处理

论文、作者及署名单位以仓库外的 D1 论文主表和作者单位明细为基础。构建脚本结合本仓库的补充文件生成站点数据；按年保存的详情包含摘要、作者、署名单位、来源字段及概览图信息。摘要补充或订正使用了 Security Knowledge Base（Top4）、会议官网、OpenAlex、Semantic Scholar 和 arXiv 等来源；详情数据保留来源标识，部分记录还包含来源链接。2026-12-08 合并了 388 条补充或订正摘要，其中 320 条与会议论文页面核对，15 条与会议论文 PDF 核对；其余 53 条保留补充数据所记来源，未逐篇核验。原始主表本身不随本仓库提供。

研究方向根据标题和摘要进行规则匹配，未命中记录中有一部分由模型辅助归类；一篇论文可以有多个方向。方法标签通过摘要中的规则识别，只供筛选参考。相关论文由构建期 TF-IDF 文本近邻计算，不能替代领域判断。作者以 OpenAlex 身份或规范化姓名聚合，并结合合著关系处理部分同名记录；机构优先按 ROR 标识聚合，否则使用清洗后的名称。合作地图按署名机构所在国家着色，一篇论文可同时计入多个国家；发文数、跨国合作论文数、机构数与逐年分布由 [`site/data/country-stats.json`](site/data/country-stats.json) 按方向聚合，世界轮廓投影沿用等距圆柱投影。

论文专属官方页、DOI 出版方页面、通用会议列表页和 DBLP / Google Scholar 检索入口各有不同含义。详情页优先提供专属页，其次是 DOI，均无时提供 DBLP 检索；会议列表页和检索入口不等同于论文专属页。

## 概览图复审与订正（2026-12-09）

2026-12-09 对全部 5,059 张概览图做了一次独立复审：逐篇获取论文全文（4,943 篇，116 篇付费墙不可得），把每张图在原文 PDF 中定位，找回真实页码、图号与图注，再按图注与语境判定其是否为“能代表论文全文思路与框架的图”。其中 2,269 张图另做了视觉模型逐张复核。

据此对站点数据做了订正（写入 `overview_manifest.json` 与 `site/data/overview/`）：

- 替换 501 张：原图是结果图/背景图/截图/错配图，已改用本篇 PDF 中定位到的框架/总览图；
- 移除 939 张：确认原图不合格且全文找不到合适替代，标记为 `no_overview`；
- 保留 3,500+ 张并规范化页码（统一为 1 起算）、图号与图注；
- 现存概览图 4,120 张，其中 4,099 张标记为已复审；逐篇变更明细见 `overview_audit/applied_changes_final.csv`。

复审数据集、逐篇问题清单与交接说明在 [`data_pipeline/overview_audit/`](data_pipeline/overview_audit/)：`确定性硬伤_按序号.csv`（1,717 篇需整理）、`质量瑕疵_按序号.csv`、`视觉复审_全部.csv`、`Overview图复审交接_按序号.xlsx`。旧图备份在 `data_pipeline/overview_audit/rejected/`，旧 manifest 备份为 `overview_manifest.json.bak_20261209`。

概览图来自已有的论文图像收集及独立复审数据，图片和对应状态由 [`overview_manifest.json`](data_pipeline/overview_manifest.json) 记录。已收录图片不等于均已复审；复审状态及可用的图号、页码显示在论文详情中。具体图片的授权及再分发许可无法从仓库确认，使用时应回到论文及其出版方核对。

## 本地运行

运行已生成的静态网站只需 Python 3 标准库，无需重建数据：

```bash
python3 serve.py
```

在浏览器打开 [http://127.0.0.1:4176/](http://127.0.0.1:4176/)，按 `Ctrl+C` 停止服务。请通过 HTTP 访问，不要直接双击 HTML：页面需要加载本地 JSON 数据。

`serve.py` 监听本机 4176 端口，并为 `.json.gz` 设置 `Content-Encoding: gzip`。部分数据加载器可自行解压，但按年加载的论文详情直接使用浏览器 JSON 解析，因此部署到其他服务器时也必须正确处理预压缩 JSON，尤其要为这些文件提供正确的 gzip 响应头。运行现有网站与重新构建数据是两回事，后者还需要下述外部输入。

## 数据更新与项目结构

| 路径 | 作用 |
| --- | --- |
| [`site/`](site/) | 多页面静态网站、前端脚本、样式和测试 |
| [`site/data/data.json`](site/data/data.json) | 生成的论文索引、元数据、方向和方向组 |
| [`site/data/paper-details/`](site/data/paper-details/) | 按年份拆分的摘要、作者、署名单位及概览图详情 |
| [`site/data/overview/`](site/data/overview/) | 已收录的论文概览图片 |
| [`site/data/country-stats.json`](site/data/country-stats.json) | 按方向聚合的国家/地区发文、跨国合作、机构与逐年分布（合作地图页使用） |
| [`site/data/direction-stats.json`](site/data/direction-stats.json) | 按方向 × 年份聚合的发文数、学者数、机构数（方向页年度趋势切换使用） |
| [`data_pipeline/build_data.py`](data_pipeline/build_data.py) | 从外部主表和仓库内补充数据构建网站数据及索引，含 direction-stats |
| [`data_pipeline/build_country_stats.py`](data_pipeline/build_country_stats.py) | 从站内 institutions 与 data 聚合出 country-stats.json |
| [`data_pipeline/abstract_fixes.json`](data_pipeline/abstract_fixes.json) | 摘要与标题的补充、订正及来源记录 |
| [`data_pipeline/unclassified_assignments.json`](data_pipeline/unclassified_assignments.json) | 规则未命中论文的模型辅助方向归类 |
| [`data_pipeline/overview_manifest.json`](data_pipeline/overview_manifest.json) | 论文与概览图、图号、页码和复审状态的对应表 |
| [`data_pipeline/abstract_review/`](data_pipeline/abstract_review/) | 摘要缺失和疑似问题的待核对清单 |
| [`data_pipeline/abstract_review/abstract_import_20261208.json`](data_pipeline/abstract_review/abstract_import_20261208.json) | 摘要补充的逐条来源、核验方式及替换前记录 |
| [`data_pipeline/link_review/`](data_pipeline/link_review/) | DOI、论文专属页的缺失清单及链接订正记录 |
| [`data_pipeline/top4_kb/`](data_pipeline/top4_kb/)、[`data_pipeline/openalex_works.json`](data_pipeline/openalex_works.json) | 安全知识库快照及引用量、作者信息等补充数据 |
| [`data_pipeline/overview_audit/`](data_pipeline/overview_audit/) | 概览图复审工作清单和辅助脚本 |

重新构建前，需要自行取得与脚本所需目录结构和字段一致的外部 D1 数据集，包括论文主表、作者单位明细和获奖主表；年度状态文件也会在存在时读取。`build_data.py` 和 `build_geo_map.py` 的 `DATASET` 目前是硬编码的本地路径，须根据环境调整，例如指向 `/path/to/dataset`。地图构建还使用仓库中的世界轮廓和 ROR 坐标数据。准备好输入后，可在仓库根目录运行：

```bash
python3 data_pipeline/build_data.py
python3 data_pipeline/build_geo_map.py
python3 data_pipeline/build_country_stats.py
```

这些命令会覆盖 `site/data/` 中相应的生成文件；地图构建依赖先生成的论文数据，国家统计依赖站点内已生成的 `institutions.json`。摘要、引用量、ROR 坐标和复审 PDF 的 `fetch_*` / 下载脚本会联网并写入补充数据或缓存；`export_missing_abstracts.py` 和 `export_missing_links.py` 会重写相应待核对 CSV。运行前请检查脚本及其输入输出，不应把它们当作只读检查。

可运行已有的数据模型测试：

```bash
node --test site/tests/data-model.test.js
```

## 数据局限与使用注意事项

数据反映上述快照及其来源的覆盖范围，不保证覆盖所有论文或所有元数据。摘要可能缺失、不完整或含有其他内容；方向和方法标签可能误判。作者同名消歧、作者与单位映射和机构名称归一化均可能有误；论文署名单位不一定是作者当前任职单位。引用量来自特定来源的抓取结果，部分论文缺失，且会受发表时间影响，不宜直接用于跨年份比较。

引用论文或使用其标题、摘要、图像和链接时，请回到出版方、会议官网或论文原文核对元数据、来源及适用的使用条件。

## 引用、许可证与贡献

仓库目前未提供项目引用文件、许可证文件或贡献指南，也未提供可核实的项目网址与联系信息。引用项目、复用仓库内容或提出贡献前，请以维护者后续提供的信息为准；论文及第三方材料仍需分别核对其来源和使用条件。
