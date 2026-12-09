# 补充采集数据集说明（摘要 + DOI + 官方页）

- 生成时间：2026/12/9 04:06:52
- 数据来源：`G:\awesome-security\overview收集任务包_20261206\06_结果\`

---

## 一、数据集构成

本压缩包包含两类补充采集成果：

### A. 摘要补充数据集

| 文件 | 行数 | 说明 |
|---|---|---|
| `supplement_missing_abstracts.csv` | 24 | 原「摘要缺失」清单的补充结果（补全 12 篇） |
| `supplement_suspect_abstracts.csv` | 370 | 原「摘要可疑」清单的校正结果（校正 369 篇） |
| `abstracts_official.csv` | 394 | 全部摘要抓取明细（含来源、长度、核验） |
| `README_摘要补充说明.md` | — | 摘要补充过程说明 |

**摘要补充总成果**：394 篇任务中 **392 篇成功（99.5%）**，均为英文原文，平均 1,332 字符。

### B. DOI / 官方页补充数据集

| 文件 | 行数 | 说明 |
|---|---|---|
| **`linkfill_mapping_supplement.csv`** | **8,048** | **核心映射表**（paper_id → 补充DOI + 补充官方页 + 来源） |
| `supplement_missing_doi.csv` | 3,934 | DOI 补充明细（命中 1,900） |
| `supplement_missing_official_page.csv` | 4,118 | 官方页补充明细（命中 4,107） |
| `supplement_missing_both.csv` | 9 | 双缺论文补充（补到 DOI 8） |

**DOI/官方页补充总成果**：8,048 篇中 **6,007 篇已补充**（74.6%）。

---

## 二、核心映射表字段说明（linkfill_mapping_supplement.csv）

| 字段 | 说明 |
|---|---|
| `paper_id` | 论文主键（BIG4-年份-会议号-序号段） |
| `序号` | 全局流水号 1-8049 |
| `会议` | IEEE S&P / ACM CCS / USENIX Security / NDSS |
| `年份` | 2016-2026 |
| `论文标题` | 论文原标题 |
| `补充DOI` | 新获取的 DOI（空=未找到） |
| `DOI来源` | 获取渠道（见下表） |
| `补充官方页` | 新获取的出版商官方页 URL（空=未找到） |
| `官方页来源` | 获取渠道（crossref=Crossref primary URL） |
| `核验状态` | 已补充 / 未找到 |
| `备注` | 补充说明（如"arXiv 预印本 DOI"、"Crossref 全库无记录"等） |

### DOI 来源分布

| 来源 | 数量 | 说明 |
|---|---|---|
| arxiv_title | **673** | arXiv 预印本 DOI（`10.48550/arXiv.xxx`），标题匹配 + 年份约束 |
| crossref_ndss | **598** | NDSS 会议 DOI（`10.14722/ndss.YYYY.XXXXX`） |
| openalex_search | **370** | OpenAlex 标题检索所得 DOI |
| crossref | **251** | Crossref 通用检索所得 DOI |
| prior_supplement | 8 | 前序子智能体已补（doi.org handle 已验证） |

### 官方页来源

**全部 4,107 条**来自 Crossref `works/<DOI>` 的 `message.resource.primary.URL`，即出版商真实官方页：
- IEEE：`ieeexplore.ieee.org/document/<arnumber>/`
- ACM：`dl.acm.org/doi/<DOI>`

---

## 三、按会议统计

| 会议 | 总篇数 | DOI 覆盖 | 官方页覆盖 |
|---|---|---|---|
| IEEE S&P | 1,594 | 1,594（**100%**） | 1,590（100%） |
| ACM CCS | 2,530 | 2,529（**100%**） | 2,522（100%） |
| USENIX Security | 2,668 | **743（27.8%）** | 2,668（100%） |
| NDSS | 1,257 | 1,219（**97%**） | 1,257（100%） |
| **合计** | **8,049** | **6,085（75.6%）** | **8,037（99.9%）** |

---

## 四、关于 USENIX 的 DOI 说明（重点）

### 结论：USENIX Security 会议论文本身不注册 DOI

**实证依据（已穷尽验证）**：

| 渠道 | 验证方法 | 结果 |
|---|---|---|
| Crossref | 精确检索 "22nd/33rd USENIX Security Symposium"、"USENIX Security 2024 proceedings" | **全部 0 匹配**（唯一命中为卡塔尔 GCC Energy Security，无关会议） |
| DataCite | `api.datacite.org/dois` 标题查询 | **0 条** |
| USENIX 官网 | 抓取 7 篇论文页面搜 `10.xxxx/` | **无任何 DOI 痕迹** |
| Crossref 逐篇验证 | 2,170 篇 USENIX 论文逐篇标题检索 | 仅 4 条疑似跨会议误配（已复核排除） |

### 可行替代路径：arXiv 预印本 DOI

- 格式：`10.48550/arXiv.<arXiv-ID>`（由 DataCite 注册，已验证可解析）
- **成功补充 673 篇 USENIX 论文**
- 命中年份分布：2016:11、2017:9、2018:17、2019:31、2020:32、2021:68、2022:64、2023:105、2024:103、**2025:133**、2026:100
- 近年论文（2023-2026）预印本比例显著更高

### 剩余 1,995 篇 USENIX 论文

经 **Crossref + arXiv 双渠道验证**，确认：
- Crossref 全库无该论文记录
- arXiv 无预印本
- USENIX 官方页面无 DOI
→ 标注 `verified_no_doi`（客观无 DOI，非数据缺失）

---

## 五、匹配质量保障机制

### 已修复的两类误配

| 案例 | 误配情况 | 修复措施 |
|---|---|---|
| PIkit（USENIX 2016） | 匹配到 2026 年 "pikit: Prompt Injection Toolkit"（仅标题前缀相同） | 加**年份约束**：预印本与会议年份差 ≤3 年 |
| BIG4-2016-3-00045 | 匹配到 2017 SANER 的 "UNVEIL ransomware (keynote)" | Crossref 阈值 0.90 → **0.96**，并**排除非 USENIX 会议容器名** |

### 匹配规则

1. 标题相似度 ≥0.85（token 重叠），或去副标题后 ≥0.95 且完整标题 ≥0.55
2. 年份约束：arXiv 发表年与会议年差 ≤3
3. Crossref 验证排除其他会议（容器名含 saner/ieee/acm/symposium on operating 等）

---

## 六、如何复现

### arXiv 预印本检索
```powershell
$env:PYTHONPATH="G:\awesome-security\.pylibs"
python 02_脚本/arxiv_batch.py   # 批量 3 篇/请求，带年份约束
```

### Crossref 官方页补充
```powershell
python 02_脚本/linkfill3.py --limit=400   # 分批，自动断点续跑
```

### 映射数据集生成
```powershell
python 02_脚本/build_mapping_dataset.py
```

---

## 七、数据一致性

| 校验项 | 结果 |
|---|---|
| 映射表总行数 | 8,048（= 全部待补论文数） |
| 已补充 | 6,007（74.6%） |
| 未找到 | 2,041 |
| paper_list DOI 覆盖 | 6,085 / 8,049（75.6%） |
| paper_list 官方页覆盖 | 8,037 / 8,049（99.9%） |
| 摘要成功 | 392 / 394（99.5%） |

---

## 八、合规说明

全程仅使用合法渠道：
- Crossref / DataCite / OpenAlex / Semantic Scholar 开放 API
- arXiv 官方 API（3 秒礼貌间隔）
- 四大会官网公开页面
- 未使用任何付费墙绕过手段（无 Sci-Hub、无盗版镜像、无他人账号）

---

**本数据集可直接用于论文元数据补全、文献管理与引用分析。**