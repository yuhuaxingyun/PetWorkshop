'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const source = path.resolve(
  process.env.DATA_DIR || path.join(__dirname, '../.local-data'),
  'game.sqlite',
);
const destination = process.argv[2] && path.resolve(process.argv[2]);
if (!destination)
  throw Error(
    'Usage: DATA_DIR=/path/to/data node scripts/backup.cjs /private/backup/game-YYYYMMDD.sqlite',
  );
if (!fs.existsSync(source)) throw Error('Source database does not exist');
if (fs.existsSync(destination))
  throw Error('Destination already exists; backups are never overwritten');
process.umask(0o077);
fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(source, { readOnly: true });
try {
  db.prepare('VACUUM INTO ?').run(destination);
} finally {
  db.close();
}
fs.chmodSync(destination, 0o600);
const check = new DatabaseSync(destination, { readOnly: true });
try {
  if (check.prepare('PRAGMA quick_check').get().quick_check !== 'ok')
    throw Error('Backup integrity check failed');
} finally {
  check.close();
}
const metadata = {
  createdAt: new Date().toISOString(),
  sha256: crypto
    .createHash('sha256')
    .update(fs.readFileSync(destination))
    .digest('hex'),
  bytes: fs.statSync(destination).size,
  schemaVersion: 1,
};
fs.writeFileSync(destination + '.json', JSON.stringify(metadata, null, 2), {
  mode: 0o600,
});
console.log('Backup created and verified:', destination);
