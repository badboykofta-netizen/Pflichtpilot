import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const parts = ['money','fixture','check','rounding','solve','shrink'];
const core = parts.map(id => read('tools/' + id + '.mjs')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '')).join('\n');
const mixed = JSON.stringify(JSON.parse(read('cases/mixed.json')));
const html = read('web/lab.html')
  .replace('/* INSERT_CORE */', () => core)
  .replace('/* INSERT_ORDER */', () => mixed);
mkdirSync('out', {recursive:true});
writeFileSync('out/centprobe.html', html);
console.log('Open out/centprobe.html locally.');
