# Idol Lens 当前状态

这里维护线上版本、开发增量和下一步。查需求看[现行 PRD](PRD.md)，查操作看[正式工程说明](../../apps/idol-site/README.md)，查优先级看[开发路线图](PROJECT-AUDIT-AND-ROADMAP-20261121.md)。每次接续先比较工作树和远端，发布后以 Sites 和对应的成功回执更新本页。

| 范围 | 可复核的状态 |
| --- | --- |
| 正式站 | [v258](https://idol-lens-private.wuke40758.chatgpt.site) · [发布回执](evidence/20261123-v258/publication.json) · [该版正式验收](worklogs/20261123-v258-release.md)。应用提交 `69b72fed`。公开浏览，编辑和私人导出需 owner 身份。 |
| 验收版 | GitHub `main` 保留 `0e77838a`。[已归档分支和恢复方式](evidence/20261121-repository-and-routes/github-consolidation.json) |
| 开发分支 | `codex/project-optimization-20261121`。本轮应用改动截至 `79b9586f`，最新专项验收工具为 `3447f539`。下列增量尚未发布，详见[全项目复核与升级](worklogs/20261213-project-upgrade.md)。 |

## 正式站已核对的范围

12 月 13 日确认线上仍在提供《DRIP》发行详情和返回、XG 作品与舞台分享、Kep1er《Sugar Rush》九张同期照所在的版本。用 Codex 内置浏览器在 390、1440 像素视口实开 51 团的 100 个入口。96 个同页展示 MV 和专辑，另有 4 个单类目录。两宽共 200 次检查通过。[首项位置及顺序](evidence/20261213-review/live-order.json) · [UDTT 原生 20 条路径的双宽结果](evidence/20261213-review/live-udtt.json)

12 月 14 日[正式站实播七条](evidence/20261213-review/live-playback.json)。W!TCHX《BLALA》指定歌词版默认和手选均为 1920 × 1080，ADYA《Per》首发含 S#3 由 1920 × 1080 手选至 3840 × 2160。核对 W!TCHX 首页、五人照片、歌词版、返回、既有本人验收与本机模拟保存后，在飞书原第 17 项末尾标记「已解决」。修订 1219 读回 29/29，其余原文和 40 张图片保留。[回读与双宽复验](evidence/20261213-review/feishu-17.json)。本轮未向正式站写入评分。

另核对 UDTT 原生页的 320 像素路径，三宽合计 60 次。抽查无主舞台的五首作品共 15 次，LOONA《LUMINOUS》两种手机宽度确有横向溢出。[正式窄屏与空舞台](evidence/20261213-review/live-narrow-and-stages.json) · [六人公开档案双宽 24 次](evidence/20261214-portraits/live-attachment-profiles.json)。这批档案不能证明作品出镜或本人名册补选已验。

## 开发分支已有、正式站待验

- [aespa 作品目录](worklogs/20261123-aespa-work-directory.md)覆盖 36 支 MV、22 场演出及零分显示。[原生搜索返回](worklogs/20261123-native-search-return.md)处理查询参数顺序不同的链接。
- XG 补齐[五张节目封面](worklogs/20261123-xg-stage-covers.md)，按[名录双宽画稿](evidence/20261123-v258/xg-member-directory-design.json)接入七位成员。tripleS《Invincible》已换成[八张同期图](worklogs/20261123-triples-invincible.md)。
- 作品详情按需加载。[三团同一 MV 复测](worklogs/20261214-public-journeys.md#第-101-轮计时)中，点击到播放按钮可用的时间中位数在 390 像素由 397.00 降至 103.30 毫秒，在 1440 像素由 391.95 降至 90.20 毫秒。仅代表本机热缓存，不含视频起播。进入失败时可重新加载或返回，列表支持连续进入不同作品后回到原位置。另有 TRACER 中文名搜索、BEWAVE 来源链接换行，以及 Hearts2Hearts 与 MEOVV 的首页标题修复。[访问与构建](worklogs/20261213-access.md) · [功能、回归与批量续跑](worklogs/20261213-view-contracts.md)
- 11 条 YouTube 其他现场改为站内只读观看。EVERGLOW《Bon Bon Chocolat》将 STONE MUSIC 官方 MV 与旧音轨分开，保留六人和旧评分绑定。Rocket Punch 两条标题已校正。舞台校验拒绝混用视频和时间区间。[来源、标题与播放核查](worklogs/20261213-playback.md) · [音源、官方 MV 和舞台的评分归属](worklogs/20261214-audio-presentation.md) · [本机实播十二条](evidence/20261213-review/development-playback.json)
- [旧影像链接](worklogs/20261214-editorial-viewing.md)复核 23 团 252 支上传。384 组对照中，首个观看操作外跳从 312 组降到 0。十团 40 处只读入口对应 39 支上传，本机都已取得静音起播和手选最高档的解码读数。其中一支与 11 条其他现场重合。六团目录在进入和返回都读到 503 时，三宽 72 次仍能回到末张卡。
- [刚看到按钮就操作](worklogs/20261214-first-action.md)的 40 处影像在三个视口均可首次打开。脚本延迟时，导航、输入与登录回跳 20 项通过。[成员和旧链接](worklogs/20261214-initial-routes.md)的 593 个输入中误选首页从 351 降到 0。[缺少详情时](worklogs/20261214-missing-detail.md)可以回原筛选，作品恢复后可继续查看。
- [最新匿名浏览](evidence/20261213-review/public-journeys-102.json)覆盖 320、390、1440 像素，每宽 3,742 项，重试后共 11,226 项通过。并行首轮 UNIS 有 4 次超时，三个原批次都恢复已完成的 11 团，仅重查该团。另开服务逐宽核对 156 项全过。每宽 607 条有效作品及原入口返回，含 606 支 MV 与 1 条专辑音源，527 支有主舞台，80 支[无主舞台](worklogs/20261214-empty-stage.md)。受限的 UDTT 只在本机全站批次检查通用作品与成员，原生动作见[独立合成检查](worklogs/20261214-udtt-visitor.md)。
- [返回团体索引](worklogs/20261214-group-index-return.md)保留原筛选和键盘焦点，三宽可见或折叠的 206 个链接全过。[不同宽度实测](worklogs/20261214-responsive.md)覆盖 50 团 1,060 页、13 种视口及 603 个额外临界宽度组合。UNIS 页脚和 KISS OF LIFE 索引链接可点区域已复核。未直接测浏览器 80% 和 125% 缩放。
- [同一发行的多个入口](worklogs/20261214-release-return.md)在每宽 868 处中准确回焦从 82 处升至 868 处，资料读取持续失败时仍可点击的 547 处均能连续返回。[UDTT 连看两张发行](evidence/20261213-review/udtt-history.json)与团内目录切换三宽 6 项全过。[15 团首页图位](worklogs/20261214-home-photos.md)在加载期间变化的 56 处降至 0。[慢图与字体](worklogs/20261214-loading-controls.md)下，24 组连续后退从 13 组通过提升至全部通过。
- [作品卡](worklogs/20261214-work-card-browser.md)在作品库及公共团页核对 3,642 组，两个手机宽度的版本文字都可完整读到。[封面与播放页](worklogs/20261214-cover-geometry.md)纠正 18 团共 39 张目录、团内及只读封面的裁切。播放页另换入 4 张同源高清图。整图仍可点，播放按钮放在下方。[播放器加载失败](worklogs/20261214-player-status-browser.md)的 303 项恢复测试通过。[团标到达时](worklogs/20261214-logo-loading.md)相邻内容最大位移从 65.72 像素降到 0。
- 四团访客首页撤下仅本人能用的队列。作品、成员和团体详情减少重复记录，[搜索记录](worklogs/20261214-visitor-records.md)按身份区分公开和本人可见内容。编辑中换片可回原版本，丢回执可核对原操作。[51 团评分恢复及换片](evidence/20261213-review/score-checks.json) · [跨手帐切换](worklogs/20261214-notebook-isolation.md) · [管理与备份目录](worklogs/20261214-management.md) · [造型图续传](worklogs/20261214-photo-import.md)
- 原表 194 个跨期位置在本机分别按三个版本核对。v258 对应提交有依据的 128 处，接手时 136 处，开发版 194 处。表外 SOOJIN《Last Dance》仍标跨期。另为 37 团 216 支作品的 809 个位置采用轻量预览。保留全尺寸原图和出处。[三版证据](worklogs/20261214-portrait-inventory.md) · [两批预览](worklogs/20261214-portrait-previews-2.md)
- [九份 WOOAH 和 aespa 高清图](worklogs/20261214-wooah-aespa-originals.md)按需读取，同一构建展开包减少约 35.24 MiB。预览留在站内。本机使用与交付一致的文件范围核过 36 次请求，[打开和关闭原图](worklogs/20261214-original-viewer.md)三宽 27 次都回到同一位置。
- Figma 双宽代表页面已覆盖 454 / 459 个组合。余下五团无独立发行详情，现有入口见[逐项矩阵](evidence/20261213-review/design-representatives.json)。另核[评分与保存局部](evidence/20261213-review/score-layout.json)和[空舞台局部](evidence/20261213-review/empty-stage-design.json)，不计入整页数量。
- 正式工程与旧沙盒分别升级依赖，PR 增加 Linux 全套回归。Windows 和 Ubuntu 的 54 个客户端入口逐项相同，51 个团页中 48 个静态脚本体积下降。[第 101 轮禁缓存测量](worklogs/20261214-public-journeys.md#第-101-轮计时)中，50 团首页的脚本传输量中位数减少 31.36%，首页可用时间未见一致改善。[UDTT 公开备用入口](worklogs/20261214-public-journeys.md#udtt-公开备用入口的两轮补测)两轮手机中位时间增加，原生页另验。[构建对照](worklogs/20261213-access.md) · [新机检出](worklogs/20261214-fresh-clone.md)。[批量验收](../../apps/idol-site/README.md#综合浏览批次的恢复)支持从原链接继续和离线核对回执。Windows 102 和 Ubuntu 28 的生产构建及全套回归均通过，各 14 项因指定原件或独立准入材料缺失跳过，ESLint 各 137 条警告。[工程结果及限制](worklogs/20261213-project-upgrade.md#工程结果及限制)

## 接下来由谁做

1. 开发者按[路线图](PROJECT-AUDIT-AND-ROADMAP-20261121.md)优先处理影响观看和评分的问题。[四场日本节目](worklogs/20261214-broadcast-check.md)未确认可在站内用最高画质播放的同版来源。保留原绑定。有新证据再复核。私人舞台预检在连接器目录可见，等真实已审小批次准备好后按[协议](STAGE-OWNER-PREFLIGHT.md)核本人读取。
2. 曹瀚决定[仍有取舍的使用体验](20261122-USABILITY-DISCUSSION.md)和是否发布。获得当次授权后，由开发者核部署及访问权限，复测改动的入口、本人评分、图片与实际播放，更新飞书和本页发布行。正式站未复验的改动不得算线上解决。
3. 开发者在获准发布后按[逐人浏览记录](evidence/20261214-portraits/browser.json)核对 91 个位置的原图和回焦，其中改过的 64 处另见[裁切与出处](evidence/20261214-portraits/crops.csv)。另核有权访问的[53 处本人补选](worklogs/20261214-attachment-review.md)，不写测试分数。

[11 月各版本的完整状态记录](https://github.com/KAtOReNA7/idol/blob/61180b5b7c9710b6d4ae79fa86f5304d05e86fe5/docs/codex/STATUS.md)供追溯，单版结果以各自的回执为准。
