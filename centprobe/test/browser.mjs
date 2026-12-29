// Exercise the generated, dependency-free page logic with a minimal document.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
test('offline lab switches cases, rejects invalid inputs and exports a reduced order', async () => {
  const cwd = new URL('../', import.meta.url);
  execFileSync(process.execPath,['scripts/demo.mjs'],{cwd});
  const html = readFileSync(new URL('../out/centprobe.html',import.meta.url),'utf8');
  const controls = new Map();
  let download;
  function element() {
    return {dataset:{},children:[],setAttribute(k,v){this[k]=v;},
      replaceChildren(){this.children=[];}, append(child){this.children.push(child);},click(){}};
  }
  for(const [,id] of html.matchAll(/ id="([^"]+)"/g)) controls.set(id,element());
  const get = id => controls.get(id);
  const scope = {document:{getElementById:get,createElement:element},
    Blob, URL:{createObjectURL(b){download=b;},revokeObjectURL(){}},setTimeout:f=>f()};
  runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],scope,{timeout:3000});
  assert.equal(get('gross').textContent,'3,98 €');
  assert.equal(get('rebuilt').textContent,'3,97 €');
  assert.equal(get('choices').children.length,2);
  get('mixed').onclick();
  assert.equal(get('rebuilt').textContent,'334,62 €');
  assert.match(get('headerHint').textContent,/97,70/);
  get('reduce').onclick();
  const data = JSON.parse(await download.text());
  assert.equal(data.total_price,'294.70');
  get('match').onclick();
  assert.equal(get('gap').dataset.kind,'ok');
  get('qty').value='0';
  get('qty').oninput();
  assert.equal(get('result').hidden,true);
  assert.equal(get('save').disabled,true);
  get('qty').value='5';
  get('qty').oninput();
  assert.equal(get('gross').textContent,'59,50 €');
  get('save').onclick();
  assert.equal(JSON.parse(await download.text()).line_items[0].quantity,5);
});
