# 2026-12-14 旧影像链接与目录卡

[来源与地址](../evidence/20261213-review/editorial-sources.json)和[画板索引](../evidence/20261213-review/editorial-design.json)按 YouTube 上传编号关联。证据限公开资料、匿名静态输出、内存路由和既有 Figma 回读。播放、画质、私人保存及正式站结果另验。

## 从旧地址复查

23 团共 252 支、217 个地址、515 个位置。首批 37 支只读，后续 215 支中有 213 支沿用已绑定的作品与舞台，另两支只读。合计 **39 支只读、40 个入口**。38 支有同编号公开 oEmbed 回执，ODD YOUTH《Best Friendz》沿用只读 Live Clip，演唱语种待核。IVE《HEYA》为 KBS 240503。Billlie《SNAP》在文秀雅与金施允两页共用一支。

- 在 `details` 查旧地址和作品编号。88 个已绑定详情的 `workHref` 解码后均返回原详情。最初四团 46 条的 `initialDirectory` 是初查时记录的目录地址。以 tripleS《Girls Never Die》为例，同一作品的 MV 与 M COUNTDOWN EP.843 分别核对 `kind` 和上传编号。
- 在 `directory.pages` 查原页，依次按 `videoIds` 到 `directory.videos` 查作品。六团 89 页共 387 卡、125 支，封面和文字分计 774 次操作。静态结果中读取失败时的外站操作从 774 降至 0，89 页保留重试，另外三态逐项相同。EVERGLOW《Bon Bon Chocolat》原记录归专辑音源，另一支官方 MV 只读。
- [AtHeart 与 W!TCHX 已审补录](20261122-editorial-work-handoff.md)沿用站内转接，保留待命和失败状态，返回 MV 目录时保留筛选和搜索。两支补录与 SBS 官方节目对照均单列。

## 从画板复查

1440、390、320 各 136 张，共 408 张。[首批 37 支](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1975-8442)含 111 张入口和 12 张状态。[IVE 等六团](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1979-8469)共 76 支、228 张入口。[ifeye、izna 和 Billlie](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1981-8442)含 39 张 MV、6 张成员入口和 12 张状态。目录另六团复用[双宽原稿](../evidence/20261122-group-design-coverage/current-screen-matrix.json)和[三宽重试参考](../evidence/20261213-review/initial-route-design.json)。各节点链接见 `nodeLinks`。

后续由主控按清单复查旧链接、播放与返回。验证时先对团体和上传编号，再查作品或只读入口，返回后复核原详情、目录筛选或发行页。
