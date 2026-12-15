# dsh-quota（模型额度）

面向 **DeepSeek Harness (DSH >= 0.3.0-rc.1)** 的轻量原生「模型额度」插件，集中展示各数据源的订阅配额、积分与按量余额。

## 核心特性

- **三种常驻位置自由切换**（在卡片底栏、底栏选项菜单或「设置 → 模型额度」中切换）：
  1. **右下角浮窗**（默认）：收起为紧凑圆环胶囊（优先展示最告急窗口），展开一览全部额度与重置倒计时；
  2. **左侧栏**：挂在左侧栏底部，零遮挡对话与输入框（窄侧栏自动切换为弹出面板）；
  3. **底部状态栏**：支持鼠标滚轮横向滚动与溢出滚动箭头，点击单项即可展开详情卡片。
- **三色环形进度条 + 逐窗口独立展示**：5小时 / 周 / 月 / 积分每个窗口均有独立 SVG 圆环（充裕绿 / 偏低琥珀 / 告急红），支持切换「剩余 / 已用」比例。
- **精细化管理**：在独立设置页「设置 → 模型额度」中可逐项勾选额度项与窗口、内联编辑别名、调整排序并实时预览。
- **会话完成后自动刷新**：监听 DSH `agent/status`（`running -> idle`），仅刷新本轮实际使用模型对应的数据源，并通过 SSE 实时同步界面。
- **多数据源开箱即用**：自动发现 Antigravity、Magpie 网关、DeepSeek 账号（DSH 原生登录态，支持总额 / 余额 / 赠金）、DeepSeek API、智谱 GLM（国内）/ Z.ai（海外）、Kimi Code、Moonshot 余额（国内 / 海外）、Claude Pro / Max、Codex / ChatGPT、MiniMax（国内 / 海外）、OpenRouter、SiliconFlow、CommandCode、Cline Pass、Ollama Cloud、OpenKodo，密钥安全存放在 DSH 凭据库中。
- **无缝向后兼容**：从旧版 `dsh-model-quota` 升级时自动兼容旧配置文件（`~/.dsh/storages/model-quota.json`）与旧凭据前缀（`DSH_MODEL_QUOTA_*`）。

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
