# 2026-12-14 用 Codex 内置浏览器复核六个旧验收入口

## 变更范围

旧脚本会自行启动 Chromium，其中几条操作路径也与现行页面不符。现在由 Node 准备本机测试服务或打印调用方式，页面只在 Codex 内置浏览器打开。不安装浏览器，不读取浏览器个人资料。所有地址都限本机，测量和验收记录放在仓库外。没有调用正式站保存、导出或发布。

| 入口 | 当前应验的行为 | 结果 |
| --- | --- | --- |
| [团页预览](../../../apps/idol-site/scripts/check-artist-previews.mjs) | 首页露出真实目标，团卡显示公司。即使合成均分为 0 或 7.5，仍显示同一署名。UDTT 读取图片失败时有公开作品、正确返回地址及重新读取入口 | 390、1440 内宽各 51 团，共 102 / 102。两宽、两入口、三种均分共 12 / 12 |
| [作品库](../../../apps/idol-site/scripts/check-library-browser.mjs) | 首卡与底栏、五个触控区、编辑区外的详情返回、筛选与撤销、空搜索、清空、翻页、键盘导航和关闭后焦点 | 320、390、1440 实际视口均通过，页面可见诊断无报错。两个小屏的触控区最小高度均为 44 px，各正向 17、反向 17 次 Tab，Escape 关闭后均回到菜单按钮 |
| [作品库对照](../../../apps/idol-site/scripts/measure-library-previews.mjs) | 两版必须返回相同匿名目录和 IVE 子集。记录首张有文字且具备可见高度的作品标题出现时间 | 32 次导航全部完成，去除 4 次预热后有 28 个有效读数，详见下表 |
| [成员作品原图](../../../apps/idol-site/tests/member-work-public-photo-browser.cjs) | 成员页按钮数、精确作品和视频关联、已批准原图的宽高和图注、关闭及原按钮焦点。区分展示预览、同期原件、历史原图与外部来源 | 390、1440 实测视口宽度各 26 页，52 / 52。每宽 290 个入口的数量均匹配，各打开 26 张本站原件 |
| [时间轴](../../../apps/idol-site/tests/timeline-host-browser.cjs) | 正式时间轴组件配合合成资料，只读单轴按时间呈现，待核条目不进入页面。另验跨团返回、键盘、读取失败重试与恢复准确目标 | 6 / 6，含 320、390、1280 实际视口。没有保留已撤下的页面分类、顺序开关和旧来源折叠区要求 |
| [合成图片对照](../../../apps/idol-site/tests/fixtures/image-reliability/performance-browser-run.cjs) | 保留每组冷暖访问、滚动、图片身份和 A → B → A 来源变化、请求次数、页面稳定度、可取得的绘制指标以及逐项记录 | 快速诊断 4 / 4。两版均为 1280 × 900 内宽、12 张合成图。含来源变化时首轮各 6 次图片请求，同地址再次访问均为 0。未向外部请求图片。未据此推断全量 180 次或实际站点图片性能 |

本次 51 团共 48 个常规页面、2 个原生 Shadow DOM 及 UDTT 的受限图片失败场景。两个宽度各保留一条 UDTT 公开作品入口。团体索引每次 51 张卡。首页精选 5 张，390 内宽按现有布局显示 4 张，1440 显示 5 张。首次执行在完成第 12 项后遇到 Windows 短暂占用回执文件。加入有限次数重试和 `--resume` 后，读回同批 12 项，继续完成余下 102 项。这 114 项不包含逐团所有内页或真实播放。

## 成员原图抽样范围

成员原图验收使用本机 8901 端口的中间构建，含两支获准追加作品，早于 628 个成员位置的轻量预览改动。26 团各取第一位有评分关联的成员，每页打开一张本机可提供的公开原件，确认图注、原图宽高、Escape 关闭后回焦、对应作品链接。52 页留存 52 张本机截图，资源请求失败、脚本错误和未通过项均为 0。aespa、Hearts2Hearts、PURPLE KISS 和 RESCENE 有部分站外原件，本轮在同一成员下另选可用的本站原件。每宽统计的 290 个入口未逐一打开。

两档设定为 390 × 1000 和 1440 × 1000。逐页读到的 `innerWidth` 分别为 390 和 1440，页面内容宽度分别为 375 和 1425。实际保存的 JPEG 分别为 375 × 962 和 1425 × 990，各 26 张。视口高度没有单独读回，截图尺寸单列。

JIYU 首次两宽均只计到 5 / 6。检查[首发作品入口](../../../apps/idol-site/components/kiiikiii-artist.tsx#L150-L152)后，在[验收脚本](../../../apps/idol-site/tests/browser/member-photo-controls.mjs)补计《I DO ME》专用的 `MvIdentityPhoto`，两宽均为 6 / 6。实际打开成员 `rec28ldbniB8oY` 的作品 `rec28ldfRTrAb0`、视频 `hAEfi_SKTEU` 对应的 `/artist/kiiikiii/uncut-gem/jiyu-original.jpg`，原图为 1350 × 1800。没有改动成员页。

## 作品库同条件对照

两台本机匿名预览代理分别连接更新前、更新后的 Worker。均用不含追加导入的同一目录。两侧均为 51 团、338 名成员、614 支作品、2,828 条评分关联。个人分数、观看状态和文字已清空。每个内嵌宽度各版本预热一次，再交替访问 7 次。作品库首卡标题有文字且高度大于零时记录用时。下表单位为毫秒。

| 内嵌宽度 | 版本 | 7 次有效读数 | 中位数 |
| --- | --- | --- | --- |
| 390 | 修改前 | 1564.3、1526.3、1560.3、1526.1、1529.0、1483.8、2803.1 | 1529.0 |
| 390 | 修改后 | 1527.6、1650.9、1545.9、1549.2、1475.3、1508.1、1459.8 | 1527.6 |
| 1440 | 修改前 | 1456.6、1485.4、1423.0、1460.5、1494.8、1463.6、1457.7 | 1460.5 |
| 1440 | 修改后 | 1446.2、1440.9、1436.4、1476.7、1469.1、1442.2、1438.2 | 1442.2 |

390 内宽中位数缩短 1.4 毫秒，1440 缩短 18.3 毫秒。两组波动范围重叠，目前看不出明显提速。测试在同一内置浏览器会话中每次新建内嵌页面，响应禁用 HTTP 缓存。测试代理将每次本机 GET 响应延后 25 毫秒，再按响应体字节和 20 Mbps 共享速率排队交付。未模拟上传、独立浏览器配置文件或正式站跨网传输。不能和旧脚本调用浏览器网络模拟器所得的绝对数混算。

## 复跑与恢复

在 `apps/idol-site/` 中使用 PowerShell。先在已有本机构建上启动[匿名验收服务](../../../apps/idol-site/tests/browser/journey-server.cjs)。以下端口仅为本次复跑样例，按本机情况可替换。两侧均不加 `--reviewed-imports`，否则输入可能不一致。各长驻服务单独运行，用完关闭自己的服务与测试页。

```powershell
node tests/browser/journey-server.cjs 18978 8872 --no-cache
node tests/browser/journey-server.cjs 18979 8900 --no-cache
```

在另一个 PowerShell 窗口设置新回执目录。每个入口分别执行，按命令打印的地址或 Node REPL 调用继续。仅生成文件或显示地址并不代表浏览器已经通过。

```powershell
$out = Join-Path ([System.IO.Path]::GetTempPath()) ("idol-browser-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $out
$before = "http://127.0.0.1:18978"
$after = "http://127.0.0.1:18979"
node scripts/check-artist-previews.mjs $after (Join-Path $out 'artists.json')
node scripts/check-library-browser.mjs $after (Join-Path $out 'library')
node scripts/measure-library-previews.mjs $before $after (Join-Path $out 'library-time.json')
node tests/member-work-public-photo-browser.cjs $after (Join-Path $out 'member-photos')
node tests/timeline-host-preview.cjs (Join-Path $out 'timeline')
node tests/timeline-host-browser.cjs (Join-Path $out 'timeline') (Join-Path $out 'timeline-results')
```

- 团页和作品库性能命令打印一次性本机地址，打开后查看页首进度和页尾结果。团页另存 `artists.json.cards.json`，失败位置保存在各行的 `failure`。同一构建、相同输入、同一回执目录下，在团页命令末尾加 `--resume` 复用已通过项。
- 作品库、成员原图和时间轴会打印当前机器的 Node REPL 调用。使用与 Codex 内置浏览器相连的 `iab` 对象。调用通过[内置浏览器驱动](../../../apps/idol-site/tests/browser/codex-controls.mjs)单独创建测试标签，结束后恢复视口并关闭该标签。页面脚本只读取可见 DOM，点击和键盘输入交由内置浏览器执行。检查 `library-check.json`、`verification.json`、`RESULTS.json` 和同目录截图。成员原图按实际团和宽度保存进度，可在同一服务的 `run(iab, directory, {resume:true})` 接着执行。改过入口模块后，可以在其导入地址后加 `?rev=2` 重新导入。若共享模块也有变动，需重新加载整个驱动及其依赖。
- 合成图片先构建和启动本地图片服务，再在另一个窗口运行验收命令。两处使用同一份临时目录，`--smoke` 跑四个样本，去掉该参数运行 2 个版本 × 3 个宽度 × 3 种数量 × 5 轮 × 冷暖两次。每对有独立图片地址，同对共用浏览器缓存。原始样本逐个追加到 `.ndjson`，最终汇总写入 JSON。缺少读数的指标保留空值。

```powershell
node tests/fixtures/image-reliability/performance-browser-build.cjs (Join-Path $out 'images')
python tests/fixtures/image-reliability/performance-server.py (Join-Path $out 'images') --port 18977
node tests/fixtures/image-reliability/performance-browser-run.cjs http://127.0.0.1:18977 (Join-Path $out 'image-results.json') --smoke
```

团页批量验收、作品库访问计时和合成图片批量测试在收到最终回执后自动退出。其他交互验收服务用完自行关闭。成员原图可按团分批，例如 `run(iab, directory, {groups:['xg','qwer'],resume:true})`。同一目录仅用于原构建的续跑，换构建时新建回执目录。

## 定向测试

以下 12 份测试共 241 项全部通过，无跳过。

```powershell
node --test --test-reporter=spec tests/visitor-home-actions.test.cjs tests/visitor-detail-records.test.cjs tests/kiiikiii-artist.test.cjs tests/personal-record-search.test.cjs tests/personal-record-search-lazy.test.cjs tests/artist-roster-return.test.cjs tests/artist-library-filters.test.cjs tests/alternative-viewing.test.cjs tests/navigation-save-guard.test.cjs tests/timeline-host-matrix.test.cjs tests/stage-multiplatform.test.cjs tests/editor-flow.test.cjs
```

旧交接文件中记录的外置浏览器缺失或未测情况保留原始语境。本轮验证只针对这些入口。正式站部署、真人评分写入、UDTT 受限原件投递和视频解码不在本次本机脚本结论内。

## 追加验收工具

### 轻量预览

[清单生成](../../../apps/idol-site/tests/browser/mv-preview-targets.cjs)从本机匿名目录和[轻量图映射](../../../apps/idol-site/data/mv-portrait-previews.json)获取公开位置。与[图片清点](20261214-portrait-inventory.md)后本机运行时复核的 628 行对照，作品、视频、成员、原图与预览路径、尺寸和文件字节均相符。35 团 199 支作品中，MV 成员卡 465 处，公开署名 100 处，团体资料照 63 处。396 条原图路径对应 391 份预览。未纳入 UDTT 四张大图。

其中 536 处使用原裁切框，92 处采用覆盖图框的显示方式。按位置累加的原图文件共 1,713,154,499 字节，预览共 51,234,956 字节，复用图片重复计数。执行 `node --test --test-reporter=spec tests/portrait-previews.test.cjs`，[生成、绑定及裁切测试](../../../apps/idol-site/tests/portrait-previews.test.cjs) 3 / 3 通过。

[本机服务](../../../apps/idol-site/tests/browser/mv-preview-browser.cjs)与[逐图检查](../../../apps/idol-site/tests/browser/mv-preview-walk.cjs)默认依次打开 320、390、1440 × 900 内嵌页面。计划 597 页，1,884 个位置。逐个滚入视口，对照实际解码地址、宽高、等比缩放、裁切位置、加载方式、按钮署名和来源。未点开就请求原图时，服务拦住下载并记入失败。每宽只展开 TRACER《365》的世正、ILLIT《Do the Dance》的 IROHA、fromis_9《Touchdown》的 LEE CHAEYOUNG 三张代表原件，核对原图解码、关闭按钮或模拟 Escape 关闭和焦点返回。没有触发视频播放。

先用最新生产构建启动本机 Worker，再运行匿名代理。下列端口可替换。每次启动检查命令后，只在 Codex 内置浏览器打开打印的一次性地址。收到最终报告后，本批服务自动退出。

```powershell
node tests/browser/journey-server.cjs 18981 8900 --reviewed-imports --no-cache
```

在另一个窗口运行小样。通过后在同一目录继续本批。

```powershell
$out = Join-Path $env:TEMP ('idol-mv-browser-' + [guid]::NewGuid())
$anon = 'http://127.0.0.1:18981'
node tests/browser/mv-preview-browser.cjs $anon $out --smoke --widths=390
node tests/browser/mv-preview-browser.cjs $anon $out --resume
```

可用 `--batch=1/3`、`--batch=2/3`、`--batch=3/3` 分批，后续均加 `--resume`。最后去掉分批与宽度参数，保留 `--resume` 汇总各宽。仅复用同一匿名服务、同一构建的通过项。每页进度在 `pages/`，清单在 `targets.json`，汇总在 `summary.json`。访问脚本和样式可复用，图片停用 HTTP 缓存。汇总中 `transferBytes` 和 `encodedBodyBytes` 来自浏览器资源时序，分别记录可取得的传输量和编码响应体。缺测为 `null`，另列可读条数。`proxyBodyBytes` 是本机代理发出的预览图字节，`originalBodyBytes` 单独记录原图。两者均不能推断正式站流量。

### 六首作品的原生评分

使用[六首公开资料](../../../apps/idol-site/tests/fixtures/native-score-public.cjs)、[生产编辑器入口](../../../apps/idol-site/tests/browser/native-score-app.jsx)、[本机内存数据库](../../../apps/idol-site/tests/browser/native-score-fixture.cjs)和[隔离服务](../../../apps/idol-site/tests/browser/native-score-server.cjs)。所有评分记录 ID 临时生成。工作表只读，保存只允许当前分区的合成成员评分。生产函数 `readNativeDetail` 和 `saveNativeRecord` 实际读写本机内存 SQLite，停止服务即清空。没有调用真人登录、正式站端点或飞书。AtHeart 和 W!TCHX 的个人评分走原有独立检查。

| 单独路径 | 作品 | 本人 | [批量操作](../../../apps/idol-site/tests/browser/native-score-runner.js) |
| --- | --- | --- | --- |
| `/stayc` | SO BAD | 李采映 · ISA | 表现 0，造型留空 |
| `/itzy` | WANNABE | 李彩领 · CHAERYEONG | 输入双分，切舞台再返回 MV，保留草稿后保存 |
| `/lesserafim` | ANTIFRAGILE | 洪恩采 · HONG EUNCHAE | 模拟事务中断，查空写入及草稿，原请求重试 |
| `/xg` | WOKE UP | 浅谷珠琳 · JURIN | 表现 0，造型留空 |
| `/kissoflife` | Sticky 原版 `IajeQM00yfE` | 沈寭园 · BELLE | 保存双分和合成备注 |
| `/udtt` | REALLY REALLY | 韩彩熙 · Han Chaehee | 仅加载公开 MV 封面及同系列认人图，保存双分 |

以下两份[原生](../../../apps/idol-site/tests/native-score-browser-fixture.test.cjs)与[个人评分](../../../apps/idol-site/tests/score-browser-fixture.test.cjs)测试共 9 / 9 通过。检查了 31 名成员的本人和访客渲染、38 件公开图的 HTTP 响应、事务回滚、重复提交仅记一笔、旧页和访客提交被拒，以及受限路径无法从此服务读取。这里的接口与服务端渲染结果独立于实际浏览器结果。

```powershell
node --test --test-reporter=spec tests/native-score-browser-fixture.test.cjs tests/score-browser-fixture.test.cjs
node tests/browser/native-score-server.cjs 8898
```

只在内置浏览器打开[六首目录](http://127.0.0.1:8898/)。单独路径默认定位目标成员，附加 `?open` 展开评分，`?guest` 验证只读。批量页 [320](http://127.0.0.1:8898/run?width=320)、[390](http://127.0.0.1:8898/run?width=390)、[1440](http://127.0.0.1:8898/run?width=1440) 使用对应内宽、高 980 的内嵌页面，各宽与手工操作互相隔离。重跑会清空当前宽度对应作品的合成分数。附加 `&group=itzy` 等可单独复测。检查标题及页尾 `#results` 中的逐团结果。核对位置时先滚入本人控件，再检查中心点有无遮挡。浏览器批量程序通过页面按钮保存，每首还要核对其他人和作品未变、重开已保存分数和访客不可编辑。组件改动后重启测试服务。用完关闭本机服务与测试标签。
