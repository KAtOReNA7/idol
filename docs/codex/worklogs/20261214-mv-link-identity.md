# 2026 年 12 月 14 日 · MV 链接中的视频编号冲突

本地开发版已修复，未发布。复验只使用公开目录、既有验收记录、内存数据库和合成表单。未登录、未启动浏览器或视频，未写入正式数据。

## 可复现的问题

通过旧链接打开一支 MV 时，如果 YouTube 的路径和查询参数各指向一支视频，接手版可能用参数里的编号显示封面和成员资料，原站链接却仍指向另一条路径。例如合成网址 `https://www.youtube.com/embed/BBBBBBBBBBB?v=C3GouGa0noM` 套用了《GODS》的封面和无成员真人出镜声明。两个不同的 `v` 参数也会让接手版取第一个编号。在内存模拟的原生和飞书保存中，修复前均可将整体分数写入这类记录。

按同一组输入比较 `c0864a00` 和当前的[编号解析](../../../apps/idol-site/lib/idol/values.ts)。两种重复参数写法、embed 与 shorts 路径冲突、短链接冲突共 5 例，原版误取编号 5 例，现为 0 例。另测末尾带斜线的短链接、路径中的百分号编码两种异常，现均能识别。现行公开目录没有这类冲突。

## 修复与保护范围

- [作品详情](../../../apps/idol-site/components/catalog/work-detail.tsx)沿用暂无视频和版本未确认提示，冲突时不打开播放器或原站，也不套用任一编号的照片和出镜结论。[成员页](../../../apps/idol-site/lib/idol/member-works.ts)保留历史作品和分数，暂停使用相应剧照。合法历史地址、时间参数、相同编号的重复参数、B 站、X 和其他未知来源沿用原有处理。没有改写源网址、作品 ID、关系或附件。
- [原生保存](../../../apps/idol-site/lib/idol/native-save.ts)和[飞书保存](../../../apps/idol-site/lib/idol/save.ts)按当前记录核对网址。链接冲突时，在建立保存日志前拒绝整体 MV 分、表现分、造型分和包含这些字段的混合提交。单独的文字备注、独立舞台分及 0 分语义保留。两种冲突编号均不能创建新的个人评分。
- [评分表单](../../../apps/idol-site/components/catalog/record-editor.tsx)保留修改中的分数，恢复原分数后可保存其他修改。保存超时后仍可按同一操作编号核对原请求。成员同时有署名照和历史评分卡时，已打开的[共用表单](../../../apps/idol-site/components/catalog/personal-mv-ratings.tsx)可在冲突期间保留在本人卡片，原视频恢复后才重新启用。成员关系变成多指向时，停止沿用原入口。
- [历史验收辅助代码](../../../apps/idol-site/tests/helpers/before-member-score-binding.cjs)精确还原两处校验和对应导入，再由原测试比对原始字节。错用备注字段或缺少导入都会触发失败。未改任何历史校验值和 UDTT 受保护清单。

## 覆盖与后续验收

[公开目录](../../../apps/idol-site/data/stages/inventory.json)按已确认的《HURRICANE》修复及[两条补录](../../../apps/idol-site/data/reviewed-editorial-work-imports.json)合并后共 51 团，607 条有效作品和 9 条占位的编号均未变化。当前分布为 479 条 YouTube、122 条 RUTUBE、3 条 OK Video、2 条 Vimeo、1 条官方 X。527 条主舞台的绑定仍有效。按当前可展示范围排除与主舞台重复的选项后，另有 11 条 YouTube 和 2 条 SBS 其他现场。

11 条 YouTube 的作品、视频和完整版或节选标记与[本机 1440 像素实播记录](../evidence/20261213-review/development-playback.json)逐条一致。该次还有 EVERGLOW《Bon Bon Chocolat》独立官方 MV。数字 IP 下有 5 个其他现场和官方 MV 未能观看，改用 localhost 后通过。[正式站旧版记录](../evidence/20261213-review/live-playback.json)只覆盖 5 条原作品和 2 条主舞台。后两条虽与其他现场共用素材，仍需正式发布后验证新增入口。上述对照未重新测量解码或码率。

Windows，Node 24.16.0。下列 16 个文件在正式工程运行，132 项全部通过，包含 5 个历史验收文件的 23 项。类型检查通过，定向 ESLint 0 错误、5 条警告，涉及既有图片标签和未使用的声明。工作区作品详情文件采用 CRLF，按 `core.whitespace=cr-at-eol` 检查了相关改动，无新增行尾空格。

```powershell
Set-Location -LiteralPath 'apps/idol-site'
node --test --test-concurrency=3 tests/mv-link-identity.test.cjs tests/member-score-binding.test.cjs tests/member-works.test.cjs tests/member-works-ssr.test.cjs tests/editor-flow.test.cjs tests/editor-score-precision.test.cjs tests/work-video-player.test.cjs tests/visitor-detail-records.test.cjs tests/stage-playback-identity.test.cjs tests/continuous-public-credits.test.cjs tests/read-recovery.test.cjs tests/priority-date-adoption-20261030.test.cjs tests/read-route-diagnostics.test.cjs tests/research-closeout-20261101.test.cjs tests/same-song-stage-adoption-20261030.test.cjs tests/sprinkle-human-appearance.test.cjs
npm run typecheck
```

开发者在获得本次发布授权后，按[播放验收说明](20261213-playback.md)从正式作品详情复查新增入口、版本、关闭返回和评分对象。冲突链接只用[合成用例](../../../apps/idol-site/tests/mv-link-identity.test.cjs)回归，不向正式目录投放异常记录。
