# 2026-12-14 团页目录与登录身份

51 个正式团页均已在本地核对。页面收到带有 `X-Catalog-Access` 的目录时，先核对站主或访客身份，再解析正文。51 个正式入口逐页模拟了两个方向的身份错配，均取消了正文读取。测试使用合成数据和 React DOM，未连接正式站。

## 触发条件与影响

[根布局](../../../apps/idol-site/app/layout.tsx)按当前请求设置站主或访客身份。[登录链接](../../../apps/idol-site/components/site-sign-in-link.tsx)使用顶层导航。正常登录会打开新页面。以下两种情况需要保护。

- 其他标签页改变登录状态后，当前团页刚好首次读取或重新读取。服务器按新的会话返回目录，页面仍沿用先前的身份。
- 同一团页保持挂载，上层传入的身份发生变化。先前已显示的结果或在途请求可能被新身份沿用。

[目录接口](../../../apps/idol-site/app/api/catalog/route.ts)继续逐请求鉴权、区分公开和私人读取，只有站主分支可能附带 `personalMvRatings`。[成员作品](../../../apps/idol-site/lib/idol/member-works.ts)据此显示本人的 MV 评分。此次复现的是前端采用旧结果或读取身份不符的响应。没有证据表明正式站发生了越权或私人数据泄漏。

## 逐团入口

以[51 团登记表](../../../apps/idol-site/data/artist-timeline-registry.json)和每个 `app/artists/<slug>/page.tsx` 的实际调用为准。接手时 29 团走同一套 React 读取逻辑，12 团各自维护加载结果并调用 `readArtistCatalog`，另有 10 团独立请求。现在前 8 行共 49 团使用[共享请求状态](../../../apps/idol-site/components/use-artist-page-catalog.ts)，最后 2 团保留独立状态。所有 51 团均调用[身份核对与正文读取](../../../apps/idol-site/lib/idol/catalog-read-deadline.ts)。

| 读取方式 | 团数 | 正式路径下的团体标识 |
| --- | ---: | --- |
| `useArtistPageCatalog` 七团版 | 7 | `ive`、`illit`、`madein`、`purplekiss`、`qwer`、`rescene`、`triples` |
| `useArtistPageCatalog` 资料页 | 8 | `billlie`、`cherrybullet`、`everglow`、`fromis9`、`idle`、`izone`、`rocketpunch`、`weeekly` |
| `useNativeEditorialCatalog` 保留各团校验 | 2 | `ifeye`、`izna` |
| `useArtistRecords` 公开资料与个人记录分开加载 | 9 | `adya`、`bewave`、`candyshop`、`geenius`、`oddyouth`、`spia`、`tracer`、`witchx`、`youngposse` |
| `useArtistRecords` 另核对团体 ID | 3 | `atheart`、`hitgs`、`vcha` |
| `useArtistCollectionCatalog` 取代 11 个组件中的重复加载逻辑 | 12 | `babymonster`、`xg`、`aespa`、`kissoflife`、`stayc`、`nmixx`、`hearts2hearts`、`kiiikiii`、`itzy`、`lesserafim`、`saymyname`、`katseye` |
| `useCandidateCatalog` 保留各页重试或整页重载 | 6 | `badvillain`、`loona`、`meovv`、`newjeans`、`kep1er`、`unis` |
| `useCatalogRequest` 配合本团专用读取函数 | 2 | `genblue`、`wooah` |
| [VVUP](../../../apps/idol-site/components/vvup-artist.tsx) 仅在身份连续不变时保留滚动恢复所需的上次结果 | 1 | `vvup` |
| [UDTT](../../../apps/idol-site/components/candidate/udtt-native-design.tsx) 分开读取目录和图片索引，按身份更新原生容器与失败时的作品列表 | 1 | `udtt` |

[正式团页布局](../../../apps/idol-site/app/artists/layout.tsx)加载的[时间轴宿主](../../../apps/idol-site/components/artist-timeline-production.tsx)只提供时间轴、跳转和有关状态。团页仍自行读取目录。部分团页把已经读到的目录传给内部时间轴，不会多发一轮目录请求。其他宿主显式传入 `catalog` 时由宿主负责来源与身份，传入 `null` 同样接管加载或报错，重试优先交给宿主。

[Kep1er](../../../apps/idol-site/app/artists/kep1er/page.tsx) 和 [UNIS](../../../apps/idol-site/app/artists/unis/page.tsx) 直接使用 `components/design-review` 中的组件。MADEIN、IVE、ILLIT、tripleS 实际使用 [SevenArtist](../../../apps/idol-site/components/seven-redesign/artist.tsx)。旧版 `ive-artist`、`illit-artist`、`candidate/madein-design`、`candidate/triples-design`、`candidate-artist-experience` 及单独的 SOL、tripleS、VCHA、UDTT 评审入口未计入正式团页。旧版 IVE 和 ILLIT 调用的 `readArtistCatalog` 在没有提供身份时按访客核对响应。5 个单独的发行详情页直接读取各团发行资料，不重复计入团页。管理页与通用作品页另有自己的读取路径。

## 改动与验收

共享读取把当前角色、读取函数、是否由宿主接管以及重试次数一起绑定到当次请求。角色改变后，第一次渲染就不再使用旧请求的结果，随后取消旧读。响应身份不符时取消正文并提示刷新。保留 30 秒的只读超时、原页面的资料校验和重试方式。筛选、照片窗口、跳转及保存逻辑仍由页面管理。

最初对 IVE 七团版、独立 MADEIN 资料页、ifeye、Geenius、AtHeart 各做两项测试，修前 10 项失败，修后 10 项通过。第一项记录首次画面、连续切换身份、取消请求和迟到结果。第二项检查双向错配在解析前被拒绝，以及重试、宿主注入、显式空值和无响应头兼容。随后加入正式 Billlie 资料页、12 团目录和宿主单独管理状态的测试，[该文件](../../../apps/idol-site/tests/artist-catalog-access.test.cjs)共 37 项。

[路由集成测试](../../../apps/idol-site/tests/catalog-shape-integration.test.cjs)直接加载登记表所列的 51 个页面入口。每页先模拟访客收到站主响应，再切换到站主并返回访客响应，核对查询参数、请求次数、正文取消及未调用 JSON 解码。目录请求全部由本地测试接管。UDTT 图片索引在这组测试中模拟不可用，未读取受限图片。

在 `apps/idol-site/` 运行以下三组命令，共 24 个测试文件，710 项通过，无跳过和失败。

| 组别 | 结果 | 重点 |
| --- | ---: | --- |
| 身份与目录集成 | 250 / 250 | 51 个真实页面入口、共享读取、候选与专用组件、UDTT 失败恢复 |
| 目录及各团原有行为 | 394 / 394 | 30 秒超时、连续重试、卸载、切团、零分、备注及链接 |
| 作品卡及其他读取 | 66 / 66 | MV 跳转、独立 MADEIN、正式资料页及原生组件恢复 |

```powershell
node --test --test-concurrency=3 --test-reporter=tap tests/artist-catalog-access.test.cjs tests/catalog-shape-integration.test.cjs tests/candidate-catalog-access.test.cjs tests/editorial-catalog-access.test.cjs tests/udtt-load-recovery.test.cjs
node --test --test-concurrency=3 --test-reporter=tap tests/catalog-read-deadline.test.cjs tests/expanded-read-deadline.test.cjs tests/browser-catalog.test.cjs tests/artist-catalog.test.cjs tests/artist-preview.test.cjs tests/expanded-artist.test.cjs tests/hearts2hearts-artist.test.cjs tests/itzy-artist.test.cjs tests/katseye-artist.test.cjs tests/kiiikiii-artist.test.cjs tests/kiof-artist.test.cjs tests/lesserafim-artist.test.cjs tests/nmixx-artist.test.cjs tests/saymyname-artist.test.cjs tests/stayc-artist.test.cjs
node --test --test-concurrency=3 --test-reporter=tap tests/artist-mv-card-targets.test.cjs tests/madein-read-deadline.test.cjs tests/artist-page-catalog.test.cjs tests/native-editorial-recovery.test.cjs
```

本次对共享读取、请求模块与 11 个目录组件共 14 份 TypeScript 源文件做定向检查，无类型诊断。相应源码和测试的 ESLint 没有错误，另有 11 条现有图片标签提示。本记录只统计上述专项，全量单测、构建和正式发布以主控同批记录为准。

### 全套测试后的补查

Windows 第 27b 轮和 Ubuntu 第 12 轮暴露了 [Hearts2Hearts 旧验收脚本](../../../apps/idol-site/tests/hearts2hearts-figma.test.cjs)的依赖缺口。脚本把未识别的模块默认处理为空值，引起 11 个渲染用例失败。补上真实共享读取模块的导入后，该文件 13 项全部通过。原有图片、成员、发行、时间轴和作品链接断言均保留，未调整应用源码。

另外复跑了两组页面测试和一组按 12 团筛选的公开文案、时间轴、访客入口测试，分别通过 68、54、66 项，部分用例与上面的专项重复，未合并计数。直接在 PowerShell 调用最后一组前，需沿用工程测试脚本的 `NODE_PATH`，否则临时生成的服务端渲染文件无法解析 React。

```powershell
$env:NODE_PATH=(Resolve-Path -LiteralPath node_modules).Path
node --test --test-concurrency=3 tests/hearts2hearts-figma.test.cjs tests/historical-profile-repair.test.cjs tests/member-work-public-photo.test.cjs tests/artist-roster-return.test.cjs tests/artist-navigation-scroll.test.cjs tests/nmixx-artist.test.cjs tests/kiof-artist.test.cjs
node --test --test-concurrency=3 tests/kiof-share-directories.test.cjs tests/kiof-sweat-stage.test.cjs tests/artist-member-shares.test.cjs tests/babymonster-share-directories.test.cjs tests/artist-sticky-navigation.test.cjs tests/mv-photo-presentation.test.cjs tests/member-career-display.test.cjs
node --test --test-concurrency=3 --test-name-pattern="babymonster|aespa|kissoflife|nmixx|lesserafim|itzy|kiiikiii|katseye|stayc|hearts2hearts|saymyname|xg" tests/visitor-home-actions.test.cjs tests/timeline-host-matrix.test.cjs tests/timeline-production.test.cjs tests/public-artist-copy.test.cjs
```

## 边界与接续

- 检查只区分站主和访客，无法识别同一角色内的账号变化。没有新增会话轮询。另一标签页改变登录状态后，若当前页未重新请求且上层身份未更新，页面无法自行获知变化。
- 缺少身份头的旧响应仍走原有资料校验。显式注入的目录继续依赖宿主。前端检查无法替代服务器鉴权。
- 此处使用 React DOM、LinkeDOM、模拟时钟和网络，没有运行浏览器、访问正式站、播放视频或写入私人评分。开发主控在整体验收时负责核对构建和全部测试。获得当次发布授权后，由发布负责人用 Codex 自带浏览器核对站主与访客的正常登录、团页重读、失败后重试及返回位置。验收时确认无旧身份结果、无重复请求、零分可见，并核对 VVUP 返回位置与 UDTT 图片失败恢复。
