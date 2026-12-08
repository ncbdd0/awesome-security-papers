# 安全四大会论文站 · 前端 UI 优化意见

> 依据：`ui-ux-pro-max` 技能（已更新至上游最新版）+ 当前 `site/` 全量代码审计
> 审计对象：`styles.css`(1086 行) / `app.js`(1801 行) / 11 个页面 / `data` 结构
> 结论定位：**核心信息密度合格，但"观感廉价"的两大根因是——全局用中文宋体渲染英文、以及三层调色板叠加；合作网络页的"转换生硬"是可精确定位的代码级问题。**

---

## 0. 技能安装记录（本次已完成）

| 项目 | 旧版（会话初） | 上游最新版（已安装） |
| --- | --- | --- |
| 体积 | 636 KB / 31 文件 | 3.9 MB / 89 文件 |
| 内容规模 | 67 styles、96 palettes、99 guidelines、13 stacks | **80 styles、194 palettes、74 font pairings、141 guidelines、105 icons、20 GSAP presets、25 charts、23 stacks** |
| 新增能力 | — | `motion.csv`（动效参数）、`google-fonts.csv`、`app-interface.csv`、`references/pro-rules.md`、`quick-reference.md` |

- 已备份旧版：`~/.dsh/skills/.backup-ui-ux-pro-max-20261208-230927`
- 已安装：上游仓库 `nextlevelbuilder/ui-ux-pro-max-skill` 的 `.claude/skills/ui-ux-pro-max`
- 技能检索命中的设计方向：**Swiss Modernism 2.0 + 学术深蓝 + 引文金**（与本站定位高度吻合）

---

## 1. 当前站点审计（全部为实测证据）

### 1.1 【P0】三个 `:root` 调色板层层覆盖

`styles.css` 存在 **三个** `:root` 块，后一个覆盖前一个：

| 位置 | 主色 | 实际生效 |
| --- | --- | --- |
| L5 | 企业蓝 `#1e40af` / 冷灰 `#e5eff8` | 被覆盖 |
| L765 | 蓝灰 `#385b7c` / `#c2d1df` | 被覆盖 |
| **L937** | **暖灰鼠尾草绿 `#3d5f56` / 纸色 `#faf9f5`** | **✅ 实际生效** |

后果：全站同时残留 **5 套强调色** —— 鼠尾草绿 `#3d5f56`、陶土 `#b26155`、金 `#92400e`、紫 `#c559f0`、蓝 `#3b82f6`。首页导航下划线是陶土色、主按钮是鼠尾草绿、徽章是蓝色、提示是紫色，缺少统一视觉主张。

### 1.2 【P0】字体：全局用中文宋体渲染英文（观感廉价的第一根因）

```css
--font-sans: 'Songti SC','STSong','SimSun','宋体','Noto Serif CJK SC', serif;
--font-display: var(--font-sans);
body { font: 400 16px/1.65 var(--font-sans) }
```

**站点 90% 的可读内容是英文**（论文标题、摘要、作者名、会议名），却全部由中文宋体承载。问题具体表现：

- 宋体的拉丁字形 x-height 低、笔画细、字腔窄，16px 下的英文标题显得「薄、挤、灰」，与"数据密集"的页面对撞
- 论文标题 `16px/600` 与作者行 `14px` 都用宋体，英文几乎没有字重区分
- 无任何 Web Font 引入（`grep fonts.googleapis` = 0），完全依赖 macOS 本地字体，跨平台（Windows/Linux/移动端）会退化为 `SimSun`/`serif`，效果更差

### 1.3 字号与对比度

**字号实测分布**：`12px` 用了 38 处、`13px` 13 处、`14px` 5 处，另有 **6 处 10px、11px**（过小）：

| 位置 | 字号 | 建议 |
| --- | --- | --- |
| `.chip small` 计数 | 11px | → 12px |
| `.direction-row-share small` | 10px | → 12px |
| `.scholar-stats span` | 11px | → 12px |
| `.scholar-note` | 11px | → 12px |
| `.trend-snapshot-tag` | 10px | → 12px（SVG 内可保持 11px） |

**WCAG 对比度（实测）**：

| 组合 | 比值 | 结论 |
| --- | --- | --- |
| 正文 `#202a2e` on `#faf9f5` | 13.92:1 | ✅ AAA |
| 次级 `#667172` on `#faf9f5` | 4.78:1 | ✅ AA（贴线，勿再调浅） |
| 强调 `#3d5f56` on `#faf9f5` | 6.71:1 | ✅ AA |
| 陶土 `#b26155` on `#faf9f5` | 4.21:1 | ❌ **小字不合格**（仍需大字 18px+/bold） |
| 边框 `#deded8` on `#faf9f5` | 1.28:1 | ⚠️ 仅作装饰线，**不可作控件边界** |
| 绿 `#10b981` on `#fff` | 2.54:1 | ❌ **FAIL** |
| 蓝 `#3b82f6` on `#fff` | 3.68:1 | ⚠️ 仅大字 |
| 紫 `#c559f0` on `#fff` | 3.46:1 | ⚠️ 仅大字 |

### 1.4 深色模式覆盖不足

`html[data-theme="dark"]` 仅 **21 个选择器 / 32 行**，其余靠 token 覆盖。硬编码色未 token 化：

- `#fff` 出现 **16 次**、`#bfdbfe` **7 次**、`.pd-abstract` 用 `#334155`、`.pd-abs-source` 用 `#64748b`、`mark` 用 `#dbeafe`
- 抽查组件 dark 专属覆盖：`paper-card` 0、`heatmap` 0、`profile-stats` 0、`scholar-card` 0、`lineage-chart` 0

→ 深色下论文卡、热力表、学者卡、网络画布会出现"白底块/浅灰字"，实际观感破功。

### 1.5 交互与可访问性（技能标记为 Critical 的项）

| 检查项 | 实测 | 技能规则 |
| --- | --- | --- |
| `aria-pressed` 使用 | **全站仅 1 处** | `compact-control-semantics`：chips 必须按钮 + 可访问名 + **pressed 状态** → 27 个方向 chips 只有 `.active` class，**违规** |
| `.chip` 触控高度 | `min-height: 32px` | WCAG 2.2 网页最小 24px 通过，但舒适值 44px；建议 36–40px |
| 顶栏导航 | `min-height: 36px` | 同上 |
| `cursor: pointer` | 9 处 | 卡片/节点等可点击元素需补齐 |
| 网络图 hover | **`mouseover/mouseenter/mouseleave` = 0** | 关系图必须 hover 揭示详情 |
| 网络图缩放 | **无 wheel / 拖拽 handler** | 关系图标准能力 |
| SVG 节点键盘 | 全站 `tabindex` 仅 1 处 | `accelerator`：图表键盘可达 |
| 关系图邻接回退 | **无表格/邻接表** | `chart` 域：Relationship 数据 **a11y risk: high**，必须提供 adjacency list/table 作为可访问真源 |
| 主题图标 | `☾` / `☼` Unicode 字符 | `no-emoji-icons`：用 SVG（站点 `assets/icons/` 已有 10 个 SVG，补 `sun.svg`/`moon.svg` 即可） |

### 1.6 布局与容器

- `--shell: 1120px`；顶栏 `min-height` 先 64px（L65）后被覆盖为 **72px**（L768）
- 网络大图 `viewBox 1360×760` 被压进 1120px 版心 → 有效可视宽度只剩 1120px，节点标签更易截断
- 响应式断点齐全（1180/1080/980/900/700），`prefers-reduced-motion` 已处理 ✅（L757）

---

## 2. 设计系统（建议直接替换 token 层）

### 2.1 颜色（浅色）

```css
:root {
  /* 表面 */
  --bg-canvas: #F8FAFC;  --bg-surface: #FFFFFF;  --bg-subtle: #F1F5F9;
  /* 文字 */
  --text-primary: #0F172A;  --text-secondary: #475569;  --text-muted: #64748B;
  /* 品牌（学术深蓝 + 引文金，取自技能推荐） */
  --accent: #1E3A5F;  --accent-hover: #16293F;  --accent-soft: #E8EEF5;
  --gold: #B45309;    --gold-soft: #FFFBEB;
  /* 线条 */
  --border: #CBD5E1;  --border-subtle: #E2E8F0;
  /* 功能 */
  --success: #047857; --danger: #B91C1C;
}
```

**四大会语义胶囊**（唯一允许的高饱和色，一眼区分但不刺眼）：

| 会议 | bg | text | border |
| --- | --- | --- | --- |
| IEEE S&P | `#EFF6FF` | `#1D4ED8` | `#BFDBFE` |
| ACM CCS | `#ECFDF5` | `#047857` | `#A7F3D0` |
| USENIX Security | `#FFF7ED` | `#C2410C` | `#FED7AA` |
| NDSS | `#F5F3FF` | `#6D28D9` | `#DDD6FE` |

**删除** `#c559f0`（紫，3.46:1）、`#10b981`（绿，2.54:1）；绿色统一到 `#047857`。

### 2.2 字体（三段式，替代单一宋体）

```css
/* 拉丁：UI/正文/标题 */
--font-latin: 'Inter', 'Atkinson Hyperlegible', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
/* 中文：正文用无衬线，不要宋体 */
--font-cjk: 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Microsoft YaHei', sans-serif;
/* 数字/年份/会议缩写/DOI/论文 ID */
--font-mono: 'IBM Plex Mono', 'JetBrains Mono', ui-monospace, 'SFMono-Regular', monospace;
/* 可选：仅 hero / H1 用衬线撑学术气质 */
--font-serif-display: 'Crimson Pro', 'Source Serif 4', Georgia, serif;

--font-sans: var(--font-latin), var(--font-cjk);   /* 混排时拉丁先命中，中文回退 */
```

> 技能推荐的 `Crimson Pro + Atkinson Hyperlegible` 组合偏"论文/期刊"气质；本站是**检索工具**，正文更应走 Inter/Atkinson 这类高可读性无衬线，衬线只留给 hero 与页面 H1，避免 8,049 篇英文标题整体衬线化后变得学院派而不易扫视。

**字体引入**（当前完全没有 Web Font，需补）：

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Atkinson+Hyperlegible:wght@400;700&family=Crimson+Pro:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
```

### 2.3 字号阶梯（精确 px / 字重 / 行高 / 字距）

| 层级 | 字号 | 字重 | 行高 | 字距 | 用途 |
| --- | --- | --- | --- | --- | --- |
| Display | `clamp(34px, 4vw, 52px)` | 700 | 1.15 | -0.03em | 首页 hero 主标题 |
| H1 | `28px` | 700 | 1.3 | -0.02em | 页面标题（论文库/学者名） |
| H2 | `20px` | 600 | 1.4 | -0.01em | 区块标题（合作网络/发表列表） |
| H3 | `16px` | 600 | 1.45 | -0.01em | 卡片标题 |
| **论文标题** | **`17px`** | **600** | **1.45** | **-0.01em** | 从 16px→17px，英文更稳压 |
| 正文/摘要 | `16px` | 400 | **1.7** | 0 | 摘要最宽 `70ch` |
| 次级（作者行/元信息） | `14px` | 400/500 | 1.6 | 0 | 作者名 500，单位 13px muted |
| 标签/按钮/徽章 | `12px` | 500 | 1.2 | +0.02em | 最小字号，不再有 10/11px |
| 数字（计数/年份/引用量） | `12–14px` | 500 | 1.2 | 0 | `font-variant-numeric: tabular-nums` |

### 2.4 间距 / 圆角 / 阴影 / 动效

```css
--space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
--space-6: 24px; --space-8: 32px; --space-12: 48px; --space-16: 64px;

--radius-card: 12px; --radius-btn: 8px; --radius-input: 8px; --radius-badge: 999px;
--shadow-rest: 0 1px 2px rgba(15,23,42,.04);
--shadow-hover: 0 4px 12px rgba(15,23,42,.08);
--ease-out: cubic-bezier(.22,1,.36,1);
--dur-fast: 150ms; --dur-base: 220ms; --dur-slow: 420ms;
--focus-ring: 0 0 0 2px #fff, 0 0 0 4px var(--accent); /* 2px 周长 + 3:1 对比 */
```

- 卡片内边距 `16px`，列表行垂直 `12px`，区块间距 `24–32px`
- hover 位移 ≤ `2px`、仅动 `transform/opacity`（技能 `motion.csv`：150–200ms / `power1.out`）
- 已有 `prefers-reduced-motion` 保留并扩展到网络图过渡

---

## 3. 各页面排版与展开交互（精细）

### 3.1 首页

- **hero**：主标题用 `--font-serif-display` 52px/700，副标题 16px/1.7 `--text-secondary`；数据摘要（8,049 篇 / 19,470 位作者 / 2016–2026）改为**等宽数字 + 单位弱化**：数字 28px/700 mono，单位 12px muted
- **会议入口**：4 张语义色卡（见 2.1 表），卡内 `padding 16px`，会议缩写 mono 12px，篇数 20px/700
- **方向组**：7 组 → 组标题 16px/600 + 右侧"该组 N 篇"mono 12px muted；方向 pill `min-height 38px`、`padding 8px 12px`、计数右对齐 12px

### 3.2 论文库（列表展开是重点）

**当前**：卡片固定展示 `badges / 标题 / 作者行 / 摘要片段(2 行 clamp) / 方向 + 操作`，无展开态，要读全文必须跳详情页。

**建议两层渐进展开**：

- **默认态（高度 96–112px，一屏 6–7 篇）**
  - 第一行 badges：年份 mono、会议语义胶囊、奖项、引用量（≥100 高亮金）、方法标签；右对齐 `命中标题/摘要` 提示
  - 标题 `17px/600`，最多 2 行
  - 作者行 14px：前 6 位 + `+N 位`（点击作者 → 学者页）
  - 摘要片段 14px/1.65，2 行 clamp，关键词 `<mark>` 高亮
- **展开态（点击标题或右侧 chevron，`grid-template-rows: 0fr→1fr` 220ms）**
  - 完整摘要 16px/1.7，左 `3px` 会议语义色竖条 + `--bg-subtle` 底
  - 作者–单位映射：双栏紧凑表，单位可点 → 机构页
  - 底栏：`打开论文 ↗ / 复制 BibTeX / 查看详情`，按钮 `min-height 36px`
- **工具条**：5 个 `<select>` 改为 `label 12px` 上、控件 `min-height 40px`；已选条件以可删除 chip 呈现（`×` 可移除，`aria-label="移除筛选：方向 X"`）
- **分页**：`min-height 36px` → `40px`，当前页 `aria-current="page"`
- 骨架屏：列表首次加载用 3 行 skeleton（技能 `loading-states`）

### 3.3 论文详情

- 标题 `24px/700/1.35`，下方元信息行 12px mono（会议/年份/DOI）
- 摘要 `16px/1.7`，`max-width 70ch`，`color: var(--text-secondary)`（**替换硬编码 `#334155`**）
- 作者-单位：`dl` 两列，作者 15px/500、单位 13px muted
- 概览图：`max-width 100%`，加 `caption` 说明图号/页码/复审状态
- 相关论文：横向卡片，共同作者用金点标记

### 3.4 方向总览 / 方向详情

- 行式列表：`grid-template-columns: 1fr auto`；方向名 16px/600，关键词 13px muted，占比/同比 mono 12px
- Sparkline 保持在行尾 64×24，描边 `--accent`，命中点加 `<title>`
- 热力表：`th` 12px/600 sticky、`td` 12px mono，交替行 `--bg-subtle`，悬停行高亮

### 3.5 年度趋势

- 三张图统一：轴标题 12px muted、柱宽 ≥12px、柱间 8px、网格线 `--border-subtle`
- 快照年份（2026）用**金色斜纹 + 角标**替代纯色，图例说明"阶段性快照"
- 图例 12px，点击图例切换序列显隐（`aria-pressed`）

### 3.6 合作网络 → 见第 4 节专项

### 3.7 学者详情 → 见第 5 节专项

### 3.8 机构详情

- 头部：机构名 24px/700 + 国家/类型 12px + `ROR` mono
- 指标条 4 列：论文数 / 年份跨度 / 合作机构数 / 主要方向，数字 mono 20px/700
- 年度柱：11 年，柱高 ≥8px，2026 金斜纹
- 合作机构 Top10：横向进度条 + 篇数 mono 右对齐

---

## 4. 合作网络专项重构（用户核心痛点）

### 4.1 问题定位（代码级，全部可验证）

| 现象 | 代码证据 | 后果 |
| --- | --- | --- |
| 切换方向时**画面跳动** | `app.js` L1050 / L1116 / L1239 三处 `q("#network").innerHTML = ...` | SVG 整体销毁重建，`forceLayout` 从随机种子重跑，用户丧失空间记忆 |
| 线条交叉成毛线球 | L1022 用 `<line>` 直线连接，36 节点最多 57 条边 | 密集簇（如四个高产组）必然交叉 |
| 标签被硬截断 | L1025 / L1098 `slice(0,13) + "…"` | `Christopher Kruegel` → `Christopher K…`，人名不可辨认 |
| 无悬停聚焦 | `mouseover/mouseenter/mouseleave` **共 0 处** | 无法"看某人的合作圈" |
| 无缩放/平移 | 无 `wheel` / 拖拽 handler | 移动端与高密度区域无法局部观察 |
| 节点不可键盘操作 | 全站 `tabindex` 仅 1 处 | 键盘用户无法进入图谱 |
| 无表格回退 | 无 adjacency/表格实现 | 技能 `chart` 规则判定关系图 a11y risk: high，必须提供可访问真源 |
| 36 人是硬采样 | `maxNodes: 36`，文案"展示发文量最高的 36 人" | 19,470 位作者中只露 36 人，且**没有解释采样规则** |

### 4.2 重构方案（保持 vanilla JS + 零构建，不引入框架）

**① 单一 SVG + 四图层 + Keyed Diff（消灭跳动）**

不销毁 `#network`，维护一个常驻 `<svg>`，内部固定四层：

```
<g class="layer-edges"> → <g class="layer-nodes"> → <g class="layer-labels"> → <g class="layer-overlay">
```

以 `authorKey` 作为 `data-id` 做新旧集合比对：

- **保留节点**：不重建 DOM，`transition: transform 420ms cubic-bezier(.22,1,.36,1)` 从旧坐标滑到新坐标
- **退场**：`opacity→0; scale(.6)`，200ms 后移出
- **入场**：`scale(.6)→1` 淡入，延迟 120ms（等退场腾位）

**② 曲线边替代直线**

`<line>` → `<path d="M ax ay Q cx cy bx by">`，控制点取中点沿法线偏移 `0.12 × 距离`；同向边自动错开，交叉感显著下降。边色按技能 chart 建议：常态 `#90A4AE` @ `opacity .28`，hover 高亮 `#F59E0B`。

**③ Hover 聚焦（Spotlight）**

进入节点 → 该节点 + 1 跳邻居 + 相连边 `opacity 1`，其余全部 `150ms` 内淡到 `opacity .12`；同时右上角浮出信息卡（姓名/发文量/合作者数/主方向）。离开恢复。**这也顺带解决了"点击才能看信息"的生硬感。**

**④ 缩放 / 平移 / 自适应**

`viewBox` 变换实现（不引库）：滚轮以指针为锚缩放（`1.0–4.0`），拖拽平移，`Fit` 按钮复位；右下角浮条 `+ / − / Fit / 导出 PNG`。移动端双指缩放。

**⑤ 标签 LOD（分级显示，解决截断）**

- 默认仅显示 **Top 15% 度数**节点的完整标签（不再截断，最多两行或 `textLength` 压缩）
- 标签加 `2px` 白色/卡片色描边（`paint-order: stroke`）防被边穿过
- 缩放 `>1.4×` 渐显次级标签；`<0.8×` 只留圆心计数

**⑥ 机构 ↔ 学者视图的平滑过渡（"转换生硬"的直接解法）**

当前机构图与学者图是两套数据、两套布局，切换=重画。建议改为**同一画布的语义缩放**：

- **学者 → 机构（聚合上卷，320ms）**：同机构学者的坐标先收拢到机构质心，同时学者层淡出、机构大节点与机构间边淡入
- **机构 → 学者（下钻展开，360ms）**：被点机构下的学者从该机构节点 `(x,y)` **径向散开**（不是从画布随机位置飞入），其余机构淡到 `opacity .2` 并缩小
- **保留外部锚点**：跨机构合作者用虚线框/异色标记所属机构，始终能看出"校内 vs 跨校"
- **面包屑**：`全部机构合作 > Tsinghua University > 校内及跨校学者`，`Esc` 或面包屑返回上一层
- **布局稳定性**：固定随机种子 + 复用已存在节点的 `(x,y)`；筛选年份变化时只对新增/移除节点做低 `alpha` 微调，不整图重排

**⑦ 视觉编码（参数化）**

| 通道 | 编码 | 公式/取值 |
| --- | --- | --- |
| 节点半径 | 发文量 | `r = 8 + Math.sqrt(paper_count) * 2.2`，夹在 `[10, 30]`（避免头部学者压满屏） |
| 节点填充 | 学院/团队或方向组 | 7 组低饱和分类色；机构节点用**圆角矩形/双环**与学者圆点区分（形状 + 颜色双编码，满足"不依赖颜色"） |
| 边粗细 | 合著篇数 | `1px–5.5px` 对数映射；`≥10` 篇加 `#F59E0B` |
| 边透明度 | 层级 | 常态 `.28`，spotlight `.9`，无关 `.12` |
| 采样说明 | 36 节点 | 把"展示发文量最高的 36 人"改为可调控件：`显示节点数 20 / 36 / 60` + 阈值滑块"合著 ≥2 / ≥3" |

**⑧ 键盘可达（技能强制要求）**

`Tab` 在节点间移动（`role="button" tabindex="0"`）→ `Enter` 下钻 → 方向键在邻居间跳转 → `Esc` 返回上层；`aria-label="学者 Michael Backes，89 篇论文，24 位合作者"`。

**⑨ 可访问真源（表格回退）**

画布下方提供可折叠「合作明细表」：`学者 | 发文量 | 主要合作者(前5) | 合著数`，可排序、可跳转学者页。这是关系图对屏幕阅读器/无法用鼠标用户的替代路径，也是技能 `chart` 域明确要求的 `Adjacency list/table`。

**⑩ 性能门槛**

技能规则：`≤100 节点 → SVG`，`101–500 → Canvas`，`>500 必须聚类/LOD 预聚合`。当前 36–60 节点留在 SVG 即可；若未来放开到全量，必须先在数据层做社区聚类（Louvain）再渲染。

---

## 5. 学者详情页增强

**当前**：`profile` + 统计 + `署名单位轨迹` + 主题 + 合作者 + 论文列表，模块齐全但层次平。

建议改为「**粘性身份卡 + Tabs 小组件 + 论文列表**」三段式：

1. **粘性身份卡**（滚动时吸顶，`top: 72px`）
   - 姓名 24px/700
   - **机构履历链**（活用 `author-institutions.json`）：`CISPA (2021–2026) · Saarland Univ. (2016–2020)` 13px，按时间倒序 —— 这是本站独有、其他网站没有的强价值点，当前只以"轨迹"平铺，建议提升为身份卡内的核心信息
   - 右侧：`在合作网络中定位` / `复制学者链接`
2. **4 列指标条**：总论文 `mono 20px` / 活跃年份 / 合作者数 / 合作机构数，下方紧跟**四大会分布堆叠条**（hover 显示具体篇数）
3. **Tabs（避免抽屉过长）**
   - `发文趋势`：11 年迷你柱，点柱筛选下方列表
   - `Top10 合作者`：横向条 + 篇数，点击原地切换该合作者的抽屉（带返回箭头）
   - `主题标签`：从标题/摘要提取的高频词（Fuzzing / Side-Channel / LLM Security / SGX），点击筛论文
4. **论文列表**：补**位次徽章**（`一作` / `末作` / `通讯`），复用 3.2 的展开卡片

---

## 6. 通用组件规范

| 组件 | 规范 |
| --- | --- |
| **Chip（方向/标签筛选）** | 一律 `<button aria-pressed="true|false">`；`min-height 36px`、`padding 8px 12px`、`radius 999px`；选中 `bg accent / text #fff`；计数 `12px mono`；键盘可选中、有可见焦点环 |
| **Badge（会议/奖项/方法）** | 会议用 2.1 语义色；奖项用金 `#B45309/#FFFBEB`；方法用中性 `--bg-subtle`；高度 20px、`12px/500`、`padding 0 8px` |
| **Button** | 主：`bg accent`、白字、`min-height 40px`；次：1px 边框透明底；文字按钮 `min-height 36px`；`disabled` 用 `opacity .5` + `cursor: not-allowed` |
| **表格（热力/合作明细）** | `th` sticky + `12px/600`，`td 12px mono` 数字右对齐，交替行底色，行 hover 高亮 |
| **空态 / 加载 / 错误** | 三态统一：空态含图标 + 一句解释 + 一个行动链接；加载用 skeleton 行；错误用 `--danger` 文字 + 重试按钮 |
| **焦点** | 全站 `:focus-visible` 统一 `--focus-ring`（2px 周长、3:1 对比）；sticky 顶栏配 `scroll-padding-top: 80px` 防遮焦点（技能 `focus-not-obscured`） |
| **图标** | 全部用 `assets/icons/*.svg`（已有 10 个）；补 `sun.svg`/`moon.svg` 替换 `☾/☼` 字符；统一 `viewBox 24×24`、尺寸 16/20 两档 |

---

## 7. 深色模式补全

- 把全部硬编码色 token 化：`#fff`×16、`#bfdbfe`×7、`#334155`、`#64748b`、`#dbeafe`、`#fcd34d`
- 深色值建议（延续当前暖灰底，避免纯黑）：

```css
html[data-theme="dark"] {
  --bg-canvas: #14181A;  --bg-surface: #1C2224;  --bg-subtle: #232A2D;
  --text-primary: #E6EDEA; --text-secondary: #AEB9B4; --text-muted: #8C9893;
  --accent: #9FBFAF; --border: #33403B; --border-subtle: #2A3431;
  --success: #6EE7B7; --danger: #FCA5A5;
  color-scheme: dark;
}
```

- 为 5 个零覆盖组件补 dark 规则：`paper-card`（边框/底色/标题色）、`heatmap`（网格线与格底色阶）、`profile-stats`、`scholar-card`、`lineage-chart`（画布底、`net-hub-circle` 描边、`net-node-label` 色）
- **四大会胶囊在深色下重映射**（浅色语义色在深底上会刺眼）：例如 S&P → `#1E3A8A` bg / `#BFDBFE` text

---

## 8. WCAG 2.2 验收清单

- [ ] 正文对比度 ≥ 4.5:1（当前主色均通过，需修正陶土/绿/紫）
- [ ] 控件边界对比度 ≥ 3:1（`--border` 升至 `#CBD5E1`，勿再用 `#deded8`）
- [ ] 所有 chip/badge 有 `aria-pressed` / 语义角色
- [ ] 焦点环 2px 可见，且不被 sticky 顶栏遮挡（`scroll-padding-top`）
- [ ] 关系图：可键盘遍历、有邻接表回退、不只靠颜色编码
- [ ] 触控目标 ≥ 24px（网页最低），舒适值 36–44px
- [ ] `prefers-reduced-motion` 覆盖网络图过渡与卡片动效
- [ ] 深色/浅色双模式逐页目视验证
- [ ] 375 / 768 / 1024 / 1440 四档无横向滚动

---

## 9. 实施优先级

| 优先级 | 内容 | 影响 | 预计工时 |
| --- | --- | --- | --- |
| **P0-1** | 字体三段式替换（拉丁无衬线 + 中文无衬线 + 等宽数字） | 观感提升最大，一次改动全站生效 | 0.5 天 |
| **P0-2** | 合并三个 `:root` 为单一 token 层，统一 5 套强调色为 1 主色 + 1 金 | 消除"配色杂"的廉价感 | 0.5 天 |
| **P0-3** | 对比度修正（陶土/绿/紫/border）+ 10/11px 字号上调 | 可访问性达标 | 0.5 天 |
| **P0-4** | chips `aria-pressed` + 触控高度 + `cursor:pointer` 补齐 | 技能 Critical 项 | 0.5 天 |
| **P1-1** | 网络图：单 SVG + keyed diff + 曲线边 + spotlight + zoom/pan | **解决"转换生硬/可读性差"主线** | 2–3 天 |
| **P1-2** | 网络图：LOD 标签 + 机构↔学者语义缩放 + 面包屑 + 采样控件 | 同上 | 2 天 |
| **P1-3** | 论文库卡片的展开态（摘要/作者-单位/快捷动作） | 列表可读性 | 1 天 |
| **P2-1** | 学者页粘性身份卡 + 机构履历链 + Tabs | 核心差异化价值 | 1.5 天 |
| **P2-2** | 网络图键盘可达 + 邻接表回退 | a11y 强制项 | 1 天 |
| **P2-3** | 深色模式补全（硬编码 token 化 + 5 组件） | 双模式一致性 | 1 天 |
| **P3** | 骨架屏、三态统一、动效打磨、图标替换 | 精致度 | 1–1.5 天 |

**建议顺序**：先做 P0（半天内即可看到全站观感质变），再做 P1-1/P1-2（用户点名的合作网络），其余按序。

---

## 10. 附：关键改动位置速查

| 文件 | 行号 | 改什么 |
| --- | --- | --- |
| `site/styles.css` | L5 / L765 / L937 | 三个 `:root` → 合并为 1 个 |
| `site/styles.css` | L33–L34 | `--font-sans` 宋体 → 三段式字族 |
| `site/styles.css` | L407 | `.paper-title` 16px → 17px |
| `site/styles.css` | L670 | `.pd-abstract` 硬编码 `#334155` → token |
| `site/styles.css` | L462–L470 | `.chip` → `min-height 36px` + pressed 视觉 |
| `site/styles.css` | L1059–L1090 | 深色块 → 补 token 与组件规则 |
| `site/app.js` | L849–L853 | `NETWORK_SIZES` → 增加阈值/节点数控件 |
| `site/app.js` | L995–L1059 | `renderForceNetwork` → 单 SVG + keyed diff |
| `site/app.js` | L1019–L1035 | `<line>` → `<path>` + spotlight + LOD 标签 |
| `site/app.js` | L1061–L1120 | `renderEgoNetwork` → 复用同一渲染管线 |
| `site/app.js` | L875–L882 | 方向 chips → `aria-pressed` |
| `site/preferences.js` | L121 | `☾/☼` → SVG 图标 |
| `site/library.html` | L31–L61 | 工具条 → 可删除筛选 chip + 40px 控件 |
