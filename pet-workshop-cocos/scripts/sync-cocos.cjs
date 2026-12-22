'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'cocos-client/assets/scripts/generated');
fs.mkdirSync(target, { recursive: true });
const header =
  '// Generated ES module for Cocos by npm run sync:cocos. Do not edit.\n';
const rules = fs
  .readFileSync(path.join(root, 'shared/rules.js'), 'utf8')
  .replace("'use strict';", '')
  .replace(
    "const CATALOG = require('../server/catalog.json');",
    "import { CATALOG } from './CatalogData.js';",
  )
  .replace('module.exports =', 'export');
fs.writeFileSync(path.join(target, 'Rules.js'), header + rules);
const catalog = JSON.parse(
  fs.readFileSync(path.join(root, 'server/catalog.json'), 'utf8'),
);
fs.writeFileSync(
  path.join(target, 'CatalogData.js'),
  header + 'export const CATALOG = ' + JSON.stringify(catalog, null, 2) + ';\n',
);
fs.writeFileSync(
  path.join(target, 'Catalog.ts'),
  header + "export { CATALOG } from './CatalogData.js';\n",
);
const catalogueMeta = path.join(target, 'CatalogData.js.meta');
if (!fs.existsSync(catalogueMeta))
  fs.writeFileSync(
    catalogueMeta,
    JSON.stringify(
      {
        ver: '4.0.24',
        importer: 'javascript',
        imported: true,
        uuid: 'ca259e6d-4599-44d6-bba0-54f35f8fb913',
        files: [],
        subMetas: {},
        userData: {},
      },
      null,
      2,
    ) + '\n',
  );
fs.writeFileSync(
  path.join(root, 'cocos-client/source-manifest.json'),
  JSON.stringify(
    {
      note: 'Inputs for server rules and catalog only.',
      source: ['shared/rules.js', 'server/catalog.json'].map((file) => ({
        file,
        sha256: crypto
          .createHash('sha256')
          .update(fs.readFileSync(path.join(root, file)))
          .digest('hex'),
      })),
    },
    null,
    2,
  ) + '\n',
);
console.log('Rules and catalog synchronized.');
