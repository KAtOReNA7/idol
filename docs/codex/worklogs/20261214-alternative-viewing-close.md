# 补充观看关闭后立即重开

浏览器会先关闭弹窗，再通知页面。此前点「关闭」后马上重开同一支视频，有时会沿用旧播放器，连上次的失败提示也会留下。访客已经移到其他输入框时，迟到的关闭通知还会把焦点拉回播放按钮。

[补充观看组件](../../../apps/idol-site/components/catalog/alternative-viewing.tsx)每次打开都建立独立播放会话。点击关闭后立即卸载。Esc 沿用浏览器默认行为，其他监听器可以取消关闭。原生关闭通知负责兜底。仅当窗口已关闭且焦点仍在窗口内或已无落点时，才补回触发按钮。作品、原评分对象、文案、布局和样式保持原样。

## 两条实际路径

| 页面 | 原视频 | 仅观看 |
| --- | --- | --- |
| EVERGLOW《Bon Bon Chocolat》`/?view=works&work=recvxyH5pzrXIE` | 专辑音轨 `ZO-runC5VTM` | 「观看官方 MV」打开 STONE MUSIC 的 `HvGql8HwOIM` |
| NewJeans《Right Now》`/?view=works&work=recvxyOz5XHEju&video=stage` | 舞台 `y4Tr8LE5yV4` | 在 KBS WORLD TV 卡片点「在本站观看」打开 `7XhRd6cVIyI` |

## 本机验证

在 `apps/idol-site/` 运行以下命令。

```sh
node --test tests/alternative-viewing.test.cjs tests/player-status-browser.test.cjs
node tests/browser/player-status-server.cjs
```

用 Codex 内置浏览器在打印的本机地址后加 `/alternative`。自动检查两条路径。单看一条用 `/alternative/mv` 或 `/alternative/stage`。检查 `#results` 中两个样例的片源及 `closes`，每条应有四次浏览器发出的关闭通知。

1. 原生 `requestClose()` 被后续监听器阻止时，弹窗和播放器仍在。
2. 点关闭，收到通知时旧框已卸载，焦点回到触发按钮。
3. 正常播放状态和模拟加载失败后各立即重开一次。旧通知到达时新窗已打开，每次都只有一个新框，仍对应同一支补充视频。
4. 程序关闭后先聚焦测试页独立的空输入框。迟到通知卸载播放器，输入焦点保持不动。测试不录入内容。

12 月 14 日已在 Codex 内置浏览器实际运行，两条路径均通过。每条各 4 次原生关闭事件，均有浏览器可信标记。两次立即重开时，收到旧通知后窗口仍打开且有新的视频框。另两次关闭通知到达时，窗口已关且原视频框已移除。原生取消关闭、失败后重开和保留外部焦点均通过。媒体请求使用空白本地文档，未向站外发起播放。

在单项地址后加 `?manual` 可手动按 Enter 打开、按 Esc 关闭，再打开后点关闭。自动调用 `requestClose()` 和实际键盘操作分别记录。使用后关闭本机标签并停止服务。

## 已核对的范围

[组件测试](../../../apps/idol-site/tests/alternative-viewing.test.cjs)使用 React StrictMode 与模拟的延迟关闭事件。补测在旧实现上通过 5/7，按钮关闭后仍有旧播放器、Esc 后立即重开复用旧框两项失败。修改后通过 7/7，另含 11 条舞台入口、导航卸载、保留 0 分草稿和原评分对象。隔离工具的 6 项 Node 测试、定向 ESLint 和正式工程 `tsc --noEmit --incremental false` 通过。

在整站生产构建预览里再用 Codex 内置浏览器打开上表两条地址。视口宽 320、390、1440 像素，正文 305、375、1425 像素。每个入口先点击打开、按 Esc 关闭，再用 Enter 打开、点击关闭。12 次均只有一个弹窗与一个对应的补充视频框，打开时「关闭」获得焦点，关闭后没有残留视频框，焦点回到原触发按钮。原作品、原封面和主视频链接在打开前后保持一致。

上述整站交互使用本机回环代理，拦截外部媒体，未写入评分。另有[开发版实际播放](../evidence/20261213-review/development-playback.json)和[主播放器失败后重试](20261214-player-status-browser.md)记录。正式站尚未发布这次修复。
