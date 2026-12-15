# dsh-model-quota（模型余量）

面向 **DeepSeek Harness (DSH >= 0.3.0-rc.1)** 的轻量原生「模型余量」插件，集中展示所有模型订阅配额、积分与按量余额。

## 核心特性

- **三种常驻位置自由切换**（在卡片底栏或「设置 → 模型余量」中一键切换）：
  1. **右下角可收拢/展开总览卡片**（默认）：收起为紧凑圆环胶囊，展开一览全部余量与重置倒计时；
  2. **左侧栏底部可收拢卡片**：挂在左侧栏工作区下方、设置按钮上方，零遮挡对话与输入框；
  3. **优化版底部状态栏**：支持鼠标滚轮横向滚动 + 溢出左右滚动箭头，不再遮挡靠后条目。
- **彩色环形进度条 + 逐窗口独立展示**：5h / 周 / 月 / 积分每个窗口均有独立彩色 SVG 圆环（充裕绿 / 中等蓝 / 偏低琥珀 / 告急红），一眼分辨余量状态。
- **精细化选取（含 Magpie 所有子渠道与窗口）**：在独立设置页「设置 → 模型余量」中可逐项勾选/隐藏每个余量卡片、单独勾选 5h/周/月/余额窗口，并支持上下调整顺序。
- **会话完成后自动精准刷新**：监听 DSH `agent/status`（`running -> idle`），仅刷新本轮实际使用模型对应的余量源，并通过 SSE 实时更新界面。
- **多数据源开箱即用**：自动发现 `Antigravity (dsh-agy-link)`、`Magpie 网关 (/magpie/quotas/cards)`、智谱 `GLM / Z.ai`、`Kimi Code / Moonshot`、`Claude Pro/Max`、`Codex / ChatGPT`、`MiniMax`、`DeepSeek 余额`、`OpenRouter`、`SiliconFlow`、`CommandCode`、`Cline Pass`、`Ollama Cloud`、`OpenKodo`，密钥安全存放在 DSH 凭据库中。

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
