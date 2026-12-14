# 2026-12-14 目录读取、故障恢复与兼容性

## 原先单独读取目录的 20 个团页

接口返回 HTTP 200 且列表中混有空记录时，旧页面仍会接收这份目录。进入作品或成员详情后，页面可能读不到作品、成员或评分关联而清空。处理后在接收前调用[目录校验](../../../apps/idol-site/lib/idol/catalog-shape.ts)，保留各页已有的公开内容、错误提示和重试方式。只调整读取与导航，不改写入、鉴权、媒体、视觉样式或私人数据。

从正式入口 `app/artists/<团名>/page.tsx` 追踪到实际组件。Kep1er、UNIS 的正式组件在 `components/design-review/`，YOUNG POSSE 用 `components/youngposse-artist.tsx`。旧预览不计入覆盖。

| 页面 | 读取方式 |
| --- | --- |
| ADYA、BEWAVE、Candy Shop、Geenius、ODD YOUTH、SPIA、TRACER、W!TCHX、YOUNG POSSE | 9 团保留公开资料，记录不可用时使用原来的「重试记录」。共用[请求管理](../../../apps/idol-site/components/use-artist-page-catalog.ts) |
| AtHeart、HITGS、VCHA | 与上组共用请求管理，仍要求目录类型为团体、团体编号相同，并且目录中恰好有一个相符的团体 |
| VVUP | [独立保留](../../../apps/idol-site/components/vvup-artist.tsx)首次访问的公开目录及再次读取时的上一次目录状态，维持滚动恢复和既有加载提示 |
| BADVILLAIN、Billlie、Kep1er、LOONA、MEOVV、NewJeans、UNIS | 保留原有本地重试、整页重载、标题导航和焦点处理差异，接收数据前执行同一套目录校验 |

### 20 团同条件对照

在 Windows 上从实际组件读取请求逻辑，使用相同的合成目录和 HTTP 200 响应。每团 7 组，共 140 次。结果按每组被页面接收的次数统计。原始 GET 地址、禁用缓存、只读取当前舞台的请求头和 30 秒超时规则未变。每组单次打开只发一次目录请求，未发送保存请求。

| 输入 | 修改前接收 | 修改后接收 |
| --- | ---: | ---: |
| 合法目录，含评分 0 | 20 / 20 | 20 / 20 |
| 成员、作品、评分均为空数组 | 20 / 20 | 20 / 20 |
| 作品数组含空记录 | 20 / 20 | 0 / 20 |
| 评分数组含空记录 | 20 / 20 | 0 / 20 |
| 成员的团体关联为 null | 20 / 20 | 0 / 20 |
| 评分的成员关联写成对象 | 20 / 20 | 0 / 20 |
| 返回另一个团体的范围标记 | 17 / 20 | 17 / 20 |

最后一行单列原有处理差异。AtHeart、HITGS、VCHA 会拒绝错团范围，其余 17 页不以这个标记限制读取。该实验只改范围标记，没有将成员或作品换成其他真实数据。不能据此认定其余页面已检查团体归属。

采用 React 服务端渲染、仓内公开团体编号和合成记录，对照 20 团首页、成员列表、作品列表，**60 份 HTML 逐字一致**。各团原有团体索引地址统一通过现有路由函数生成，仍为 `/?view=groups`。React DOM 和 LinkeDOM 中逐团派发普通、Ctrl、Command 三种点击，60 次均未被应用拦截，地址保持一致。Kep1er 先展开手机菜单再点击。该项验证浏览器原生点击行为所需的链接和事件，未在真实浏览器开新标签。

### 首次目录返回前的 13 团

在相同的 React Profiler、LinkeDOM 和模拟 1100 × 800 窗口中，打开正式团页 `?section=works&format=mv`，延迟返回首份目录，记录从挂载至响应返回前的 React 提交次数。每次提交表示 React 完成一次页面更新。首次读取的等待状态改为随当前请求计算，避免在首屏挂载后额外设置一次加载状态。

| 页面 | 修改前 | 修改后 |
| --- | ---: | ---: |
| 9 个公开资料和个人记录分开读取的页面 | 18 | 9 |
| AtHeart、HITGS、VCHA | 3 | 3 |
| VVUP | 2 | 1 |
| 合计 | 23 | 13 |

13 次初始挂载都保留，减少了 10 次重复更新。本次测量没有取得正式站首屏时间或网络耗时，不能把提交次数的降幅当作访问时间降幅。

### 受托读取、中断与恢复

这 13 团分别用真实页面及模拟 DOM 验证本地请求尚未完成时，由外层页面接管读取。外层传入 `catalog: null` 表示外层还在读取或报告错误。此时取消原请求，延迟到达的错误不能覆盖当前内容。随后由外层传入可用目录，再撤回受托数据，页面只发一次新的本地请求。再次切换并在待处理请求中离开页面，确认请求取消。**13 / 13 通过**。VVUP 另测有效目录、外层报错、重新本地读取、空作品记录、重试恢复，原网址不变，重新加载时保留「正在打开 VVUP 档案」。

[页面与手帐恢复测试](../../../apps/idol-site/tests/catalog-shape-integration.test.cjs)同时覆盖错团、重复团体、重试和索引点击。[LOONA](../../../apps/idol-site/tests/loona-read-deadline.test.cjs)与 [MEOVV](../../../apps/idol-site/tests/meovv-read-deadline.test.cjs) 的单独超时测试接入真实校验函数，合成作品补齐团体关联。开发者可在 `apps/idol-site/` 运行以下测试复查。

```powershell
node --test --test-concurrency=3 --test-reporter=spec tests/catalog-shape-integration.test.cjs tests/artist-page-catalog.test.cjs tests/rocketpunch-reader.test.mjs tests/loona-read-deadline.test.cjs tests/meovv-read-deadline.test.cjs tests/badvillain-independent.test.cjs tests/billlie-figma-design.test.cjs tests/loona-independent.test.cjs tests/meovv-figma-design.test.cjs tests/meovv-independent.test.cjs tests/newjeans-independent.test.cjs tests/kep1er-editorial.test.cjs tests/unis-editorial.test.cjs tests/artist-navigation.test.cjs tests/image-host-matrix.test.cjs tests/witchx-portrait-credit.test.cjs
```

本次运行 16 份定向测试共 431 项全部通过，`npm run typecheck` 通过。共享读取组件和三份改动测试的严格 ESLint 通过。当次 20 个团页组件另有 3 个旧错误和 49 个警告，涉及 Kep1er 两个首页链接、Billlie 搜索框同步、原生图片、替代文本和未使用参数。上述统计仅指该轮定向复验。未在浏览器或正式站操作私人页面，未上线。

## 51 团与普通入口的目录兼容性

[目录取值](../../../apps/idol-site/lib/idol/catalog.ts)将未评作品和未评成员分数写为 `null`，未填艺名或曲名写为空字符串。页面会对数值保留一位小数，并对艺名、曲名去空格或转换大小写。缺字段、数字艺名或对象标题会让这些操作报错。[读取校验](../../../apps/idol-site/lib/idol/catalog-shape.ts)在替换当前目录前检查上述字段、社交账号、舞台备选版本和观看线索。仍允许实际零分、历史成员没有现役团、空中文名、缺省喜爱度和未收录粉丝数。

| 同一类合成回执 | 调整前复现 | 调整后 |
| --- | --- | --- |
| 作品漏掉评分字段 | 12 个团的作品入口，以及普通作品库和详情报错 | 全部复测路径无运行错误，普通入口可重试 |
| 艺名为 `null` | 5 个团的作品入口和普通成员列表、成员详情、作品详情报错 | 上述路径无运行错误 |
| 作品有补充资料但没有备选列表 | 17 个团的作品入口和普通作品库报错。切到舞台时，空行或没有版本的备选演出也会报错 | 舞台详情可在原网址重读，空列表仍显示「暂无舞台」 |
| 成员账号列表为 `null` | XG 与 aespa 成员详情无法显示 | [成员页](../../../apps/idol-site/components/expanded-artist.tsx)按空列表展示，成员编号和关联作品保留 |
| 图片查看器不可用，作品标题误为对象 | UDTT 备用链接报错 | 在[读取目录](../../../apps/idol-site/components/candidate/udtt-native-design.tsx)时检查链接编号和标题。重试后恢复原作品链接。受保护的运行模块、原件与投递清单保持不变 |

### 复查口径

- Windows、Node 24.16.0、React 与 LinkeDOM，模拟窗口 1100 × 800。在内存中编译正式的 51 个团页入口和普通入口，拦截目录请求。只用公开成员编号定位路径，目录、评分与状态均用合成值。46 团取公开时期表编号，ODD YOUTH、Geenius、HITGS、AtHeart 与 WOOAH 取本团公开编辑资料中的编号。UDTT 的图片查看器固定返回 404，专测已有备用入口。
- 作品列表、成员列表、带成员编号的详情查询各 1,377 次。每团 11 种兼容输入和 16 种异常输入，合计 **4,131 次**，无渲染异常或空白页面。正常输入共 1,683 次，没有目录故障提示。异常输入的独立团页按各自已有行为显示公开内容或错误提示，并非每个团都显示同一种按钮。
- 普通首页、作品库、成员库、团体索引、成员详情、作品详情、观看记录、偏好统计各跑同一组 27 种输入，共 **216 次**。兼容输入 88 次均可打开，异常输入 128 次均有可恢复提示。刷新失败保留同一身份下已有目录，恢复后显示新标题。登录权限变化的回执不复用旧目录。
- 兼容输入覆盖正常资料、全零分、历史成员、空姓名和歌名、中文名或姓名为 `null`、粉丝数与日期未知、字符串零粉丝数、空账号列表值、未收录发行日、数字零粉丝标签。异常输入覆盖作品或成员两项评分缺失、艺名为空值或数字、中文名对象、歌名对象或缺失、数字发行日、缺备选列表、备选空行或缺版本、观看线索空行、账号空行、账号列表为对象、数字采集日期。
- 两份完整合成目录及 `data/social-facts.json` 的 188 条团体账号、165 条成员账号均通过。用 `candidate37.synthetic.json` 扩成 51 团、340 人、614 部作品、4,195 条评分。预热 80 次后交替测试，每轮 40 次、共 21 轮。单次校验的轮均耗时中位数从 0.0530 毫秒到 0.0565 毫秒，输入量翻倍后 0.1138 毫秒。这项测量只反映本地校验开销。
- 本节以模拟页面验证读取与恢复，未访问真实私人记录、原片或正式站，未替代浏览器验收。Billlie 后续已改为当前页面重试，[集成用例](../../../apps/idol-site/tests/catalog-shape-integration.test.cjs)保留作品和团体索引检查，并验证重试未触发整页重载。

### 定向检查

上节 16 份测试加上以下 14 份，共 773 项，761 项通过、0 项失败。另有 12 项按原规则跳过，缺少独立核验的 `UDTT_NATIVE_ORIGINAL`。受限资源完整性、历史字体清单与图片失败后的公开作品入口已分别通过。执行 `npm run typecheck` 通过。目录校验和五份相应测试通过严格 ESLint。两个团页组件有 2 条原有警告，分别为手动样式表与未使用变量。

```powershell
node --test --test-concurrency=2 --test-reporter=spec tests/catalog-read-deadline.test.cjs tests/home-read-deadline.test.cjs tests/catalog-concurrency.test.cjs tests/expanded-read-deadline.test.cjs tests/browser-catalog.test.cjs tests/expanded-artist.test.cjs tests/udtt-load-recovery.test.cjs tests/udtt-editorial-reads.test.cjs tests/udtt-information-identity.test.cjs tests/udtt-native-portrait.test.mjs tests/udtt-private-build-assets.test.mjs tests/udtt-private-viewer.test.mjs tests/udtt-storage-adoption.test.mjs tests/unused-unis-font-build-assets.test.cjs
```
