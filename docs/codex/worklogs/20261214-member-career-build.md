# 2026-12-14 成员公开履历重建

[维护命令](../../../apps/idol-site/data/member-careers/README.md) · [生成脚本](../../../apps/idol-site/scripts/build-member-career-display.py) · [回归测试](../../../apps/idol-site/tests/maintenance-dependencies.test.mjs) · [同批完整验证](20261213-access.md)

## 问题与依据

在 Windows 的 Python 3.11.4 默认编码 cp936 下，原命令读来源索引时在第 504 字节解码失败。切换 UTF-8 后，只计算写入前的结果，368 条中有 367 条与当前文件相同。唯一差异会把 UDTT 陆雨婷未公开的入团日期写成团体出道日 2025 年 4 月 29 日，增加一条不能证明入团日的来源，并抹去 5 月 8 日的专访。

沿用提交 `ebda468d` 对[陆雨婷履历](../../../apps/idol-site/data/member-careers/periods.json)的修正。核对[已审来源索引](../../../apps/idol-site/research/member-careers/data/source-index.json)中 `source:c3227224debd4745` 对本人的关联、[专访地址](https://www.hellokpop.com/interview/udtt-talks-debut-dreams-and-the-making-of-school-rush-in-exclusive-interview/)、发布日期和精度。履历 ID 保持不变，加入日、日期精度和依据均为空，5 月 8 日记录为专访。此次使用仓内已核材料，未新增人物事实。

## 变更和复查

- 仓内查到维护说明及历史输入清单，没有其他现行命令调用旧写入方式。默认及 `--check` 只核对，`--write` 才允许更新公开履历，禁止缩写写入参数。明确读写 UTF-8，逐项核对既有采纳记录中的 369 条履历及审核决定，保留 368 条，暂缓 1 条。按原字段范围保留 120 个公开来源。复用[采纳记录](../../../apps/idol-site/research/member-careers/data/adoption-ledger.json)已有校验值。
- 输出缺失或不同且明确执行写入时，先在目标目录写临时文件，再回读核实。若目标内容此时已改变则停止。检查通过后一次替换。已有目标仅换行不同则保持原样。这里没有跨进程锁，不能保证断电或最后一次检查与替换之间发生并发编辑时的结果。
- Windows 与 Ubuntu 上分别执行默认核对、优化模式下的 `--check`、`node scripts/build-artist-runtime-data.mjs --check` 和维护测试的严格 ESLint，均通过。另查维护、履历展示、成员作品、扩展团页、页面密度和团体修正六份测试，两端各 58 项通过。
- 写入与失败场景只用独立临时目录。重建文件与已核文件的完整 UTF-8 内容一致。复验缺失与过期目标、冲突参数、错误缩写、重复记录、采纳清单缺项、未审日期、专访错链或日期变化、证据缺失、目标目录链接、并发改动和替换中断。未改真实研究记录、公开数据或私人数据。研究输入三份、公开履历和运行履历五份文件逐字比对原 Git 对象均相同。[Windows 检出换行](20261214-fresh-clone.md)另记。

接手人复核时先运行维护说明中的只读命令。若研究版本或已核证据发生变化，按实际来源核清日期与履历范围后再决定是否重新生成。
