import { HAZARDS } from './templates.js';

export const SCHEMA = 2;
export const STORAGE_KEY = 'action-os.v2';
export const LEGACY_STORAGE_KEY = 'action-os.v1';
export const RESPONSE = {yes:'反応あり',no:'反応なし',unknown:'わからない'};
export const BREATH = {normal:'普段どおり',abnormal:'呼吸なし・普段どおりでない',unknown:'わからない'};
export const CPR = {none:'未開始',compressing:'胸骨圧迫中',paused:'解析・ショックに伴う一時中断',resume:'胸骨圧迫の再開が必要',recheck:'回復の兆候を再確認中',observing:'観察を継続中',handed:'処置を引き継いだ',unable:'実施できない'};
export const TRANSPORT = {none:'未手配',requested:'依頼済み',carrying:'搬送中',arrived:'到着'};
export const TYPES = {
  medical:{name:'急病・けが',icon:'heart',subtitle:'成人の救命対応',verified:true},
  fire:{name:'火災',icon:'flame',subtitle:'通報・初期消火・避難',verified:true},
  earthquake:{name:'地震',icon:'quake',subtitle:'身の安全・危険確認・避難',verified:true},
  flood:{name:'大雨・浸水',icon:'rain',subtitle:'情報確認・早めの避難',verified:true},
  intruder:{name:'不審者',icon:'shield',subtitle:'記録用・手順未確認',verified:false},
  missing:{name:'行方不明',icon:'person',subtitle:'記録用・手順未確認',verified:false},
  outage:{name:'停電',icon:'power',subtitle:'記録用・手順未確認',verified:false},
  other:{name:'その他',icon:'more',subtitle:'対応開始・終了の記録',verified:false}
};
export const LEGACY_ADULT_TEMPLATE = {
  id:'adult-bls-2020-20261020-v1',
  name:'成人の救命対応',
  edition:'救急蘇生法の指針2020（市民用）・通常時／実装版1',
  checkedAt:'2026-10-20',
  scope:'成人のみ。感染症流行期の特例は採用していない。',
  sources:[
    {name:'消防庁｜主に市民が行う一次救命処置（別紙1）',edition:'2022年6月3日通知・救急蘇生法の指針2020対応',url:'https://www.fdma.go.jp/laws/tutatsu/items/1435f659281c3ff8fcbaf3ad14b16b5ad1e97683.pdf'},
    {name:'東京消防庁｜倒れている人をみたら 心肺蘇生の手順',edition:'2022年12月1日改正の通常時の手順',url:'https://www.tfd.metro.tokyo.lg.jp/lfe/kyuu_adv/life01-2.html'},
    {name:'日本赤十字社｜AEDを用いた電気ショック',edition:'Web公開資料（版番号なし）',url:'https://www.jrc.or.jp/study/safety/aed/'},
    {name:'日本赤十字社｜傷病者の観察',edition:'Web公開資料（版番号なし）',url:'https://www.jrc.or.jp/study/safety/observe/'}
  ]
};
export const ADULT_TEMPLATE = {
  id:'adult-bls-2025-20261220-v1',
  name:'成人の救命対応',
  edition:'救急蘇生法の指針2025（市民用）・消防救第385号対応版',
  checkedAt:'2026-12-20',
  scope:'成人の一次救命処置。消防庁2026年10月23日付通知別紙を参照した共通手順。医療監修・施設固有の運用承認を意味しない。119番の通信指令員と実際のAEDの指示を優先。',
  sources:[
    {name:'消防庁｜救急蘇生法の指針2025（市民用）への対応について（別紙）',edition:'2026年10月23日・消防救第385号',url:'https://www.fdma.go.jp/laws/tutatsu/items/20261023_kyuuki_01.pdf'},
    {name:'消防庁｜JRC蘇生ガイドライン改訂を踏まえた検討（中間とりまとめ）',edition:'令和8年度公開資料',url:'https://www.fdma.go.jp/singi_kento/kento/items/post-198/01/houkokusyo.pdf'},
    {name:'日本蘇生協議会｜JRC蘇生ガイドライン2025',edition:'2026年7月刊行案内',url:'https://www.jrc-cpr.org/jrc-guideline-2025/'}
  ]
};
export const clone = x => JSON.parse(JSON.stringify(x));
export const uid = () => globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const iso = () => new Date().toISOString();
// No arbitrary text, profile, location, name, external identifier or imported
// template is part of this schema. Only fixed categories and action times.
export const templateFor = kind => clone(kind==='medical' ? ADULT_TEMPLATE : HAZARDS[kind] || {
  id:`${kind}-record-v1`,name:TYPES[kind].name,edition:'記録用・手順未確認',checkedAt:'2026-10-20',sources:[]
});
export function blankDb() { return {schema:SCHEMA,revision:0,activeId:null,incidents:[]}; }
export function newIncident(kind='medical',mode='real') {
  if(!Object.hasOwn(TYPES,kind)||!['real','training'].includes(mode))throw Error('事象の形式を確認してください。');
  return {id:uid(),kind,mode,startedAt:iso(),closedAt:null,open:{},scroll:0,events:[],branches:[],template:templateFor(kind)};
}
const actionTitles={entrance:'救急隊の入口・経路を確保',guide:'救急隊の案内役を手配'};
const hazardNodes=new Map();
for(const [kind,t] of Object.entries(HAZARDS)){
  for(const n of t.nodes){hazardNodes.set(n.id,n);if(!n.branches)actionTitles[n.id]=n.title;}
  t.parallel.forEach((p,k)=>{actionTitles[`${kind}-parallel-${k}`]=p.title;});
}
const cardTitles={safety:'安全確認',response:'反応確認',call:'通報',guide:'救急隊の案内',transport:'AED手配',breath:'呼吸確認',cpr:'胸骨圧迫',aed:'AED',recovery:'継続・引き継ぎ'};
for(const [id,n] of hazardNodes)cardTitles[id]=n.title;
Object.assign(cardTitles,actionTitles);
const openKeys=new Set([...Object.keys(cardTitles),'record-panel','late-entry','add-branch','adult-sources',...Object.keys(HAZARDS).map(k=>`sources-${k}`)]);
const historicalTitles={cpr:'胸骨圧迫開始／再開',analysis:'AED解析',shock:'AEDショック',swap:'交代',transport:'AED到着',pads:'パッド装着',handover:'引き継ぎ'};
const fixedLabels={
  start:{real:'対応を開始',training:'訓練を開始'},
  safety:{safe:'周囲の安全：安全を確認',danger:'周囲の安全：危険あり'},
  response:Object.fromEntries(Object.entries(RESPONSE).map(([k,v])=>[k,`反応：${v}`])),
  breath:Object.fromEntries(Object.entries(BREATH).map(([k,v])=>[k,`呼吸：${v}`])),
  cpr:{compressing:'胸骨圧迫を開始・再開'},
  transport:Object.fromEntries(Object.entries(TRANSPORT).filter(([k])=>k!=='none').map(([k,v])=>[k,`AED搬送：${v}`])),
  call:{requested:'119通報を依頼した',connected:'119通報中・指示を受けている',reported:'119通報内容を伝えた'},
  'aed-power':{on:'AEDの電源を入れた'},pads:{attached:'AEDのパッドを貼った'},
  analysis:{analyzing:'AEDの解析開始・全員離れた'},'aed-instruction':{shock:'AEDの指示：ショックが必要','no-shock':'AEDの指示：ショック不要'},
  shock:{delivered:'AEDの指示でショックを実施'},recovery:{signs:'回復の兆候を再確認'},
  arrival:{arrived:'救急隊が到着'},handover:{handed:'実際に処置を引き継いだ'},swap:{swap:'胸骨圧迫の交代'},
  'phone-open':{'119':'119発信画面を開いた（通報完了ではない）','110':'110発信画面を開いた（通報完了ではない）'},
  'practice-call':{simulated:'訓練：通報操作（実際の発信なし）'},
  close:{handed:'記録終了：引き継ぎ済み',continuing:'記録終了：実対応は継続',other:'記録終了：その他'},reopen:{open:'対応記録を再開'},
};
function normalizedValue(type,value){
  if(type==='arrival'&&value==='arrival')return 'arrived';
  if(type==='aed-power'&&value==='aed-power')return 'on';
  if(type==='pads'&&value==='pads')return 'attached';
  return value;
}
function dateValue(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)||!Number.isFinite(Date.parse(value)))throw Error('記録または時刻の形式が正しくありません。');
  return new Date(value).toISOString();
}
function validId(value){return typeof value==='string'&&(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)||/^id-\d{10,16}-[a-z0-9]{1,20}$/.test(value));}
function recordLabel(type,value,card,historical=false){
  if(typeof value!=='string'||(card!==undefined&&typeof card!=='string'))throw Error('選択式の記録形式が正しくありません。');
  if(historical){if(value!=='historical'||!Object.hasOwn(historicalTitles,type))throw Error('補記の形式が正しくありません。');return `補記：${historicalTitles[type]}`;}
  if(type==='action'&&Object.hasOwn(actionTitles,value)&&(!card||card===value))return `${actionTitles[value]}：実施`;
  if(type==='hazard-observation'&&hazardNodes.has(card)&&/^[0-9]$/.test(value)){
    const n=hazardNodes.get(card),b=n.branches?.[Number(value)];if(b)return `${n.title}：${b.condition}`;
  }
  if(type==='obstacle'&&Object.hasOwn(cardTitles,card)&&['unable','na','resolved'].includes(value))return `${cardTitles[card]}：${{unable:'実施できない',na:'該当なし',resolved:'制約が解消した'}[value]}`;
  if(type==='branch'&&Object.hasOwn(TYPES,value))return `複合事象を追加：${TYPES[value].name}`;
  if(typeof value==='string'&&Object.hasOwn(fixedLabels,type)&&Object.hasOwn(fixedLabels[type],value))return fixedLabels[type][value];
  throw Error('選択式の記録形式が正しくありません。');
}
function cleanEvent(e,previous){
  if(!e||!validId(e.id)||typeof e.type!=='string')throw Error('記録IDまたは形式が正しくありません。');
  const {id,type}=e,recordedAt=dateValue(e.recordedAt),occurredAt=dateValue(e.occurredAt);
  if(type==='correction'){
    const target=previous.find(p=>p.id===e.targetId&&p.type!=='correction');
    if(!target||e.value!=='amend'||!e.patch||Object.keys(e.patch).some(k=>!['value','occurredAt','label','note'].includes(k)))throw Error('訂正記録の形式が正しくありません。');
    const value=normalizedValue(target.type,e.patch.value??target.value);
    if(value!==target.value&&!['response','breath'].includes(target.type))throw Error('訂正できない記録です。');
    const label=recordLabel(target.type,value,target.card,target.historical===true);
    return {id,type,value:'amend',label:'記録の訂正',recordedAt,occurredAt,targetId:target.id,patch:{value,label,occurredAt:dateValue(e.patch.occurredAt)}};
  }
  const value=normalizedValue(type,e.value),historical=e.historical===true;
  const card=type==='action'?value:['hazard-observation','obstacle'].includes(type)?e.card:undefined;
  const label=recordLabel(type,value,card,historical);
  return {id,type,value,label,recordedAt,occurredAt,...(card?{card}:{}),...(historical?{historical:true}:{}),...(e.conditionsConfirmed===true?{conditionsConfirmed:true}:{})};
}
export function addEvent(incident,type,value,_label,extra={}) {
  const now=iso();
  const event=cleanEvent({id:uid(),type,value,recordedAt:now,occurredAt:extra.occurredAt??now,card:extra.card,historical:extra.historical,conditionsConfirmed:extra.conditionsConfirmed,targetId:extra.targetId,patch:extra.patch},incident.events);
  incident.events.push(event);return event;
}
export function effectiveEvents(incident) {
  const amendments=new Map();
  for(const e of incident.events) if(e.type==='correction') amendments.set(e.targetId,e);
  return incident.events.filter(e=>e.type!=='correction').map(e=>{
    const c=amendments.get(e.id);
    return c?{...e,...c.patch,correctionId:c.id}:e;
  });
}
export function derive(incident) {
  const s={response:null,breath:null,safety:null,cpr:'none',aed:'idle',transport:'none',call:'none',arrived:false,handed:false,recheck:false,actions:{},observations:{},obstacles:{}};
  for(const e of effectiveEvents(incident)) {
    if(e.historical) continue;
    switch(e.type){
      case 'safety':s.safety=e.value;break;
      case 'response':
        s.response=e.value;
        if(e.value==='yes' && !s.handed) {s.cpr='observing';s.aed='idle';s.recheck=false;}
        else if(!s.handed && s.cpr==='observing') {s.breath=null;s.cpr='none';}
        break;
      case 'breath':
        s.breath=e.value;s.recheck=false;
        if(!s.handed && !['analyzing','shock'].includes(s.aed)){
          if(e.value==='normal') s.cpr='observing';
          else if(s.cpr!=='compressing') s.cpr='none';
        }
        break;
      case 'cpr':
        s.cpr=e.value;
        if(e.value==='compressing'){s.aed='cpr';s.recheck=false;s.handed=false;}
        break;
      case 'transport':s.transport=e.value;break;
      case 'call':s.call=e.value;break;
      case 'aed-power':s.actions.power=true;break;
      case 'pads':s.actions.pads=true;break;
      case 'analysis':s.aed='analyzing';s.cpr='paused';s.handed=false;break;
      case 'aed-instruction':
        s.aed=e.value==='shock'?'shock':'resume';
        s.cpr=e.value==='shock'?'paused':'resume';break;
      case 'shock':s.aed='resume';s.cpr='resume';break;
      case 'recovery':s.cpr='recheck';s.recheck=true;s.aed='idle';s.breath=null;break;
      case 'arrival':s.arrived=true;break;
      case 'handover':s.handed=true;s.cpr='handed';s.aed='idle';break;
      case 'obstacle':
        s.obstacles[e.card]=e.value;
        if(e.card==='cpr'&&e.value==='unable'&&!s.handed)s.cpr='unable';
        break;
      case 'hazard-observation':s.observations[e.card]=e.value;break;
      case 'action':s.actions[e.card||e.value]=true;break;
    }
  }
  return s;
}
export function needsCpr(s) { return s.response!=='yes' && ['abnormal','unknown'].includes(s.breath) && !s.handed && !s.recheck; }
export function currentAction(s,restored=false) {
  if(s.handed) return {title:'処置の引き継ぎを記録',detail:'確認した状態・実施した処置・時刻を伝える。',tone:'blue'};
  if(restored && ['analyzing','shock','resume'].includes(s.aed)) return {title:'現場とAEDの最新の音声を確認',detail:'前回の解析・ショック記録は、現在の機器指示ではありません。',tone:'red'};
  if(['analyzing','shock'].includes(s.aed)) return {title:'全員離れる',detail:'傷病者に触れない。AEDの音声・機器の指示に従う。',tone:'red'};
  if(s.recheck) return {title:'胸骨圧迫を止め、呼吸を再確認',detail:'普段どおりの呼吸／目的のある動きが戻った場合の再確認。',tone:'blue'};
  if(s.cpr==='resume') return {title:'直ちに胸骨圧迫から再開',detail:'ショック実施後も、不要の指示でも、心肺蘇生を継続する。',tone:'red'};
  if(s.cpr==='compressing') return {title:'胸骨圧迫を続ける',detail:'胸の真ん中 · 100〜120回/分 · 成人：深さ約5cm',tone:'red'};
  if(s.response==='yes') return {title:'状態に応じた手当・必要な通報・観察',detail:'反応があっても重症の場合があります。反応と呼吸の変化を確認。',tone:'blue'};
  if(s.breath==='normal') return {title:'様子を見ながら救急隊等を待つ',detail:'普段どおりの呼吸が続いているか、繰り返し確認する。',tone:'blue'};
  if(needsCpr(s)) return {title:s.cpr==='unable'?'胸骨圧迫が必要・協力を求める':'胸骨圧迫を開始・継続',detail:'AEDの到着を待たずに開始。入力は後からできます。',tone:'red'};
  if(s.response==='no'||s.response==='unknown') return {title:'大声で応援を呼び、呼吸を確認',detail:'119番通報・AED手配と並行。胸とお腹の動きを10秒以内で確認。',tone:'blue'};
  return {title:'周囲の安全と反応を確認',detail:'肩をやさしくたたき、呼びかける。入力より実際の対応を優先。',tone:'blue'};
}
export function saveDb(storage,db,expectedRevision) {
  try {
    const prior=storage.getItem(STORAGE_KEY);
    if(prior && JSON.parse(prior).revision!==expectedRevision) return {ok:false,conflict:true,error:'別の画面で記録が更新されました。書き出して退避し、最新の記録を読み込み直してください。'};
    const next=validateBackup({...db,revision:expectedRevision+1});
    storage.setItem(STORAGE_KEY,JSON.stringify(next));
    return {ok:true,db:next};
  } catch { return {ok:false,error:'この端末への保存に失敗しました。記録を書き出して保管してください。'}; }
}
// Upgrade into a separate key. The prior version may include free text; never
// copy it into v2 or silently delete the original before the user chooses.
export function loadDb(storage){
  let legacyPresent=false;
  try{
    const raw=storage.getItem(STORAGE_KEY),legacy=storage.getItem(LEGACY_STORAGE_KEY);
    legacyPresent=legacy!==null;
    if(raw!==null){const db=validateBackup(JSON.parse(raw));return {db,expectedRevision:db.revision,legacyPresent,storageAvailable:true};}
    if(legacyPresent){
      try{const db=validateBackup(JSON.parse(legacy));db.revision=0;return {db,expectedRevision:0,legacyPresent,legacyImported:true,storageAvailable:true};}
      catch{return {db:blankDb(),expectedRevision:0,legacyPresent,legacyError:true,storageAvailable:true};}
    }
    return {db:blankDb(),expectedRevision:0,storageAvailable:true};
  }catch{return {db:blankDb(),expectedRevision:0,legacyPresent,storageAvailable:false};}
}
export function validateBackup(data) {
  if(!data||![1,SCHEMA].includes(data.schema)||!Array.isArray(data.incidents))throw Error('対応していない記録形式です。');
  const isRecord=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const legacy=data.schema===1,ids=new Set(),incidents=[];
  function compatibleTemplate(kind,t){
    const canonical=templateFor(kind);
    // Preserve the original edition of older records. Never trust imported source text.
    if(kind==='medical'&&isRecord(t)&&t.id===LEGACY_ADULT_TEMPLATE.id&&t.edition===LEGACY_ADULT_TEMPLATE.edition)return clone(LEGACY_ADULT_TEMPLATE);
    if(!isRecord(t)||(!legacy||TYPES[kind].verified)&&(t.id!==canonical.id||t.edition!==canonical.edition))throw Error('記録した手順の版に対応していません。');
    return canonical;
  }
  for(const i of data.incidents) {
    if(!isRecord(i)||!validId(i.id)||ids.has(i.id)||typeof i.kind!=='string'||!Object.hasOwn(TYPES,i.kind)||!['real','training'].includes(i.mode)||!Array.isArray(i.events)||!Array.isArray(i.branches)||!isRecord(i.open))throw Error('事案の形式を確認してください。');
    if(i.branches.some(b=>!isRecord(b)||typeof b.kind!=='string'||!Object.hasOwn(TYPES,b.kind))||new Set([i.kind,...i.branches.map(b=>b.kind)]).size!==i.branches.length+1)throw Error('複合事象の形式が正しくありません。');
    ids.add(i.id);
    const events=[],eventIds=new Set(),discarded=new Set();
    for(const e of i.events){
      if(!isRecord(e)||!validId(e.id)||eventIds.has(e.id))throw Error('記録IDが重複しているか形式が正しくありません。');
      eventIds.add(e.id);
      // Legacy free-form notes (and their corrections) have no structured counterpart.
      if(legacy&&(e.type==='note'||(e.type==='correction'&&discarded.has(e.targetId)))){discarded.add(e.id);continue;}
      events.push(cleanEvent(e,events));
    }
    const open=Object.fromEntries(Object.entries(i.open).filter(([k,v])=>openKeys.has(k)&&typeof v==='boolean'));
    const startedAt=dateValue(i.startedAt),closedAt=i.closedAt==null?null:dateValue(i.closedAt);
    const branches=i.branches.map(b=>({kind:b.kind,addedAt:dateValue(b.addedAt??startedAt),template:compatibleTemplate(b.kind,b.template)}));
    incidents.push({id:i.id,kind:i.kind,mode:i.mode,startedAt,closedAt,open,scroll:Number.isFinite(i.scroll)?Math.max(0,Math.min(i.scroll,1000000)):0,events,branches,template:compatibleTemplate(i.kind,i.template)});
  }
  if(data.activeId!=null&&!ids.has(data.activeId))throw Error('対応中の事案の形式が正しくありません。');
  return {schema:SCHEMA,revision:Number.isSafeInteger(data.revision)&&data.revision>=0?data.revision:0,activeId:data.activeId??null,incidents};
}
// Backups contain records only; local interface state is unnecessary for sharing.
export function exportSnapshot(db,id=null){
  const safe=validateBackup(db);
  if(id!==null&&!safe.incidents.some(i=>i.id===id))throw Error('対象の記録がありません。');
  return {...safe,revision:0,activeId:null,incidents:safe.incidents.filter(i=>id===null||i.id===id).map(i=>({...i,open:{},scroll:0}))};
}
const comparableIncident=i=>JSON.stringify({...i,open:{},scroll:0});
export function mergeBackup(existing,incoming) {
  const out=validateBackup(existing),safeIncoming=validateBackup(incoming);
  let count=0,skipped=0;
  for(const item of safeIncoming.incidents) {
    const found=out.incidents.find(i=>i.id===item.id);
    if(found && comparableIncident(found)===comparableIncident(item)){skipped++;continue;}
    const copy=clone(item);
    if(found)copy.id=uid();
    out.incidents.push(copy);count++;
  }
  return {db:out,count,skipped};
}
