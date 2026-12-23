#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

ROOT="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
ADB="$SDK/platform-tools/adb"
TARGET="${1:-all}"

if [[ ! -x "$ADB" ]]; then
  echo "❌ 未找到 adb：$ADB"
  echo "请确认已在 Android Studio 中安装 Android SDK Platform-Tools，或设置 ANDROID_HOME。"
  exit 1
fi

# 自动补全旧路径工具（兼容 Cocos Android Gradle/NDK 环境）
if [[ -d "/Users/oddshorizon/Documents/Codex/2026-12-16/pid/work/mobile" ]]; then
  LEGACY_TOOLS="/Users/oddshorizon/Documents/Codex/2026-12-16/pid/work/mobile"
  export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$LEGACY_TOOLS/android-ndk-r27c}"
  export CMAKE_HOME="${CMAKE_HOME:-$LEGACY_TOOLS/cmake}"
  export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$LEGACY_TOOLS/gradle}"
  export PATH="$LEGACY_TOOLS/cmake/bin:$PATH"
fi

export ANDROID_HOME="$SDK"

DEVICE="$("$ADB" devices | awk 'NR>1 && $2=="device" {print $1; exit}')"
if [[ -z "$DEVICE" ]]; then
  echo "❌ 未检测到已启动的 Android 模拟器或真机。"
  echo "请先在 Android Studio -> Device Manager 中启动一个 ARM64 模拟器（Pixel 8 / API 34~36），然后重新运行本脚本。"
  exit 1
fi

ABI="$("$ADB" -s "$DEVICE" shell getprop ro.product.cpu.abi | tr -d '\r')"
echo "✅ 已检测到 Android 设备：${DEVICE}（ABI: ${ABI}）"

LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
H5_ORIGIN=""
if [[ -n "$LAN_IP" ]]; then
  H5_ORIGIN="http://${LAN_IP}:8767"
  echo "🌐 本机局域网服务地址：${H5_ORIGIN}"
fi

install_h5() {
  echo ""
  echo "==> [1/2] 构建并安装 H5 版..."
  cd "$ROOT/pet-workshop-h5"
  npm run build
  GAME_ORIGIN="$H5_ORIGIN" python3 mobile/build.py android
  local apk="$ROOT/pet-workshop-h5/.local-build/android/LittlePawWeb-debug.apk"
  "$ADB" -s "$DEVICE" install -r "$apk"
  "$ADB" -s "$DEVICE" shell am start -n com.littlepawdays.web/.MainActivity
  echo "    ✅ H5 版已安装并启动（com.littlepawdays.web）"
}

install_cocos() {
  echo ""
  echo "==> [2/2] 同步脚本、构建并安装 Cocos 版..."
  if [[ "$ABI" != *"arm64"* ]]; then
    echo "    ⚠️ 当前模拟器架构为 $ABI，Cocos APK 仅含 arm64-v8a，建议在 Apple Silicon Mac 上创建 ARM64 镜像模拟器。"
  fi
  cd "$ROOT/pet-workshop-cocos"
  npm run check:cocos
  node scripts/sync-native-bundle.cjs cocos-client/build/android/data/assets/main/index.js
  npm run app:android
  local apk
  apk="$(find "$ROOT/pet-workshop-cocos/cocos-client/build/android/proj" -path "*/outputs/apk/debug/*.apk" | head -n 1)"
  if [[ -z "$apk" || ! -f "$apk" ]]; then
    echo "    ❌ 未找到 Cocos Android APK 产物"
    exit 1
  fi
  "$ADB" -s "$DEVICE" install -r "$apk"
  "$ADB" -s "$DEVICE" shell am start -n com.littlepawdays.cocos/com.cocos.game.AppActivity
  echo "    ✅ Cocos 版已安装并启动（com.littlepawdays.cocos）"
}

case "$TARGET" in
  h5) install_h5 ;;
  cocos) install_cocos ;;
  all)
    install_h5
    install_cocos
    ;;
  *)
    echo "用法: $0 [all|h5|cocos]"
    exit 1
    ;;
esac

echo ""
echo "🎉 完成！如需在模拟器里测试 H5 云存档登录，请先双击启动 pet-workshop-h5/启动游戏.command。"
