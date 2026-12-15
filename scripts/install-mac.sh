#!/usr/bin/env bash
set -euo pipefail

REPO="kosakahonoka233-gif/GUGUGAGAVJ"
FALLBACK_VERSION="1.2.0"
APP_NAME="GUGUGAGAVJ.app"
INSTALL_DIR="/Applications"

echo ""
echo "============================================================"
echo "  ググガガVJ / GUGUGAGAVJ — macOS (Apple Silicon) Installer"
echo "============================================================"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Error: This installer is for macOS only."
  exit 1
fi

ARCH="$(uname -m)"
if [[ "$ARCH" != "arm64" ]]; then
  echo "Warning: Detected architecture '$ARCH'. Current macOS build targets Apple Silicon (M1/M2/M3/M4 arm64)."
fi

echo "-> 最新バージョンを確認中 / 正在获取最新版本信息..."
DOWNLOAD_URL="$(
  curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" 2>/dev/null \
    | grep -Eo 'https://[^"]+arm64-mac\.zip' \
    | head -n 1 || true
)"

if [[ -z "${DOWNLOAD_URL}" ]]; then
  DOWNLOAD_URL="https://github.com/${REPO}/releases/download/v${FALLBACK_VERSION}/GUGUGAGAVJ-${FALLBACK_VERSION}-arm64-mac.zip"
fi

TMP_DIR="$(mktemp -d /tmp/gugugagavj-install.XXXXXX)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

ZIP_PATH="${TMP_DIR}/gugugagavj-mac.zip"
echo "-> ダウンロード中 / 正在下载: ${DOWNLOAD_URL}"
curl -fL# -o "$ZIP_PATH" "$DOWNLOAD_URL"

echo "-> 展開中 / 正在解压..."
ditto -x -k "$ZIP_PATH" "${TMP_DIR}/extracted"

SRC_APP="$(find "${TMP_DIR}/extracted" -maxdepth 2 -name "${APP_NAME}" -type d | head -n 1)"
if [[ -z "${SRC_APP}" ]]; then
  echo "Error: ${APP_NAME} not found inside downloaded archive."
  exit 1
fi

TARGET_APP="${INSTALL_DIR}/${APP_NAME}"
echo "-> ${TARGET_APP} へインストール中 / 正在安装到 ${TARGET_APP}..."
if [[ -d "${TARGET_APP}" ]]; then
  rm -rf "${TARGET_APP}" 2>/dev/null || sudo rm -rf "${TARGET_APP}"
fi

if [[ -w "${INSTALL_DIR}" ]]; then
  ditto "${SRC_APP}" "${TARGET_APP}"
else
  sudo ditto "${SRC_APP}" "${TARGET_APP}"
fi

# Strip any extended quarantine attribute so macOS launches cleanly on double-click
xattr -cr "${TARGET_APP}" 2>/dev/null || sudo xattr -cr "${TARGET_APP}" 2>/dev/null || true

echo ""
echo "✅ インストール完了！ / 安装完成！"
echo "   アプリを起動します... / 正在启动 ${APP_NAME}..."
echo "   次回以降は「アプリケーション」フォルダからダブルクリックでそのまま起動できます。"
echo "   今后直接从「应用程序」双击图标即可使用，无需任何命令行操作。"
echo ""

open "${TARGET_APP}" || true
