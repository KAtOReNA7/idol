# Idol Lens 正式工程

[项目状态](../../docs/codex/STATUS.md) · [产品需求](../../docs/codex/PRD.md) · [协作与授权](../../AGENTS.md) · [验收清单](../../docs/codex/ACCEPTANCE.md)

这里是实际运行的网站。根目录 Next.js 沙盒独立保留。以下命令均在 `apps/idol-site/` 执行。

## 本地安装与验证

使用完整 Git 检出。历史导入、素材来源与旧版本对照需要仓库根的 `docs/`、`handoffs/codex-20261022/` 及历史提交。仅复制本目录或使用浅克隆会缺验证输入。多台电脑交接见[操作说明](../../docs/codex/NEXT-COMPUTER-HANDOFF.md)。

建议 Node.js 24 和 npm 11，支持范围以 [package.json](package.json) 为准。图片验证使用 Python 3.11 或更高版本和 Pillow。在已激活的虚拟环境运行下列命令，Windows 需能找到 `python`，Linux 和 macOS 需能找到 `python3`。

```sh
npm run install:ci
# Windows 用 python，Linux 和 macOS 将本行的 python 换成 python3
python -m pip install -r scripts/archive/requirements.txt
npm run verify
npm test
```

- `npm run install:ci` 使用本工程锁文件做干净安装。先停止正在占用依赖的本机预览。常规修改可复用已核对的依赖。
- `npm run verify` 依次检查代码规范、类型、当前回归、舞台及补充来源、生产构建、素材投递与构建后的 HTTP 行为。需要单跑时用 `npm run lint`、`npm run typecheck`、`npm run test:current` 和 `npm run build`。构建后的图片检查只做预检，不执行发布。
- `npm test` 运行历史和当前 Node 用例、隔离运行时数据、偏好统计及 Python 的普通和优化模式。先完成构建，部分用例会读取输出文件。不能拿现行用例的通过数替代全套结果。
- 若缺少单独保存的材料，相关测试会列明跳过原因。`UDTT_NATIVE_ORIGINAL` 是指定历史 JPEG，`MV_POSTER_APPROVAL_SOURCE` 是九张封面的独立准入文件，`TRIPLES_REVIEW_SOURCE` 是旧审阅目录。只在具备对应原件时从仓库外传入。[输入要求与可独立复核的部分](../../docs/codex/worklogs/20261213-view-contracts.md)
- PR 与手动运行的[持续集成](../../.github/workflows/production-checks.yml)在 Windows 和 Ubuntu 验证生产构建，Ubuntu 复用同一次构建运行全套。CI 可在核验原件后省去远端图片的重复拷贝，本机预览保留完整静态资源。[两种构建的适用范围](../../docs/codex/worklogs/20261214-fresh-clone.md)

## 预览和批量检查

第一终端在构建后启动隔离预览。每次运行使用新的临时本机 D1 数据库，不需要正式站凭证。

```sh
npm run preview:synthetic -- 8872
```

待[本机站点](http://localhost:8872/)可用，在第二终端启动只读检查服务。单独实播使用这个 `localhost` 地址。在同机同一构建中，直接用数字 IP 访问时，部分 YouTube 视频曾显示「此视频不能观看」，改用本机域名即可解码。先核地址和视频 ID，再判断是否要换源。上线后的验收仍以正式作品页为准。

```sh
node tests/browser/journey-server.cjs 8873 8872 --reviewed-imports
```

上面的命令在 614 条仓内快照记录之外，仅在检查进程中附加 W!TCHX《BLALA》歌词版和 AtHeart《3!4!》两个已核版本，共 607 条有视频作品、9 条占位。不修改快照或数据库。单独对照旧快照时，去掉 `--reviewed-imports` 启动。两种启动方式共用同一端口，任选其一。性能对照两端使用同一组选项。

核对当前全部作品时，按下表的 `mode=all` 分别跑 320、390 和 1440 像素，每宽的四个分片都要跑完。对 527 支有主舞台的作品，核对版本和评分提示。另 80 支逐一切到舞台，核无主舞台时未出现播放器或整体评分，点「返回 MV」恢复同一首歌和原有成员。所有作品都须回到原卡片，焦点和位置分别检查。

用 **Codex 内置浏览器** 打开[批量检查页](http://127.0.0.1:8873/__qa/)，点击「开始本批测试」。本机代理只读取同机 Worker 的 GET 页面，使用去除个人内容的公开目录，并禁止第三方播放器和遥测。回执单独写在终端列出的临时目录 `rows.ndjson`。退出时关闭测试标签，在对应终端按 Ctrl+C。勿把本机服务暴露到公网。

| 想验收的任务 | 使用的入口或参数 |
| --- | --- |
| 搜索与清空、按团翻页、逐首进 MV、切舞台、返回焦点和位置 | [IVE 手机作品库](http://127.0.0.1:8873/__qa/?mode=library&slug=ive&width=390&run=ive-phone) |
| 团体栏目、发行、媒体、时间轴和团内原生路径 | `mode=artist`，或按 `section`、`release`、`media`、`event` 逐类测 |
| 发行封面、标题和按钮点开后回到原位置 | [普通入口](http://127.0.0.1:8873/__qa/releases?width=390)及[切到发行筛选](http://127.0.0.1:8873/__qa/releases?width=390&mode=filtered)，见[复测与恢复](#从发行详情后退) |
| 全站或团内成员详情 | `mode=member` 或 `mode=artist-member` |
| 其他现场的站内打开、重载、关闭与回焦 | `mode=alternatives`，无符合条件的团单列 |
| 无主舞台时的文字对比度、显示宽度和返回焦点 | [独立核对 80 支](http://127.0.0.1:8873/__qa/?mode=no-stage&width=390&run=empty-phone)。加 `&design` 记录主题、外框横坐标与可用宽度。没有主舞台的作品已经纳入综合批次，无需重复相加 |
| 上述主路径综合批次，其他现场单独测 | [四个分片中的第一个](http://127.0.0.1:8873/__qa/?mode=all&width=1440&parts=4&part=0&run=desktop)，`part` 由 0 至 3。仅检查某团用 `slug`，跳过一团用 `exclude` |
| MV 与专辑的真实首项、文档、导航和键盘顺序 | [首页与目录](http://127.0.0.1:8873/__qa/interactions?width=390)，按需加 `slug` 和 `view` |
| 点卡到播放按钮可用、返回、进入团内作品页 | [访问测量](http://127.0.0.1:8873/__qa/speed?width=390&trials=2)默认测 IVE、ADYA、Cherry Bullet。[样本](tests/browser/catalog-speed-targets.mjs)固定首页和目录各自的 MV 与返回地址。同曲舞台不计为 MV 就绪。`scope=all` 只测各团首页，`slug` 指定三团以外的团也只测首页。无缓存对照在启动检查服务时追加 `--no-cache`。缺少 UDTT 受限图时原生入口仍记未通过。可另开 `scope=all&udtt=public`，需同时显示「重新读取」和《REALLY REALLY》本站原版链接，结果标 `public-fallback`，与原生入口分开统计 |
| 网络故障后能否重载和返回 | 另选检查端口，以 `--fail-detail-once` 让首次详情请求返回 503 并观察自动恢复。用 `--fail-detail-until-reload` 让当前文档持续失败，再验手动重载、返回或批次重试。两种模式各用新端口和匹配的构建。正式服务无此选项 |
| 首屏刚出现时的操作 | 新端口加 `--reviewed-imports --slow-start`，浏览器端组件脚本延迟 1.6 秒，资源不缓存。打开《LOVE DIVE》时立刻搜 IVE、点导航或打开手机菜单，核对搜索结果和去向。登录只在本机显示返回地址，不发起授权。打开旧影像时立刻按播放或回车，确认只开一次，在加载中关闭后不会重新播放。实际触发的脚本见输出目录 `slow-start.ndjson` |
| 团体资料暂时无法读取 | 另选端口，加 `--reviewed-imports --fail-artist-once`。按[原地址清单](../../docs/codex/evidence/20261213-review/editorial-sources.json)逐页单独打开。团体资料首次请求会在 850 毫秒后返回 503。六团目录（`directory.pages`）和 WOOAH 24 条已审详情在失败时仍可从主入口站内观看。其他详情先按页面提示点「重试」或「重新读取」。恢复后逐一核对片名、版本和原返回地址。每次新打开团页都会重新模拟一次 |
| 站内只读播放器文件加载失败 | 在新端口加 `--no-cache --fail-editorial-player-once`，以 W!TCHX《BLALA》Moving Mix 打开只读弹窗，确认首次 503 后重试同一视频。另用新端口加 `--no-cache --fail-editorial-player-until-reload`，检查连续 404 后出现「重新加载页面」，重载后可重新打开。回环检查屏蔽外部播放，媒体框恢复与正常解码分开记录 |
| 分屏时成员简介、标题或操作被挤掉 | 用普通检查服务打开[相邻断点](http://127.0.0.1:8873/__qa/widths)或[各团常用宽度](http://127.0.0.1:8873/__qa/widths?mode=survey)。检查方法和中断恢复见下文 |
| 从团页、菜单或成员档案回团体索引 | 在 `/?view=groups` 搜 STARSHIP，进 IVE 后点「团体索引」，确认仍是两团且焦点在 IVE。再从「成员档案」进入安俞真个人页，由菜单按 Enter 返回。另用 `--slow-start` 验链接一出现就点或按 Enter。直接访问团页的普通链接仍应打开完整索引 |
| 各团作品加载失败时的可读性 | 用 `--reviewed-imports --fail-detail-always` 启动独立检查服务，打开 `/__qa/error-states?width=390`。逐团核对标题、提示、按钮的实际颜色、对比度、高度和横向溢出。用完停止该服务 |
| 六团 11 支作品的 91 个成员位置 | 独立端口加 `--reviewed-portraits`，打开 `/__qa/portraits?width=390`，核本人图片、来源、历史图和关闭回焦。可指定 `work` 和 `member` 重试，或加 `&previews` 只核卡片。逐图实测仅额外允许当前作品已核实的发布方原图路径，默认批测保持禁止外部请求 |
| 两批轻量预览的 216 支作品、809 个位置 | 以 `--reviewed-imports --no-cache` 启动独立检查服务，按[逐图复跑方法](../../docs/codex/worklogs/20261214-portrait-previews-2.md)核三宽实际解码、裁切和传输。切换构建或端口时用新目录 |

### 从发行详情后退

常规 `mode=release` 直接访问详情。另用[发行入口实测](tests/browser/artist-release-return.mjs)从来源页逐项点击。打开[第一组](http://127.0.0.1:8873/__qa/releases?width=390&parts=4&part=0)，将 `part` 依次改为 0、1、2、3，再打开[发行筛选](http://127.0.0.1:8873/__qa/releases?width=390&mode=filtered)。每档重复，使用 320、390、1440 三个宽度。两批合计每宽检查 146 个来源页。UDTT 受限原生页使用独立的[合成目录](tests/udtt-public-actions.test.cjs)，正式站另验。

- 运行时记录当前团、页面序号和本页进度。中断后在相同筛选和分片后加 `&from=页序号`，取最后未完成页的 `pageIndex`，从 0 计数并重跑该页。单团复验可用 `?width=390&slug=ive`。加 `&repeat` 验证后退、前进到同一张发行、再后退，两次都要回到同一入口。加 `&diagnose` 只记匿名页面的导航状态和纵向位置，便于区分保存失败与页面尚未就绪。
- 验证团体资料读取失败时仍可打开的发行，在独立端口启动 `node tests/browser/journey-server.cjs 8874 8872 --reviewed-imports --fail-artist-always`，将上述检查地址端口改成 8874。记录仍显示哪些入口，核对 `artist-reads.ndjson` 的 503 和两次返回，资料不可读时未显示的入口单列。
- 本机代理只向隔离预览转发 GET 及必要的页面导航字段。不能丢弃 React 服务端组件请求的 `RSC` 标记，否则重新前进时可能变成整页重载。Cookie、登录凭证和写入动作都不传给预览服务。
- 从 `rows.ndjson` 的 `release-page` 核入口总数，`entries=0` 单列。用 `width`、`url`、`index` 对应每条 `release-return`，核对原按钮说明和详情地址。后退后位置、控件顶边与原值相差不得超过 4 个 CSS 像素，焦点还要在原入口。重复测量保留首个错误并列明复测原因，不能把不同运行的记录直接相加。

### 图片未加载时的首页

在独立端口运行 `node tests/browser/journey-server.cjs 8875 8872 --reviewed-imports --slow-artist-photos`，打开[团页图片检查](http://127.0.0.1:8875/__qa/slow-images?width=390)。分别检查 320、390、1440 宽。可附加 `&slug=geenius&slug=ive&detail` 核对这两团的原图位置和后续内容。分片用 `&parts=4&part=0`，依次运行到 `part=3`。

只延迟本机 `/artist/` 和 `/design-review/` 下的图片。普通图片延迟 1.3 秒，文件名以 `preview-` 开头的缩略图延迟 2.6 秒。常规首页检查保留原有 `/artist/` 的取样范围。读取 `rows.ndjson` 时，用团名、宽度、文件和同图序号配对。仅对照读取时还未完成、随后确实解码的图片。`ok` 表示取得页面测量，`changed` 统计宽高变化超过 1 个像素的位置。未配对的 `unpaired` 可能在可视区域以外，单列复查。这个选项不用于访问速度测试。

[所有发行来源页](http://127.0.0.1:8875/__qa/slow-images?mode=release-sources&width=320&parts=4&part=0)还会查 `/design-review/`。为每档宽度跑完 4 片，分别取得 34、39、39、34 页。按 `url`、`width` 和图片序号复核，`parentChanged` 统计父容器高度变化超过 1 CSS 像素的图片数。`linkMoved` 统计相邻可见入口纵向移动超过 1 CSS 像素的图片数，只比较同序号、同标签的链接或按钮，不含横向移动和零尺寸入口。`unmeasured` 单列未滚到、已在缓存中、被隐藏和实际失败的图片。该检查不会主动滚动，零尺寸项要进入实际页面，滚到该处再核。

- 加载慢时的[返回实测](http://127.0.0.1:8875/__qa/releases?width=320&slug=itzy&repeat&await-images)只检查 ITZY 发行目录、KiiiKiii 首页和 VCHA 首页。逐个替换 `slug`。VCHA 另在带 `--slow-artist-photos --fail-artist-always` 的独立服务复验。每次后退先查稳定的 4 次读数，再等至少 3 秒和可见图片加载完成，查 `images.late`。两次后退的初测、迟到图片后的读数都要通过。
- 字体测试单独启动服务，将图片延迟参数替换为 `--slow-izna-font` 或 `--fail-izna-font`。前者将 Bebas Neue 延迟 2.1 秒，后者返回 503。VCHA 使用 `--slow-vcha-font` 或 `--fail-vcha-font`，仅影响该服务的 Space Grotesk 请求。在对应团体首页按 320、390 和 1440 宽核对横滚、原图按钮、团名及相邻照片。用服务输出目录下的 `izna-font.ndjson` 或 `vcha-font.ndjson` 确认实际触发了故障。

### 各团页面宽度与中断恢复

[宽度检查](tests/browser/artist-responsive.mjs)分两种。默认先测 13 团的关键页面，在每个目标断点两侧和两个整数之间用浏览器实际的媒体查询判断。用 `?mode=survey` 检查本机可读的 50 团栏目、成员及发行入口，依次测 320、390、600、700、768、820、912、1024、1051、1152、1201、1280、1440 像素。两种模式均可加 `slug` 单测一团。只测界面和布局，UDTT 受限原生页另验。

每页完成后保存一组记录。以终端列出的 `rows.ndjson` 为准，按 `run`、`slug`、`url`、`edge`、`slot` 复核。`width` 是媒体查询测得的宽度，`body` 是扣除滚动条后的正文宽度。浏览器取整后没有落在两档之间时记为「未测得」。重新测量前先检查 `valid` 和 `failures`。不要将调整内嵌页面宽度计为浏览器的 80% 或 125% 原生缩放测试。

宽度检查中断后，在相同构建、模式和团体范围下，找到最后一个整页已写入的 `index`，加一后用 `from` 续测。序号从 0 开始，例如 `/__qa/widths?mode=survey&from=12` 从第 13 页开始，重试某页直接用该页序号。每次启动产生新的 `run`，按入口和宽度核对前后两批，保留初次失败，结果去重。

### 综合浏览批次的恢复

`/__qa/` 下的作品和成员检查默认创建新批次。中断后可复制开始测试后地址栏中带 `resume=1&batch=…` 的地址，在原服务、原浏览器的新标签里点「恢复本批测试」。也可保留原条件及 `run` 加 `resume=1` 恢复同名最近一次。仅跳过已完整通过并写入回执的团。失败后点「重试未通过的团体」，按批次和尝试编号核对，保留初次失败。服务重启后新建批次。没有符合条件的页面不计成功。

同一版代码下，用终端显示的 `rows.ndjson` 和浏览器开始检查后的完整地址离线核对。用单引号包住链接，保留所有查询参数。只有原服务用过 `--reviewed-imports` 时才加该选项。需要逐项查看失败、重复和缺失的目标时加 `--json`。

```powershell
node scripts/check-journey-receipts.mjs '回执文件的完整路径' '地址栏中的完整恢复链接' --reviewed-imports
```

此命令只读本机文件，不打开链接，也不接触本人数据库。按原批次分团，以每团最后一次完整通过为准。最新一次仍缺项或与前一次交错时，该团不计通过，不能拼接两次结果。旧尝试单列。交错时停止并发重试，新建独立批次。命令退出码 0 表示文件内记录齐全，1 表示待复核，2 表示参数、清单或数据有误。旧记录缺少清单标记时，只能按所给地址和当前目录核对，无法排除原先范围更大。此命令适用于 `/__qa/`，目录顺序、发行返回等专项另查各自回执。

页面计数可能领先文件写入。文件已收到数据也不能证明浏览器收到了确认。以页面「本批已完成」和离线检查结果共同验收。发送出错时查看本机测试页控制台，区分超时、连接中断、HTTP 状态和缺少确认。不要把回执或含批次编号的链接贴到公开仓库。

`width` 指测试框宽度，真实视口、正文可用宽度与原生缩放单独记录。公开目录、owner 身份、隔离保存和正式站实播分开验。播放器出现或公开元数据不能证明视频解码成功。

UDTT 的受限原图只在既有投递范围内检查。本机合成库没有原件登记时，原生页可能在 `/api/editorial-assets/viewer` 返回 409。保留失败回执，按以下方式拆分批次。

1. 每宽的四个 `mode=all` 分片和 `/__qa/interactions` 分别加 `&exclude=udtt`。其余 50 团照常检查。
2. 对 UDTT 单独跑 `mode=library&slug=udtt` 和 `mode=member&slug=udtt`，覆盖通用作品库与成员页。其他现场按 `mode=alternatives` 全量复跑。
3. UDTT 的 20 条原生路径在提供原件的目标环境逐项核对，单列版本和宽度。[上次正式站双宽记录](../../docs/codex/evidence/20261213-review/live-udtt.json)与 [320 像素记录](../../docs/codex/evidence/20261213-review/live-narrow-and-stages.json)供对照。新版未在该环境实测前仍待验。

## 本机验证成员评分

以下两个入口各用一份独立的内存 SQLite 数据库。每条命令用一个终端运行。无需启动 Worker 或登录正式站。

```sh
node tests/browser/score-server.cjs 8876
node tests/browser/score-server.cjs 8877 --witchx
```

在内置浏览器打开 [AtHeart《3!4!》七人](http://127.0.0.1:8876/?width=390)或 [W!TCHX《BLALA》五人名册](http://127.0.0.1:8877/?width=390)。后者只使用团体具名资料照，不推断出镜。把 `width` 改成 `320` 和 `1440` 分别复验窄手机和桌面。

《3!4!》直接从本人照片下进入评分。《BLALA》先在「添加成员评分」中选择本人，资料照出现后再从照片下进入。输入表现 0、造型 8.5，保存后点「重载读回」。也可在空白批次点击逐人验证，检查回滚、回执丢失与重试。七人批次 9 次请求应为 7 笔实际写入，五人批次 7 次请求应为 5 笔。同端口的标签共用模拟数据，换宽度前先点「清空本机模拟分数」再刷新其他标签。关闭进程会丢弃全部模拟数据。

另用 `node tests/browser/native-score-server.cjs 8898` 复验已有成员评分。访问[本机六首作品](http://127.0.0.1:8898/run?width=390)，分别用 320、390、1440 宽核对本人入口、舞台往返、失败重试、重开读回与访客只读。[逐首目标与隔离方式](../../docs/codex/worklogs/20261214-browser-runners.md)

### 在本机模拟换源、还原分数和核对保存

用 `node tests/browser/score-recovery-server.cjs` 启动单独的只读服务。只在 Codex 内置浏览器打开终端打印的回环地址。每项评分均来自测试页内存，使用正式编辑器和团体样式，不读取个人记录。修改样式或组件后重启服务。

| 在地址末尾添加 | 验收范围 |
| --- | --- |
| 不添加参数 | IVE、LE SSERAFIM、LOONA 的 320、390、1440 px 三宽，各验舞台、MV、成员、双冲突、丢回执，共 45 项 |
| `?all` | 51 团三宽，765 次恢复检查，另查 153 个窄版公开署名卡的正常编辑，共 918 项 |
| `?all&extended` | 同一批次另记主题颜色、初始值、空分、内容宽、字号、保存和加减按钮的实际点击区域。核对字段名、未保存提示和成功回执的可读性 |
| `?all&extended&theme=triples&width=320` | 单团单宽。省略 `width` 可跑该团三宽 |
| `/meovv?inspect=member` | 停在成员评分冲突状态，方便目视核查。可换成 `/loona?inspect=credit` 查窄署名卡 |

等待页面标题显示结果，查看 `#results`。用相同主题、相同宽度和同一测量版本作前后对照。按 `width` 记录实际视口，按 `clientWidth` 记录正文可用宽。单项失败会保留结果并继续。三项作品分场景和回执核对使用普通输入框。成员卡和原生署名评分在 LOONA、tripleS 使用加减控件，另 49 团使用普通输入框。署名卡模拟版本明确时的正常编辑，版本冲突后的还原在成员卡核对。合成场景不代表每团线上都有对应署名记录。

`border-box-v2` 用输入框实际外宽减去左右边框和内边距各一次。内置浏览器的数字输入框可能已经从 `clientWidth` 排除了内边距，保留该读数及差值供核对。初值、未评分、10 或 10.0、8.4 均按真实字体和对齐方式测量。`suffixIntrusion` 表示“/ 10”进入内容区的像素数，`suffixOverText` 表示遮住文字。没有预扣浏览器原生微调按钮的宽度，临界项须目视复核。早期重复扣减内边距的结果不能用于计算提升。

`extended` 单独统计空分和按钮尺寸，原有场景计数保持独立。保存、还原、加减按钮均按实际宽高核对 24 px 与 44 px 两档，设计目标至少 44 × 44 px。每个场景的 `extended.vars` 记录六个主题色值，`editor`、`fields`、`initial`、`inputs`、`save` 分别记录编辑器、列宽、初始输入、当前分数和可用保存按钮的实测信息。内边距按上、右、下、左排列。[详细操作和边界](../../docs/codex/worklogs/20261214-score-recovery-browser.md)

扩展结果中的 `labels`、`unsaved`、`saved` 分别记录字段名、未保存和保存成功提示。检查 `under45`、`manual`、`incomplete` 是否为 0，并核对最小对比度。浏览器存在半透明层或渐变时要单独查看。仅看标题里的通过数会漏掉这些项目。[编辑区对照](../../docs/codex/evidence/20261213-review/score-layout.json)

### 完整作品页的换片和重试

运行 `node tests/browser/mv-draft-server.cjs`，在内置浏览器打开打印的地址。默认三宽各验已有署名、历史成员卡、个人署名和名册补选，分别模拟未保存、回原片核对、留在新片核对。另用 `?reverse=1` 核对三宽共 9 项从历史卡切回署名照的操作，确认本人两个入口都回到同一张表单。查看 `#results` 的 36 条结果、240 个画面和输入遮挡统计。加 `?entry=card&scenario=retryB&width=320` 只重跑 STAYC 的一条路径。[重跑参数和读回标准](../../docs/codex/worklogs/20261214-mv-draft-browser.md)

### 管理页的备份清单和造型图

用 `node tests/browser/backup-directory-server.cjs` 打开独立的合成管理页。初次显示两卷。刷新、报错和准备期间都应撤下旧卷，重试取得新清单后只显示新卷。页面不提供真实下载。判定方法见[备份目录复测](../../docs/codex/evidence/20261213-review/backup-directory.json)。运行 `node tests/browser/photo-import-server.cjs` 检查批量造型图，按[逐图续传验收](../../docs/codex/worklogs/20261214-photo-import.md)核对失败位置、重试和已成功的图片没有重发。上述检查均用独立终端和本机模拟资料。

## 查找代码和测量结果

- [主入口](app/page.tsx)负责浏览、阅读上下文和恢复。[团页路由](app/artists/)与[团体注册表](data/artist-timeline-registry.json)用于核对 51 团的实际差异。
- [作品详情](components/catalog/work-detail.tsx)负责版本、评分与返回。[按需进入详情](components/catalog/work-detail-entry.tsx)只缓存代码模块。[播放器](components/work-video-player.tsx)与[舞台来源](lib/idol/stage-source.ts)按实际视频、章节与分 P 区分。
- [公开目录投影](lib/idol/public-catalog.ts)与[服务端接口](app/api/)控制数据边界。[舞台批量核对](../../docs/codex/STAGE-OWNER-PREFLIGHT.md)规定实时身份、空分、日志及前像要求。私人材料和临时导出保存在仓库外。
- 构建后运行 `node scripts/report-artist-client.mjs` 比较静态 JS 的逐文件 gzip 大小。在 8873 端口启动上文的 `journey-server.cjs` 后，运行 `node tests/browser/work-detail-catalog.cjs http://127.0.0.1:8873` 核对公开目录及精确作品请求。网络时延用实际页面另测。

## 开发与部署环境

本地默认使用 portable。`npm run dev` 使用 Vinext 热更新，默认端口 5173。生产构建通过 Vite 加载同一份 [Vinext 配置](vite.config.ts)。`npm start` 在回环地址使用本机已有的 Wrangler 持久化目录，数据状态可能与一次性合成预览不同。

托管 Linux 沿用 Sites 选择的执行环境和受控构建脚本，保留 Bash、flock、curl、sha256sum 和 GNU timeout。环境和身份处理见[运行环境选择](scripts/execution-profile.mjs)和[环境变量处理](scripts/sites-env.mjs)。本地开发不需要复制正式站登录头。正式发布须获当次授权，源码推送、构建和发布分别留证。

[早期模板的登录、托管环境和本地迁移说明](https://github.com/KAtOReNA7/idol/blob/61180b5b7c9710b6d4ae79fa86f5304d05e86fe5/apps/idol-site/README.md)仅供溯源。
