# 2026-12-14 管理页保存与中断恢复

本轮修改管理页面、两批成员关联的服务端检查及相应测试。沿用现有本人鉴权、接口格式、保存日志、版本检查和回滚规则。所有读写场景使用合成响应或隔离数据库，未向正式站或飞书写入。第一阶段四个页面的初始 HTML 与原版一致。后续遇到个人评分冲突时，管理页用已有错误提示区列出需要核对的作品和成员。

## 实际问题与处理

| 操作 | 旧版表现 | 当前结果 |
| --- | --- | --- |
| [编辑成员基本资料](../../../apps/idol-site/app/manage/page.tsx)后收到错误成员的成功响应 | 甲的表单被乙的内容替换，显示「已保存」。返回缺少字段的成功响应时，表单会消失 | 打开资料先核对成员和字段。保存后核对本人记录、操作编号、两个成功标记、新版本以及完整字段值。无法确认时保留原输入和本次操作，点击「核对上次保存」沿用同一请求 |
| 在[五条关联](../../../apps/idol-site/app/manage/relations/page.tsx)或[七条关联](../../../apps/idol-site/app/manage/relations/billlie-zap/page.tsx)保存后核对当前状态 | 最新读取已有新版本，页面仍显示旧保存回执。两个读取请求先后返回时，旧结果可能重新启用新增 | [共用处理逻辑](../../../apps/idol-site/app/manage/relations/relation-batch.tsx)丢弃过期读取。提交后核对批次、操作编号、成员、作品、视频及记录，再按最新回读显示版本。部分记录已存在时不能新增。断线或回读失败可重试同一次操作 |
| 在浏览器存储不可用时[预览和核对职业资料](../../../apps/idol-site/app/manage/careers/page.tsx) | 预览或核对先写入本机存储，写入失败时请求数为 0，后续预览也可能被锁住 | 预览和核对状态独立读取。更新及恢复之前，先确认只保存了本次操作编号且能重新读出。另一标签页已有不同编号时先核对该次状态。存储不可用时不会发出写入请求 |

## 第一阶段复测结果

Windows 使用 React DOM、LinkeDOM 和相同的 [31 项合成场景](../../../apps/idol-site/tests/manage-recovery.test.cjs)。只替换四个页面为 `c0864a00` 对应源码时，3 项通过、28 项失败。改后 31 项全部通过，包括以下异常路径。

- 成员读取错人、字段损坏、旧版本及错误回执。冲突后重读仍保留本人草稿。
- 关联旧请求晚到、已部分存在、错误批次、重复记录、丢失响应、回读与回执不一致。
- 本机存储被禁用、配额已满、写后未持久化、跨标签页操作、分批中断与核对后继续。

四页分别使用 React 的 `renderToString` 和 `renderToStaticMarkup` 比对首个响应，8 组逐字一致。[已有成员流程](../../../apps/idol-site/tests/manage-flow.test.cjs)中的成功模拟现在返回服务端真实提供的两个身份字段，9 项继续通过。[关联维护测试](../../../apps/idol-site/tests/relation-maintenance.test.cjs)同时检查七条批次数量与共享拦截条件，保留原服务端鉴权、来源、请求大小和不重复写入检查。管理、目录、关系、成员职业和存储等 14 份测试共 153 项通过。项目类型检查和改动文件的 ESLint 通过。

## 补建空白关联前保护个人评分

空白测试库中，先给一名成员保存表现 0 分、造型 8.4 分，再补建该成员和作品的空白关联。旧版允许补建，[作品页](../../../apps/idol-site/components/catalog/work-detail.tsx)随后优先展示空白记录，原个人分仍在库中，再次编辑返回冲突。[10 月 28 日的核对](../evidence/20261028-current-audit/work-members.md)记录了这 12 条原生关系已有照片。本轮没有读取正式私人手帐，没有证据表明正式站出现了同样的遮蔽。

| 需本人登录的入口 | 能补建的固定名单 | 服务端 |
| --- | --- | --- |
| [五条关联](../../../apps/idol-site/app/manage/relations/page.tsx) | 《Touch》3 人、《SWICY》2 人 | [五条服务](../../../apps/idol-site/lib/idol/relation-maintenance.ts) |
| [七条关联](../../../apps/idol-site/app/manage/relations/billlie-zap/page.tsx) | Billlie《ZAP》7 人 | [七条服务](../../../apps/idol-site/lib/idol/billlie-zap-relations.ts) |

两个入口仍要求本人、原生存储、当前快照与已确认的视频。整批关联都缺失且该手帐没有这批已完成的保存日志时，才允许首次补建。部分已存在时仍可查已有记录，不能追加剩余几条。新检查只针对缺失项。

1. **预览和提交时检查目标。** [共用检查](../../../apps/idol-site/lib/idol/relation-personal-scores.ts)按手帐本人、快照、作品和成员匹配[个人评分记录](../../../apps/idol-site/drizzle/0011_personal_mv_ratings.sql)。原生关联覆盖同一作品的不同视频版本，所以曾在其他版本录入也会提醒。0 分、只填造型分和已清空分数但仍有版本的记录均保留。遇到冲突返回 `409 EDIT_CONFLICT`，每个作品和成员组合只列一次，请本人单独核对，不显示私人分值。预览冲突时清除旧列表，停用新增。若已提交，页面仍按原流程保留「重试同一次操作」，确认冲突后刷新页面重新预览。
2. **落库时再查一次。** 个人评分保存不会改变原生目录版本。若另一标签页恰好先保存了个人分，写入批次日志的同一条 SQL 会再检查上述条件。冲突时不写关联日志、不创建任何空记录、不更新目录版本。点「核对当前状态」可查看受影响的成员。若关联先完成，[个人评分服务](../../../apps/idol-site/lib/idol/personal-mv-ratings.ts)已有的反向检查会阻止同一作品和成员产生第二份评分。

已完成的操作沿用原编号和预览凭据，先核对原保存回执。两批旧版合成记录分别交给新版回读，无冲突的空白预览、完成后预览、原操作回执和冻结后核对原回执均与旧版逐字一致。冻结期间仍不能发起新预览。未合并或删除历史记录，未更改名单、审批依据、原图、迁移、鉴权及原件投递清单。[首次导入清单](../SOURCE-MANIFEST.json)与[历史回读核对](../../../apps/idol-site/tests/photo-five-relations-registry.test.cjs)和[七人核对](../../../apps/idol-site/tests/photo-billlie-relations-registry.test.cjs)保持原样。本轮授权范围为本地修复和隔离验证，没有执行正式补建、重放线上操作或发布。

[隔离结果与复跑命令](../evidence/20261213-review/relation-personal-scores.json)。Windows 同一组 16 项服务测试，仅替换为 `c0864a00` 的两份服务时 6 项通过、10 项失败，修改后 16 项全部通过。两处管理页各补 1 项冲突提示和禁用新增测试。现有[关联维护](../../../apps/idol-site/tests/relation-maintenance.test.cjs)50 项、[管理页恢复](../../../apps/idol-site/tests/manage-recovery.test.cjs)38 项共 88 项通过，包含上述新增项。三个服务文件的 TypeScript 诊断为零，五个改动文件的 ESLint 无错误，两处组装旧回执时省略 `raw` 的既有提示保留。此处使用内存 SQLite 与模拟 DOM，未实测正式管理页和远端数据库。

## 补封面与补造型图

[补封面页](../../../apps/idol-site/app/manage/posters/page.tsx)此前会把同一候选编号的旧图保留给变化后的目标。用合成数据选择一张封面，手动核对时只改变作品和视频，原版仍发出一次模拟上传并报告成功。另分别让上传回执、随后的状态读取指向另一作品，原版均报告成功。现在按清单版本、作品、视频、候选编号、文件内容、长度、格式和尺寸核对。目标变化只释放对应预览，保留同批其他正确选择。上传和回读结果未对上时，停止本次队列，不计成功。

[封面回归](../../../apps/idol-site/tests/poster-upload-controls.test.cjs)由 16/19 提升至 19/19。另查[造型图页](../../../apps/idol-site/app/manage/photos/page.tsx)与封面页的[共用导航](../../../apps/idol-site/app/manage/import-header.tsx)，在首次读取返回 503 后，品牌、四个导航入口与返回管理资料的地址均保留。继续使用整页导航和原有批量处理离开保护。封面页相对 `c0864a00`、造型图页相对本轮已修批次数量后的原导航，分别核对两种首屏 HTML，4 份逐字相同。

Windows 上 3 份管理和补图流程测试 120 项通过。扩大到 12 份测试，278 项通过，1 项因仓库外的海报审批原件缺失而跳过，类型检查通过。只使用合成文件和模拟请求，未上传实际封面、造型图或改动管理接口。开发者可在正式工程运行 `node --test tests/manage-recovery.test.cjs tests/photo-import-flow.test.cjs tests/poster-upload-controls.test.cjs` 复查。

## 再次打开资料备份

原来第一次进入「资料备份」读到两份 ZIP 后，切到「成员资料」再回来，加载期间仍能点开旧分卷。第二次读取返回 503 时，旧链接还盖住了失败提示。本机组装两组不同的分卷清单，同一组[三项回归](../../../apps/idol-site/tests/manage-recovery.test.cjs)从 0/3 到 3/3。没有发现服务端越权，未改本人鉴权、快照校验或导出格式。

现在切走会卸载[备份操作区](../../../apps/idol-site/app/manage/page.tsx)，停止当次请求。重新进入只显示新一次读取状态。日期无效、分卷缺项、编号重复、下载目标不一致或清单混用时不会提供部分链接。读取失败可点「重新加载备份」，照片仍在准备时可点「刷新备份状态」。沿用[原桌面稿](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=48-257)和[原手机稿](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=48-258)，[三个状态双宽局部](https://www.figma.com/design/zeLNExz4TbpWRW3uiahef7/?node-id=1927-5523)使用 48 像素按钮，提示与按钮间隔 16 像素。

用 Codex 内置浏览器在 320 × 1280、390 × 1280、1440 × 1280 三个实际视口复验，3/3 通过。[分步结果](../evidence/20261213-review/backup-directory.json)。复跑时在正式工程运行 `node tests/browser/backup-directory-server.cjs`，打开输出的本机地址。点「资料备份」核对两份模拟分卷，切到「成员资料」再返回，确认旧链接立即消失。等模拟 503 后点「重新加载备份」，再点「刷新备份状态」。只有第二组分卷可见。测试页不提供 ZIP、真实手帐或实际下载。

## 复查方法

后续由开发者在 `apps/idol-site/` 运行 `node --test tests/manage-recovery.test.cjs tests/relation-maintenance.test.cjs`，再执行 `npm run verify` 和 `npm test`。人工复查时，在隔离预览中用合成成员模拟断网和错人响应，确认输入保留并能核对同一次操作。两处关联页先核对已有记录和最新版本，再用缺失目标已有个人分的样本核对提示中的作品、姓名及禁用的新增按钮。在浏览器禁用存储时核对职业资料可读、写入未发出。未实测线上私人管理页面。
