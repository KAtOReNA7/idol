# 2026 年 12 月 14 日 · 中间宽度、分栏与可点区域

本机 Windows 生产构建，Codex 内置浏览器。先在 Figma 核对原设计和对应素材，补齐中间宽度与键盘状态，再对照网页。保留各团原图和各自的版式。未发布到正式站。

[按团和批次核对](../evidence/20261213-review/responsive.csv) · [实际宽度、故障数、逐项 Figma 节点](../evidence/20261213-review/responsive.json) · [匿名实测页](../../../apps/idol-site/tests/browser/artist-responsive.mjs) · [样式区间回归](../../../apps/idol-site/tests/artist-responsive-ranges.test.cjs)

## 哪些页面之前难用

| 访问场景 | 原来遇到的问题 | 现在能核对的结果 |
| --- | --- | --- |
| UNIS 首页看《SWICY》 | 视口 700、正文 685 像素时，文字列宽 0，「查看发行」变成 0 × 105 | 文字列宽 136，按钮 73 × 44，键盘焦点有浅黄描边。39 个宽度中有 7 个文字溢出，修后为 0 |
| UNIS 首页、成员页、10 张发行及时间轴 | 两套尺寸切换时，页首、栏目标题或页尾可能都不显示。成员和发行介绍有时被挤没 | 22 页各查 32 宽，66 项异常降到 0。陈贤珠第二张原图实开 720 × 720，Escape 后回原入口 |
| UNIS 页尾回索引 | 团标占据链接的点击范围 | 11 宽各查三项，每项取九点，命中 255 / 297 提高到 297 / 297。另查首页、成员、陈贤珠、作品、《SWICY》与时间轴，66 / 66 的键盘焦点可见，1,782 个采样点都落在各自控件 |
| KISS OF LIFE 回团体索引 | 桌面标题截走索引链接的鼠标命中 | 320、390、1440、2048、2560 各取十五点，30 / 75 提高到 75 / 75。五档的标题及链接矩形不变 |
| GENBLUE 首页和王心茗资料卡 | 320、768、1051 等宽度出现栏内溢出，个人页还撑宽整页 | 首页和个人页各测 24 档。栏内溢出分别从 7 和 15 降到 0，个人页整页溢出从 11 到 0。768 像素下实开 10667 × 6000 资料卡，Escape 后回焦 |
| BADVILLAIN、MEOVV 和 BABYMONSTER | 分栏切换时资料不可读、返回成员库入口消失或首页介绍栏归零 | 针对临界宽度，原来三团分别 13、5、1 项异常，修后均为 0 |
| 拖动窗口浏览成员和 MV | XG 和 BABYMONSTER 成员名录在两档之间突然变成七列。XG、aespa 和 KISS OF LIFE 作品目录会短暂出现三列 | 临界值前、中、后，名录列数由 2、7、4 调为 2、4、4，目录由 1、3、2 调为 1、2、2 |

点击区域命中来自浏览器在控件内多点检查最上层元素，实际点击与跳转另外在[团体索引返回](20261214-group-index-return.md)和发行回归中跟踪。各批有重叠，不能把样本相加当成页面数。

## 核查范围

1. 50 团共 1,060 个不同入口，含栏目、成员和发行详情。每个入口各测 13 宽，合计 13,780 对，GENBLUE 48、UNIS 3，合计 51 项异常降至 0。视口目标为 320、390、600、700、768、820、912、1024、1051、1152、1201、1280 和 1440，实际媒体查询宽度及正文宽度前后逐项一致。ifeye 作品入口自动补上 MV 筛选。首批将该规范化误记为地址变更，允许这一个精确去向后，定向重跑其 16 页共 208 项并按原键替换。
2. 13 团 141 页另测 603 对宽度，包括两个整数断点之间的 CSS 像素。117 项异常降至 0。媒体查询读数前后相同，正文只有 BABYMONSTER 成员页在 720.68 处因滚动条由 721 降到 705，其余一致。列数另记录，不把列数变化计入故障总数。
3. 两版各实开 51 团首页，视口 2048 × 1152 和 2560 × 1440。50 团正文为 2033 或 2545，UDTT 备用页为 2048 或 2560。每版 102 / 102 能辨认团体，后退回原卡且键盘焦点可见。首屏图片未见加载失败或页面横溢。两版各有九处装饰 SVG 随版式伸缩，UNIS 三处、Kep1er 六处，未观察到人物失真。
4. 内置浏览器能设置视口及子页面尺寸，未能直接切换原生 80% 和 125% 缩放。未将小数宽度测试换算成这两档缩放结果。UDTT 原生稿和线上素材另见[专项检查](20261214-udtt-visitor.md)。

## 设计依据和复验

- KISS OF LIFE 沿用[桌面](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=180-1098)与[手机](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=180-1200)画板，补[返回链接默认与键盘状态](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1996-9775)四帧。
- UNIS 沿用[桌面成员](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=659-18849)、[手机成员](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=663-231)、[桌面发行](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1445-3830)与[手机发行](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1445-3850)。补[四档页尾](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1998-8478)八帧，[娜娜资料与发行分栏](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=2005-8510)六帧，以及精选发行[桌面焦点](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=2006-8486)和[手机焦点](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=2006-8507)。
- GENBLUE 对照[首页](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=851-1134)、[成员](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=851-1888)与[发行](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=851-2428)原图，补[五宽十五帧](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=2008-9722)，包括认识成员、王心茗资料卡和 COCOCO 关联作品。
- 其余改动沿用既有稿，分别核对 [BADVILLAIN 成员](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=434-2381)、[发行](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=434-3792)、[MEOVV 成员](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=252-2062)、[BABYMONSTER 首页](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=87-531)、[名录](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1678-1478)、[XG 名录](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1719-8302)及 [XG](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1719-2212)、[aespa](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1724-2494)、[KISS OF LIFE 作品目录](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1694-2184)。完整手机与桌面链接见证据文件。

开发者按[运行说明](../../../apps/idol-site/README.md)启动匿名服务，在内置浏览器打开 `/__qa/widths?mode=survey` 和 `/__qa/widths`。逐团按原入口、测试宽度和位置配对。重点手查 700 宽 UNIS 的《SWICY》按钮、768 宽 GENBLUE 的王心茗资料卡、1440 宽 KISS OF LIFE 的团体索引。正式发布获准后，再用正式地址核同一组控件和真实图片。

## 追加复验 · UNIS 脚本加载前的横向滚动

先前的整页检查在标题、数据和字体就绪后取数。此后在 390 宽的首次访问中，发现 18 个 UNIS 入口短暂多出 15 个像素。按[加载过程读数](../evidence/20261213-review/unis-initial-width.json)核对，滚动条出现后正文从 390 变到 375，装饰背景在测量与缩放前仍按原稿 390 显示。《WE UNIS》发行页和舞台目录均在题名出现后仍有一帧可以横向滚动。

单独限制页首装饰背景后，390 宽的问题消失。把客户端模块的响应延后，另外在 320 与 700 宽首次访问时复现了两条原宽横线。原稿装饰线宽分别为 350 和 1,328 像素。在 700 宽的发行页中，脚本介入前实际正文宽 685，装饰线从左侧 28 延伸至 1,356，多出 671 个像素。按现行 Figma 中每个图层所属的画板边界限制原始装饰线。页面内容、导航、按钮、键盘焦点均在装饰层外。

- [桌面背景](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=659-19307)、[上边线](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=659-19323)、[下边线](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=659-19350)和[手机背景](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=663-455)、[上边线](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=663-468)、[下边线](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=663-494)为发行页实例。复核 16 张可编辑画板的 16 个背景及 32 条原始线段，七类页面四种稿型引用 56 处线段，均保留原向量和画板。
- 第 97 与第 99 轮在同一台机器用内置浏览器初开七个地址，各取 320、390、700、1440 宽，高 820。初开 28 组中溢出由 11 组降到 0，320 宽 4 组和 700 宽 7 组。第 99 轮另跟踪发行、成员、舞台 6 次加载，脚本运行前后各次抽样均为 0。分开列实际正文宽度和整页溢出。装饰图自身边界大于屏幕、同时被外框正确裁切时，不计为页面溢出。
- [首屏与可操作区域测试](../../../apps/idol-site/tests/unis-editorial.test.cjs)先在改前代码复现这两处问题。补充检查和先前整页宽度测量的取样时机不同，数字不相加。
