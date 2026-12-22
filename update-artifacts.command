#!/usr/bin/env bash
set -uo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

ROOT="$(cd "$(dirname "$0")" && pwd)"
TEAM_ID="${DEVELOPMENT_TEAM:-LDMAR59V68}"

# 自动定位完整版 Xcode
if [[ -d "/Applications/Xcode.app/Contents/Developer" ]]; then
  export DEVELOPER_DIR="/Applications/Xcode.app/Contents/Developer"
fi

# 自动补全 Android NDK / CMake / ninja 环境（兼容工程从旧目录迁移后的路径）
if [[ -d "/Users/oddshorizon/Documents/Codex/2026-12-16/pid/work/mobile" ]]; then
  LEGACY_TOOLS="/Users/oddshorizon/Documents/Codex/2026-12-16/pid/work/mobile"
  export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$LEGACY_TOOLS/android-ndk-r27c}"
  export CMAKE_HOME="${CMAKE_HOME:-$LEGACY_TOOLS/cmake}"
  export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$LEGACY_TOOLS/gradle}"
  export PATH="$LEGACY_TOOLS/cmake/bin:$PATH"
fi

zip_app() {
  local app_path="$1"
  local out_zip="$2"
  local tmp_zip="${out_zip}.tmp"
  mkdir -p "$(dirname "$out_zip")"
  rm -f "$tmp_zip"
  (cd "$(dirname "$app_path")" && ditto -c -k --sequesterRsrc --keepParent "$(basename "$app_path")" "$tmp_zip")
  mv "$tmp_zip" "$out_zip"
  echo "    ✅ 已更新未签名包: $out_zip"
}

pack_ipa() {
  local app_path="$1"
  local out_ipa="$2"
  local stage tmp_ipa
  stage="$(mktemp -d /tmp/ipa-pack.XXXXXX)"
  mkdir -p "$stage/Payload" "$(dirname "$out_ipa")"
  cp -R "$app_path" "$stage/Payload/"
  tmp_ipa="${out_ipa}.tmp"
  rm -f "$tmp_ipa"
  (cd "$stage" && ditto -c -k --sequesterRsrc --keepParent Payload "$tmp_ipa")
  mv "$tmp_ipa" "$out_ipa"
  chmod 600 "$out_ipa"
  rm -rf "$stage"
  echo "    ✅ 已更新开发 IPA: $out_ipa"
}

FAILED=()
SUCCEEDED=()

run_step() {
  local label="$1"
  shift
  echo ""
  echo "==> $label"
  if ( set -e; "$@" ); then
    SUCCEEDED+=("$label")
  else
    echo "    ❌ 失败: $label"
    FAILED+=("$label")
  fi
}

H5_DIR="$ROOT/pet-workshop-h5"
H5_ART="$H5_DIR/artifacts"
COCOS_DIR="$ROOT/pet-workshop-cocos"
COCOS_ART="$COCOS_DIR/artifacts"
COCOS_PROJ="$COCOS_DIR/cocos-client/build/ios/proj"

mkdir -p "$H5_ART" "$COCOS_ART"

echo "==> [Cocos 脚本同步] 自动编译最新 TypeScript 脚本到 iOS / Android 导出产物..."
(cd "$COCOS_DIR" && npm run check:cocos && node scripts/sync-native-bundle.cjs cocos-client/build/ios/data/assets/main/index.js cocos-client/build/android/data/assets/main/index.js)

# 1. H5 Android APK
build_h5_apk() {
  cd "$H5_DIR"
  npm run build:android
  cp "$H5_DIR/.local-build/android/LittlePawWeb-debug.apk" "$H5_ART/H5-debug.apk"
  echo "    ✅ 已更新 APK: $H5_ART/H5-debug.apk"
}

# 2. Cocos Android APK
build_cocos_apk() {
  cd "$COCOS_DIR"
  npm run app:android
  local apk
  apk="$(find "$COCOS_DIR/cocos-client/build/android/proj" -path "*/outputs/apk/debug/*.apk" | head -n 1)"
  [[ -n "$apk" && -f "$apk" ]]
  cp "$apk" "$COCOS_ART/Cocos-debug.apk"
  echo "    ✅ 已更新 APK: $COCOS_ART/Cocos-debug.apk"
}

# 3. H5 iOS unsigned .app.zip
build_h5_unsigned() {
  cd "$H5_DIR"
  npm run build:ios
  zip_app "$H5_DIR/.local-build/ios/Build/Products/Debug-iphoneos/LittlePawWeb.app" \
    "$H5_ART/H5-iOS-unsigned.app.zip"
}

# 4. Cocos iOS unsigned .app.zip
build_cocos_unsigned() {
  cd "$COCOS_DIR"
  npm run app:ios
  zip_app "$COCOS_PROJ/Debug-iphoneos/little-paw-days-cocos-mobile.app" \
    "$COCOS_ART/Cocos-iOS-unsigned.app.zip"
}

# 5. H5 iOS development IPA
build_h5_ipa() {
  cd "$H5_DIR"
  npm run build
  python3 -c "import shutil; from pathlib import Path; b=Path('mobile'); (b/'Resources').mkdir(exist_ok=True); shutil.copyfile('index.html', b/'Resources/index.html')"
  cd "$H5_DIR/mobile"
  xcodegen generate
  xcodebuild \
    -project LittlePawWeb.xcodeproj \
    -scheme LittlePawWeb \
    -configuration Debug \
    -sdk iphoneos \
    -destination "generic/platform=iOS" \
    -derivedDataPath "$H5_DIR/.local-build/ios-device" \
    ARCHS=arm64 \
    DEVELOPMENT_TEAM="$TEAM_ID" \
    CODE_SIGN_STYLE=Automatic \
    -allowProvisioningUpdates \
    build
  pack_ipa "$H5_DIR/.local-build/ios-device/Build/Products/Debug-iphoneos/LittlePawWeb.app" \
    "$H5_ART/H5-iOS-development.ipa"
}

# 6. Cocos iOS development IPA
build_cocos_ipa() {
  xcodebuild \
    -project "$COCOS_PROJ/little-paw-days-cocos.xcodeproj" \
    -scheme little-paw-days-cocos-mobile \
    -configuration Debug \
    -sdk iphoneos \
    -destination "generic/platform=iOS" \
    -derivedDataPath "$COCOS_DIR/.local-build/ios-device" \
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
  local app="$COCOS_PROJ/Debug-iphoneos/little-paw-days-cocos-mobile.app"
  [[ -d "$app" ]] || app="$COCOS_DIR/.local-build/ios-device/Build/Products/Debug-iphoneos/little-paw-days-cocos-mobile.app"
  pack_ipa "$app" "$COCOS_ART/Cocos-iOS-development.ipa"
}

run_step "H5-debug.apk" build_h5_apk
run_step "Cocos-debug.apk" build_cocos_apk
run_step "H5-iOS-unsigned.app.zip" build_h5_unsigned
run_step "Cocos-iOS-unsigned.app.zip" build_cocos_unsigned
run_step "H5-iOS-development.ipa" build_h5_ipa
run_step "Cocos-iOS-development.ipa" build_cocos_ipa

echo ""
echo "================ artifacts 更新汇总 ================"
ls -lh "$H5_ART" "$COCOS_ART"
echo "成功 (${#SUCCEEDED[@]}/6): ${SUCCEEDED[*]:-无}"
if [[ ${#FAILED[@]} -gt 0 ]]; then
  echo "失败 (${#FAILED[@]}/6): ${FAILED[*]}"
  exit 1
fi
echo "✅ 全部 6 个 artifacts 产物已全部更新完成！"
