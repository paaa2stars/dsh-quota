# Security Policy / 安全说明

## Supported Versions / 支持版本

Security fixes are provided for the latest release. Please upgrade to the latest release before confirming whether an issue persists.

当前仅对最新发布版本提供安全修复。请先升级到最新版本，再确认问题是否仍然存在。

## Reporting a Vulnerability / 报告漏洞

Please report security vulnerabilities through [GitHub Private Vulnerability Reporting](https://github.com/paaa2stars/dsh-quota/security/advisories/new). Do not disclose unpatched security issues in public issues.

请通过 [GitHub 私密安全报告](https://github.com/paaa2stars/dsh-quota/security/advisories/new) 提交漏洞细节，不要在公开 Issue 中披露尚未修复的安全问题。

Please include the affected plugin version, DeepSeek Harness version, OS, minimal reproduction steps, impact, and relevant logs. Redact API keys, tokens, cookies, account identifiers, and any other personal data before attaching logs. Never include real credentials.

报告中请包含受影响的插件版本、DSH 版本、操作系统、最小复现步骤、实际影响及相关日志。请先删除日志中的 API Key、Token、Cookie、账号标识和其他个人信息，不要附上真实凭据。

## Credential & Local Data Boundaries / 凭据与本地数据边界

- Custom credentials are stored through DSH's credential service and are never written to `quota.json`.
- Supported local configuration and CLI login files (Claude, Codex, Antigravity, Magpie, etc.) are read in read-only mode. DSH credential references and provider sign-in records are also read-only; the only write is when a user explicitly saves a custom credential in Settings.
- State payloads returned to the browser contain only credential variable names and source labels—never raw secrets or masked key strings.
- Network error messages never echo full URLs containing credentials.
- Network requests are used solely to fetch quotas or balances for configured data sources, with no analytics, telemetry, or remote logging.

- 独立凭据通过 DSH 凭据服务保存，不写入 `quota.json`。
- 插件仅以只读方式发现支持的本地配置或登录文件（Claude、Codex、Antigravity、Magpie 等）；DSH 凭据库中的凭据引用和模型供应商登录记录同样只读，唯一的写入是用户在设置页保存的独立凭据。
- 返回浏览器的状态不包含原始凭据或脱敏凭据串，只包含凭据变量名和来源说明。
- 网络错误信息不会回显包含凭据的完整 URL。
- 网络请求只用于对应数据源的额度或余额查询，不包含分析统计或远程日志上报。

See [README.md](README.md#data-and-privacy) / [README.zh-CN.md](README.zh-CN.md#数据与隐私) for the full list of local files and network endpoints.
