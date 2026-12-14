# Idol Lens

[打开正式站](https://idol-lens-private.wuke40758.chatgpt.site) · [当前状态及最近实测](docs/codex/STATUS.md) · [本机运行](apps/idol-site/README.md)

Idol Lens 收录 51 个团体的成员、作品、舞台和时间轴。访客可以从团页或作品库按具体版本观看，所有者可记录个人评分、备注和观看状态。成员改名、跨团或退出后仍保留历史关联。

## 从哪里开始

- 修改网页请进入 [`apps/idol-site/`](apps/idol-site/)。[正式工程说明](apps/idol-site/README.md)包括安装、生产构建、隔离预览和逐团检查。
- 了解产品要求请看[现行 PRD](docs/codex/PRD.md)和[验收清单](docs/codex/ACCEPTANCE.md)。[开发路线图](docs/codex/PROJECT-AUDIT-AND-ROADMAP-20261121.md)按访客实际遇到的问题排优先级。
- 换电脑或接手续做请先看[协作入口](AGENTS.md)、[当前状态](docs/codex/STATUS.md)及所列任务记录。[新电脑接续](docs/codex/NEXT-COMPUTER-HANDOFF.md) · [历史分支与恢复标签](docs/codex/evidence/20261121-repository-and-routes/github-consolidation.json)
- GitHub 的 `main` 保留用户验收版。开发提交和线上部署分别记录。正式发布、私人写入及新私人资料的公开范围以当次授权为准。

## 目录和资料边界

根目录的 Next.js 工程是早期独立沙盒，保留自己的依赖和锁文件。只需复验沙盒时，在根目录依次运行 `npm ci --ignore-scripts`、`npm run verify` 和 `npm run build`。交互预览用 `npm run dev`。这些命令只覆盖沙盒。[历史交接原文](https://github.com/KAtOReNA7/idol/blob/61180b5b7c9710b6d4ae79fa86f5304d05e86fe5/README.md)

根 [SOURCE-MANIFEST.json](SOURCE-MANIFEST.json) 和 [docs/FILE-MANIFEST.json](docs/FILE-MANIFEST.json) 仅描述旧沙盒。[正式工程首次导入清单](docs/codex/SOURCE-MANIFEST.json)仅覆盖当时指定的 3,954 个文件。候选包各有独立清单，查当前源码用 Git，查线上版本用发布回执。

[资料研究的逐项决定](docs/codex/evidence/20261121-repository-and-routes/content-disposition.json) · [舞台导入和评分保护](docs/codex/STAGE-OWNER-PREFLIGHT.md)
