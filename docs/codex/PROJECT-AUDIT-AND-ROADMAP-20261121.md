# Idol Lens 全项目复核与开发路线图

文件名沿用原项目入口。发布版本、当前分支和已交付增量统一见[当前状态](STATUS.md)。[本次工作与复验记录](worklogs/20261213-project-upgrade.md) · [历次审查与旧排期原文](https://github.com/KAtOReNA7/idol/blob/61180b5b7c9710b6d4ae79fa86f5304d05e86fe5/docs/codex/PROJECT-AUDIT-AND-ROADMAP-20261121.md)

## 工作顺序

| 顺序 | 访客遇到的情况 | 开发者的下一步与工具 | 怎样验收 |
| --- | --- | --- | --- |
| 1 | 点开作品，听到的是音轨，或只有歌词版、节选和外链 | 按下表区分版本。核发行方、节目页、视频 ID 和准确区间，在 Codex 内置浏览器对照站内播放器。多个来源只比较同一剪辑 | 身份、默认起播、最高档、两个递增时间、实际解码宽高、外跳和独立码率分开记录。没有取得解码数据就保持待验 |
| 2 | 连续点几首歌后，返回位置变了。加载失败时也可能不知道如何恢复 | 核实本轮作品按需加载、搜索、切换舞台、评分草稿、故障重试和原位返回。用[隔离预览与批测工具](../../apps/idol-site/README.md)对照实页，按入口失败重跑 | 手机和桌面核对同一张卡片、焦点、滚动差及原筛选。隔离数据覆盖 0 分、小数、清空、冲突和刷新读回。正式站不写测试分 |
| 3 | 手机上认不清人，或看到的是另一个时期的造型 | 依据[逐团清单](evidence/20261213-review/portraits.csv)核对发行方具名照片、原件与精确版本。先看原图，再用 Figma 及正式页面复核裁切、图注和照片下的本人入口 | 每一张标明适用作品、时期、来源和成员。本人原图能打开、关闭并回焦，旧图可找回，成员、评价和观看状态不丢 |
| 4 | 部分团的视觉辨识度弱，团内目录与详情的操作不一致 | 按 IVE、NewJeans、ADYA、W!TCHX、其余团体的顺序核官网、发行页与原件。在项目 Figma 中定位或补齐可编辑的桌面、手机和关键状态稿 | 比对 320、390、1440 和大屏的实页，检查团标、首屏、长页、成员照和字号。按真实视口说明差异，缩放另测 |
| 5 | 点卡等待和页面跳动会打断观看 | 在相同机器、构建工具、输入、缓存和页面宽度下交替测量。分别看团页静态脚本、请求、详情可用时间、失败恢复和返回 | 同时记录变快、变慢和未覆盖的场景。静态 gzip 体积与页面耗时各自列出。测量结果见[访问记录](worklogs/20261213-access.md) |

来源、照片、访问性能和回归可以并行。出现新的明确播放问题立即优先处理。每个可用改动由开发者完成源码、实测和交接。正式发布由曹瀚当次授权，发布后开发者按受影响页面复验，完成的飞书问题才在原文后标记。

## 观看版本的具体处理

| 作品 | 当前依据 | 可以做和仍需核实的事 |
| --- | --- | --- |
| EVERGLOW《Bon Bon Chocolat》 | [三个来源](evidence/20261213-playback/everglow-bon-bon-chocolat.json)分别为 Topic 专辑音轨、STONE MUSIC 官方 MV 和 M COUNTDOWN EP.611 | 开发版给 MV 单独的站内只读入口。核实原分所指前，维持旧音轨、六位成员和独立节目评分。实际播放需正式页另验 |
| W!TCHX《BLALA》 | 指定的官方歌词版，片长 201.361 秒，[v258 实播](evidence/20261213-review/live-playback.json)默认与手选均为 1080p | [第 17 项已解决](evidence/20261213-review/feishu-17.json)。保留独立的 Moving Mix 4K，两个版本不互代 |
| ADYA《Per》 | [v258 核对首发原片](evidence/20261213-review/live-playback.json)，片长 309.221 秒，含 S#3，默认 1080p、手选 2160p | 已通过。保留现有不同剪辑及其评分 |
| 四场电视节目 | [12 月 14 日补查](worklogs/20261214-broadcast-check.md)核过节目日期、曲目、音轨与可读线索，仍无同版站内最高画质通过记录 | 以[原分 P 和区间](worklogs/20261122-exact-stage-rights.md)核对新获完整来源。未确认剪辑时保留原绑定。不得低清起播，选档外跳也不能计通过 |
| 旧影像链接和团内目录 | [23 团来源和画稿](worklogs/20261214-editorial-sources.md)中 213 支沿用作品绑定，39 支只读。六团目录和 WOOAH 已审详情遇到读取故障，[主操作仍可进站内作品](evidence/20261213-review/editorial-offline.json) | [本机实播 39 支](worklogs/20261214-editorial-viewing.md)，六团末卡在进入与返回都读到 503 时三宽全过。发布后从旧链接和带筛选的目录进入，核对视频、节目、片段和返回位置。只读版本不借用另一支作品的评分，外站出处不当作播放入口 |
| 11 条其他现场 | [已核对发布者与 ID](worklogs/20261213-playback.md)，包括两条节选。[本机实播](evidence/20261213-review/development-playback.json)七条最高 2160p、四条 1080p | 获准发布后逐条核正式站的版本、仅供观看提示、进入与重试、关闭回焦、草稿保护和解码 |

四场节目为 IVE《CRUSH》2024-09-14 with MUSIC 第 2 分 P、tripleS ∞!《Password》TBS PLAYLIST、STAYC 日版《Teddy Bear》2023-05-01 Premium MelodiX! 的 18:05–21:13，以及 IVE 日版《ELEVEN》2022-10-14 MUSIC STATION。新舞台采用前遵循[身份和空分核对](STAGE-OWNER-PREFLIGHT.md)。已验收的《BILLIONAIRE》按[现行播放要求](PRD.md)复用既有结果。

## 哪些图片值得替换

[原表 194 个跨期位置](worklogs/20261214-portrait-inventory.md)按作品、视频、成员和发行证据复算，正式版本 128，接手时 136，本轮 194。早期[逐团候选清单](evidence/20261213-review/portraits.csv)保留发现问题时的原状。此次覆盖 6 团 11 支作品，61 个新来源、3 处重裁，27 处沿用原图。更新范围包括 tripleS《Hit the Floor》《Door》《Girls Never Die》、aespa《Beautiful Christmas》、i-dle 四支、PURPLE KISS《7HEAVEN》、Billlie《Patbingsu》及 EVERGLOW《Promise》。

1. 获准上线后优先按[逐人来源和裁切表](evidence/20261214-portraits/crops.csv)核对受影响的 91 个位置。抽查旧预览偏小的 Lynn、概念照《HANN》与[《Promise》图序和出处](evidence/20261214-portraits/promise-sources.md)。表外 SOOJIN 在《Last Dance》仍用明确标记的跨期照。没有同版证据时保留现状。
2. [两批轻量预览](worklogs/20261214-portrait-previews-2.md)覆盖 37 团 216 支作品的 809 处，卡片先用小图，点击可看原件。按[三宽逐页记录](evidence/20261214-portraits/preview-browser-combined.json)复查清晰度、关闭回焦和原图可用性。UDTT 四张受限图片仍按原投递范围处理。
3. [53 处补选](worklogs/20261214-attachment-review.md)仅供本人从名册添加成员。正式站已核六人的两种公开档案。待有获准的本人会话时核对实际补选卡、本人姓名及评分位置。除指定记录外不提交分数，不能把名册或个人档案用作出镜证据。

## 设计保留与重做范围

- 保留各团获准的独立风格和清楚可用的官方原件。IVE 首页继续用 IVE 团名、《LOVE DIVE》时期的 STARSHIP 六人照、学院造型、深蓝和银色，发行资料留在对应详情。UDTT 保留四人与陆雨婷分侧。共享导航、观看、评分和返回遵循同一套使用方式。
- [原矩阵](evidence/20261122-group-design-coverage/current-screen-matrix.json)有 429 个双宽组合。补计既有 aespa 目录和[新增 24 个双宽代表页面](evidence/20261213-review/design-representatives.json)，现有 **454 / 459**。新增 48 张画板和 336 个组件。MEOVV、LOONA、KISS OF LIFE、STAYC、NMIXX 的发行入口分别通往原图、MV 或官方来源，没有独立发行详情。若计划新增详情，先确定要承载的具体资料，再做两宽画稿。这里统计画稿覆盖，不能据此认定所有页面已上线验收。
- ifeye《r u ok?》STUDIO CHOOM 已有双宽节目稿和[返回复查](worklogs/20261214-artist-screen-return.md)。[空舞台局部](worklogs/20261214-empty-stage.md)和[评分局部](worklogs/20261214-score-recovery-browser.md)单独记录。[封面与播放操作](worklogs/20261214-cover-geometry.md)已有 348 张局部画板和 3,636 次三宽检查。[加载失败与重试](worklogs/20261214-player-status-browser.md)的 303 次操作均通过。发布后按变动清单检查实页，优先确认 39 处裁切、4 张更换的高清图、窄屏长标题与键盘焦点。封面检查不能代替实际解码。
- [使用体验待讨论](20261122-USABILITY-DISCUSSION.md)保留真实场景和取舍。以手机找专辑为例，正文 375 像素时，本站新读数中，作品页首张 MV 到首张专辑相距 IVE 11,248、tripleS 3,625、ILLIT 3,140 像素。[各页首项坐标](evidence/20261213-review/live-order.json)显示 IVE 仍需要长距离滚动。可在既有目录入口强化“发行”定位，或在滚动时保留快捷入口。先评估占用的屏幕空间，再做设计选择。

## 下一次发布的重点操作

1. 打开分享链接，在按钮出现时就操作。分别查[打开影像、关闭与快速重开](worklogs/20261214-first-action.md)、搜索时保留输入和登录回到原片。遇到[失效收藏](worklogs/20261214-missing-detail.md)时应能返回原目录。模拟断网和旧目录只在本地做。
2. 从 EVERGLOW《Bon Bon Chocolat》打开[两个独立播放器](worklogs/20261214-audio-presentation.md)，依次核专辑音源、只读 MV、舞台分。回到目录再选另一张卡。出现读数延迟时，先核对保存结果，不能把旧分带入另一版。
3. 从 WOOAH《woo!ah!》页底点 SORA 的照片，按 Esc 关闭，原按钮仍在同一位置。逐张核[九份高清图](worklogs/20261214-original-viewer.md)的尺寸与出处。对照[七团团标](worklogs/20261214-logo-loading.md)和[窄屏作品卡](worklogs/20261214-work-card-browser.md)，确认首屏稳定、版本名没有被截掉。

## 项目和工程边界

资料研究沿用[逐项决定](evidence/20261121-repository-and-routes/content-disposition.json)，10 项定向核验、81 项出现新证据再开、19 项取消必填。未知值、展示用 0、真实评分 0 和日期语义各自保留。

运行时与开发流程分别维护。换用新模型时，核实实际可用的连接器、权限和输入，不延续旧模型名称、已完成的分支清理、历史快照中的停工条件或临时登录限制。受限原件、历史提交和私人数据仍按[协作要求](../../AGENTS.md)处理。
