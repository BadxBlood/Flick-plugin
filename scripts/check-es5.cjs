'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let acorn;
try { acorn = require('acorn'); }
catch (e) {
  if (process.env.REQUIRE_PINNED_ACORN === '1') throw e;
  // Local offline diagnostic only; CI installs separately pinned Acorn.
  const source = process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'];
  if (!source) throw Error('Install acorn@8.15.0 for the ES5 gate');
  const box = {module:{exports:{}}}; box.exports = box.module.exports;
  vm.runInNewContext(source, box); acorn = box.module.exports;
}
if (process.env.REQUIRE_PINNED_ACORN === '1' && acorn.version !== '8.15.0') throw Error('Unexpected Acorn ' + acorn.version);
acorn.parse(fs.readFileSync(path.resolve(__dirname,'../plugin.js'),'utf8'),{ecmaVersion:5,sourceType:'script'});
console.log('ES5 PASS Acorn',acorn.version);
