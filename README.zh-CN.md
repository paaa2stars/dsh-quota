# dsh-quota（模型额度）

[English](README.md) | 简体中文

面向 **DeepSeek Harness（DSH >= 0.3.0-rc.1）** 的原生「模型额度」插件，集中展示各数据源的订阅配额、积分与按量余额。

- 版本发布：[GitHub Releases](https://github.com/paaa2stars/dsh-quota/releases)
- 许可证：[MIT](LICENSE)
- 问题反馈：[GitHub Issues](https://github.com/paaa2stars/dsh-quota/issues)

## 界面预览

**右下角浮窗、左侧栏与底部状态栏**

![模型额度面板预览](assets/preview-panels-zh.png)

**设置 → 模型额度**

![设置 → 模型额度预览](assets/preview-settings-zh.png)

## 核心特性

- **三种常驻位置自由切换**（在卡片底栏、底栏选项菜单或「设置 → 模型额度」中切换）：
  1. **右下角浮窗**（默认）：收起为紧凑圆环胶囊（优先展示最告急窗口），展开一览全部额度与重置倒计时；
  2. **左侧栏**：挂在左侧栏底部，零遮挡对话与输入框（窄侧栏自动切换为弹出面板）；
  3. **底部状态栏**：支持鼠标滚轮横向滚动与溢出滚动箭头，点击单项即可展开详情卡片。
- **三色环形进度条 + 逐窗口独立展示**：5小时 / 周 / 月 / 积分每个窗口均有独立 SVG 圆环（充裕绿 / 偏低琥珀 / 告急红），支持切换「剩余 / 已用」比例；可开启「显示比例数值」让具体用量（如 `0 / 12000`）与重置倒计时并列常驻显示，三种位置表现一致。
- **精细化管理**：在独立设置页「设置 → 模型额度」中可逐项勾选额度项与窗口、内联编辑别名、调整排序并实时预览。
- **完整中英文界面**：原生接入 DeepSeek Harness 语言服务（`@deepseek-ai/dsh-client-locale`），自动跟随 DSH 界面语言并在切换时实时生效。
- **会话完成后自动刷新**：监听 DSH `agent/status`（`running -> idle`），仅刷新本轮实际使用模型对应的数据源，并通过 SSE 实时同步界面。
- **多数据源开箱即用**：自动发现 Antigravity、Magpie 网关、DeepSeek 账号（DSH 原生登录态，支持总额 / 余额 / 赠金）、DeepSeek API、智谱 GLM（国内）/ Z.ai（海外）、Kimi Code、Moonshot 余额（国内 / 海外）、Claude Pro / Max、Codex / ChatGPT、GitHub Copilot、OpenCode Go、Mistral、MiniMax（国内 / 海外）、小米 MiMo（余额与 Token Plan）、OpenRouter、SiliconFlow、CommandCode、Cline Pass、Ollama Cloud、OpenKodo、Hugging Face、Radius、Vercel AI Gateway，密钥安全存放在 DSH 凭据库中。
- **无缝向后兼容**：从旧版 `dsh-model-quota` 升级时自动兼容旧配置文件（`~/.dsh/storages/model-quota.json`）与旧凭据前缀（`DSH_MODEL_QUOTA_*`）。

## 安装

### 从 GitHub 安装（推荐）

直接使用 DSH CLI 安装：

```bash
dsh plugin --profile desktop add github:paaa2stars/dsh-quota
```

如果使用其他 profile，将 `desktop` 替换为对应名称。安装完成后重启 DeepSeek Harness，在底栏选项菜单或「设置 → 模型额度」中选择显示位置并配置数据源。

### 从源码安装

零外部依赖，无本机绝对路径，克隆后直接运行：

```bash
git clone https://github.com/paaa2stars/dsh-quota.git
cd dsh-quota
bash scripts/install.sh
```

可选参数：

```bash
bash scripts/install.sh --profile desktop
bash scripts/install.sh --dry-run
```

安装完成后重启 DeepSeek Harness 即可生效。

源码安装脚本会自动移除更名前的 `dsh-quota` 和更早的 `dsh-model-quota`，同时保留现有配置与凭据。

## 数据源与凭据

支持 Antigravity、Magpie 网关、DeepSeek 账号、DeepSeek API、智谱 GLM（国内）/ Z.ai（海外）、Kimi Code、Moonshot（国内 / 海外）、Claude Pro / Max、Codex / ChatGPT、GitHub Copilot、OpenCode Go、Mistral、MiniMax（国内 / 海外）、小米 MiMo（余额，以及国内 / 新加坡 / 阿姆斯特丹三站的 Token Plan）、OpenRouter、SiliconFlow、CommandCode、Cline Pass、Ollama Cloud、OpenKodo、Hugging Face、Radius 和 Vercel AI Gateway。

- 优先自动发现 DSH 凭据库、已有模型供应商配置、环境变量及支持的本机 CLI 登录态。
- 在 DSH 里登录过的 Claude Pro / Max、Kimi Code、Codex / ChatGPT、GitHub Copilot 会直接复用 DSH 的登录记录，不需要再配置密钥。
- 在「设置 → 模型额度」中，可以为支持的数据源保存独立凭据；独立凭据写入 DSH 凭据库，而不是插件配置文件。
- 界面只显示命中的凭据变量名或来源，不显示密钥值或脱敏密钥串。
- 每个数据源都可以单独停用，也可以逐项选择额度窗口、别名、顺序和刷新间隔。

DSH 里可以添加、但服务商没有提供额度或余额接口的提供商（例如 OpenAI API、Azure OpenAI、Amazon Bedrock、Gemini API Key、xAI、Groq、Cerebras、NVIDIA NIM、Ant Ling）无法作为数据源；Qwen Token Plan 的额度需要千问平台登录态才能查询，DSH 配置的套餐密钥查不到，暂不支持。

## 数据与隐私

### 本地读取

仅在对应数据源可用或启用时，插件会读取以下配置或登录文件：

| 文件或服务 | 用途 |
| --- | --- |
| DSH 凭据库与模型供应商配置 | 发现已有凭据引用、网关地址、DeepSeek 登录态，以及各模型供应商在 DSH 中的登录记录（`llm-pi-ai:<提供商>`） |
| `$DSH_HOME/agy-accounts/pool.json` | 读取 Antigravity 账号池的额度快照 |
| `$DSH_HOME/plugins/dsh-magpie-connector/settings.json` | 发现 Magpie 网关地址与凭据变量名 |
| `~/.claude/settings.json` | 发现匹配智谱 GLM 或 Z.ai 区域的 Claude 兼容配置 |
| `~/.claude/.credentials.json` | 发现 Claude Pro / Max 登录态 |
| `~/.codex/auth.json` | 发现 Codex / ChatGPT 登录态 |

插件设置以原子写入保存在 `$DSH_HOME/storages/quota.json`，升级时会读取旧的 `model-quota.json`。配置文件中不写入原始 API Key、Token 或 Cookie。

### 网络访问

插件没有分析统计、广告或远程日志上报。网络请求仅用于查询已配置数据源的额度或余额：

- DeepSeek：`api.deepseek.com`
- 智谱 GLM / Z.ai：`open.bigmodel.cn`、`api.z.ai`
- Kimi / Moonshot：`api.kimi.com`、`api.moonshot.cn`、`api.moonshot.ai`
- Claude / Codex：`api.anthropic.com`、`chatgpt.com`
- MiniMax：`www.minimaxi.com`、`www.minimax.cn`、`www.minimax.io`
- GitHub Copilot：`api.github.com`
- OpenCode Go：`opencode.ai`
- Mistral：`api.mistral.ai`
- 小米 MiMo：`api.xiaomimimo.com`、`token-plan-cn.xiaomimimo.com`、`token-plan-sgp.xiaomimimo.com`、`token-plan-ams.xiaomimimo.com`
- Hugging Face：`huggingface.co`
- Radius：`radius.pi.dev`
- Vercel AI Gateway：`ai-gateway.vercel.sh`
- 其他数据源：`openrouter.ai`、`api.siliconflow.cn`、`api.commandcode.ai`、`api.cline.bot`、`ollama.com`、`api.openkodo.dev`
- Magpie 与 Antigravity：使用本机或用户配置中的对应网关地址

凭据只发送给对应服务商或本地网关的额度接口，不会转发给无关第三方。停用插件会停止刷新并移除界面，但保留设置和凭据。

## 卸载

```bash
dsh plugin --profile desktop remove @paaa2stars/dsh-quota
```

源码安装也可以使用仓库脚本：

```bash
bash scripts/uninstall.sh
# 若同时删除配置文件：
bash scripts/uninstall.sh --purge-config
```

普通卸载保留 `$DSH_HOME/storages/quota.json` 和 DSH 凭据库中的独立凭据。`--purge-config` 只删除插件配置文件，不会删除其他数据源或 DSH 全局凭据。

## 开发与测试

需要 Node.js >= 20，无第三方运行依赖：

```bash
npm run build
npm test
npm run check
npm run previews
npm pack --dry-run
```

`npm run check` 会重新生成 `lib/`，执行语法检查和全部单元测试。`npm run previews` 会基于真实前端组件与虚拟示例数据重新生成 `assets/` 中的中英文预览图。发布资源包括中英文插件元数据、SVG 插件图标和 PNG 市场图标。

## 文档

- [English README](README.md)
- [更新日志](CHANGELOG.md)
- [安全说明](SECURITY.md)
- [发布与收录步骤](docs/PUBLISHING.md)
