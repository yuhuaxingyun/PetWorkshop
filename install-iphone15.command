#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

ROOT="$(cd "$(dirname "$0")" && pwd)"
TEAM_ID="${DEVELOPMENT_TEAM:-LDMAR59V68}"

# 自动定位完整版 Xcode（避免 xcode-select 指向 CommandLineTools）
if [[ -d "/Applications/Xcode.app/Contents/Developer" ]]; then
  export DEVELOPER_DIR="/Applications/Xcode.app/Contents/Developer"
fi

echo "==> 1. 查找已连接的 iPhone 15..."
DEVICES_JSON="$(mktemp /tmp/devicectl.XXXXXX.json)"
trap 'rm -f "$DEVICES_JSON"' EXIT
xcrun devicectl list devices --json-output "$DEVICES_JSON" >/dev/null

DEVICE_ID="$(python3 - "$DEVICES_JSON" << 'PY'
import json, sys
data = json.load(open(sys.argv[1]))
devices = data.get("result", {}).get("devices", [])
chosen = None
for d in devices:
    props = d.get("deviceProperties", {})
    hw = d.get("hardwareProperties", {})
    conn = d.get("connectionProperties", {})
    name = (props.get("name") or "") + " " + (hw.get("marketingName") or "")
    if "iPhone 15" in name and conn.get("tunnelState") != "unavailable":
        chosen = d
        break
if not chosen:
    for d in devices:
        hw = d.get("hardwareProperties", {})
        if hw.get("platform") == "iOS":
            chosen = d
            break
if chosen:
    print(chosen.get("identifier", ""))
PY
)"

if [[ -z "$DEVICE_ID" ]]; then
  echo "未检测到已连接的 iPhone 15。请确认手机已通过数据线连接、解锁并信任此 Mac。"
  xcrun devicectl list devices
  exit 1
fi
echo "已匹配设备 ID: $DEVICE_ID"

echo ""
echo "==> 2. 编译并签名最新版 H5 版 (pet-workshop-h5)..."
cd "$ROOT/pet-workshop-h5"
npm run build
LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || ifconfig | awk '/inet / && $2 !~ /^(127\.|169\.254\.)/ {print $2; exit}')"
H5_ORIGIN="${GAME_ORIGIN:-}"
if [[ -z "$H5_ORIGIN" && -n "$LAN_IP" ]]; then
  H5_ORIGIN="http://${LAN_IP}:8767"
fi
echo "   H5 联调服务端地址: ${H5_ORIGIN:-离线模式 (未检测到局域网 IP)}"
python3 -c "import shutil, sys; from pathlib import Path; b=Path('mobile'); (b/'Resources').mkdir(exist_ok=True); shutil.copyfile('index.html', b/'Resources/index.html'); (b/'Resources/origin.txt').write_text((sys.argv[1].rstrip('/') if len(sys.argv)>1 else '') + '\n')" "$H5_ORIGIN"
cd "$ROOT/pet-workshop-h5/mobile"
xcodegen generate
xcodebuild \
  -project LittlePawWeb.xcodeproj \
  -scheme LittlePawWeb \
  -configuration Debug \
  -sdk iphoneos \
  -destination "id=$DEVICE_ID" \
  -derivedDataPath "$ROOT/pet-workshop-h5/.local-build/ios-device" \
  ARCHS=arm64 \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates \
  build

H5_APP="$ROOT/pet-workshop-h5/.local-build/ios-device/Build/Products/Debug-iphoneos/LittlePawWeb.app"
cmp -s "$ROOT/pet-workshop-h5/index.html" "$H5_APP/index.html" || {
  echo "错误：H5 .app 内的 index.html 与最新构建不一致，中止安装。"
  exit 1
}
echo "==> 安装 H5 版到 iPhone 15..."
xcrun devicectl device install app --device "$DEVICE_ID" "$H5_APP"

echo ""
echo "==> 3. 同步脚本并编译最新版 Cocos 版 (pet-workshop-cocos)..."
COCOS_DIR="$ROOT/pet-workshop-cocos"
COCOS_DATA_JS="$COCOS_DIR/cocos-client/build/ios/data/assets/main/index.js"
COCOS_PROJ="$COCOS_DIR/cocos-client/build/ios/proj"
COCOS_DERIVED="$COCOS_DIR/.local-build/ios-device"

if [[ ! -f "$COCOS_DATA_JS" ]]; then
  echo "错误：未找到 $COCOS_DATA_JS，请先在 Cocos Creator 3.8.8 中导出一次 iOS 工程。"
  exit 1
fi

(cd "$COCOS_DIR" && npm run check:cocos && node scripts/sync-native-bundle.cjs cocos-client/build/ios/data/assets/main/index.js)

xcodebuild \
  -project "$COCOS_PROJ/little-paw-days-cocos.xcodeproj" \
  -scheme little-paw-days-cocos-mobile \
  -configuration Debug \
  -sdk iphoneos \
  -destination "id=$DEVICE_ID" \
  -derivedDataPath "$COCOS_DERIVED" \
  ARCHS=arm64 \
  IPHONEOS_DEPLOYMENT_TARGET=16.0 \
  OTHER_CPLUSPLUSFLAGS='$(inherited) -Wno-error=invalid-specialization -Wno-invalid-specialization' \
  COMPILER_INDEX_STORE_ENABLE=NO \
  DEBUG_INFORMATION_FORMAT=dwarf \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates \
  -jobs 6 \
  build

COCOS_APP_PROJ="$COCOS_PROJ/Debug-iphoneos/little-paw-days-cocos-mobile.app"
COCOS_APP_DERIVED="$COCOS_DERIVED/Build/Products/Debug-iphoneos/little-paw-days-cocos-mobile.app"
if [[ -d "$COCOS_APP_PROJ" && -d "$COCOS_APP_DERIVED" ]]; then
  if [[ "$COCOS_APP_DERIVED/assets/main/index.js" -nt "$COCOS_APP_PROJ/assets/main/index.js" ]]; then
    COCOS_APP="$COCOS_APP_DERIVED"
  else
    COCOS_APP="$COCOS_APP_PROJ"
  fi
elif [[ -d "$COCOS_APP_PROJ" ]]; then
  COCOS_APP="$COCOS_APP_PROJ"
else
  COCOS_APP="$COCOS_APP_DERIVED"
fi

cmp -s "$COCOS_DATA_JS" "$COCOS_APP/assets/main/index.js" || {
  echo "错误：Cocos .app 内的 assets/main/index.js 与 build/ios/data/assets/main/index.js 不一致，中止安装。"
  exit 1
}

echo "==> 安装 Cocos 版到 iPhone 15..."
xcrun devicectl device install app --device "$DEVICE_ID" "$COCOS_APP"

echo "==> 自动启动 Cocos 版..."
xcrun devicectl device process launch --device "$DEVICE_ID" com.littlepawdays.cocos || true

echo ""
echo "✅ 两个版本均已校验为最新产物、编译并安装到 iPhone 15（已启动 Cocos 版）："
echo "   - 原生 H5 版：com.littlepawdays.web (0.10.0)"
echo "   - Cocos 版：  com.littlepawdays.cocos (0.19.0)"
echo "   （如需同步更新 artifacts/ 下的 .apk / .app.zip / .ipa，请运行 ./update-artifacts.command）"
