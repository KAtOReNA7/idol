# 2026-12-14 作品评分草稿、回执核对与舞台分读取

## 编辑中途换源

在[作品评分表单](../../../apps/idol-site/components/catalog/record-editor.tsx)把舞台分从 6 改成 0，同时填写点评。如果保存后没有收到回执，目录随后换了视频、改了同一视频的片段范围或暂时没有可评分的舞台，原来的「核对上次保存」会变成禁用。这时评分也锁住，无法离开或核对。

- 现在可手动核对原操作。请求沿用原操作编号、记录版本、视频编号、片段范围和原输入。连续点击不会另发一笔请求。原生与飞书保存均先查这笔操作，再判断是否允许新写入。页面没有新增自动重试。
- 保存中和结果待核对时隐藏还原入口。明确返回来源已变时解除核对锁，保留输入，旧草稿仍不能提交到新视频。原视频和原范围恢复后可继续编辑。
- 尚未提交的评分遇到换源或版本冲突时，本人可点「还原舞台分」「还原 MV 分数」或「还原成员评分」。只还原这组有差异的分数，保留点评、观看状态、记忆点和备注。两个冲突可按任意顺序处理。还原不发请求，焦点回到当前表单的首个文字输入框。未绑定舞台仍不能录入新分数。

[Figma 桌面与手机状态](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1926-5501)覆盖舞台 1926:5502、5510，MV 5518、5526，成员 5534、5542，双冲突 5550、5562，待核回执 5574、5579，已还原 5584、5589。对应的[隔离浏览器验收](20261214-score-recovery-browser.md)单独记录。

## 舞台分缺字段

[目录校验](../../../apps/idol-site/lib/idol/catalog-shape.ts)此前接受缺少舞台分的完整回执。[作品详情](../../../apps/idol-site/components/catalog/work-detail.tsx)切到舞台时会把缺失值当成历史分数，调用 `toFixed` 后报错。

现在完整作品声明了 `stage` 就需要提供 `stageScore`。无视频的作品也可能保留历史分数。收到缺字段的首次响应时可以在原网址重试，刷新失败时保留上一次可用目录。0 分显示 0.0，显式空分照常接收。同时省略舞台和舞台分的精简目录沿用兼容路径，打开舞台页时不显示虚假的历史分数。

## 复测与交接

Windows 上用相同的[合成评分测试](../../../apps/idol-site/tests/stage-draft-recovery.test.cjs)分别载入 `c0864a00` 的编辑器和当前编辑器，15 项从 1 项通过变为全部通过。其中包括新增控件和重复调用的检查，失败项数不等于独立故障数。[目录集成测试](../../../apps/idol-site/tests/catalog-shape-integration.test.cjs)另补 4 项，改动前 3 项出现格式化异常、1 项未保留上次读到的目录，改动后全部通过。

开发者可在 `apps/idol-site/` 运行以下定向回归。第一条 205 项、第二条 1 项通过。另在内存中单独执行了 `tests/core.test.cjs` 的 `stage drafts retain the source ID` 场景，通过。未运行该文件的其他用例。

```powershell
node --test --test-concurrency=2 --test-reporter=spec tests/stage-draft-recovery.test.cjs tests/editor-flow.test.cjs tests/editor-score-precision.test.cjs tests/mv-link-identity.test.cjs tests/read-recovery.test.cjs tests/home-read-deadline.test.cjs tests/catalog-shape-integration.test.cjs tests/artist-page-catalog.test.cjs
node --test --test-name-pattern='changing the stage retains' --test-reporter=spec tests/meovv-detail.test.cjs
```

评分编辑器、目录校验、五份测试及辅助文件合计七份严格 ESLint 通过。作品详情有 3 处原有 `@next/next/no-img-element` 警告，严格检查未通过。这里使用模拟请求、合成记录和隔离 DOM。未调用正式站、真实保存或导出，未改鉴权与保存接口。构建、全量测试和发布情况由主控汇总。
