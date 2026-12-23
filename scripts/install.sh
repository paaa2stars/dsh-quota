#!/usr/bin/env bash
# =============================================================================
# dsh-quota one-click installer (portable, no hardcoded machine paths)
#
# Usage:
#   bash scripts/install.sh [--profile <name>] [--dry-run] [-h|--help]
#
# Optional environment overrides:
#   DSH_HOME   DSH data directory (default: "$HOME/.dsh")
#   DSH_CMD    Path to `dsh` CLI executable (auto-detected if omitted)
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PKG_SLUG="paaa2stars-dsh-quota"
LEGACY_PKG_NAMES=("dsh-model-quota" "dsh-quota")

DSH_HOME="${DSH_HOME:-${HOME:-${USERPROFILE:-}}/.dsh}"
PROFILE_NAME=""
DRY_RUN=false

usage() {
  cat <<'EOF'
dsh-quota 一键安装脚本

用法:
  bash scripts/install.sh [--profile <name>] [--dry-run]

选项:
  --profile <name>  目标 DSH profile 名称（默认自动探测：优先 desktop，其次 web）
  --dry-run         仅打印将执行的步骤，不写入任何文件
  -h, --help        显示帮助
EOF
}

say() { printf '\033[32m[install]\033[0m %s\n' "$*"; }
die() { printf '\033[31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --profile)
      [ $# -ge 2 ] || die "--profile 需要指定 profile 名称"
      PROFILE_NAME="$2"
      shift
      ;;
    --dry-run)
      DRY_RUN=true
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "未知参数: $1（使用 --help 查看用法）"
      ;;
  esac
  shift
done

detect_profile() {
  if [ -n "$PROFILE_NAME" ]; then
    printf '%s' "$PROFILE_NAME"
    return
  fi
  if [ -d "$DSH_HOME/profiles/desktop" ]; then
    printf 'desktop'
  elif [ -d "$DSH_HOME/profiles/web" ]; then
    printf 'web'
  else
    printf 'desktop'
  fi
}

detect_dsh_cmd() {
  if [ -n "${DSH_CMD:-}" ]; then
    printf '%s' "$DSH_CMD"
    return
  fi
  if command -v dsh >/dev/null 2>&1; then
    command -v dsh
    return
  fi
  local candidates=(
    "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
    "${HOME:-}/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
    "${LOCALAPPDATA:-}/Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh"
  )
  local c
  for c in "${candidates[@]}"; do
    if [ -n "$c" ] && [ -x "$c" ]; then
      printf '%s' "$c"
      return
    fi
  done
  die "未找到 dsh CLI。请将 dsh 加入 PATH，或通过环境变量 DSH_CMD 指定路径。"
}

detect_node_cmd() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return
  fi
  local candidates=(
    "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/bin/node"
    "${HOME:-}/Applications/DeepSeek Harness.app/Contents/Resources/runtime/bin/node"
  )
  local c
  for c in "${candidates[@]}"; do
    if [ -n "$c" ] && [ -x "$c" ]; then
      printf '%s' "$c"
      return
    fi
  done
  die "未找到 node 可执行文件。"
}

PROFILE_NAME="$(detect_profile)"
DSH_BIN="$(detect_dsh_cmd)"
NODE_BIN="$(detect_node_cmd)"
PROFILE_DIR="$DSH_HOME/profiles/$PROFILE_NAME"
LOCAL_PLUGINS_REL=".local-plugins"
LOCAL_PLUGINS_DIR="$PROFILE_DIR/$LOCAL_PLUGINS_REL"

say "仓库目录: $REPO_DIR"
say "DSH CLI : $DSH_BIN"
say "Profile : $PROFILE_NAME ($PROFILE_DIR)"

if [ "$DRY_RUN" = true ]; then
  say "[dry-run] 1. $NODE_BIN \"$REPO_DIR/scripts/build.mjs\""
  say "[dry-run] 2. 打包为 \"$LOCAL_PLUGINS_DIR/$PKG_SLUG-<hash>.tgz\""
  say "[dry-run] 3. 若存在旧包 ${LEGACY_PKG_NAMES[*]} 则自动卸载清理"
  say "[dry-run] 4. \"$DSH_BIN\" plugin --profile \"$PROFILE_NAME\" add --offline \"file:$LOCAL_PLUGINS_REL/$PKG_SLUG-<hash>.tgz\""
  exit 0
fi

say "构建插件产物..."
"$NODE_BIN" "$REPO_DIR/scripts/build.mjs"
"$NODE_BIN" --check "$REPO_DIR/lib/index.js"
"$NODE_BIN" --check "$REPO_DIR/lib/client.js"

mkdir -p "$LOCAL_PLUGINS_DIR"
TMP_STAGE="$(mktemp -d)"
trap 'rm -rf "$TMP_STAGE"' EXIT

say "打包插件压缩包..."
STAGED_TGZ=""
if command -v npm >/dev/null 2>&1; then
  PACKED_NAME="$(cd "$REPO_DIR" && npm pack --silent --pack-destination "$TMP_STAGE" | tail -n 1)"
  [ -f "$TMP_STAGE/$PACKED_NAME" ] || die "npm pack 未生成预期的 .tgz 文件"
  STAGED_TGZ="$TMP_STAGE/$PACKED_NAME"
else
  mkdir -p "$TMP_STAGE/package"
  cp -R "$REPO_DIR/package.json" "$REPO_DIR/cordis.patch.yml" "$REPO_DIR/lib" "$REPO_DIR/src" "$TMP_STAGE/package/"
  cp -R "$REPO_DIR/locale" "$REPO_DIR/icon.svg" "$TMP_STAGE/package/"
  [ -f "$REPO_DIR/README.md" ] && cp "$REPO_DIR/README.md" "$TMP_STAGE/package/"
  [ -f "$REPO_DIR/README.zh-CN.md" ] && cp "$REPO_DIR/README.zh-CN.md" "$TMP_STAGE/package/"
  [ -f "$REPO_DIR/LICENSE" ] && cp "$REPO_DIR/LICENSE" "$TMP_STAGE/package/"
  STAGED_TGZ="$TMP_STAGE/$PKG_SLUG.tgz"
  tar -czf "$STAGED_TGZ" -C "$TMP_STAGE" package
fi

CONTENT_HASH="$("$NODE_BIN" -e '
const fs = require("fs");
const crypto = require("crypto");
const h = crypto.createHash("sha256");
for (const p of process.argv.slice(1)) h.update(fs.readFileSync(p));
process.stdout.write(h.digest("hex").slice(0, 8));
' "$REPO_DIR/package.json" "$REPO_DIR/lib/index.js" "$REPO_DIR/lib/client.js")"

TARBALL_REL="$LOCAL_PLUGINS_REL/$PKG_SLUG-$CONTENT_HASH.tgz"
TARBALL_PATH="$PROFILE_DIR/$TARBALL_REL"

legacy_package_is_local() {
  local name="$1"
  if [ -n "$(find "$LOCAL_PLUGINS_DIR" -maxdepth 1 \( -name "${name}.tgz" -o -name "${name}-*.tgz" \) -print -quit 2>/dev/null)" ]; then
    return 0
  fi
  grep -Eq "\"${name}\"[[:space:]]*:[[:space:]]*\"file:\\.local-plugins/${name}[^\"]*\\.tgz\"" \
    "$PROFILE_DIR/package.json" 2>/dev/null
}

# Clean up packages installed before the scoped npm rename.
for LEGACY_PKG_NAME in "${LEGACY_PKG_NAMES[@]}"; do
  if legacy_package_is_local "$LEGACY_PKG_NAME"; then
    say "检测到旧版插件 ${LEGACY_PKG_NAME}，正在自动迁移卸载（保留配置与凭据）..."
    "$DSH_BIN" plugin --profile "$PROFILE_NAME" remove "$LEGACY_PKG_NAME" 2>/dev/null || true
    rm -f "$LOCAL_PLUGINS_DIR/$LEGACY_PKG_NAME.tgz" "$LOCAL_PLUGINS_DIR/$LEGACY_PKG_NAME"-*.tgz
  fi
done

rm -f "$LOCAL_PLUGINS_DIR/$PKG_SLUG.tgz" "$LOCAL_PLUGINS_DIR/$PKG_SLUG"-*.tgz
mv -f "$STAGED_TGZ" "$TARBALL_PATH"

# Prefer --offline first since this plugin has zero external dependencies and avoids
# transient network failures on unrelated remote plugins in the profile.
say "通过 dsh plugin 安装并自动挂载 bundle ($TARBALL_REL)..."
if ! "$DSH_BIN" plugin --profile "$PROFILE_NAME" add --offline "file:$TARBALL_REL" 2>/dev/null; then
  "$DSH_BIN" plugin --profile "$PROFILE_NAME" add --prefer-offline "file:$TARBALL_REL"
fi

say "安装完成！"
say "请重启 DeepSeek Harness 使插件生效。"
say "生效后："
say "  • 默认在右下角浮窗展示「模型额度」总览（带各时间窗口三色圆环进度）"
say "  • 支持随时切换：右下角浮窗 / 左侧栏 / 底部状态栏"
say "  • 每次会话完成后自动刷新本次所用模型的额度"
say "  • 可在「设置 → 模型额度」精细勾选展示项、时间窗口及管理数据源"
