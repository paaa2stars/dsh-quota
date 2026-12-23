# 发布与收录步骤

本文档只包含需要在仓库外执行的步骤。仓库内的包元数据、图标、测试和 CI 已准备好。

## 1. 最终检查

```bash
npm run check
npm pack --dry-run
```

确认压缩包包含 `lib/`、`cordis.patch.yml`、`locale/` 和 `icon.svg`，并检查 README 中的数据源、文件访问及网络访问说明仍然与代码一致。

可选但推荐：从实际运行的插件界面截取 1–8 张不含账号、凭据或会话隐私的图片，放入 `assets/`，再在仓库根目录的 `screenshots.json` 中声明相对路径。当前仓库未包含市场截图。

## 2. 公开 GitHub 仓库

1. 将 `paaa2stars/dsh-quota` 设为 Public。
2. 添加仓库简介和 `dsh-plugin` topic。
3. 推送发布提交，并可选创建 `v<version>` tag 与 GitHub Release。

## 3. 发布 npm

```bash
npm login
npm publish --access public
```

发布后确认 registry 的 `latest` 指向目标版本，并确认 tarball 可以下载。然后在干净 profile 中按明确版本安装：

```bash
dsh plugin --profile <测试-profile> add @paaa2stars/dsh-quota@<version>
```

明确版本号可避免 pnpm 对刚发布版本的默认等待期。安装后检查浮窗、设置页、手动刷新和一次会话结束后的自动刷新。

## 4. 提交 dsh-market 收录

Fork `awesome-dsh-plugin/awesome-dsh-plugin`，将本仓库的 `market/paaa2stars__dsh-quota.yml` 复制为：

```text
data/plugins/paaa2stars__dsh-quota.yml
```

提交只包含这一条目文件的 PR，不要手工编辑生成的 README，也不要添加 `npm:` 字段。目录会根据 npm 包的 `repository` 自动关联包与仓库。

规则与入口：

- <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md>
- <https://dshmarket.com/zh/guides/publish-a-plugin/>
