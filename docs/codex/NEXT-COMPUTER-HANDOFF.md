# 跨电脑接续

先读[当前状态](STATUS.md)和其中链接的任务记录。新电脑首次克隆时可直接选开发分支，避免在验收版 `main` 上接续。

```sh
git clone -c core.autocrlf=false --branch codex/project-optimization-20261121 https://github.com/KAtOReNA7/idol.git
```

这条命令只为新克隆的仓库设置换行方式。检出后按[第一次检出](worklogs/20261214-fresh-clone.md#第一次检出)检查完整历史、原件提交和生成文件的换行。已有工作树跳过克隆，直接在仓库根目录核对本机和远端。

```sh
git status --short --branch
git fetch origin --tags
git branch -vv
git log --oneline --left-right 'HEAD...@{upstream}'
```

先确认当前分支和上游均为开发分支。最后一条需要当前分支已设置上游。如果没有上游或当前处于其他分支，用 `git log --oneline --left-right HEAD...origin/codex/project-optimization-20261121` 明确比较开发线。有分叉时比较双方有效修改，保留未提交改动、各机的 stash 和私人备份。

- 开发者根据[正式工程说明](../../apps/idol-site/README.md)准备完整历史与依赖，复跑与改动相关的实际操作。无需重新制作仍适用的 Figma 稿或重复已完成的 GitHub 整理。
- 换机前同步代码、实测范围、遗留问题和下一步负责人。推送开发分支后读回远端，单独核对线上发布回执。未经本次授权不发布正式站。
- 私人导出、身份数据与凭证留在仓库外。原件和历史来源按[协作要求](../../AGENTS.md)保留。

[多机协作手册](AGENTS-MULTI-MACHINE.md) · [首次运行](CODEX-FIRST-RUN.md)
