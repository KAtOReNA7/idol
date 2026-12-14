# 2026-12-14 作品库和团体页的作品卡复验

[测量脚本](../../../apps/idol-site/tests/browser/work-card-journeys.mjs)只在 Codex 内置浏览器打开本机匿名列表。每个宽度分别核对作品库 26 页和 51 个团体的「作品」区，各 607 张。只点击「下一页」和「继续浏览」，对 606 张卡片用 Shift 检查焦点。《BILLIONAIRE》仅量静态卡。不会打开作品、播放或保存评分。

## 访客选择作品版本

原来的标签压在封面上，窄屏只有 8 像素，长标题中的具体版本常被省略。现在整张卡只设一个按钮。团名旁显示 MV 评分，歌名下一行单列 12 像素的版本信息，长版本可换行。右侧的「—」表示未评分，0.0 仍是有效分。日期、观看状态与演出类型保留，空日期不补造。

先在 Figma 做[目录和播放器](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1950-8439)及[Geenius 手机示例](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1953-8607)。核对手机版实际效果时，重点看安达米罗版、ITZY《Not Shy》英文版、YOUNG POSSE《OTB》和 LOONA《Star》，没有截断或把版本写在成员脸上。另按实际页面把 Geenius 15 张画板的「暂无舞台」修正为「相关演出」，包含零分和图片失败示例共 21 处。手机版本切换占满内容宽度，隐藏重复提示，桌面保留评分范围说明。只修正画稿上的记录，没有把相关演出设成主舞台。

## 同条件实测

[逐入口结果](../evidence/20261213-review/work-cards.json)使用 Windows 生产构建。初测未载入的卡片在同一版本补测对应页，再以作品 ID、入口、正文宽、视频、封面地址和解码尺寸对齐。作品库与团体资料页结果相同，下表每个数字按单一入口计算。

| 视口与正文宽度 | 配对 | 标签被截断的团数 | 截断卡片 | 文字压住图片 | 新版封面实际载入 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 320 / 305 | 607 | 34 → 0 | 369 → 0 | 607 → 0 | 607 |
| 390 / 375 | 607 | 20 → 0 | 56 → 0 | 607 → 0 | 607 |
| 1440 / 1425 | 607 | 0 → 0 | 0 → 0 | 607 → 0 | 607 |

合并两个入口共 3,642 对卡片。新版 3,636 次实际聚焦全部通过，另 6 次只看静态状态。作品页次、日期、团名、曲名、演出、空分和观看文字逐项一致。每批只有以下五个版本标签变化。本人零分与写入结果分别由[编辑与恢复检查](20261214-score-recovery-browser.md)核对，匿名列表不验证私人保存。

## 17 组同团同名作品

按同团 ID 和完整曲名核出 11 团 17 组共 40 首。逐一核对公开视频地址、YouTube 返回的视频和缩略图 ID，40 项均相符。官方标题严格相同 33 项，引号不同 5 项，艺人名前缀不同 2 项。两支 i-dle 的上传者显示 GIDLEVEVO，项目艺人署名保留。[版本与来源](../evidence/20261213-review/work-editions.json)不含私人记录。

原本即使读完整标签，也只有 16 组能从卡片区分。Geenius 五条《I.L.Y》都写「官方互动MV（成员版本）」。现按原片标题分别显示佐伊、芮英、始温、安达米罗和米卡，在两类列表中 17 组都可区分。另在五条详情按三宽实开 15 次，版本均与本人名字、链接和海报匹配，没有横向溢出。只有团体、作品、完整视频链接、原题和类型均匹配且版本为空时才在浏览器资料补名。改动没有重写原始目录、导出、出镜或评分关系。

整站交互另见[进入、返回和顺序](20261214-public-journeys.md)。团体资料页的复用卡与每团的原生页面分开核验。具体封面和独立原图见[播放器与裁切](20261214-cover-geometry.md)。

## 复跑

在 `apps/idol-site` 完成[正式构建和隔离预览](../../../apps/idol-site/README.md#预览和批量检查)，使用 `npm run preview:synthetic -- 8872`。另一终端运行 `node tests/browser/journey-server.cjs 8873 8872 --reviewed-imports`，包括两条已确认的补录。由验收人将 Codex 内置浏览器句柄 `iab` 和独立的仓外目录 `directory` 传给脚本。

```js
const cards = await import('./tests/browser/work-card-journeys.mjs')
const options = {origin: 'http://127.0.0.1:8873', scope: 'both', widths: [320, 390, 1440]}
const results = await cards.run(iab, directory, options)
```

每四页保存一次进度。异常退出后在同一匿名会话和目录调用 `cards.run(iab, directory, {...options, resume: true})`，补完缺页、未载入封面和未通过焦点检查的页面。作品库会从第一页翻到最后一个待检页，跳过已完成的测量。全部完成时复用原结果，`checked` 为 0。换构建、会话或范围请用新目录。

## 验收

六份 `work-card-{library|groups}-{宽度}.json` 都要达到 `passed`。逐份看 `summary` 中的 607 个唯一作品、607 张可量封面、606 次聚焦通过和 1 张静态卡。核对 `transitions` 中的翻页回焦及页面溢出。按 `rows[].issues` 定位截断、遮挡、错图和缺字段。比较两版用 `await cards.compareFiles(beforePath, afterPath)`，按同一入口、宽度和作品编号配对，检查 `pairs` 和 `changes`，未载入、来源或可用宽度变化的项单列。

[模拟回归](../../../apps/idol-site/tests/work-card-journeys.test.cjs)通过 6 项，两份脚本的 ESLint 通过。`node --test tests/work-card-journeys.test.cjs` 可单跑，`npm test` 自动收录。内置浏览器无法导入 `.cjs`，因此浏览器脚本独立计算可见封面区域，Node 测试与详情页的测量模块核对留白、裁切及定位。真实页面验收以对应构建的浏览器回执为准。
