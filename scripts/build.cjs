'use strict';
// Deterministic byte concatenation; no transpilation, minifier, timestamps or network.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'src');
const parts = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));
if (!Array.isArray(parts) || !parts.length || new Set(parts).size !== parts.length) throw Error('Invalid source manifest');
const chunks = parts.map(name => {
  if (typeof name !== 'string' || !/^parts\/[a-z0-9-]+\.jsfrag$/.test(name)) throw Error('Invalid fragment: ' + name);
  return fs.readFileSync(path.join(source, name));
});
const output = Buffer.concat(chunks);
const destination = path.join(root, 'plugin.js');
const digest = crypto.createHash('sha256').update(output).digest('hex');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(destination) || !output.equals(fs.readFileSync(destination))) throw Error('plugin.js differs from source; run node scripts/build.cjs');
} else {
  fs.writeFileSync(destination, output);
}
console.log('BUILD', output.length, digest);
