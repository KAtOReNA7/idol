# 15 团首页的图片到达后，页面留在原处

此项针对照片、字标及封面加载造成的位移。先用 Geenius 的真实发行链接复现，再横查每个可在本机打开的团体首页。保留已确认的最终视觉、原图地址、版本关系、图片优先级和失败重试。

## 从《Voyage》发行链接发现的问题

320 像素视口实得 305 像素正文。访客看到「2024 单曲发行 ↗」后打开详情再后退，页面还在纵向 221 像素处，焦点也在原链接上。链接本身的顶边却从 398 变到 552。

在 Codex 内置浏览器的独立本机匿名服务上，将团照响应延后 1.3 秒，《Voyage》封面延后 2.6 秒。320 宽时，团照和封面最初都是零高度。团照出现后占 341.36 像素，封面又占 153.38 像素。访客刚准备点发行时，按钮已经移到了别处。桌面两图并排，封面仍会单独挤动右栏的链接。

[HOMe 的五人照](https://www.geeniushome.com/geenius)在站内使用 1278 × 1600 的预览。[《Voyage》官方 MV](https://www.youtube.com/watch?v=KnoZi2E7RDw)沿用 1280 × 720 原版封面。先对照 Figma 的[桌面](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1425-3629)和[手机](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1425-3645)图层，再给页面第一份 HTML 写入两幅图的真实宽高，实际显示尺寸继续由原有样式决定。

## 横查和修复

逐团核对公开素材与 30 张既有首页稿。用[112 幅加载前和加载后局部稿](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=2015-8488)检查 56 组图位。每组对应同一团体、原图、出现序号和宽度。包含 IVE 的页眉及团名旁字标、PURPLE KISS 的倾斜团照及海报、tripleS 矢量字标。KATSEYE 用[官网六人合照](https://www.katseye.world/story-of-katseye/)的原文件生成 Figma 预览，PURPLE KISS 字标沿用页面的反色显示。局部稿没有覆盖原来的整页画板。

- 给 ADYA、AtHeart、Candy Shop、Geenius、HITGS、ILLIT、KATSEYE、PURPLE KISS、QWER 和 SPIA 首页的指定图片预留位置。QWER 桌面页的字标加载也会挤动团照。
- 复核 BEWAVE、IVE、MADEIN、PURPLE KISS、QWER、RESCENE 和 tripleS 的字标。BEWAVE 页眉高度 34 像素，旧比例代入时宽度 140 像素，解码后为 138.86。tripleS 按 SVG 的原始坐标框 133.92 × 40 写成等比例整数 837 × 250。
- [首份页面回归](../../../apps/idol-site/tests/artist-home-photo-size.test.cjs)覆盖 15 团 21 个位置，使用 19 份公开图片。包括首屏外的 BEWAVE 页尾和窄屏隐藏的独立图片。先验证旧代码确实会失败。纳入 `npm run verify` 和 `npm test`。

## 实页对照

[分团读数和实际节点](../evidence/20261213-review/home-photo-loading.json)记录每个视口的可见图位、相邻位置和 Figma 链接。内置浏览器采用 320、390、1440 像素宽度，高 820。只计读取时仍未解码、之后确实成功的图片。按同一文件和出现序号配对，图像移动过一屏后会影响下面懒加载的图片数量。

| 同一批 56 组图位 | 改前 | 改后 |
| --- | ---: | ---: |
| 读取和显示期间宽或高相差超过 1 像素 | 56 | 0 |
| 相邻内容纵向变化超过 0.1 像素 | 36 | 0 |
| 最大纵向位移 | 1,035.73 像素 | 0 像素 |

KATSEYE 桌面六人照下方区域移动最明显。ADYA 的照片来源、AtHeart 的图注和 ILLIT 的下一栏分别移动 649.53、801 和 719.48 像素。两张图可能影响同一区域，不能合计为整页位移。也没有据此估算全站 CLS 或公网访问时间。

常规检查每档各开 50 页。320、390 和 1440 宽分别获得 233、243 和 266 组新旧都可配对的读数，共 742 组。完全显示后宽高不同的有 0 组。320 宽的 fromis_9 在第 99 轮时间窗内没有取得未显示和已显示的普通配对，保留此缺口。izna 曾因备用英文字体多出 8 像素，单独复现，未并入图片位移。

开发者按[本机复验方法](../../../apps/idol-site/README.md#图片未加载时的首页)逐团重跑。正式发布获准后，再用未命中图片缓存的正式页面查看 Geenius 的发行入口、KATSEYE 的团照下沿和 IVE 的两个字标，检查同图原始比例和后退位置。UDTT 受限原生页另验。
