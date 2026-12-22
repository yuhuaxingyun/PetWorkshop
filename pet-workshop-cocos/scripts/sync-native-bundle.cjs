'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(ROOT, 'cocos-client', 'assets', 'scripts');

function collectSources(dir, map = new Map()) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSources(full, map);
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.js')) {
      map.set(entry.name, full);
    }
  }
  return map;
}

function resolveVirtualDep(specifier, fromFile) {
  if (!specifier.startsWith('.')) return specifier;
  const baseDir = path.dirname(fromFile);
  const raw = path.resolve(baseDir, specifier);
  const candidates = [raw, raw + '.ts', raw + '.js'];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return './' + path.basename(candidate);
    }
  }
  throw new Error(`Cannot resolve import "${specifier}" from ${fromFile}`);
}

function compileToSystemChunk(filePath, chunkName, rfUuid, rfName) {
  const source = fs.readFileSync(filePath, 'utf8');
  let wrappedSource = source;
  if (rfUuid && rfName) {
    wrappedSource =
      `import { cclegacy as __cclegacy } from 'cc';\n` +
      `__cclegacy._RF.push({}, ${JSON.stringify(rfUuid)}, ${JSON.stringify(rfName)}, void 0);\n` +
      source +
      `\n__cclegacy._RF.pop();\n`;
  }
  const result = ts.transpileModule(wrappedSource, {
    fileName: filePath,
    compilerOptions: {
      module: ts.ModuleKind.System,
      target: ts.ScriptTarget.ES2020,
      experimentalDecorators: true,
      useDefineForClassFields: false,
      esModuleInterop: true,
      removeComments: true,
    },
  });

  let code = result.outputText.trim();
  const headerMatch = code.match(/^System\.register\((\[[^\]]*\]),\s*function\s*\(/);
  if (!headerMatch) {
    throw new Error(`Unexpected System.register output for ${chunkName}`);
  }

  const rawDeps = JSON.parse(headerMatch[1]);
  const mappedDeps = rawDeps.map((dep) => resolveVirtualDep(dep, filePath));
  code = code.replace(
    /^System\.register\(\[[^\]]*\]/,
    `System.register(${JSON.stringify(chunkName)},${JSON.stringify(mappedDeps)}`,
  );

  return code;
}

function splitChunks(bundleText) {
  const marker = '\n\n(function(r) {';
  const tailIdx = bundleText.indexOf(marker);
  if (tailIdx === -1) {
    throw new Error('Could not find prerequisite-imports footer in bundle');
  }
  const head = bundleText.slice(0, tailIdx);
  const tail = bundleText.slice(tailIdx);
  const parts = head.split(/\n\n(?=System\.register\()/);
  return { parts, tail };
}

function validateBundle(bundleText, bundlePath, updatedIds) {
  new vm.Script(bundleText, { filename: bundlePath });
  const registered = new Map();
  const sandbox = {
    System: {
      register(id, deps, factory) {
        registered.set(id, { deps, factory });
      },
    },
  };
  vm.runInNewContext(bundleText, sandbox);
  for (const [id, info] of registered.entries()) {
    if (!id.startsWith('chunks:///_virtual/')) continue;
    for (const dep of info.deps) {
      if (dep === 'cc') continue;
      if (dep.startsWith('./')) {
        const target = 'chunks:///_virtual/' + dep.slice(2);
        if (!registered.has(target)) {
          throw new Error(
            `Unresolved chunk dependency "${dep}" required by ${id}`,
          );
        }
      }
    }
  }
  // Smoke-execute updated chunks with stubbed deps to catch ReferenceError early.
  const stubProxy = new Proxy(
    function () {},
    {
      get(_t, prop) {
        if (prop === '_RF') return { push() {}, pop() {} };
        return stubProxy;
      },
    },
  );
  for (const id of updatedIds) {
    const info = registered.get(id);
    const mod = info.factory(() => {}, { id });
    for (const setter of mod.setters) {
      if (typeof setter === 'function') setter(stubProxy);
    }
    mod.execute();
  }
  return registered.size;
}

function syncBundle(bundlePath, { force = false } = {}) {
  if (!fs.existsSync(bundlePath)) {
    throw new Error(`Bundle not found: ${bundlePath}`);
  }
  const sources = collectSources(SCRIPTS_DIR);
  const bundleStat = fs.statSync(bundlePath);
  const original = fs.readFileSync(bundlePath, 'utf8');
  const { parts, tail } = splitChunks(original);

  const updatedIds = [];
  const nextParts = parts.map((chunk) => {
    const match = chunk.match(/^System\.register\("(chunks:\/\/\/_virtual\/([^"]+))"/);
    if (!match) return chunk;
    const [, chunkName, basename] = match;
    if (basename === 'main') return chunk;
    const srcPath = sources.get(basename);
    if (!srcPath) return chunk;
    const srcStat = fs.statSync(srcPath);
    if (!force && srcStat.mtimeMs <= bundleStat.mtimeMs) {
      return chunk;
    }
    const rfMatch = chunk.match(/_RF\.push\(\{\}\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"/);
    const rfUuid = rfMatch ? rfMatch[1] : null;
    const rfName = rfMatch ? rfMatch[2] : null;
    const compiled = compileToSystemChunk(srcPath, chunkName, rfUuid, rfName);
    updatedIds.push(chunkName);
    console.log(`  [sync] ${path.relative(ROOT, srcPath)} -> ${path.relative(ROOT, bundlePath)}`);
    return compiled;
  });

  if (updatedIds.length === 0) {
    console.log(`  [ok] ${path.relative(ROOT, bundlePath)} 已是最新`);
    return 0;
  }

  const nextBundle = nextParts.join('\n\n') + tail;
  const count = validateBundle(nextBundle, bundlePath, updatedIds);
  fs.writeFileSync(bundlePath, nextBundle, 'utf8');
  console.log(
    `  [done] 已更新 ${updatedIds.length} 个脚本模块（共 ${count} 个 SystemJS 模块校验通过）`,
  );
  return updatedIds.length;
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const targets = args.filter((a) => !a.startsWith('--'));
const defaultTargets = [
  path.join(ROOT, 'cocos-client/build/ios/data/assets/main/index.js'),
];

const list = targets.length > 0 ? targets : defaultTargets;
for (const target of list) {
  syncBundle(path.resolve(ROOT, target), { force });
}
