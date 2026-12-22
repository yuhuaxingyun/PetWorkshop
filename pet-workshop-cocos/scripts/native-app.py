"""Compile the native projects exported by Creator 3.8.8 on macOS."""
import os
import plistlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT / 'cocos-client'
BUILD = CLIENT / 'build'
LOCAL = ROOT / '.local-build'
TOOLS = ROOT.parents[1] / 'work/mobile'
EDITOR = Path(os.environ.get('COCOS_CREATOR_EDITOR',
    '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator'))
RES = EDITOR.parents[1] / 'Resources'


def run(*args, cwd=ROOT):
    subprocess.run([str(arg) for arg in args], cwd=cwd, check=True)


def ios():
    project = BUILD / 'ios/proj'
    xcode = next(project.glob('*.xcodeproj'), None)
    if not xcode:
        raise SystemExit('Export iOS from Creator first')
    pbx = xcode / 'project.pbxproj'
    text = pbx.read_text()
    # Repack only the device slice. Recent Xcode rejects unaligned WebP objects.
    lib = RES / 'resources/3d/engine/native/external/ios/libs/libwebp.a'
    aligned = project / 'aligned'
    aligned.mkdir(exist_ok=True)
    fixed = aligned / lib.name
    if str(lib) in text or not fixed.exists():
        run('lipo', '-thin', 'arm64', lib, '-output', 'thin.a', cwd=aligned)
        run('xcrun', 'ar', '-x', 'thin.a', cwd=aligned)
        run('xcrun', 'libtool', '-static', '-o', fixed, *sorted(aligned.glob('*.o')))
        pbx.write_text(text.replace(str(lib), str(fixed)))
    scheme = xcode.stem + '-mobile'
    plist = project / 'CMakeFiles' / (scheme + '.dir') / 'Info.plist'
    version = json.loads((ROOT / 'package.json').read_text())['version']
    metadata = plistlib.loads(plist.read_bytes())
    metadata['CFBundleShortVersionString'] = version
    plist.write_bytes(plistlib.dumps(metadata))
    run('xcodebuild', '-project', xcode, '-scheme', scheme, '-sdk', 'iphoneos',
        '-configuration', 'Debug', '-destination', 'generic/platform=iOS',
        '-derivedDataPath', LOCAL / 'ios', 'ARCHS=arm64', 'IPHONEOS_DEPLOYMENT_TARGET=16.0',
        'OTHER_CPLUSPLUSFLAGS=$(inherited) -Wno-error=invalid-specialization -Wno-invalid-specialization',
        'COMPILER_INDEX_STORE_ENABLE=NO', 'DEBUG_INFORMATION_FORMAT=dwarf',
        'CODE_SIGNING_ALLOWED=NO', '-jobs', '6', 'build', cwd=BUILD)
    app = project / 'Debug-iphoneos' / (scheme + '.app')
    run('lipo', '-verify_arch', 'arm64', app / scheme)
    if not (app / 'application.js').is_file():
        raise SystemExit('Missing iOS game resources')
    print(app)


def android():
    project = BUILD / 'android/proj'
    if not (project / 'gradlew').exists():
        raise SystemExit('Export Android from Creator first')
    sdk = Path(os.getenv('ANDROID_HOME', Path.home() / 'Library/Android/sdk'))
    ndk = Path(os.getenv('ANDROID_NDK_HOME', sdk / 'ndk/27.2.12479018'))
    if not ndk.exists() and not os.getenv('ANDROID_NDK_HOME'):
        ndk = TOOLS / 'android-ndk-r27c'
    if not (ndk / 'source.properties').exists():
        raise SystemExit('Set ANDROID_NDK_HOME to the Android NDK r27c folder')
    cmake = Path(os.getenv('CMAKE_HOME', RES / 'tools/cmake'))
    if not os.getenv('CMAKE_HOME') and (TOOLS / 'cmake/bin/ninja').is_file():
        cmake = TOOLS / 'cmake'
    ninja = shutil.which('ninja')
    if not ninja:
        raise SystemExit('Add ninja to PATH')
    os.environ.setdefault('JAVA_HOME', '/Applications/Android Studio.app/Contents/jbr/Contents/Home')
    if (TOOLS / 'gradle').exists():
        os.environ.setdefault('GRADLE_USER_HOME', str(TOOLS / 'gradle'))
    props = project / 'gradle.properties'
    text = re.sub(r'(?m)^PROP_NDK_VERSION=.*$', 'PROP_NDK_VERSION=27.2.12479018', props.read_text())
    props.write_text(re.sub(r'(?m)^PROP_TARGET_SDK_VERSION=.*$', 'PROP_TARGET_SDK_VERSION=36', text))
    local = project / 'local.properties'
    text = local.read_text() if local.exists() else ''
    text = re.sub(r'(?m)^(sdk|ndk|cmake)\.dir=.*\n?', '', text).rstrip()
    local.write_text(f'{text}\nsdk.dir={sdk}\nndk.dir={ndk}\ncmake.dir={cmake}\n')
    gradle = CLIENT / 'native/engine/android/app/build.gradle'
    gradle.write_text(gradle.read_text().replace('version "3.22.1"', 'version "3.24.3"'))
    options = ['--offline'] if os.getenv('GRADLE_OFFLINE') == '1' else []
    run('sh', 'gradlew', *options, '--no-daemon', '--max-workers=6', 'assembleDebug', cwd=project)
    apk = next(project.rglob('outputs/apk/debug/*.apk'))
    run(sdk / 'build-tools/36.0.0/apksigner', 'verify', '--verbose', apk)
    print(apk)


if __name__ == '__main__':
    {'ios': ios, 'android': android}[sys.argv[1]]()
