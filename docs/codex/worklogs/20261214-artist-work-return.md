# 2026-12-14 · 从作品详情回到团页原链接

在团体首页或团内目录打开作品，再点详情里的「返回」。390 像素下对齐的 100 条路径，**原位返回从 26 条提升到 100 条**。原先 43 团共 74 条丢失焦点，72 条落到页面正文（`BODY`），2 条落到其他链接。若同页多处指向同一作品，选第二个链接的 54 条中原先只有 2 条通过，现在全部通过。

[逐条证据与画板映射](../evidence/20261213-review/artist-work-return.json)来自 Codex 内置浏览器和本机公开合成目录。轮次为本地批次号。本批只验团页进入作品再返回，未发布、未在正式站复验、未播放或保存私人内容。《BILLIONAIRE》未纳入。本机缺少 UDTT 受限原件，其原生路径仍待验。

## 怎样配对

第 29 轮 100 次中，96 次取得完整返回读数，24 次通过、72 次丢焦。保留这 96 次。其余 4 次只取相同请求路径和 390 像素下的首次完整补测。ifeye 与 izna 目录等待入口超时，用第 30 轮键盘结果。NewJeans 目录离开前未满足入口条件，用第 31 轮键盘结果。ifeye 首页键盘操作超时，用第 31 轮指针结果，修复后也取指针。其余补测不替换已有结果。

按请求路径、操作方式、视口宽、目标完整链接、同链接序号与第 37 轮逐一配对，共 99 条键盘、1 条指针，正文宽均为 375 px。首页 8/50 → 50/50，目录 18/50 → 50/50。5 条路径两批的出发坐标不同，均以各自离开前为基准。第 37 轮配对的 100 条，返回后的滚动和链接顶部变化均为 0 px。

## 第 37 轮独立复验

[团页脚本](../../../apps/idol-site/tests/browser/artist-work-return.mjs)逐页选择实际链接，优先点同目标的第二处。进入后核对作品、MV 或舞台版本及返回地址。等页面停稳，再检查原控件、同目标序号、焦点和可见性。滚动位置与控件顶部的偏差各限 4 px。三档视口宽为 320、390、1440 px，常规团页实测正文宽为 305、375、1425 px。各批有重复路径，上述 100 对取自下表前两组。

| 入口与操作 | 通过 | 最大滚动偏差 | 最大控件顶部偏差 |
| --- | ---: | ---: | ---: |
| 50 团首页和目录，键盘 | 300/300 | 1 px | 1 px |
| BADVILLAIN、Billlie、GENBLUE、ifeye、IVE、NewJeans、UNIS 首页和目录，指针 | 42/42 | 0 px | 0 px |
| Cherry Bullet、EVERGLOW、fromis_9、IZ*ONE、Rocket Punch、Weeekly 舞台目录，键盘 | 18/18 | 0 px | 0 px |
| 5 个指定入口，键盘和指针各跑三宽 | 30/30 | 0 px | 0 px |

只有 izna 的 1440 px 首页和目录出现 1 px 变化。指定入口分别选 NewJeans《Supernatural》搜索页、UNIS《SUPERWOMAN》舞台搜索页、tripleS 和 IVE 的发行页、IVE 首页。使用最后一个同目标控件，IVE 首页是第 4 个。UNIS 的 6 次先从舞台切到同一作品的 MV，再返回原舞台链接。GENBLUE 另在 MV 筛选页复跑两种操作和三宽，第 29 轮 6 次均保持位置但丢焦，第 37 轮 6 次均通过。

## 两类位置偏移

[返回处理](../../../apps/idol-site/components/artist-work-return.ts)记录原页面、完整链接、同目标数量及序号。只有从对应作品回到同一条浏览历史时才恢复。目录迟到并替换控件时可重新定位，用户开始操作时停止。焦点恢复不主动滚页，[滚动处理](../../../apps/idol-site/components/use-artist-scroll.ts)单独恢复阅读位置。

- **图片尚未载入。** 第 32 轮 390 px 返回时，[Billlie](../../../apps/idol-site/components/candidate/billlie-figma-design.css) 首页《RING X RING》缩略图收成 0 × 0，目标上移 78 px。[NewJeans](../../../apps/idol-site/components/candidate/newjeans-design.tsx) 目录中《Hurt》和三版《Hype Boy》各出现两次，8 处图片高度归零，链接顶部从 103 变成 −668 px。第 34 轮为 Billlie 预留 16∶9 缩略图，NewJeans 按同源封面尺寸占位。返回时这 9 处均未解码，图片框尺寸与原链接位置均保持不变。
- **字体载入后滚动。** 第 35 轮 Billlie 桌面目录 6 次均已回焦，页面滚动从 188 变成 171 px，链接顶部从 556 变成 574 px。对照 5 个样式变体，原样出现偏移，其余 4 个在最后一帧恢复。保留原字体，仅让目录标题 `h2` 退出浏览器滚动锚定。第 37 轮同入口 6 次均保持 188 和 556 px。

沿用 [Billlie 原稿一](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=600-1108)、[原稿二](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=600-1231)与 [NewJeans 原稿一](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=486-2151)、[原稿二](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=486-2400)。[本批局部画板](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1961-8442)回读 33 板、138 个文字节点，18 个实图状态、15 个等待状态。三宽下 Billlie 缩略图分别为 96 × 54、112 × 63、240 × 135 px。NewJeans 用《Hurt》核三宽，未解码和已载入尺寸一致。Billlie 三宽首读均已解码，等待状态另见上面的 390 px 返程记录。

## 接续与验收

开发者按[本机说明](../../../apps/idol-site/README.md)启动隔离预览和匿名检查服务。在 Codex 内置浏览器会话导入上方团页脚本，调用 `run(iab, directory, options)`。输出目录放仓库外，`origin` 指向匿名检查服务，`widths` 传 `[320,390,1440]`。默认跑 50 团两条键盘路径。指针组指定 `method: 'pointer'` 和证据中 `round37.pointer.groups`。舞台组使用 `round37.stage.groups`、`paths: ['?section=works&format=stage']`、`preferStage: true`。相同服务和选项可续跑，更换服务或构建后另选目录。搜索、发行及指定按钮按 `strict` 中的路径和序号单独核对。

曹瀚授权发布后，由开发者在正式站按上述条件复验，补齐 UDTT 原生首页与目录。逐项保留失败路径、宽度、操作方式和偏差，线上结果与本批分列。
