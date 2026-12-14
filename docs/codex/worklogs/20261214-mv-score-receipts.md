# 2026-12-14 评分保存回执和 MV 换片保护

## 访客能感知的变化

先在 MV A 下给某位成员打 0 分，再遇到目录刷新成 MV B。以前同一作品换成另一条有效视频时，原生评分只会检查作品和成员，首笔请求可能把 A 的分数提交到 B。现在[评分表单](../../../apps/idol-site/components/catalog/record-editor.tsx)在首次改分时记住视频。作品分独立绑定，成员表现分与造型分共同绑定。换片后旧分保留，暂停提交，沿用原有的还原分数操作。还原分数会保留文字和观看状态。回到原片或明确还原再改分，才能继续提交这组评分。

保存超时后，点击「核对上次保存」沿用原操作、记录版本和输入。已提交的操作能读回原回执。尚未提交的操作仍需通过当前片源核对。回执中的保存、验证标记必须都为真，版本须为新的 64 位小写十六进制值，操作编号、表、记录和提交值均须匹配。只要提交包含舞台分，视频编号与片段标识也要和原请求一致。上述任一条件不满足时，保留输入和原操作供核对。

首次读取缺少表、记录、版本、可编辑字段或待核状态异常时，沿用「重新载入」入口，不进入无法核对的编辑状态。本轮沿用[原有交互和设计稿](20261214-stage-draft.md)，没有新增页面布局。

## 两套保存路径

- [站内存储](../../../apps/idol-site/lib/idol/native-save.ts)和[飞书](../../../apps/idol-site/lib/idol/save.ts)都先查同一操作，再核对首笔写入。站内存储写成员分时在同一事务内检查关联作品版本，变更时保留原记录。飞书在持锁回读评分行后复查关联作品，失败时释放锁，不提交分数。飞书原表的站外编辑不使用本站的锁，最终回读与实际写入之间仍可能有外部修改。
- [评分校验](../../../apps/idol-site/lib/idol/member-score-policy.ts)对明确传入的 `mvVideoId` 区分有效视频和未识别到视频的 `null`。冲突链接均拒绝评分。未传字段的旧客户端继续使用旧请求标识与回执格式，无法追溯其开始编辑时看到的有效视频。仅改点评、备注、记忆点、观看状态或舞台分时不绑定 MV。
- 《HURRICANE》沿用[已确认的精确片源](../../../apps/idol-site/lib/idol/reviewed-mv-url.ts)。仅作品、团体、曲名均匹配且原链接为空时补足。独立打包原生保存入口检查过依赖，没有引入发行日期或作品补录整表。
- [历史校验辅助代码](../../../apps/idol-site/tests/helpers/before-member-score-binding.cjs)仅在测试中对两套保存源码及 `app/api/save/route.ts` 把 CRLF 换为 LF，再逐处还原已审改动，与 `c0864a00` 源码比较。额外空格、制表符、单独的回车、换错成员或遗漏事务检查仍可被识别。其余文件原字节透传，未改写原件或历史回执。

## 定向复测

Windows 本机以合成记录、模拟飞书和临时 D1 验证。前端初始 42 个场景中有 15 个在本次修复前失败，包含十种异常回执、异常读取和换片场景。修复后 42 个全部通过，随后补了四类纯文字保存。两套后端的[成员与作品绑定测试](../../../apps/idol-site/tests/member-score-binding.test.cjs)同组 22 项从 10 项通过到全部通过。失败项含同类场景的多个变体，不能直接当作独立事故数量。

[隔离 D1 测试](../../../apps/idol-site/tests/work-detail-d1.test.cjs)用《The Chase》《RING X RING》《TOMBOY》《Attention》《Butterfly》《Girls Never Die》的公开片源和合成数据。作品分由 8 改为 0，同时把舞台分改为 9.1，模拟写入后断线。再次核对提交相同内容，最终每首只有一笔作品保存日志。成员表现分也能保存为 0。作品与成员两次请求的视频编号都与页面播放器一致。

在 `apps/idol-site/` 执行下列命令，21 份测试共 164 项通过，0 跳过。20 个相关文件定向 ESLint 通过，7 个 TypeScript 文件定向检查通过。工作区原有混合行尾，使用 `git -c core.whitespace=cr-at-eol diff --check` 检查已跟踪改动。

```powershell
node --test --test-concurrency=3 --test-reporter=spec tests/stage-draft-recovery.test.cjs tests/read-recovery.test.cjs tests/mv-link-identity.test.cjs tests/editor-flow.test.cjs tests/navigation-save-guard.test.cjs tests/member-score-binding.test.cjs tests/score-recovery-browser.test.cjs tests/read-route-diagnostics.test.cjs tests/mv-member-policy.test.cjs tests/work-detail-d1.test.cjs tests/public-video-dates.test.cjs tests/stage-playback-identity.test.cjs tests/score-browser-fixture.test.cjs tests/editor-score-precision.test.cjs tests/native-save-order.test.cjs tests/private-note-render.test.cjs tests/native-loading-recovery.test.cjs tests/product-copy.test.cjs tests/native-storage.test.cjs tests/stage-multiplatform.test.cjs tests/x-stage-source.test.cjs
```

## 点评过长时如何继续保存

在舞台下输入 0 分和 90,000 个「字」后，请求正文超过[保存接口](../../../apps/idol-site/app/api/save/route.ts)的 90,000 个字符上限。接口在调用保存前就会拒绝。原来表单仍要求「核对上次保存」，每次只能重发超长正文。现在收到 HTTP 413 且错误码为 `REQUEST_TOO_LARGE` 时，点评和零分都保留，允许缩短文字后再保存。新请求使用新操作编号，仍沿用原记录版本和原舞台。只有保存成功才清掉未保存提示。

补充的[两项回归](../../../apps/idol-site/tests/stage-draft-recovery.test.cjs)由修复前均失败到均通过。另一项逐个模拟无结构的 413、两种错误码不符的 413，以及带同一错误码的 503。四次均保留原请求，防止把尚无结论的提交当成从未写入。这里使用合成响应，不向任何真实账户发送长文。

## 验证边界

以上接口和表单检查均未调用真实飞书或个人记录。[换片、恢复和待核对的浏览器结果](20261214-mv-draft-browser.md)另列。正式站待当次发布授权后，由开发者按允许的样本核验。
