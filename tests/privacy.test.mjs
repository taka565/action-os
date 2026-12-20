import test from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMA, STORAGE_KEY, LEGACY_STORAGE_KEY, ADULT_TEMPLATE, LEGACY_ADULT_TEMPLATE, blankDb, newIncident, addEvent, validateBackup, saveDb, loadDb, mergeBackup, exportSnapshot, derive, templateFor, uid, iso } from '../dist/model.js';
import {readFileSync} from 'node:fs';

// A synthetic marker: no real person, address or facility is used in tests.
const marker='SYNTHETIC_IDENTIFIER_20261220';
const noMarker=data=>assert.equal(JSON.stringify(data).includes(marker),false);
function fixture(){const db=blankDb(),i=newIncident('medical','training');db.incidents.push(i);db.activeId=i.id;return {db,i};}
function contaminate(db,i){
  db.profile={facility:marker,address:marker,photo:marker};
  i.subject=marker;i.location=marker;i.fields={note:marker,owner:marker};i.open[marker]=true;i.innerId=marker;
  i.template.sources.push({name:marker,url:`https://example.invalid/${marker}`});
  i.template.scope=marker;
  i.branches.push({kind:'fire',scope:marker,addedAt:iso(),template:{...templateFor('fire'),name:marker}});
  const first=addEvent(i,'response','no',marker,{note:marker,owner:marker});
  first.label=marker;first.note=marker;first.reason=marker;first.extra={person:marker};
  return first;
}
test('新しい事案とイベントには自由入力を保持する項目がない',()=>{
  const db=blankDb(),i=newIncident('medical','real',{facility:marker,address:marker});db.incidents.push(i);
  addEvent(i,'response','no',marker,{note:marker,owner:marker,location:marker});
  noMarker(db);assert.equal('profile' in db,false);assert.equal('fields' in i,false);assert.equal('subject' in i,false);
  assert.equal(i.events[0].label,'反応：反応なし');assert.throws(()=>addEvent(i,'note',marker,marker));
});
test('復元・保存は既知の構造だけを保持する。任意の氏名・場所・メモ・改変ラベルは除外',()=>{
  const {db,i}=fixture(),first=contaminate(db,i);
  addEvent(i,'correction','amend',marker,{targetId:first.id,patch:{value:'unknown',label:marker,note:marker,occurredAt:iso()},reason:marker});
  const safe=validateBackup(db);noMarker(safe);assert.equal(safe.schema,SCHEMA);assert.equal(derive(safe.incidents[0]).response,'unknown');
  let written;const result=saveDb({getItem:()=>null,setItem:(k,v)=>{assert.equal(k,STORAGE_KEY);written=v;}},db,0);
  assert.equal(result.ok,true);assert.equal(written.includes(marker),false);assert.equal('scope' in result.db.incidents[0].branches[0],false);
});
test('旧版を移行すると行動記録だけを維持し、自由メモとその訂正は除外',()=>{
  const {db,i}=fixture();db.schema=1;contaminate(db,i);
  const id=uid(),now=iso();i.events.push({id,type:'note',value:'historical',label:marker,note:marker,recordedAt:now,occurredAt:now,historical:true});
  i.events.push({id:uid(),type:'correction',value:'amend',label:marker,targetId:id,patch:{value:'historical',occurredAt:now,note:marker},reason:marker,recordedAt:now,occurredAt:now});
  const migrated=validateBackup(db);assert.equal(migrated.schema,2);noMarker(migrated);
  assert.equal(migrated.incidents[0].events.length,1);assert.equal(derive(migrated.incidents[0]).response,'no');
});
test('任意の値・外部ID・未対応の手順版は復元できない',()=>{
  for(const change of [i=>{i.events[0].value=marker;},i=>{i.id=marker;},i=>{i.template.edition=marker;}]){
    const {db,i}=fixture();addEvent(i,'response','no','');change(i);assert.throws(()=>validateBackup(db));
  }
});
test('新規成人事案は2025指針参照版、旧版は元の固定参照版を保ち、任意の資料情報は除外する',()=>{
  const {db,i}=fixture();assert.equal(i.template.id,ADULT_TEMPLATE.id);
  assert.match(i.template.sources[0].edition,/385号/);
  i.template=structuredClone(LEGACY_ADULT_TEMPLATE);i.template.sources[0].name=marker;
  const safe=validateBackup(db);assert.deepEqual(safe.incidents[0].template,LEGACY_ADULT_TEMPLATE);noMarker(safe);
  const fire=newIncident('fire','training');fire.branches.push({kind:'medical',addedAt:iso(),template:structuredClone(LEGACY_ADULT_TEMPLATE)});
  db.incidents.push(fire);assert.equal(validateBackup(db).incidents[1].branches[0].template.id,LEGACY_ADULT_TEMPLATE.id);
});
test('復元時に除外された自由記入内容だけの差を別記録にしない',()=>{
  const {db,i}=fixture();addEvent(i,'response','no','');const incoming=structuredClone(db);incoming.incidents[0].subject=marker;
  const result=mergeBackup(db,incoming);assert.equal(result.skipped,1);assert.equal(result.count,0);noMarker(result.db);
});
test('単独書き出しは選択事案だけを含み、識別情報・画面状態を出力しない',()=>{
  const {db,i}=fixture();contaminate(db,i);i.open['record-panel']=true;i.scroll=900;
  db.incidents.push(newIncident('fire','training'));db.revision=17;
  const output=exportSnapshot(db,i.id);noMarker(output);
  assert.equal(output.incidents.length,1);assert.equal(output.incidents[0].id,i.id);
  assert.equal(output.activeId,null);assert.equal(output.revision,0);
  assert.deepEqual(output.incidents[0].open,{});assert.equal(output.incidents[0].scroll,0);
  assert.equal(output.incidents[0].events[0].label,'反応：反応なし');
  assert.equal(exportSnapshot(db).incidents.length,2);
  assert.throws(()=>exportSnapshot(db,uid()));
  assert.equal(i.scroll,900);assert.equal(i.open['record-panel'],true);
});
test('書き出し・復元の往復は表示状態だけが違う記録を重複追加しない',()=>{
  const {db,i}=fixture();addEvent(i,'response','no','');i.scroll=900;i.open['record-panel']=true;
  const roundtrip=mergeBackup(db,JSON.parse(JSON.stringify(exportSnapshot(db))));
  assert.equal(roundtrip.skipped,1);assert.equal(roundtrip.count,0);
  assert.equal(roundtrip.db.incidents[0].scroll,900);
  const changed=structuredClone(db);addEvent(changed.incidents[0],'breath','normal','');
  const both=mergeBackup(db,exportSnapshot(changed));assert.equal(both.count,1);
  assert.notEqual(both.db.incidents[1].id,i.id);
});
test('公開ページは外部スクリプト・外部接続・フォーム送信を制限する',()=>{
  const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  assert.match(html,/Content-Security-Policy/);assert.match(html,/script-src 'self'/);
  assert.match(html,/connect-src 'self'/);assert.match(html,/form-action 'none'/);
  assert.match(html,/name="referrer" content="no-referrer"/);
  const js=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
  assert.doesNotMatch(js,/\bfetch\s*\(|XMLHttpRequest|sendBeacon\s*\(|new WebSocket\s*\(/);
});
test('旧版から新しい保存領域へ定型記録だけを引き継ぎ、原本を自動上書き・削除しない',()=>{
  const {db,i}=fixture();db.schema=1;db.revision=21;contaminate(db,i);
  const oldRaw=JSON.stringify(db),data=new Map([[LEGACY_STORAGE_KEY,oldRaw]]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const loaded=loadDb(storage);assert.equal(loaded.legacyImported,true);assert.equal(loaded.expectedRevision,0);noMarker(loaded.db);
  assert.equal(loaded.db.activeId,i.id);assert.equal(derive(loaded.db.incidents[0]).response,'no');
  assert.equal(saveDb(storage,loaded.db,0).ok,true);assert.equal(data.get(LEGACY_STORAGE_KEY),oldRaw);assert.equal(data.get(STORAGE_KEY).includes(marker),false);
  const reopened=loadDb(storage);assert.equal(reopened.expectedRevision,1);assert.equal(reopened.legacyPresent,true);assert.equal(reopened.legacyImported,undefined);noMarker(reopened.db);
});
test('旧版データが壊れていても新しい事案を安全に開始でき、原本は保持する',()=>{
  const oldRaw='{invalid '+marker,data=new Map([[LEGACY_STORAGE_KEY,oldRaw]]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const loaded=loadDb(storage);assert.equal(loaded.legacyError,true);assert.equal(loaded.storageAvailable,true);
  assert.equal(loaded.db.incidents.length,0);loaded.db.incidents.push(newIncident('fire','training'));
  assert.equal(saveDb(storage,loaded.db,0).ok,true);assert.equal(data.get(LEGACY_STORAGE_KEY),oldRaw);noMarker(JSON.parse(data.get(STORAGE_KEY)));
});
