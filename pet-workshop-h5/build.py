"""Build the readable, offline-capable HTML from compiled TypeScript client sources.

Edit client/*.ts, client/styles.css and client/index.template.html rather than
editing index.html, cloud-client.js or courtyard3d.js directly. The generated
artifacts deliberately remain unminified.
"""

from pathlib import Path
import re
import textwrap

ROOT = Path(__file__).resolve().parent
COMPILED = ROOT / '.local-build/ts'

SOURCES = {
    r'/\* APP_STYLES \*/': ROOT / 'client/styles.css',
    r'// GAME_CODE': COMPILED / 'game.js',
    r'// CLOUD_CODE': COMPILED / 'cloud-client.js',
    r'// SCENE_ASSETS': COMPILED / 'native-world.js',
    r'// SCENE_CONTROLS': COMPILED / 'scene-controls.js',
    r'// WORLD_CODE': COMPILED / 'web-scene.js',
}

SYNC_ARTIFACTS = {
    COMPILED / 'cloud-client.js': (
        ROOT / 'cloud-client.js',
        '// Generated from client/cloud-client.ts by npm run build. Edit client/cloud-client.ts instead.\n',
    ),
    COMPILED / 'courtyard3d.js': (
        ROOT / 'courtyard3d.js',
        '// Generated from client/courtyard3d.ts by npm run build. Edit client/courtyard3d.ts instead.\n',
    ),
}


def build():
    """Embed each compiled source at its template indentation without compressing it."""
    missing = [str(p) for p in list(SOURCES.values()) + list(SYNC_ARTIFACTS.keys()) if not p.exists()]
    if missing:
        raise SystemExit(
            'Missing compiled TypeScript output. Run `npm run build` (or `tsc -p tsconfig.json`) first: '
            + ', '.join(missing)
        )

    for src, (dst, header) in SYNC_ARTIFACTS.items():
        dst.write_text(header + src.read_text().rstrip() + '\n')

    html = (ROOT / 'client/index.template.html').read_text()

    assets = ',\n'.join(
        f'  {file.stem}: {file.read_text()}' for file in sorted((ROOT / 'client/art').glob('*.json'))
    )
    html = html.replace('// ART_DATA', 'const art = {\n' + assets + '\n};')

    for marker, source in SOURCES.items():
        pattern = r'(?m)^([ \t]*)' + marker + r'[ \t]*$'

        def embed(match):
            content = source.read_text().rstrip()
            return textwrap.indent(content, match.group(1))

        html, count = re.subn(pattern, embed, html)
        if count != 1:
            raise SystemExit('Expected exactly one template marker for ' + str(source))

    (ROOT / 'index.html').write_text(html.rstrip() + '\n')
    print('Built readable index.html from separate HTML, CSS and TypeScript sources.')


if __name__ == '__main__':
    build()
