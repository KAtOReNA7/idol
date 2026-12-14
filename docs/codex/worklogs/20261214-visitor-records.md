# 2026-12-14 访客能看到哪些记录，哪些按钮可以使用

## 修改前的复查结果

在 Windows、Node.js 24.16.0 下，用 React 和 LinkeDOM 加载正式页面组件。团体和成员编号取自公开资料，作品、分数、观看状态、记忆点和备注均为合成值。匿名数据经过[正式公开投影](../../../apps/idol-site/lib/idol/public-catalog.ts)。未读取私人快照，未访问媒体或正式站，也未发送保存请求。

在 `apps/idol-site/` 中运行以下两份定向测试。修改前共 26 项，18 项通过，8 项失败，无跳过。失败数按测试项统计，一项可以遍历 51 团。此处记录故障复现时的结果，后续改动应保留这组对照。

```powershell
node --test --test-reporter=spec tests/visitor-home-actions.test.cjs tests/visitor-detail-records.test.cjs
```

### 四团首页的私人队列

[首页测试](../../../apps/idol-site/tests/visitor-home-actions.test.cjs)为每团提供三支作品，分别待看、看过待评分、已看且评分 9 分。匿名用户在首页看到以下按钮。逐个点击后，地址均进入本团 `?section=works&queue=…`，页面没有匹配作品可打开，只显示「个人观看记录仅本人可见」及「查看全部作品」。检查过相应样式，按钮有实际布局，未被隐藏。

| 入口 | 匿名可见但无法使用的按钮 | 实际队列 |
| --- | --- | --- |
| [BABYMONSTER](../../../apps/idol-site/components/artist-sample.tsx) | 我的待看、待看 1 支、再看一遍喜欢的 MV | `tonight`、`tonight`、`rewatch` |
| [XG 与 aespa](../../../apps/idol-site/components/expanded-artist.tsx) | 每团均有待看、高分重温、看过待评分 | `tonight`、`rewatch`、`unrated` |
| [KISS OF LIFE](../../../apps/idol-site/components/kiof-artist.tsx) | 接着发现 | `tonight` |

4 项匿名首页检查失败，共涉及 10 个按钮。使用合成本人身份逐一点击，10 个按钮都进入正确队列，且只显示相应的一支作品。另从 4 个旧的待看链接以访客身份直接进入，都能用「查看全部作品」回到三支公开作品。修改时需保留公开 MV 链接、本人筛选功能及直接进入旧链接时的权限边界。

### 51 团的作品、成员和舞台详情

[详情测试](../../../apps/idol-site/tests/visitor-detail-records.test.cjs)逐团渲染[作品详情](../../../apps/idol-site/components/catalog/work-detail.tsx)与[成员详情](../../../apps/idol-site/components/catalog/member-detail.tsx)。46 团用公开时期表的成员编号，ODD YOUTH、Geenius、HITGS、AtHeart 和 WOOAH 用本团公开编辑资料中的编号。作品统一使用合成编号，不据此推断真人出镜。另在模拟窗口 1100 × 800 下从普通首页入口按查询参数打开每团的三种详情，共 153 次。排除隐藏区、关闭的弹窗与脚本，并检查网页样式中的隐藏规则。

| 操作 | 修改前重复显示的内容 | 复现 |
| --- | --- | --- |
| 打开 `/?view=works&work=…` 查看成员卡 | 表现 0.0、造型 8.5 已列在卡上，[只读记录](../../../apps/idol-site/components/catalog/record-editor.tsx)又列一次。记忆点和评分备注也各出现两次 | 51 / 51 团 |
| 打开 `/?view=members&member=…` 查看个人备注 | 成员页和只读记录各输出一次同一条备注 | 51 / 51 团 |
| 在无舞台作品切至 `&video=stage` | 页头、播放器空态、视频图注及评分区反复提示没有舞台。空态已有「返回 MV」 | 51 / 51 团 |

上述三项加上两项成员分数都为空时的检查，共 4 项失败。空分卡片原有 4 个「未评分」，两种评分各应只出现一次。对照组中，51 团有舞台时能读到来源标题、频道、版本、发布日期及 0.0 分。缺片源或评分来源未确认时，保留历史零分及说明。仅有其他现场时，保留查看入口与仅供观看的说明。本人在单一成员与作品绑定下有评分入口，缺人、找不到成员、涉及多人或多部作品的历史记录都可读且不可误改。

### 「观看记录」实际搜索的内容

在模拟匿名首页点击[导航](../../../apps/idol-site/components/music-shell.tsx)的「观看记录」，进入 [`/?view=records`](../../../apps/idol-site/app/page.tsx)。标题显示「搜我的记录」，输入框显示「输入你记下的词句」。此时访客只能查看已获准展示的内容。

1. 合成作品标为「已观看」。搜索「已观看」得到 0 条。
2. 在作品点评、成员备注、评分记忆点和评分备注中分别放入共同词 `synthetic`，搜索该词得到 3 条。记忆点与评分备注同属一条成员评分记录。
3. 点击清除，恢复「输入关键词后显示匹配记录」，网址始终未附带关键词。

[检索逻辑](../../../apps/idol-site/lib/idol/personal-record-search.ts)仅匹配上述四种文字。数字分数和观看状态不参与匹配。作品库的观看状态筛选、偏好统计里的观看数量另有用途，应单独保留。改名时同步核对页面标题、输入框辅助标签、空态、详情返回名称和重载提示。搜索操作另行复现，未计入前述 26 项。

## 修改后同条件复测

用上面的同一条 Node 命令复跑，26 项全部通过，无跳过。四团首页的访客入口、旧链接、本人筛选和 51 团详情的重复、空分、零分、历史记录、仅供观看与多人绑定均按相同输入复核。

### Codex 内置浏览器

使用改过的 [app/page.tsx](../../../apps/idol-site/app/page.tsx)、实际导航和样式，加载合成目录。菜单、标题、作品与成员返回均为「搜索记录」，访客输入框读作「搜索公开记录」，本人输入框读作「搜索我的已保存记录」。访客数据经过公开投影，本人身份由本机测试组件提供。

| 验收范围 | 复跑参数 | 390 × 900 | 1280 × 900 |
| --- | --- | --- | --- |
| [名称检索](../../../apps/idol-site/tests/catalog-name-search-browser.entry.jsx)、作品库第二页返回、筛选清空与更新后零分 | `names` | 1 / 1 | 1 / 1 |
| [搜索记录](../../../apps/idol-site/tests/personal-record-search-browser.entry.jsx)的四类文字、同条去重、临时关键词、成员及作品焦点和草稿保护 | `records-public`、`records-owner` | 2 / 2 | 2 / 2 |
| [模块加载](../../../apps/idol-site/tests/catalog-module-browser.entry.jsx)、本人保存保护、直达目录、直达详情和过期混合编号 | `home`、`guards`、`direct-groups`、`direct-detail`、`mixed-ids` | 5 / 5 | 5 / 5 |
| 目录并行加载、返回时忽略迟到结果、首次 503 和超时后按原地址重载 | `parallel-index`、`back-pending`、`import-error`、`timeout` | 4 / 4 | 4 / 4 |

合计 24 / 24 通过。表中尺寸为浏览器内嵌页面的实际宽高，不作为设备视口、正式媒体播放或真人保存的验证。验收页模拟的唯一保存操作只在内存中返回未确认状态，断言不会重复提交、误跳或丢分。首次验收时合成服务未提供两张首页宣传图和一种字体。补入三项已批准的公开文件后，HTTP 回读均为 200，再跑两宽仍为 24 / 24。请求日志中只剩故障场景预设的两次 503。未开放静态目录或外部媒体。

从 `apps/idol-site/` 执行以下命令，使用[构建脚本](../../../apps/idol-site/tests/catalog-module-browser-build.mjs)和[本机服务](../../../apps/idol-site/tests/catalog-module-browser-server.py)复跑。

```powershell
$out = Join-Path ([System.IO.Path]::GetTempPath()) ("idol-records-" + [guid]::NewGuid())
node tests/catalog-module-browser-build.mjs $out
python (Join-Path $out 'server.py') --directory $out --port 4173
```

只在 Codex 内置浏览器打开 [390 页](http://127.0.0.1:4173/viewer-390.html)和 [1280 页](http://127.0.0.1:4173/viewer-1280.html)。默认逐项执行，标题显示通过数，页面末尾的 `#results` 列出每一步结果。地址后加 `?case=records-public` 等单个参数可独立重跑失败项。故障注入场景按本次运行编号区分，两个宽度可同时运行，约 30 秒后才出现预期超时。测试结束关闭测试页和本机服务。

## 设计与实站验收

本轮在同一项目文件中核对以下局部。节点下均有可编辑的桌面稿与手机稿，示例评分和笔记使用合成值。

| 页面或状态 | 画板与改动 |
| --- | --- |
| 访客首页 | [四团首页](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1824-3381)移除十个仅本人能用的队列入口，公开作品仍可打开，已登录本人仍能筛选 |
| 详情、记录搜索 | [只读详情和检索](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1825-3381)合并重复的表现、造型、记忆点及备注。检索入口改为「搜索记录」，按访问身份标明搜索范围 |
| 成员档案 | [照片出处](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1896-4441)保留来源、历史时期和查看原图。[单项零分](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1901-4555)明确综合分和单项的区别 |
| 舞台及观看按钮 | [UDTT 按钮](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1902-4495)区分站内观看及本人可评状态。[舞台版本](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1915-4495)保留节目、语言和片段范围。没有主舞台的情况另看[37 团空态](20261214-empty-stage.md) |

[公开入口明细](../evidence/20261213-review/visitor-actions.csv)和 [UDTT 三宽按钮](../evidence/20261213-review/udtt-actions.json)按各自输入核对。后续又补做[切换手帐](20261214-notebook-isolation.md)，覆盖旧关键词与迟到回执。以上本机检查没有发布正式站、写入真人分数或测量视频解码。
