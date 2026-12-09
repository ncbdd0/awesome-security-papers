# 摘要与 DOI 补充 —— 结果说明

生成时间：2026-12-08
数据目录：`G:\awesome-security\overview收集任务包_20261206\06_结果\`

---

## 一、任务与结果总览

| 原始数据集 | 记录数 | 完成 | 完成率 |
|---|---|---|---|
| missing_abstracts.csv（摘要缺失） | 24 | **12** | 50.0% |
| suspect_abstracts.csv（摘要可疑） | 370 | **369** | 99.7% |
| missing_both.csv（缺 DOI + 官方页） | 9 | **8** | 88.9% |
| **合计（摘要任务去重后 394 篇）** | — | **381** | **96.7%** |

---

## 二、摘要补充结果

**381 篇补充成功**，全部为英文原文，平均 1,332 字（最短 398 / 中位 1,359 / 最长 2,341）。

### 按会议

| 会议 | 成功 | 说明 |
|---|---|---|
| NDSS | 341 | 官网页面 + PDF 双通道，成功率最高 |
| USENIX Security | 39 | 官网 div 结构提取，100% 成功 |
| ACM CCS | 1 | 仅 1 篇通过 OpenAlex 拿到 |

### 按提取方式

| 方式 | 数量 | 说明 |
|---|---|---|
| ndss_p | 278 | NDSS 官网 `<p>` 标签（排除作者列表） |
| pdf_text | 54 | 直接下载 PDF 后提取（NDSS 2026 的直链） |
| usenix_div | 39 | USENIX 官网 `field-name-field-paper-description` |
| openalex_inv | 5 | OpenAlex `abstract_inverted_index` 还原 |
| openalex_doi | 1 | 按 DOI 从 OpenAlex 取 |
| pdf_pymupdf | 4 | 子智能体用 curl 下载 PDF 后提取 |

---

## 三、DOI 与官方页补充结果

9 篇中 **8 篇补到 DOI 和官方页**，全部经 doi.org handle API 实测解析通过：

| paper_id | 补充 DOI | 官方页 |
|---|---|---|
| BIG4-2026-1-04757 | 10.1109/SP63933.2026.00010 | ieeexplore.ieee.org/document/11573417/ |
| BIG4-2026-1-04807 | 10.1109/SP63933.2026.00044 | ieeexplore.ieee.org/document/11573544/ |
| BIG4-2026-1-04955 | 10.1109/SP63933.2026.00101 | ieeexplore.ieee.org/document/11573449/ |
| BIG4-2026-2-05081 | 10.1145/3830454.3846596 | dl.acm.org/doi/10.1145/3830454.3846596 |
| BIG4-2026-2-05097 | 10.1145/3830454.3846752 | dl.acm.org/doi/10.1145/3830454.3846752 |
| BIG4-2026-2-05235 | 10.1145/3830454.3846803 | dl.acm.org/doi/10.1145/3830454.3846803 |
| BIG4-2026-2-05325 | 10.1145/3830454.3846695 | dl.acm.org/doi/10.1145/3830454.3846695 |
| BIG4-2026-2-05408 | 10.1145/3830454.3846592 | dl.acm.org/doi/10.1145/3830454.3846592 |

### ⚠️ 重要发现：正式标题与数据集标题不一致

**这 8 篇 2026 年论文的正式发表标题与数据集中的标题普遍不同**（数据集存的是投稿期标题或代号），但经**作者全序比对 100% 吻合**、会议与年份一致，确认为同一篇论文：

| paper_id | 数据集标题（旧） | 正式标题（新） |
|---|---|---|
| 04757 | Beyond the Control Plane: ... | **C-Verifier**: Understanding and Formally Verifying Cross-Service Flaws in AWS Cognito |
| 04955 | Transparent Domain eXtensions: ... | **TEE.Fail**: Breaking Trusted Execution Environments via DDR5 Memory Bus Interposition |
| 05408 | Title withheld until the opening of the conference | **Mind the Gap**: Cross-RFC Formal Analysis Exposes DNSSEC's Hidden Vulnerabilities |
| 04807 | ...Distribution of Poisoned Models | ...Distribution of **Malicious** Models |
| 05235 | ...Preventing Capability **Propagation** Across CHERI | ...Preventing Capability **Leakage** Across CHERI |
| 05081 | Delegating Email Encryption to Gateways: Why Johnny Should Not | Why Johnny Should Not Delegate Email Encryption to Gateways |
| 05097 | Does AI Amplify Online Hate? ... | Does AI Amplify Online Hate**-** ...（ACM 元数据缺问号） |

> **建议**：主表应同步更新为正式标题，否则 DOI 与标题不匹配，会在后续复核中被判为错配。

### BIG4-2016-2-00011（AdScale）判定为"查不到"

多路交叉验证均为空：
- Crossref 全库无任何标题含 "AdScale" 的记录
- OpenAlex `title.search:adscale` count=0
- 扫描 Crossref 中 2016-06~2017-06 的 ACM CCS 会议录 302 篇，无任何含 "advertising" 的论文

**结论**：疑似著录错误或该论文未真实发表，建议人工复核原始数据源。

---

## 四、未能补全的 13 篇及原因

| 类别 | 数量 | 原因 |
|---|---|---|
| ACM CCS 2026 | 11 | **双重障碍**：① Cloudflare 强制人机验证（真实 Chrome + 机构认证仍被拦）；② 论文刚发布（DOI 前缀 10.1145/3830454），Crossref / OpenAlex / Semantic Scholar 三大 API **均未收录摘要** |
| ACM CCS 2019 | 1 | WI is not Enough — ACM DL 被 CF 拦截，Crossref 有记录但无摘要 |
| NDSS 2020 | 1 | Overcoming the "Evil Twins" — 官网链接（/6126/）返回的是会议介绍页，非论文页 |

### 关于 ACM 的补充说明

尝试过 ACM 页面浏览器抓取，**得到 10 条摘要但全部被判定为错配并丢弃**：CF 降级页渲染的是 `div.issue-item__abstract`（同会议**其他论文**的摘要列表），而目标论文的摘要区块完全未渲染。经标题-关键词重叠校验（重叠率<12%）确认不可用。

---

## 五、交付文件

| 文件 | 说明 |
|---|---|
| `supplement_missing_abstracts.csv` | 对应 missing_abstracts.csv，24 行，含补充摘要与来源 |
| `supplement_suspect_abstracts.csv` | 对应 suspect_abstracts.csv，370 行，含校正后摘要 |
| `supplement_missing_both.csv` | 对应 missing_both.csv，9 行，含补充 DOI/官方页与核验来源 |
| `abstracts_official.csv` | 完整抓取明细（381 篇，含页面标题、提取方式、备注） |
| `doi_official_supplement.csv` | DOI/官方页补充明细（9 篇） |

### 脚本

- `official_abs.py` —— NDSS/USENIX 官网摘要抓取
- `pdf_abs.py` —— PDF 直链摘要提取
- `openalex_abs.py` / `try_crossref.py` —— API 兜底
- `acm_abs.py` —— ACM 多渠道尝试
- `finalize_abs.py` —— 生成三份交付表

---

## 六、合规说明

全程仅使用合法渠道：
- 四大会官网公开页面（NDSS / USENIX）
- 论文公开 PDF 直链
- Crossref / OpenAlex / Semantic Scholar 开放 API
- doi.org handle 解析
- 未使用任何付费墙绕过手段

---

## 七、后续建议

1. **ACM 的 11 篇 2026 论文**：需等 ACM DL 开放（或人工浏览器通过 CF 验证后手动复制摘要）。三大 API 收录通常滞后 1-3 个月。
2. **标题同步**：强烈建议把 8 篇 2026 论文的标题更新为正式标题（见第三节表格）。
3. **AdScale 一条**：建议核对原始数据源，可能为著录错误。
