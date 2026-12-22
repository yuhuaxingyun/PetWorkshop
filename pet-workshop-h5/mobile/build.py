"""Package the single-file game for Android or iOS without a JS bridge."""
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
OUT = BASE.parent / '.local-build'
RES = BASE / 'Resources'


def run(*args):
    subprocess.run([str(arg) for arg in args], check=True, cwd=BASE)


def prepare():
    origin = os.environ.get('GAME_ORIGIN', '').rstrip('/')
    if origin and not re.fullmatch(
        r'(https://[A-Za-z0-9.-]+(:[0-9]{1,5})?|http://(127\.0\.0\.1|localhost|10\.[0-9.]+|192\.168\.[0-9.]+|172\.(1[6-9]|2[0-9]|3[0-1])\.[0-9.]+)(:[0-9]{1,5})?)',
        origin,
    ):
        raise SystemExit('GAME_ORIGIN must be an HTTPS origin or a local LAN HTTP origin without a path')
    RES.mkdir(exist_ok=True)
    shutil.copyfile(BASE.parent / 'index.html', RES / 'index.html')
    (RES / 'origin.txt').write_text(origin + '\n')


def android():
    sdk = Path(os.getenv('ANDROID_HOME') or Path.home() / 'Library/Android/sdk')
    tools = sdk / 'build-tools' / '36.0.0'
    jar = sdk / 'platforms/android-36/android.jar'
    java = Path(os.getenv('JAVA_HOME') or
                '/Applications/Android Studio.app/Contents/jbr/Contents/Home')
    os.environ['JAVA_HOME'] = str(java)
    build = OUT / 'android'
    classes = build / 'classes'
    if classes.exists():
        shutil.rmtree(classes)
    classes.mkdir(parents=True)
    run(java / 'bin/javac', '--release', '8', '-classpath', jar,
        '-d', classes, 'android/MainActivity.java')
    run(tools / 'd8', '--min-api', '26', '--lib', jar, '--output', build,
        *sorted(classes.rglob('*.class')))
    unsigned = build / 'unsigned.apk'
    run(tools / 'aapt2', 'link', '-I', jar, '--manifest', 'android/AndroidManifest.xml',
        '-A', RES, '-o', unsigned)
    import zipfile
    with zipfile.ZipFile(unsigned, 'a', compression=zipfile.ZIP_DEFLATED) as apk:
        apk.write(build / 'classes.dex', 'classes.dex')
    run(tools / 'zipalign', '-f', '4', unsigned, build / 'aligned.apk')
    key = OUT / 'local-debug.jks'
    if not key.exists():
        run(java / 'bin/keytool', '-genkeypair', '-alias', 'localdebug',
            '-keystore', key, '-storepass', 'android', '-keypass', 'android',
            '-keyalg', 'RSA', '-validity', '3650', '-dname', 'CN=Local Debug')
    target = build / 'LittlePawWeb-debug.apk'
    run(tools / 'apksigner', 'sign', '--ks', key, '--ks-pass', 'pass:android',
        '--out', target, build / 'aligned.apk')
    run(tools / 'apksigner', 'verify', '--verbose', target)


def ios(sdk):
    run('xcodegen', 'generate')
    run('xcodebuild', '-project', 'LittlePawWeb.xcodeproj',
        '-scheme', 'LittlePawWeb', '-configuration', 'Debug', '-sdk', sdk,
        '-destination', 'generic/platform=iOS' + (' Simulator' if sdk == 'iphonesimulator' else ''),
        '-derivedDataPath', OUT / 'ios', 'CODE_SIGNING_ALLOWED=NO',
        'ARCHS=arm64', 'build')
    app = OUT / 'ios/Build/Products' / ('Debug-' + sdk) / 'LittlePawWeb.app'
    if (app / 'index.html').read_bytes() != (RES / 'index.html').read_bytes():
        raise SystemExit('Bundled page differs from the H5 build')
    libraries = subprocess.check_output(
        ['otool', '-L', app / 'LittlePawWeb'], text=True)
    if '.debug.dylib' in libraries or list(app.glob('*.dylib')):
        raise SystemExit('Unexpected debug library in standalone iOS bundle')
    run('file', app / 'LittlePawWeb')


if __name__ == '__main__':
    prepare()
    target = sys.argv[1]
    if target == 'android':
        android()
    elif target in ('iphoneos', 'iphonesimulator'):
        ios(target)
    else:
        raise SystemExit('Expected android, iphoneos or iphonesimulator')
