# 2026-12-14 切换手帐时的备注、搜索与评分

## 已复现并修复

两本合成手帐里有相同的作品、成员、团体和评分记录 ID。在甲手帐编辑后，更新内容取得乙手帐的数据，原本仍能看到甲的输入。第一次修正后，旧表单的保存成功回执还会刷新乙手帐。现在按下表处理。

| 操作 | 更新同一本手帐 | 切换手帐、访问身份或读写状态 |
| --- | --- | --- |
| 编辑成员备注、团体笔记 | 保留正在输入、保存中和等待核对的内容 | 关闭原编辑器。重新打开时读取当前记录，原表单的核对按钮不再出现 |
| 在「搜索记录」输入关键词，展开到 48 条 | 保留关键词、展开数量，使用新数据更新摘录 | 清空关键词和匹配结果，下次查询从 24 条开始。切回原手帐也不会恢复先前的关键词 |
| 编辑作品分、历史成员评分或新建个人评分 | 同一作品换片沿用[换片保护](20261214-mv-score-receipts.md)，可核对原操作 | 同时清除旧草稿入口、待核对提示和底部保存状态。旧表单的成功或冲突回执不会触发新手帐刷新 |

已经发出的保存仍可能在原手帐完成。切换手帐不会取消、复制或重发这次写入，回到原手帐需以重新读取的结果为准。只变更搜索条件、翻页或在同一手帐的作品详情与完整目录之间切换，均不视为换手帐。

[手帐首页](../../../apps/idol-site/app/page.tsx)和[作品页](../../../apps/idol-site/components/catalog/work-detail.tsx)使用已有的编辑身份、浏览模式和原生手帐标识。该标识由[服务端](../../../apps/idol-site/lib/idol/personal-mv-ratings.ts)按所有者、当前快照和存储版本生成。旧飞书目录没有这个标识，页面只能识别已返回的身份、浏览模式及有无原生手帐的变化。前端无法区分两个完全不提供标识且权限、模式相同的旧目录。服务端原有身份和记录版本检查继续执行。

保存回执处理见[通用记录表单](../../../apps/idol-site/components/catalog/record-editor.tsx)和[个人成员评分](../../../apps/idol-site/components/catalog/personal-mv-ratings.tsx)。本轮没有变更页面文案、控件布局、配色或存储格式。沿用[既有评分设计](20261214-stage-draft.md)。

## 验证和交接

Windows 本机在 `apps/idol-site/` 运行以下命令。使用真实 React 组件、LinkeDOM、合成手帐、受控的迟到回执及隔离数据库。没有在正式站写入记录，也未使用真人资料重现故障。

- [首页和输入回归](../../../apps/idol-site/tests/browse-recovery.test.cjs)同组 18 项从 8 项通过至 18 项通过。新增的六项笔记和四项搜索都在修正前失败。
- [换片与手帐切换](../../../apps/idol-site/tests/personal-mv-draft.test.cjs)在补测迟到回执后，同组 23 项从 17 项通过至 23 项通过。AtHeart 与 W!TCHX 覆盖两种成员入口和原生作品记录。另有[搜索索引](../../../apps/idol-site/tests/personal-record-search-lazy.test.cjs)六项，确认第一轮渲染就不会用旧词读取新手帐的摘录。
- 上述三份 47 项包含在以下十份 144 项中，全部通过，未跳过。七个关联源码及测试文件的定向 ESLint 为零错误，作品页仍有三处 `<img>` 性能提示。

```powershell
node --test --test-concurrency=3 --test-reporter=spec tests/browse-recovery.test.cjs tests/personal-record-search-lazy.test.cjs tests/personal-mv-draft.test.cjs tests/personal-record-search.test.cjs tests/home-read-deadline.test.cjs tests/stage-draft-recovery.test.cjs tests/personal-mv-ratings.test.cjs tests/editor-flow.test.cjs tests/read-recovery.test.cjs tests/navigation-save-guard.test.cjs
```

本记录仅覆盖本机功能回归。开发者负责结合[作品换片浏览器测试](20261214-mv-draft-browser.md)和完整构建验收。跨手帐检查继续在隔离样本中模拟身份与快照切换，发布和正式站私人写入按当次授权执行。
