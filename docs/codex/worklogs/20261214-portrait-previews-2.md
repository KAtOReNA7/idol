# 2026-12-14 · 作品成员照轻量预览第二批

**第一批之后，8 支可处理作品的全员预览仍各超过 5 MiB。第二批把这 8 页的预览合计从 71,908,071 字节降到 6,324,594 字节，减少 91.20%。** 另有 10 支 tripleS 作品沿用同一组原图，自动获得较小的预览。仍超出 5 MiB 的只有 UDTT《REALLY REALLY》，4 张共 9,940,788 字节，按既有授权范围保留。

## 作品核对

以[第一批验收](20261214-portrait-previews.md)后的文件为比较起点。按每支作品所有成员的预览文件字节累计，跨作品共用的图片在每个位置各算一次。懒加载、缓存和用户是否滚到照片会影响传输量，实际浏览器测量见[浏览器记录](20261214-browser-runners.md)。

| 团体与作品 | 第二批新增位置 / 全页位置 | 第一批后字节 | 两批后字节 |
| --- | ---: | ---: | ---: |
| tripleS《Christmas Alone》 | 24 / 24 | 14,517,257 | 1,168,322 |
| tripleS《Baby Flower》 | 24 / 24 | 14,517,257 | 1,168,322 |
| tripleS《Baby Flower (Japanese Ver.)》 | 24 / 24 | 14,517,257 | 1,168,322 |
| tripleS《Are You Alive》 | 22 / 24 | 5,673,465 | 1,415,408 |
| LOONA《LUMINOUS》 | 11 / 11 | 6,522,520 | 597,450 |
| STAYC《MEOW》 | 6 / 6 | 5,454,487 | 262,526 |
| GENBLUE《ACT LIKE THAT》 | 6 / 6 | 5,352,914 | 272,122 |
| GENBLUE《夜市王 Night Market Queen》 | 6 / 6 | 5,352,914 | 272,122 |

- [18 支作品明细](../evidence/20261214-portraits/preview-works-2.csv)标明 8 支目标和 10 支共图作品。《Are You Alive》第一批的 2 张原样保留，因此 18 页共有 183 个位置，其中 181 个属于第二批。
- [69 条源路径](../evidence/20261214-portraits/binding-lightweight-2.csv)保留成员 ID、现成小图和等比预览最小尺寸。[181 个位置](../evidence/20261214-portraits/preview-review-2.csv)逐行列出作品、视频、成员、原图、预览、像素、文件大小、选区与图注来源。123 处来自作品公开署名，58 处来自作品成员。
- 在本机可读且获准投递的 759 张 WebP 中先查画幅、分辨率和文件大小，再比较整幅画面。LOONA 11 张使用同名、同画幅的既有 640 × 960 WebP，共 597,450 字节。其余 58 张沿用第一批的完整画幅和编码参数，新增 2,942,704 字节，约 2.81 MiB，低于当批上限 5.5 MiB。首次补缺 58 张，再跑写入 0 张。第一批 374 个生成文件的字节数与修改时间不变。
- 第二批 175 处使用原选区，6 处使用完整预览。按原选区折算，最小可见宽高分别为 480 和 640 像素。最大宽高比折算误差低于 0.43 像素。全幅缩至 48 × 48 后，RGB 平均绝对差最大 4.417 以内，每通道范围 0–255。6 份带透明通道的原图均完全不透明，透明度差为 0。这些检查用于筛查错图，人物和时期继续沿用已确认的原图。
- 本次只补充[预览映射](../../../apps/idol-site/data/mv-portrait-previews.json)和小图。未更换人物、原图、图注、裁切、版式或交互，没有新增设计画板。未改四份投递清单及 UDTT 受限清单。读取公开图片时同时排除受限路径和同字节别名。

## 两批合计

| 范围 | 比较起点字节 | 两批后字节 | 减少 |
| --- | ---: | ---: | ---: |
| 第二批新增 181 个位置，相对第一批完成后 | 106,923,931 | 8,973,876 | 91.61% |
| 两批 809 个位置，相对初始记录 | 1,820,078,430 | 60,208,832 | 96.69% |
| 两批按文件路径去重，465 条原图至 460 条预览 | 1,054,367,586 | 35,314,972 | 96.65% |
| 全部 3,479 个公开固定位置，相对初始记录 | 2,495,868,435 | 735,998,837 | 70.51% |

[两批汇总](../evidence/20261214-portraits/preview-summary-combined.json)包含每批完成后仍超过 5 MiB 的页面。第一批完成时全目录为 833,948,892 字节。两批共涉及 37 团、216 支作品、200 名成员。460 条预览含 432 张新文件和 28 张既有 WebP。5 条重复原件路径沿用第一批的同图复用。

本机对 607 支作品使用空分目录和合成记录渲染，与[3,479 个位置初始记录](../evidence/20261214-portraits/binding-review.csv)逐项比对，原图、图序、图注、来源和历史入口数量保持一致。另用第一批完成后的独立渲染记录复核，第一批 628 处和其余 2,670 处预览不变。组件测试逐个打开和关闭 809 次灯箱，核对 523 个作品成员位置在成员页的同一原图和选区。没有写入私人数据或发布正式站。

## 重跑与交接

正式工程使用 Node 24.16.0。在 `apps/idol-site` 运行以下只读检查，专项测试 5 / 5 及定向 ESLint 已通过。

```powershell
node --test tests/portrait-previews.test.cjs
node scripts/audit-portrait-previews.mjs --details
node node_modules/eslint/bin/eslint.js scripts/audit-portrait-previews.mjs scripts/portrait-preview-batches.mjs scripts/prepare-portrait-previews.mjs tests/portrait-previews.test.cjs tests/browser/mv-preview-browser.cjs tests/browser/mv-preview-targets.cjs tests/browser/mv-preview-walk.cjs tests/browser/mv-preview-comparison.cjs
```

[分批核对脚本](../../../apps/idol-site/scripts/portrait-preview-batches.mjs)独立读回各批原图清单与逐位置清单。追加批次时保留已有记录，登记新清单的文件后缀与预期数量。检测同一位置或同一原图重复入批，并逐项核对来源、像素、字节和选区。

[浏览器检查](../../../apps/idol-site/tests/browser/mv-preview-browser.cjs)已对本机匿名服务完成 `--prepare-only` 计划核对。`--cohort=first` 按三宽生成 597 页、1,884 处。`--cohort=second` 生成 54 页、543 处。默认合并同一作品后生成 648 页、2,427 处。第二批加 `--smoke` 抽查《Baby Flower》《LUMINOUS》《MEOW》。相同构建和批次可用 `--resume` 续跑，换批次用独立目录。原[前后对照](../../../apps/idol-site/tests/browser/mv-preview-comparison.cjs)固定第一批《365》《Do the Dance》《Touchdown》共 14 个位置，390 与 1440 宽、每端三首共 12 页。计划预检两端的预览映射为 0 和 14。

## 两批合并后的实际浏览

在本机生产构建的匿名目录上，用 Codex 内置浏览器按合并清单逐支打开，逐个滚到目标卡片。320、390、1440 三种内宽各完成 216 页、809 个位置，共 **648 页、2,427 个位置通过**。每宽有 809 条可核对的网络记录。逐个比对视频、成员、实际解码尺寸、裁切、按钮及来源，未将脚本、字体、其他图片和点开的原图算入预览。每宽的目标图片响应体合计 60,208,832 字节，含传输开销为 60,451,532 字节。[浏览器汇总](../evidence/20261214-portraits/preview-browser-combined.json) · [逐作品和宽度](../evidence/20261214-portraits/preview-browser-combined.csv)

每宽另抽 6 张原图，使用关闭按钮或 Escape 关闭，18 次都回到本人入口。[第一批同条件对照](../evidence/20261214-portraits/preview-compare-first.json)里，《365》《Do the Dance》《Touchdown》14 个位置的实际传输量，在 390 和 1440 每宽均由 117,355,594 字节降至 1,235,692 字节。两端的作品、版本、成员顺序和图框相同，关闭了 HTTP 缓存。该结果仅适用于这三首的目标图，不推算正式站的耗时和流量。正式站仍用 v258，获准发布后由开发者复测。
