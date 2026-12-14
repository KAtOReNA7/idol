# 2026-12-14 · 作品成员照轻量预览验收

> 此页是第一批的对照。两批合计按[第二批及总表](20261214-portrait-previews-2.md)和[浏览器逐页记录](../evidence/20261214-portraits/preview-browser-combined.json)复核。

本机正式工程的 607 支作品中，35 团、199 支作品的 628 处照片改用较小的 WebP。**这 628 处预览按位置计算减少 97.01%，点击后仍打开原图。** 与[上一轮逐人表](../evidence/20261214-portraits/binding-review.csv)相比，3,479 处公开固定照片的成员、图序、图注、来源、原图地址和历史入口数量均一致。

范围是本地工作树。只测了静态文件、React 服务端渲染和隔离组件交互，没有在此专项访问浏览器、正式站、私人存储或执行发布。测量时使用空分、空附件和合成记录，保留目录中作品与成员的公开关系。

## 复核入口

- [628 处逐位置明细](../evidence/20261214-portraits/preview-review.csv)可按作品、视频和成员 ID 对照原图和预览。路径以正式工程的 `public` 为起点。选区依次为原始像素的左、上、宽、高。未指定选区时，折算宽高取完整预览。
- [35 团汇总](../evidence/20261214-portraits/preview-groups.csv)按节省字节降序。团体按作品归属统计，成员包含合作署名和历史成员。跨团成员及同档案路径可以重复，全局去重见[测量摘要](../evidence/20261214-portraits/preview-summary.json)。
- 基线取[六团 64 处调整之后](20261214-portrait-inventory.md)的同一作品和同一成员。[当批 Figma 原稿](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1805-3352)及[逐稿记录](../evidence/20261214-portraits/adoption.json)只覆盖当批作品。此次 628 处沿用既有照片、构图和交互，完整画幅等比缩小，没有新增画板、重新选人或裁切。
- [预览映射](../../../apps/idol-site/data/mv-portrait-previews.json)经[公共图片选择器](../../../apps/idol-site/lib/idol/mv-public-media.ts)使用。作品图、公开署名和团体资料共用[照片组件](../../../apps/idol-site/components/mv-identity-photo.tsx)，成员页复核[同一作品图片](../../../apps/idol-site/components/member-work-identity-photo.tsx)。

## 同条件比较

| 范围 | 调整前字节 | 调整后字节 | 减少 |
| --- | ---: | ---: | ---: |
| 628 个变更位置，按出现次数累计 | 1,713,154,499 | 51,234,956 | 97.01% |
| 变更位置按文件路径去重，396 条变为 391 条 | 1,017,022,617 | 31,774,818 | 96.88% |
| 全部 3,479 个固定位置，按出现次数累计 | 2,495,868,435 | 833,948,892 | 66.59% |

数值是本机图片文件大小。访问时懒加载、缓存和复用会影响实际传输量，无法从这张表推断首屏时间。固定原件仍在，另存的 374 张 WebP 实际增加 30,302,960 字节。17 张既有预览共 1,471,858 字节，ILLIT 另 5 条重复源路径复用了同字节原件对应的新文件。396 条源路径按既有投递摘要去重后为 391 份，合计 974,624,415 字节。

- 作品成员 465 处，公开署名 100 处，团体参考 63 处。536 处保留原选区，92 处沿用原定位。全部选区在原图内，折算到预览后最小 480 × 640 像素。ITZY《Boys Like You》RYUJIN、YUNA 原选区均为 1609 × 1080，保留横向选区和既有卡面显示方式。
- 最大比例误差 0.726 像素以内。将全幅缩至 48 × 48 网格，按透明度计算可见 RGB 平均绝对差，最大 4.612 以内，单通道范围 0–255。75 份原件带透明通道，经整图统计均为完全不透明。透明度差为零。该检查能筛查错图，不能替代对人物身份和表情的人工判断。
- 高于 1 MiB 的位置从 632 处减至 4 处，均是 UDTT《REALLY REALLY》。本批排除了 UDTT 路径及受限原件摘要，没有生成对应副本。固定原件的投递清单、路径和旧版入口不变。
- 逐位置组件测试在 LinkeDOM 中实际渲染按钮，打开并关闭 628 次灯箱，均指向原图。另核对 465 处作品成员的个人页链接、按钮及选区。线上可达性、浏览器图片解码和网络延时另计。

## 重跑

在 `apps/idol-site` 执行以下只读检查。Node 24.16.0、sharp 0.35.5 下[三项测试](../../../apps/idol-site/tests/portrait-previews.test.cjs)通过，定向 ESLint 通过。全量内容比对由[专项审计](../../../apps/idol-site/scripts/audit-portrait-previews.mjs)执行，常规测试无需反复解码约 1 GB 原图。

```powershell
node --test tests/portrait-previews.test.cjs
node scripts/audit-portrait-previews.mjs
node node_modules/eslint/bin/eslint.js scripts/audit-portrait-previews.mjs scripts/prepare-portrait-previews.mjs tests/portrait-previews.test.cjs
```

专项命令加 `--details` 可读取逐文件和逐位置 JSON。单独执行 `node scripts/prepare-portrait-previews.mjs` 可只查来源、内容与预览文件。[准备脚本](../../../apps/idol-site/scripts/prepare-portrait-previews.mjs)的补缺模式在隔离临时目录验证，首次写入 1 张，再运行写入 0 张，原件及已有预览的内容、修改时间均保留。故意放入同尺寸错图、丢失透明度、比例错误、尺寸不足、重复源变动、缺失的复用文件及受限来源时均能拦截。本次复核没有对正式素材运行写入模式。

主控另行验收相同作品、相同缓存条件下的桌面与手机请求，核对卡面构图、照片下评分、原图和返回。建议对照 TRACER《365》四张既有预览、ILLIT《Tick-Tack》重复源和 ITZY《Boys Like You》横向选区。正式站状态按当次发布授权与独立回执记录。
