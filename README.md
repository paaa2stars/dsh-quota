# dsh-quota (Model quotas)

English | [简体中文](README.zh-CN.md)

A native **Model quotas** plugin for **DeepSeek Harness (DSH >= 0.3.0-rc.1)** that displays subscription quotas, credits, and account balances from multiple AI providers in one always-visible interface.

- Releases: [GitHub Releases](https://github.com/paaa2stars/dsh-quota/releases)
- License: [MIT](LICENSE)
- Issues: [GitHub Issues](https://github.com/paaa2stars/dsh-quota/issues)

## Preview

**Floating panel, sidebar card & bottom status bar**

![Model quotas panels preview](assets/preview-panels-en.png)

**Settings → Model quotas**

![Settings → Model quotas preview](assets/preview-settings-en.png)

## Key Features

- **Three switchable placements** (switch anytime from the card footer, bottom bar menu, or **Settings → Model quotas**):
  1. **Floating** (default): Collapses into a compact ring pill highlighting the most urgent windows; expands to show all quotas and reset countdowns.
  2. **Sidebar**: Docks at the bottom of the left sidebar without covering chats or the composer (automatically switches to a popover when the sidebar is narrow).
  3. **Bottom**: Horizontally scrollable bottom status bar with mouse-wheel scrolling and overflow arrows; click any chip to open its detail card.
- **Three-tier circular ring gauges & per-window views**: Dedicated SVG rings for 5-hour / weekly / monthly / credit windows (emerald / amber / red), switchable between **Remaining** and **Used** modes. Enable **Show usage values** to keep exact usage (such as `0 / 12000`) visible alongside reset countdowns consistently across all three placements.
- **Fine-grained controls**: Under **Settings → Model quotas**, toggle individual quota items and windows, edit aliases inline, reorder items with live previews, and configure refresh intervals.
- **Full English & Chinese UI**: Automatically follows the DeepSeek Harness interface language (`@deepseek-ai/dsh-client-locale`) and updates live without reloading.
- **Automatic post-turn refresh**: Listens to DSH `agent/status` (`running -> idle`), refreshes only the data source matching the model used in that turn, and pushes live updates over SSE.
- **Zero-config multi-provider support**: Automatically discovers Antigravity, Magpie Gateway, DeepSeek Account (native DSH sign-in with total / cash / bonus balances), DeepSeek API, Zhipu GLM (CN) / Z.ai (Global), Kimi Code, Moonshot Balance (CN / Global), Claude Pro / Max, Codex / ChatGPT, GitHub Copilot, OpenCode Go, Mistral, MiniMax (CN / Global), Xiaomi MiMo (balance & Token Plan), OpenRouter, SiliconFlow, CommandCode, Cline Pass, Ollama Cloud, OpenKodo, Hugging Face, Radius, and Vercel AI Gateway. Custom keys are stored safely in DSH's credential store.
- **Seamless backward compatibility**: Automatically migrates legacy config (`~/.dsh/storages/model-quota.json`) and credential prefixes (`DSH_MODEL_QUOTA_*`) when upgrading from `dsh-model-quota`.

## Installation

### From GitHub (recommended)

Install directly with the DSH CLI:

```bash
dsh plugin --profile desktop add github:paaa2stars/dsh-quota
```

Replace `desktop` with your profile name if needed. Restart DeepSeek Harness after installation, then choose your preferred placement and configure data sources from the bottom bar menu or **Settings → Model quotas**.

### From source

Zero external runtime dependencies and no hardcoded machine paths. Clone the repository and run:

```bash
git clone https://github.com/paaa2stars/dsh-quota.git
cd dsh-quota
bash scripts/install.sh
```

Optional flags:

```bash
bash scripts/install.sh --profile desktop
bash scripts/install.sh --dry-run
```

Restart DeepSeek Harness after installation.

The source installer automatically removes older local installations of `dsh-quota` and `dsh-model-quota` while preserving your existing configuration and credentials.

## Data Sources & Credentials

Supported sources: Antigravity, Magpie Gateway, DeepSeek Account, DeepSeek API, Zhipu GLM (CN) / Z.ai (Global), Kimi Code, Moonshot (CN / Global), Claude Pro / Max, Codex / ChatGPT, GitHub Copilot, OpenCode Go, Mistral, MiniMax (CN / Global), Xiaomi MiMo (account balance plus Token Plan for China, Singapore, and Amsterdam regions), OpenRouter, SiliconFlow, CommandCode, Cline Pass, Ollama Cloud, OpenKodo, Hugging Face, Radius, and Vercel AI Gateway.

- Automatically discovers credentials from DSH's credential store, configured model providers, environment variables, and supported local CLI logins.
- Existing DSH sign-ins for Claude Pro / Max, Kimi Code, Codex / ChatGPT, and GitHub Copilot are reused automatically—no extra key setup required.
- Under **Settings → Model quotas**, you can save a custom credential per supported source; custom credentials are stored in DSH's credential store rather than the plugin config file.
- The UI displays only the matched credential variable name or source—never raw secrets or masked key strings.
- Each data source can be enabled or disabled independently, with per-item window selection, aliases, ordering, and refresh intervals.

Providers that can be added in DSH without an official quota or balance API (such as OpenAI API, Azure OpenAI, Amazon Bedrock, Gemini API Key, xAI, Groq, Cerebras, NVIDIA NIM, and Ant Ling) cannot be queried as quota sources. Qwen Token Plan quotas require a Qwen web login session rather than the plan API key stored in DSH, and are not currently supported.

## Data and Privacy

### Local file access

Only when the corresponding data source is available or enabled, the plugin reads the following local configuration or login files in read-only mode:

| File or service | Purpose |
| --- | --- |
| DSH credential store & model provider config | Discover credential references, gateway URLs, DeepSeek account state, and DSH provider sign-in records (`llm-pi-ai:<provider>`) |
| `$DSH_HOME/agy-accounts/pool.json` | Read Antigravity account pool quota snapshots |
| `$DSH_HOME/plugins/dsh-magpie-connector/settings.json` | Discover Magpie gateway URL and credential variable name |
| `~/.claude/settings.json` | Discover Claude-compatible settings matching Zhipu GLM or Z.ai regions |
| `~/.claude/.credentials.json` | Discover local Claude Pro / Max login state |
| `~/.codex/auth.json` | Discover local Codex / ChatGPT login state |

Plugin settings are saved atomically to `$DSH_HOME/storages/quota.json` (migrating from legacy `model-quota.json` when upgrading). Raw API keys, tokens, and cookies are never written to the plugin configuration file.

### Network access

The plugin includes no analytics, telemetry, ads, or remote logging. Network requests are sent solely to fetch quotas or balances for configured data sources:

- DeepSeek: `api.deepseek.com`
- Zhipu GLM / Z.ai: `open.bigmodel.cn`, `api.z.ai`
- Kimi / Moonshot: `api.kimi.com`, `api.moonshot.cn`, `api.moonshot.ai`
- Claude / Codex: `api.anthropic.com`, `chatgpt.com`
- MiniMax: `www.minimaxi.com`, `www.minimax.cn`, `www.minimax.io`
- GitHub Copilot: `api.github.com`
- OpenCode Go: `opencode.ai`
- Mistral: `api.mistral.ai`
- Xiaomi MiMo: `api.xiaomimimo.com`, `token-plan-cn.xiaomimimo.com`, `token-plan-sgp.xiaomimimo.com`, `token-plan-ams.xiaomimimo.com`
- Hugging Face: `huggingface.co`
- Radius: `radius.pi.dev`
- Vercel AI Gateway: `ai-gateway.vercel.sh`
- Other sources: `openrouter.ai`, `api.siliconflow.cn`, `api.commandcode.ai`, `api.cline.bot`, `ollama.com`, `api.openkodo.dev`
- Magpie & Antigravity: Local or user-configured gateway endpoints

Credentials are sent only to their corresponding provider or local gateway endpoint and are never forwarded to third parties. Disabling the plugin stops refreshes and removes its UI while preserving settings and credentials.

## Uninstall

```bash
dsh plugin --profile desktop remove @paaa2stars/dsh-quota
```

For source installations, you can also run the bundled script:

```bash
bash scripts/uninstall.sh
# Also remove the plugin config file:
bash scripts/uninstall.sh --purge-config
```

Standard uninstallation preserves `$DSH_HOME/storages/quota.json` and custom credentials in DSH's credential store. `--purge-config` removes only the plugin config file and never touches DSH global credentials or other sources.

## Development & Testing

Requires Node.js >= 20 with zero third-party runtime dependencies:

```bash
npm run build
npm test
npm run check
npm run previews
npm pack --dry-run
```

`npm run check` rebuilds `lib/`, runs syntax checks on both bundles, and executes the full unit test suite. `npm run previews` regenerates the synthetic preview images in `assets/` directly from the real client components.

## Documentation

- [中文文档 (README.zh-CN.md)](README.zh-CN.md)
- [Changelog](CHANGELOG.md)
- [Security Policy](SECURITY.md)
- [Publishing Guide](docs/PUBLISHING.md)
