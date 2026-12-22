'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function checkCocosModules(projectRoot) {
  const root = path.resolve(projectRoot);
  const assets = path.join(root, 'assets');
  const files = [];
  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (/\.(?:ts|js|mjs|cjs)$/.test(file) && !file.endsWith('.d.ts'))
        files.push(file);
    }
  }
  function format(file) {
    if (file.endsWith('.ts') || file.endsWith('.mjs')) return 'esm';
    if (file.endsWith('.cjs')) return 'cjs';
    let directory = path.dirname(file);
    while (true) {
      const manifest = path.join(directory, 'package.json');
      if (fs.existsSync(manifest))
        return JSON.parse(fs.readFileSync(manifest, 'utf8')).type === 'module'
          ? 'esm'
          : 'cjs';
      const parent = path.dirname(directory);
      if (parent === directory) return 'cjs';
      directory = parent;
    }
  }
  visit(assets);
  let imports = 0;
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      fs.readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const label = path.relative(root, file);
    if (format(file) === 'cjs' && ts.isExternalModule(source))
      throw Error(
        `${label}: ESM import/export would be parsed as CommonJS; declare type=module or use an ESM extension.`,
      );
    for (const statement of source.statements) {
      const specifier =
        (ts.isImportDeclaration(statement) ||
          ts.isExportDeclaration(statement)) &&
        statement.moduleSpecifier;
      if (
        !specifier ||
        !ts.isStringLiteral(specifier) ||
        !specifier.text.startsWith('.')
      )
        continue;
      const value = specifier.text;
      const target = path.resolve(path.dirname(file), value);
      if (value.endsWith('.ts'))
        throw Error(
          `${label}: Cocos TypeScript imports must omit .ts: ${value}`,
        );
      if (/\.(?:js|mjs|cjs)$/.test(value)) {
        if (!fs.existsSync(target))
          throw Error(`${label}: imported script does not exist: ${value}`);
      } else if (
        fs.existsSync(target + '.ts') ||
        fs.existsSync(path.join(target, 'index.ts'))
      ) {
        if (!file.endsWith('.ts'))
          throw Error(
            `${label}: JavaScript runtime modules must import explicit JavaScript files, not an extensionless TypeScript facade: ${value}`,
          );
      } else if (
        fs.existsSync(target + '.js') ||
        fs.existsSync(target + '.mjs')
      ) {
        throw Error(
          `${label}: Cocos JavaScript imports require an explicit extension: ${value}`,
        );
      } else throw Error(`${label}: unresolved relative module: ${value}`);
      imports++;
    }
  }
  return { files: files.length, imports };
}

if (require.main === module) {
  const result = checkCocosModules(path.resolve(__dirname, '../cocos-client'));
  console.log(
    `Cocos module rules passed: ${result.files} scripts, ${result.imports} imports.`,
  );
}
module.exports = { checkCocosModules };
