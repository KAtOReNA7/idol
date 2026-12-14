# 2026-12-14 · 从舞台返回团内原入口

[场景表](../evidence/20261214-portraits/design-followup.csv)第 16、17 项对应 ifeye《r u ok?》STUDIO CHOOM ORIGINAL 和 ODD YOUTH《THAT'S ME》官方表演版。仅核对公开页面与返回操作，未实际播放、写入评分或发布。

## 复现与判断

主控使用 Codex 内置浏览器，在本机匿名生产构建上分别以 390 × 900 和 1440 × 900 复验。第一次使用定位器点击，第二次在同一旧构建、同一入口和相同初始位置，通过全局 Enter 激活已聚焦的链接。下表记录页面顶部距离，单位为 CSS 像素。两次都用站内返回按钮。

| 原入口与宽度 | 离开前 | 定位器点击后返回 | 键盘激活后返回 | 键盘返回后焦点 |
| --- | ---: | ---: | ---: | --- |
| ifeye，390 | 196 | 511 | 196 | 原入口 |
| ifeye，1440 | 15 | 243 | 15 | 原入口 |
| ODD YOUTH，390 | 14 | 14 | 14 | 未回原入口 |
| ODD YOUTH，1440 | 114 | 229 | 114 | 未回原入口 |

定位器点击后出现的三次位置差分别为 315、228、115 像素，均与点击前卡片中心到视口中心的有向距离相同。改为全局 Enter 后，四次页面滚动值和卡片顶边都精确恢复。ifeye 使用[原生宿主](../../../apps/idol-site/lib/idol/ifeye-runtime/host.mjs)记录实际离开时的滚动值，恢复时使用 `preventScroll`。本例保留该实现。后来发现的 ifeye 首页《NERDY》同址多入口问题另行修复。

ODD YOUTH 在相同位置仍两次丢失键盘焦点。原页面没有给站内播放链接设置可供返回查找的唯一标识。外层回调还会丢失点击来源，目录响应稍慢时，页面首次恢复焦点的时机又早于链接挂载。

## 修复与专项验证

- [ODD YOUTH 影像详情](../../../apps/idol-site/components/oddyouth-artist.tsx)沿用现有影像键，通过已有的 `ArtistFilmPrimary` 传给站内入口。保留原点击事件，等目录响应使链接可用后，再由现有的返回逻辑恢复滚动和焦点。未调整布局、样式、评分绑定、记录来源或外链。
- [隔离交互测试](../../../apps/idol-site/tests/oddyouth-film-return.test.cjs)使用公开资料和空分记录。两项在旧代码上均失败，修复后 2 / 2 通过。验证两个站内舞台使用各自入口、四条纯资料演出仅有站外原片，异步目录返回后焦点落回同一链接，浏览位置保留 114 像素。
- [场景脚本](../../../apps/idol-site/tests/browser/artist-screen-journeys.mjs)对两团从离开视口中心至少 24 像素的真实焦点开始。返回后需连续四次读到同一可见入口有焦点，页面滚动值和入口顶边相比离开前均不超过 4 像素。每次回执含原始坐标、返回地址、入口标识及测量状态。使用不同操作方式时分开保存目录。

在 `apps/idol-site` 下运行了以下检查。九份测试文件合计 73 / 73 通过，类型检查通过。ESLint 无错误，原页眉及页脚字标保留两条原有 `<img>` 提示。

```powershell
node --test --test-concurrency=3 tests/oddyouth-film-return.test.cjs tests/oddyouth-content.test.mjs tests/oddyouth-review-catalog.test.mjs tests/oddyouth-review-isolation.test.mjs tests/oddyouth-review-routing.test.mjs tests/artist-film-primary.test.cjs tests/member-work-focus.test.cjs tests/artist-roster-return.test.cjs tests/ifeye-native-integration.test.cjs
node node_modules/eslint/bin/eslint.js components/oddyouth-artist.tsx tests/oddyouth-film-return.test.cjs tests/browser/artist-screen-journeys.mjs
npm run typecheck
```

## 新构建验收

主控在新构建上用 Codex 内置浏览器运行 `run(iab, directory, {scenes:[16,17], widths:[390,1440]})`。默认 `stageActivation:'focused'` 用全局 Enter。可另开输出目录，用 `stageActivation:'pointer'` 直接按视口坐标点击，`stageActivation:'locator'` 复现最初的定位器操作。三种方式保持相同的返回断言。旧回执与历史构建对照保留。正式站结果依发布授权另行记录。

## 时间轴和目录对照

v5 有一轮 36 项中 35 项通过。KiiiKiii 第 9 项手机视口从滚动 0、入口顶边 456 出发，定位器模拟按键把链接移到屏幕中心，返回时是滚动 28、顶边 428。v6 特意从离中心 40 像素的可见入口出发，单独保留定位器偏移 13 像素的失败。对同一已聚焦链接发送全局 Enter 或直接点它的视口坐标，离开和返回时均为滚动 68、顶边 388。保留页面原逻辑，只调整测试中激活入口的方式。

| 复验范围 | 通过 | 严格检查返回位置 | 最大滚动及顶边偏差 |
| --- | ---: | ---: | ---: |
| 18 个代表页面，390 与 1440 像素 | 36 / 36 | 32 | 0 像素 |
| 11 个场景按实际位置点击，两宽 | 22 / 22 | 22 | 0 像素 |
| AtHeart 同一事件的两条报道，320、390、1440 像素 | 3 / 3 | 只检查来源链接 | 不适用 |

[按操作和宽度保存的结果](../evidence/20261213-review/artist-return.json)含两次定位器偏移。时间轴和舞台分别在两宽用两种方式测量，36 次均连续四次读到同一入口恢复焦点和位置。其他 18 次目录核对连续读取三次。AtHeart 核的是本站列出的两条不同报道地址，未把它们计为两个事件。正式站尚未复验开发改动。

在包含首屏操作修复的 Windows 第 53 轮构建，用新输出目录重跑上表所有场景。36、22、3 项再次全部通过，分别核对相同场景、入口和视口。54 组严格检查的滚动、入口顶边、可见性、焦点与稳定读数和前轮逐项一致，最大偏差 0。与首轮结果共用一次计数。其余团体的同址多入口另见[团首页和作品目录](20261214-artist-work-return.md)，51 团从公共作品库返回见[三宽验收](20261214-public-journeys.md)。
