# 作品播放器故障与重试的本机复测

## 12 月 14 日的结果

访客的封面加载失败时，长片名会挤到「重试封面」下方。播放器报错后，键盘焦点还会回到整页，用户得重新找到重载按钮。本轮让标题和两枚按钮在窄屏自然换行。错误发生时若焦点仍在播放器内，就移到「重新加载视频」，重试后回到同一视频的新框。已经去别处操作的访客可以留在原处。

用同一组 51 支 MV 和 50 支舞台、相同宽度及隔离错误重测。样例来自 51 团，W!TCHX 没有符合本项条件的完整 YouTube 舞台。[逐团作品 ID、画板节点、宽高差及故障分项](../evidence/20261213-review/player-status.json) · [Figma 桌面与双手机状态](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1941-8136)

| 视口和正文同宽 | 版面与操作通过，修改前 → 修改后 | 故障焦点通过，修改前 → 修改后 | 对比度不足的样本 |
| --- | --- | --- | --- |
| 320 px | 0 → 101 | 0 → 101 | 56 → 0 |
| 390 px | 7 → 101 | 0 → 101 | 56 → 0 |
| 1440 px | 82 → 101 | 0 → 101 | 56 → 0 |

每宽各有 1,209 处颜色检查和 531 个按钮读数。320 px 原有 7 次按钮重叠。新版各宽无文字遮挡、越界、点不中及小于 44 px 的操作按钮。每宽 26 个 RUTUBE 等待提示另核，《CLIK CLAK》三宽还实等了各 8 秒。ifeye 的金色按钮在一次中间构建中退回深灰字，两个版本共六处失守。现由主题生成器按实际字色计算对比度，51 团里只改动 ifeye 的深色前景。

[画板](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1941-8136)共 153 张，2,310 个文字层未发现出界或相互重叠。与浏览器对应的 609 个图框宽度都在 1 px 偏差内，514 个高度在 1 px 内。另 95 个受标题换行、字体和按钮行高影响，高度相差最多 33.333 px。保留自然换行。AtHeart《3!4!》的原帖只有在仍有媒体框时使用 520–660 px 高度，报错后恢复到常规框。补充观看窗口的重新打开和焦点见[独立记录](20261214-alternative-viewing-close.md)。

## 复跑

在 `apps/idol-site/` 运行以下命令。改过组件、脚本或样式后重启服务。

```sh
node --test tests/player-status-browser.test.cjs
node tests/browser/player-status-server.cjs
```

用 Codex 内置浏览器打开终端打印的本机地址。每项采用独立的 320、390 或 1440 px 视口。单项失败后继续执行后续样例。

| 路径 | 检查内容 |
| --- | --- |
| `/` | 51 团各一条 MV，三宽共 153 项 |
| `/?view=stage` | 50 团各一条完整 YouTube 舞台，三宽共 150 项。W!TCHX 未找到符合条件的样例 |
| `/?view=all` | 以上两批共 303 项 |
| `/?theme=saymyname&width=320` | 单查《WaveWay》，保留整项结果 |
| `/?theme=babymonster&width=390&inspect=waiting` | 停在《CLIK CLAK》的等待提示。另查《DRIP》可用 `?theme=drip&width=390` |
| `/mv/saymyname?inspect=cover` | 按当前窗口宽度停在封面加载失败页 |
| `/alternative` | [补充观看两条独立路径](20261214-alternative-viewing-close.md)，单独计数 |

可用 `inspect=cover`、`again`、`waiting`、`error`、`reload` 或 `focus` 停在单个状态。等待提示只在 RUTUBE 有效。批量检查只提前触发组件已有的八秒等待计时器。加 `&realtime` 可等满八秒。使用后关闭本机标签，在终端按 Ctrl+C 停止服务。

## 核对结果

- 查看 `#results`。先比较 `total` 和实际跑完的 `completed`。版面与操作看 `passed`、`summary` 和 `widths`。播放器焦点单独看 `focus.completed`、`focus.passed`、`focus.issues`。停留截图不计为通过。
- 失败项看 `runs[].point`、`error`、`states[].problems`。逐项核对按钮数量、名称、中心点是否点得中、文字是否被遮挡和横向溢出。宽或高低于 24 px 会报错，低于 44 px 另计。名称依据 ARIA 与页面文字推算，实际读屏另验。
- `texts` 与 `buttons` 的 `paint` 记录前景、背景及对比度。普通文字按 4.5，大字和图标按 3。透明度按层叠色，渐变、滤镜等需人工看。主题变量及播放器背景、边框、内边距见 `runs[].theme`，四边按上、右、下、左排列。
- `runs[].focus` 记录封面重试后回到播放按钮、播放器报错后落在重载按钮、重载返回新框，以及先移到已选 MV 或舞台标签时是否保留焦点。RUTUBE 还用同一媒体框的本机模拟消息触发 `player:error`。重试必须沿用原视频及区间。

## 验证边界

[隔离服务](../../../apps/idol-site/tests/browser/player-status-server.cjs)使用真实作品详情、播放器和团体样式。播放器最终输出的图片、媒体框分别指向本机损坏图片和空白文档。图片会真实解码失败，媒体加载错误由测试触发。只监听 `127.0.0.1`，拒绝写入、外联、私人目录和受限原图。未选用《BILLIONAIRE》。

专项 Node 测试覆盖主播放器静态样例、两条补充观看、主题文字色、服务隔离、测量、批次计数和失败后继续。正常封面和正式站抽查见[画面及按钮](20261214-cover-geometry.md)。[正式站实播](../evidence/20261213-review/live-playback.json)单独记录解码尺寸、进度和码率。
