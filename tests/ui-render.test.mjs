import test from 'node:test';
import assert from 'node:assert/strict';
import { blankDb, newIncident, addEvent, STORAGE_KEY, LEGACY_STORAGE_KEY, LEGACY_ADULT_TEMPLATE, iso } from '../dist/model.js';

// Test the real HTML renderer without opening a browser, making calls,
// downloading records, or writing to a real user's browser storage.
let serial = 0;
async function renderCase({ kind = 'medical', mode = 'training', events = [], open = {}, home=false, closed=false, oldDb=null, confirmation=true, legacyGuide=false } = {}) {
  const db = blankDb();
  const incident = newIncident(kind, mode);
  if(legacyGuide)incident.template=structuredClone(LEGACY_ADULT_TEMPLATE);
  addEvent(incident, 'start', mode, '架空の動作確認');
  for (const [type, value] of events) addEvent(incident, type, value, `${type}:${value}`);
  incident.open = open;
  db.incidents.push(incident);
  db.activeId = home?null:incident.id;
  if(closed)incident.closedAt=iso();
  const app = { innerHTML: '' };
  const storage = new Map(oldDb?[[LEGACY_STORAGE_KEY, JSON.stringify(oldDb)]]:[[STORAGE_KEY, JSON.stringify(db)]]);
  const listeners = new Map();
  const controls = new Map();
  globalThis.document = {
    querySelector: selector => selector === '#app' ? app : controls.get(selector)??null,
    querySelectorAll: () => [], activeElement: null,
    addEventListener: (type, fn) => listeners.set(type, fn),
  };
  globalThis.window = { scrollY: 0, scrollTo() {}, addEventListener() {}, confirm: () => confirmation };
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem:key=>storage.delete(key) };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
  globalThis.requestAnimationFrame = fn => fn();
  await import(`../dist/app.js?ui=${++serial}`);
  return { html: app.innerHTML, current: app.innerHTML.match(/class="current-text"[\s\S]*?<h2>(.*?)<\/h2>/)?.[1], listeners, storage, app, controls, incidentId:incident.id };
}

test('訓練画面は実際の発信リンクを一切生成しない', async () => {
  for (const kind of ['medical', 'fire', 'earthquake', 'flood', 'intruder']) {
    const { html } = await renderCase({ kind });
    assert.match(html, /訓練モード/);
    assert.match(html, /通報を練習/);
    assert.doesNotMatch(html, /href="tel:/);
  }
});

test('実対応の電話リンクは表示されるが発信は行わない', async () => {
  const { html } = await renderCase({ mode: 'real' });
  assert.match(html, /href="tel:119"/);
  assert.doesNotMatch(html, /訓練モード/);
});

test('危険の記録を最上部の現在行動に反映する', async () => {
  const { current } = await renderCase({ events: [['response','no'], ['breath','abnormal'], ['safety','danger']] });
  assert.equal(current, '危険に近づかない');
});

test('反応なし・正常呼吸と異常呼吸の表示を区別する', async () => {
  const normal = await renderCase({ events: [['response','no'], ['breath','normal']] });
  assert.equal(normal.current, '様子を見ながら救急隊等を待つ');
  const abnormal = await renderCase({ events: [['response','no'], ['breath','abnormal']] });
  assert.match(abnormal.current, /胸骨圧迫/);
});
test('2025指針対応の成人手順を表示し、旧版の開始時参照版を保持する',async()=>{
  const latest=await renderCase();
  assert.match(latest.html,/消防救第385号/);
  assert.match(latest.html,/下着は位置をずらして貼れるなら完全に外す必要はない/);
  assert.match(latest.html,/圧迫の中断は極力短く/);
  const old=await renderCase({legacyGuide:true});
  assert.match(old.html,/この事案を開始した時の記録版：救急蘇生法の指針2020/);
  assert.match(old.html,/消防救第385号/);
  assert.equal(JSON.parse(old.storage.get(STORAGE_KEY)).incidents[0].template.id,LEGACY_ADULT_TEMPLATE.id);
});

test('記録欄を初期状態で折りたたむが内容は保持し、展開状態を復元する', async () => {
  const closed = await renderCase();
  assert.match(closed.html, /<details class="record-drawer" data-detail="record-panel"\s*>/);
  assert.match(closed.html, /時刻と記録の履歴/);
  const expanded = await renderCase({ open: { 'record-panel': true } });
  assert.match(expanded.html, /<details class="record-drawer" data-detail="record-panel"\s+open>/);
});

const visiblePhases = html => [...html.matchAll(/<details class="guide-phase[^\"]*" data-phase="([^\"]+)"\s+open>/g)].map(m=>m[1]);
test('救命案内は最初に安全・反応だけ展開し、残りはワンタップで開ける', async () => {
  const {html}=await renderCase();
  assert.deepEqual(visiblePhases(html),['initial']);
  for(const phase of ['initial','help','breath','cpr','aed','recovery'])assert.match(html,new RegExp(`data-phase="${phase}"`));
  assert.match(html,/全手順を表示/);
  assert.match(html,/data-cmd="cpr-start"/);
  assert.match(html,/data-cmd="analysis-request"/);
  assert.match(html,/入力より行動を優先/);
});
test('反応・呼吸・AEDの状態に応じ優先手順を展開する',async()=>{
  assert.deepEqual(visiblePhases((await renderCase({events:[['response','no']]})).html),['breath']);
  assert.deepEqual(visiblePhases((await renderCase({events:[['response','no'],['breath','abnormal']]})).html),['cpr']);
  assert.deepEqual(visiblePhases((await renderCase({events:[['response','no'],['breath','abnormal'],['analysis','analyzing']]})).html),['aed']);
  assert.deepEqual(visiblePhases((await renderCase({events:[['response','no'],['breath','abnormal'],['transport','arrived']]})).html),['cpr']);
  assert.deepEqual(visiblePhases((await renderCase({events:[['response','no'],['breath','abnormal'],['aed-power','aed-power'],['pads','pads'],['analysis','analyzing'],['aed-instruction','no-shock'],['cpr','compressing']]})).html),['cpr']);
  assert.deepEqual(visiblePhases((await renderCase({events:[['response','no'],['breath','abnormal'],['safety','danger']]})).html),['initial']);
  assert.deepEqual(visiblePhases((await renderCase({events:[['response','no'],['breath','normal']]})).html),['recovery']);
});
test('全手順表示は記録不要で切り替えられる',async()=>{
  const ctx=await renderCase();
  const before=ctx.storage.get(STORAGE_KEY);
  clickCommand(ctx,'toggle-full-guide');
  assert.deepEqual(visiblePhases(ctx.app.innerHTML),['initial','help','breath','cpr','aed','recovery']);
  assert.equal(ctx.storage.get(STORAGE_KEY),before);
  clickCommand(ctx,'toggle-full-guide');
  assert.deepEqual(visiblePhases(ctx.app.innerHTML),['initial']);
});

test('復元時に前回のAEDの指示を現在の指示として再表示しない', async () => {
  const { html, current } = await renderCase({ events: [['response','no'], ['breath','abnormal'], ['analysis','analyzing']] });
  assert.match(current, /確認/);
  assert.match(html, /前回の記録/);
  assert.notEqual(current, '全員離れる');
});

const assertStructuredOnly=html=>{
  assert.doesNotMatch(html,/<textarea|data-field=|data-profile=|type="text"/i);
  for(const input of html.matchAll(/<input\b[^>]*>/g))assert.match(input[0],/type="(?:file|checkbox|datetime-local)"/);
};
function clickCommand(ctx,cmd,id){
  const control={dataset:{cmd,id}};
  ctx.listeners.get('click')({target:{closest:selector=>selector==='[data-cmd]'?control:null}});
}
test('全事象とホームに自由記述入力欄が存在しない',async()=>{
  assertStructuredOnly((await renderCase({home:true,closed:true})).html);
  for(const kind of ['medical','fire','earthquake','flood','intruder','missing','outage','other'])assertStructuredOnly((await renderCase({kind})).html);
});
test('記録終了・訂正画面にも氏名、担当、理由などの入力欄がない',async()=>{
  const ctx=await renderCase({events:[['breath','normal']]});
  clickCommand(ctx,'close-request');assertStructuredOnly(ctx.app.innerHTML);
  const record=JSON.parse(ctx.storage.get(STORAGE_KEY)).incidents[0].events[1];
  clickCommand(ctx,'edit-event',record.id);assertStructuredOnly(ctx.app.innerHTML);
  assert.match(ctx.app.innerHTML,/id="edit-time"/);
  assert.doesNotMatch(ctx.app.innerHTML,/id="(?:edit-reason|close-note|late-note|branch-scope)"/);
});
test('非医療事象は救命処置の概要・補記を表示せず、終了案内を事象に合わせる',async()=>{
  const ctx=await renderCase({kind:'fire'});
  assert.doesNotMatch(ctx.html,/<dt>反応<\/dt>|<dt>呼吸<\/dt>|id="late-type"/);
  clickCommand(ctx,'close-request');
  assert.match(ctx.app.innerHTML,/実際に対応を引き継いだ/);
  assert.doesNotMatch(ctx.app.innerHTML,/実際に処置を引き継いだ/);
  assert.match((await renderCase()).html,/id="late-type"/);
});
test('終了済みの記録だけ削除できる',async()=>{
  const ctx=await renderCase({closed:true,home:true});
  assert.match(ctx.html,/記録を削除/);
  clickCommand(ctx,'remove-closed',ctx.incidentId);
  assert.equal(JSON.parse(ctx.storage.get(STORAGE_KEY)).incidents.length,0);
  const active=await renderCase({home:true});
  clickCommand(active,'remove-closed',active.incidentId);
  assert.equal(JSON.parse(active.storage.get(STORAGE_KEY)).incidents.length,1);
});
test('旧版データの削除は確認後のみ実施し、新版は保持する',async()=>{
  const oldDb=blankDb();oldDb.schema=1;const record=newIncident('medical','training');record.subject='SYNTHETIC_PRIVATE_FIELD';oldDb.incidents.push(record);
  const canceled=await renderCase({oldDb,confirmation:false});assert.match(canceled.html,/旧版の端末内データ/);assert.doesNotMatch(canceled.html,/SYNTHETIC_PRIVATE_FIELD/);
  clickCommand(canceled,'remove-legacy');assert.ok(canceled.storage.has(LEGACY_STORAGE_KEY));
  const confirmed=await renderCase({oldDb,confirmation:true});clickCommand(confirmed,'remove-legacy');
  assert.equal(confirmed.storage.has(LEGACY_STORAGE_KEY),false);
  assert.equal(JSON.parse(confirmed.storage.get(STORAGE_KEY)).incidents.length,1);
  assert.doesNotMatch(confirmed.storage.get(STORAGE_KEY),/SYNTHETIC_PRIVATE_FIELD/);
});
