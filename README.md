# dsh-model-quota

面向 **DeepSeek Harness (DSH >= 0.3.0-rc.1)** 的轻量、原生模型订阅额度状态栏插件。聚焦于“随时查看所有模型订阅额度”，无账单记账/价格表/浮窗冗余。

## 核心特性

- **常驻不遮挡的原生底部状态栏**：直接挂载到 DSH 官方 `shell.bottom` 布局槽位（28px 极简状态栏），不遮挡聊天内容、输入框或左右侧栏。
- **点击展开原生详情浮层**：查看全部订阅渠道的 5h / 7d / 月额度进度条、精确重置倒计时，支持一键切换「剩余 % / 已用 %」与单渠道/全量刷新。
- **会话完成后自动精准刷新**：监听 DSH `agent/status`（`running -> idle`），自动识别本轮会话实际使用的模型，仅刷新对应渠道的订阅额度，并通过 SSE 实时推送到底部状态栏。
- **开箱自动识别多渠道**：
  - `Antigravity`（直读 `dsh-agy-link` 本地账号池并支持触发刷新）
  - `Magpie 网关`（自动探测 DSH `llm-pi-ai` 中的 Magpie 地址与凭据，读取 `/magpie/quotas/cards`）
  - 智谱 `GLM / Z.ai`、`Kimi Code / Moonshot`、`Claude Pro / Max`、`Codex / ChatGPT`、`MiniMax`、`DeepSeek 余额`、`OpenRouter`、`SiliconFlow`、`CommandCode`、`Cline Pass`、`Ollama Cloud`、`OpenKodo`
  - 自动复用 DSH 凭据库（`ctx.credentials`），明文密钥绝不落盘到插件配置 JSON。

## 一键安装

零外部依赖，无本机绝对路径，克隆后直接运行：

```bash
bash scripts/install.sh
```

可选参数：

```bash
bash scripts/install.sh --profile desktop
bash scripts/install.sh --dry-run
```

安装完成后重启 DeepSeek Harness 即可生效。

## 卸载

```bash
bash scripts/uninstall.sh
# 若同时删除配置文件：
bash scripts/uninstall.sh --purge-config
```

## 开发与测试

```bash
npm run build
npm test
npm run check
```
