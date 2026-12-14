# 成员公开履历

[回到正式工程](../../README.md) · [原始研究批次](../../research/member-careers/README.md) · [展示数据](periods.json)

成员页使用 368 条已采纳的履历和 120 个公开来源。其中 62 条仅用于确认名册，页面不将它们列为个人大事。暂缓采用的 1 条履历、24 项资料覆盖建议、个人备注和评分不写入此文件。已有成员 ID 和履历 ID 保持不变。

## 核对和重建

命令均从 `apps/idol-site/` 执行。Windows 用 `python`，Linux 和 macOS 用 `python3`。

```sh
python scripts/build-member-career-display.py --check
node scripts/build-artist-runtime-data.mjs --check
node --test tests/maintenance-dependencies.test.mjs tests/member-career-display.test.cjs tests/remaining-groups-completion.test.mjs
```

第一条命令省略 `--check` 也只读。工具核对研究批次的[原始履历](../../research/member-careers/data/canonical.json)、[采纳记录](../../research/member-careers/data/adoption-ledger.json)和[来源索引](../../research/member-careers/data/source-index.json)。核对失败时先查具体差异。投影缺失或过期且输入确认无误后，才用 `python scripts/build-member-career-display.py --write` 更新本目录的 `periods.json`。写入前再核对目标有无同时被改动。内容一致时保留现有文件。不要手改原始研究记录来消除报错。

第二条命令检查页面实际使用的[精简数据](../runtime/member-careers/periods.json)及其他运行数据。仅在对应输入已审定且确需更新时运行 `node scripts/build-artist-runtime-data.mjs`。它会重新生成多份运行数据，完成后检查所有差异，复跑上方检查、`npm run verify` 与 `npm test`。

## 日期和来源

出道、公告、采访、暂停与个人入退团分开记录。UDTT 陆雨婷的履历 ID 保留原有的 2025-04-29 字样，该日是团体出道日，个人加入日期与精度仍为空。页面只列 [2025 年 5 月 8 日的专访](https://www.hellokpop.com/interview/udtt-talks-debut-dreams-and-the-making-of-school-rush-in-exclusive-interview/)。这一处理沿用[已核对的修正](../../tests/remaining-groups-completion.test.mjs)。

成员履历只匹配本人和当前或历史所属团体。未公开的离团日期不补成「至今」。保留原有个人简介及官方链接。
