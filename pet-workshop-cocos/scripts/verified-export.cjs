'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const client = path.resolve(__dirname, '../cocos-client');

function digest(paths) {
  const hash = createHash('sha256');
  function add(relative) {
    const file = path.join(client, relative);
    if (fs.statSync(file).isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) {
        if (!name.startsWith('.')) add(relative + '/' + name);
      }
    } else {
      const bytes = fs.readFileSync(file);
      hash.update(JSON.stringify([relative, bytes.length]));
      hash.update(bytes);
    }
  }
  paths.forEach(add);
  return hash.digest('hex');
}

function snapshot(platform) {
  if (platform === 'android' || platform === 'ios') {
    const artifact =
      platform === 'ios' ? 'Cocos-iOS-unsigned.app.zip' : 'Cocos-debug.apk';
    return {
      source: digest([
        'assets',
        'settings',
        'package.json',
        'tsconfig.json',
        'native/engine/common',
        'native/engine/' + platform,
        'build-configs/' + platform + '.json',
        '../scripts/native-app.py',
      ]),
      output: digest(['../artifacts/' + artifact]),
    };
  }
  const dir = 'build/' + platform;
  const entry = platform === 'web-mobile' ? 'index.html' : 'game.js';
  for (const file of [entry, 'application.js', 'src/settings.json']) {
    if (!fs.statSync(path.join(client, dir, file)).size) throw Error(file);
  }
  const settings = JSON.parse(
    fs.readFileSync(path.join(client, dir, 'src/settings.json')),
  );
  if (settings.launch.launchScene !== 'db://assets/scenes/Main.scene') {
    throw Error('Unexpected startup scene');
  }
  return {
    source: digest([
      'assets',
      'settings',
      'package.json',
      'tsconfig.json',
      'build-configs/' + platform + '.json',
    ]),
    output: digest([dir]),
  };
}

function matches(platform) {
  try {
    const saved = require('../cocos-client/verified-exports.json')[platform];
    const current = snapshot(platform);
    return current.source === saved.source && current.output === saved.output;
  } catch {
    return false;
  }
}

module.exports = { matches, snapshot };
