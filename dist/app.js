import {STORAGE_KEY,LEGACY_STORAGE_KEY,RESPONSE,BREATH,CPR,TRANSPORT,TYPES,blankDb,newIncident,addEvent,effectiveEvents,derive,needsCpr,currentAction,saveDb,loadDb,validateBackup,mergeBackup,exportSnapshot,iso,clone,templateFor} from './model.js';
import {HAZARDS} from './templates.js';

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8M2 12h5l2-4 4 8 2-4h7',
 pulse:'M2 12h5l3-8 5 16 3-8h4',
 phone:'M5 3h4l2 5-3 2a17 17 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z',
 aed:'M8 3h8v3H8zM5 6h14a1 1 0 0 1 1 1v14H4V7a1 1 0 0 1 1-1Zm8 3-4 6h4l-2 4 5-6h-4l1-4',
 lungs:'M10 3v7L6 7C3 9 2 13 2 18c0 3 6 3 8 0V9m4-6v7l4-3c3 2 4 6 4 11 0 3-6 3-8 0V9M10 6h4',
 hand:'M8 12V5a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v10c0 4-3 6-7 6h-2c-3 0-4-2-6-5l-3-4c-1-2 1-3 2-2l4 3',
 shield:'M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6l-9-4Zm-4 9 3 3 5-6',
 person:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 22v-3a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v3',
 people:'M9 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm8 1a3 3 0 0 1 0 6M2 21v-4a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v4m2-8a5 5 0 0 1 4 5v3',
 record:'M9 3h6v4H9zM8 5H5v17h14V5h-3M8 12h8M8 16h8',
 guide:'M12 3v19M4 6h12l4 4-4 4H4z',
 clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v6l4 2',
 flame:'M13 2c1 6-5 6-3 11-3-1-4-3-4-3-7 10 9 16 13 7 3-7-2-12-6-15Z',
 quake:'M3 10 12 3l9 7v11h-7l-1-5 3-3-5-3 1 6-3 3 1 2H3V10',
 rain:'M6 14a5 5 0 1 1 1-10 7 7 0 0 1 13 3 4 4 0 0 1 0 8M6 17l-1 4m7-4-1 4m7-4-1 4',
 power:'M12 2v10M6 5a9 9 0 1 0 12 0',
 more:'M5 12h.01M12 12h.01M19 12h.01',
 arrow:'M5 12h14m-5-5 5 5-5 5',
 info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v1m0 4v5'
};
const icon=(name,cls='')=>`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]||paths.info}"/></svg>`;
const time=d=>new Date(d).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const date=d=>new Date(d).toLocaleDateString('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit'});
const localInput=d=>{const v=new Date(d);return new Date(v.getTime()-v.getTimezoneOffset()*60000).toISOString().slice(0,19);};
const loaded=(()=>{try{return loadDb(localStorage);}catch{return {db:blankDb(),expectedRevision:0,storageAvailable:false};}})();
let {db,storageAvailable,expectedRevision,legacyPresent=false,legacyImported=false,legacyError=false}=loaded;
let loadError=storageAvailable?'':'保存済みデータを読み込めませんでした。元のデータは上書きせず、新しい記録を一時的に保持します。書き出して保管してください。';
let currentId=db.activeId,saveStatus='未保存',saveError=loadError,uiMessage='',offlineReady=false;
let restored=new Set(db.incidents.filter(i=>['analyzing','shock','resume'].includes(derive(i).aed)).map(i=>i.id));
let showClose=false,pendingCpr=false,pendingAed=false,editId=null,importDraft=null,homeOpen={},homeScroll=0,ignoreDetails=false;
// Display preferences only: never written into incident records or exports.
const fullGuides=new Set(),manualPhases=new Map();
let lastControl=null;
const incident=()=>db.incidents.find(i=>i.id===currentId);
const adult=i=>i.kind==='medical'||i.branches.some(b=>b.kind==='medical');
const editable=()=>!incident()?.closedAt;
function persist(){
 if(!storageAvailable){saveStatus='保存できていません';updateSaveLabel();return false;}
 const result=saveDb(localStorage,db,expectedRevision);
 if(result.ok){db=result.db;expectedRevision=db.revision;saveStatus='この端末に保存済み';saveError='';}
 else {saveStatus='保存できていません';saveError=result.error;if(result.conflict)storageAvailable=false;}
 updateSaveLabel();return result.ok;
}
function updateSaveLabel(){
 document.querySelectorAll('[data-save]').forEach(el=>{el.textContent=saveStatus;el.classList.toggle('error',!!saveError);});
 const box=$('#save-error');if(box){box.hidden=!saveError;box.innerHTML=saveError?`${esc(saveError)} <button class="btn compact" data-cmd="export">記録を書き出す</button>`:'';}
}
function btn(label,cmd,opts={}){return `<button type="button" class="btn ${opts.class||''}" data-cmd="${cmd}" ${opts.attrs||''} ${opts.disabled?'disabled':''}>${opts.icon?icon(opts.icon):''}${label}</button>`;}
function choice(label,type,value,selected,card='',displayLabel=label){return btn(esc(displayLabel),'record',{class:selected===value?'selected':'',attrs:`data-type="${type}" data-value="${esc(value)}" data-label="${esc(label)}" data-card="${card}" aria-label="${esc(label)}" aria-pressed="${selected===value}"`,disabled:!editable()});}
function action(label,type,value=type,opts={}){return btn(label,'record',{...opts,attrs:`data-type="${type}" data-value="${esc(value)}" data-label="${esc(opts.label||label)}" ${opts.attrs||''}`,disabled:!editable()||opts.disabled});}
function details(key,label,body,common=true){
 const i=incident();const open=(i?i.open:homeOpen)[key];
 return `<details data-detail="${key}" ${open?'open':''}><summary>${label}</summary><div class="details-body">${body}${common&&i?`<label class="field">実施の制約・該当状況<select data-obstacle="${key}" ${i.closedAt?'disabled':''}><option value="">選択してください</option><option value="unable" ${derive(i).obstacles[key]==='unable'?'selected':''}>実施できない</option><option value="na" ${derive(i).obstacles[key]==='na'?'selected':''}>該当なし</option><option value="resolved" ${derive(i).obstacles[key]==='resolved'?'selected':''}>制約が解消した</option></select></label><p class="small subtle mt">「実施できない」「該当なし」は、処置の完了や正常を意味しません。</p>`:''}</div></details>`;
}
function card(key,title,body,opts={}){
 const obstruction=derive(incident()).obstacles[key];
 return `<article class="card ${opts.class||''}" id="${key}"><div class="card-heading">${opts.step?`<span class="step-number">${opts.step}</span>`:`<span class="icon-box">${icon(opts.icon||'info')}</span>`}<h3>${title}</h3></div><div class="card-body">${body}${obstruction&&obstruction!=='resolved'?`<div class="notice warn mt">${obstruction==='unable'?'実施できないと記録':'該当なしと記録'}。必要な対応の確認は続けてください。</div>`:''}</div>${opts.detail!==undefined?details(key,opts.detailLabel||'詳細・記録',opts.detail):''}</article>`;
}
const arrow=(label='↓')=>`<div class="arrow" aria-hidden="true"><span>${label}</span></div>`;
function header(){return `<header class="topbar"><div class="topbar-inner"><button class="brand" data-cmd="home" aria-label="ACTION OS 事象を選ぶ"><span class="brand-mark">${icon('pulse')}</span>ACTION OS</button><div class="top-tools"><span class="save-status" data-save>${saveStatus}</span>${btn('平時の準備・記録','home',{class:'compact quiet'})}</div></div></header><div class="error-banner" id="save-error" role="alert" ${saveError?'':'hidden'}>${esc(saveError)}</div>`;}
function legacyNotice(){return legacyPresent?`<details class="quiet-section" data-home-detail="legacy" ${homeOpen.legacy?'open':''}><summary>旧版の端末内データについて</summary><div class="quiet-body"><p>${legacyError?'旧版のデータは移行できませんでした。原本は変更していません。':legacyImported?'旧版から選択式の行動・時刻だけを引き継ぎました。':'旧版の保存データがこのブラウザーに残っています。'}</p><p class="small subtle mt">旧版の氏名・住所・自由記述は今回の記録に含めていません。旧版の原本は自動削除していません。必要な情報を別途管理したうえで、不要な旧版データを削除してください。</p>${btn('旧版データを削除する','remove-legacy',{class:'quiet mt'})}</div></details>`:'';}
function footer(){return `<footer class="footer"><span>ACTION OS <span aria-hidden="true">／</span> 必要な行動と、その記録。</span><span>${navigator.onLine?'オンライン':'オフライン'} · ${offlineReady?'オフライン準備済み':'オフライン準備を確認中'} · クラウド同期なし</span></footer>`;}
function eventButtons(mode='real'){
 return Object.entries(TYPES).map(([key,t])=>`<button class="event-btn ${key==='medical'?'main-event':''}" data-cmd="start" data-kind="${key}" data-mode="${mode}">${icon(t.icon)}<span class="event-name">${t.name}</span><small>${t.subtitle}</small><span class="chevron" aria-hidden="true">›</span></button>`).join('');
}
function homePage(){
 const active=db.incidents.filter(i=>!i.closedAt);
 const past=db.incidents.filter(i=>i.closedAt);
 return `<main id="main" class="layout"><div class="home"><h1 class="home-title">何が起きていますか？</h1><p class="intro">今起きている事象を選択。</p>
 ${active.length?`<section aria-label="継続中の事案"><div class="section-title"><h2>継続中の対応</h2><span class="small subtle">記録を引き継いで再開</span></div>${active.map(i=>`<article class="resume-card"><div><div class="row"><span class="badge ${i.mode==='training'?'training':'red'}">${i.mode==='training'?'訓練':'実対応'}</span><h3>${TYPES[i.kind].name}</h3></div><p>${date(i.startedAt)} ${time(i.startedAt)} 開始</p></div>${btn('対応を再開','resume',{class:'primary',icon:'arrow',attrs:`data-id="${i.id}"`})}</article>`).join('')}</section>`:''}
 <section aria-label="事象を選択"><div class="section-title"><h2>新しい事案</h2><span class="small subtle">登録・入力なしで開始</span></div><div class="event-grid">${eventButtons()}</div><p class="small subtle mt">個人や施設を特定する情報は入力しません。成人用の救命手順は小児・乳児に使用しないでください。</p></section>
 <section class="quiet-section" aria-label="平時の準備"><details data-home-detail="training" ${homeOpen.training?'open':''}><summary>訓練する <span class="badge training">実際には発信しません</span></summary><div class="quiet-body"><p class="subtle mb">訓練する事象を選んでください。実対応の記録とは区別して保存します。</p><div class="event-grid">${eventButtons('training')}</div><div class="notice mt">小児・乳児の専用テンプレートは未実装です。成人の手順を流用しないため、選択対象に含めていません。</div></div></details>
 <details data-home-detail="prepare" ${homeOpen.prepare?'open':''}><summary>利用前の確認</summary><div class="quiet-body"><h3>事前に現場で確認</h3><ul><li>通報する場所・住所</li><li>AED・消火器の設置場所</li><li>避難経路・集合場所、救急隊の入口</li><li>所属施設のルール・役割分担</li></ul><p class="small subtle mt">これらの情報をActionOSへ登録する必要はありません。氏名、住所、施設名、担当者名、自由記述の記入欄はありません。</p><div class="notice mt" id="offline-status">${offlineReady?'オフライン準備済み。この端末の同じブラウザーで、通信がなくても利用できます。':'必要なファイルを端末に準備しています。完了表示を確認してからオフラインで利用してください。'}</div><p class="small subtle mt">選択した事象・行動・時刻は端末内に保存し、記録をサーバーへ送信しません。会員登録・クラウド同期・位置情報取得はありません。時刻や対応内容を他の情報と組み合わせると個人を特定できる場合があります。必要最小限の記録だけを残してください。</p><p class="small subtle mt">端末内の記録を削除しても、書き出し・印刷した記録は消えません。共有先や保管先に注意してください。公開サイトへの接続時は、配信サービス側で通常のアクセスログが処理される場合があります。</p></div></details>
 <details data-home-detail="history" ${homeOpen.history?'open':''}><summary>過去の事案・書き出し・復元</summary><div class="quiet-body"><div class="row">${btn('全記録を書き出す','export',{icon:'record'})}<label class="btn">記録ファイルを選ぶ<input id="import-file" type="file" accept=".json,application/json" hidden></label></div><p class="small subtle mt">JSON形式。復元は別の記録を削除せず追加します。同じIDで内容が異なる事案は、別の復元コピーになります。</p>${importDraft?`<div class="notice mt"><strong>${importDraft.incidents.length}件の事案を復元できます</strong><p>選択式の記録だけを取り込みます。旧版の氏名・住所・メモなどの記入内容は取り込みません。</p><div class="button-group">${btn('この記録を復元','import-confirm',{class:'primary'})}${btn('キャンセル','import-cancel')}</div></div>`:''}${past.length?past.map(i=>`<article class="resume-card"><div><span class="badge ${i.mode==='training'?'training':''}">${i.mode==='training'?'訓練':'実対応'} · 記録終了</span><h3>${TYPES[i.kind].name}</h3><p>${date(i.startedAt)} ${time(i.startedAt)}</p></div><div class="button-group">${btn('記録を開く','resume',{attrs:`data-id="${i.id}"`})}${btn('記録を削除','remove-closed',{class:'quiet',attrs:`data-id="${i.id}"`})}</div></article>`).join(''):'<p class="empty">終了した事案はありません。</p>'}</div></details>${legacyNotice()}</section><div id="toast" role="status">${esc(uiMessage)}</div>${footer()}</div></main>`;
}
function callButton(i){
 const police=i.kind==='intruder'||i.kind==='missing',number=police?'110':'119';
 return i.mode==='training'?btn(`${number} 通報を練習`,'practice-call',{class:'danger',icon:'phone'}):`<a class="btn danger" href="tel:${number}" data-call-link="${number}">${icon('phone')}${number}に電話</a>`;
}

function medicalTop(s){
 return card('safety','周囲の安全を確認',`<p class="instruction">危険に近づかない。</p><div class="button-group">${choice('安全を確認','safety','safe',s.safety)}${choice('危険あり','safety','danger',s.safety)}</div>${s.safety==='danger'?'<div class="notice error mt">安全な場所へ。専門機関に通報。</div>':''}`,{step:'1',detail:'<p>火・車・落下物などによる二次事故に注意し、自分と傷病者の安全を確保。危険を排除できない場合は専門機関に通報。</p>'})+arrow()+
 card('response','反応はありますか？',`<p class="instruction">肩をたたき、呼びかける。</p><div class="button-group choices">${Object.entries(RESPONSE).map(([v,l])=>choice(l,'response',v,s.response)).join('')}</div><div class="branch-hint"><b>反応なし・不明</b> → 119・AED・呼吸確認<br><b>反応あり</b> → 必要な手当・通報・観察</div>`,{step:'2',detail:'<p>目的のある応答や動きを確認します。反応があっても重症の場合があります。反応・呼吸の変化を確認し、必要な通報を行います。</p>'});
}

function callLane(s){
 return card('call','119番・応援',`<p class="instruction">大声で応援を呼ぶ。119番。</p><p class="caption">一人ならスピーカーで指示を受ける。</p><div class="compact-status"><span class="badge ${s.call!=='none'?'blue':''}">${{none:'未記録',requested:'依頼済み',connected:'通話中',reported:'伝達済み'}[s.call]}</span></div>`,{icon:'phone',detailLabel:'通報内容・記録',detail:`<div class="stack">${action('通報を依頼','call','requested',{label:'通報を依頼した'})}${action('通話中','call','connected',{label:'通話中・指示を受けている'})}${action('内容を伝えた','call','reported',{label:'通報内容を伝えた'})}</div><ul><li>救急・場所・住所・建物・階</li><li>何が起きたか（成人）</li><li>反応：${RESPONSE[s.response]||'未確認'}／呼吸：${BREATH[s.breath]||'未確認'}</li><li>実施中の処置</li></ul><p>通報入力を待たず、必要な処置へ。</p>`})+
 `<div class="mt">${card('guide','救急隊を案内',`<p>入口と経路を確保。</p>`,{icon:'guide',detailLabel:'案内・記録',detail:`<div class="stack">${action(s.actions.entrance?'✓ 経路確保済み':'経路を確保した','action','entrance',{attrs:'data-card="entrance"'})}${action(s.actions.guide?'✓ 案内役手配済み':'案内役を手配した','action','guide',{attrs:'data-card="guide"'})}</div><p>実際の引き継ぎまで必要な救命対応を継続。</p>`})}</div>`;
}

function transportLane(s){
 return card('transport','AEDを手配',`<p class="instruction">近くの人にAEDを頼む。</p><p class="caption">一人なら、すぐ近くにある場合のみ。指令員の指示に従う。</p><div class="compact-status"><span class="badge ${s.transport!=='none'?'blue':''}">${TRANSPORT[s.transport]}</span></div>`,{icon:'aed',detailLabel:'搬送状況・記録',detail:`<div class="stack">${Object.entries(TRANSPORT).filter(([k])=>k!=='none').map(([v,l])=>choice(l==='到着'?'AEDが現場に到着':l,'transport',v,s.transport)).join('')}</div><p>到着を待たず胸骨圧迫を開始。搬送と使用は別々に記録します。</p>`});
}

function breathCard(s){
 return card('breath','普段どおりの呼吸は？',`<p class="instruction">胸・お腹の動き：10秒以内</p><p class="caption">しゃくりあげる呼吸は異常。</p><div class="button-group choices">${Object.entries(BREATH).map(([v,l])=>choice(l,'breath',v,s.breath,'',v==='abnormal'?'異常・なし':l)).join('')}</div><div class="branch-hint urgent"><b>反応なし・不明 ＋ 呼吸なし・異常・不明</b> → 胸骨圧迫</div><div class="branch-hint"><b>反応なし・普段どおりの呼吸</b> → 呼吸を繰り返し確認し、救急隊を待つ</div>`,{step:'3',detail:'<p>10秒間待つ必要はありません。呼吸が変化したら再確認し、必要な処置へ。反応がある場合は状態に応じた手当・通報・観察を行います。119の通信指令員の指示を優先。</p>'});
}

function cprCard(s){
 const paused=['analyzing','shock'].includes(s.aed),stale=restored.has(incident().id)&&['analyzing','shock','resume'].includes(s.aed);
 let title=stale?'現場の状態を再確認':paused?'胸骨圧迫を一時中断':s.recheck?'回復の兆候を再確認':s.handed?'処置引き継ぎ済み':'胸骨圧迫';
 const startLabel=s.cpr==='resume'?'圧迫を再開した':s.cpr==='compressing'?'圧迫中':'圧迫を開始した';
 return card('cpr',title,`<div class="condition">反応なし・不明 ＋ 呼吸なし・異常・不明</div>${paused&&!stale?'<div class="notice error mt"><strong>全員離れる</strong>　AEDの指示に従う。</div>':''}${stale?'<div class="notice warn mt">前回の記録です。AEDの現在の音声と実際の状態を確認。</div>':''}<div class="metrics"><div class="metric location-metric"><span>位置</span><strong>胸の真ん中</strong></div><div class="metric"><span>速さ</span><strong>100–120</strong><b>回/分</b></div><div class="metric"><span>成人の深さ</span><strong>約5</strong><b>cm</b></div></div><p class="instruction">強く・速く・絶え間なく</p><p class="caption">押した後は胸を元に戻す。交代できる人がいれば1〜2分を目安に。</p><div class="button-group">${btn(startLabel,'cpr-start',{class:'primary',disabled:!editable()||(!stale&&paused)||s.cpr==='compressing'||s.handed})}${action('交代を記録','swap','swap',{disabled:s.cpr!=='compressing'})}</div>${pendingCpr?`<div class="notice warn mt"><strong>反応なし・普段どおりの呼吸なし／不明ですか？</strong><div class="button-group">${btn('条件を確認・開始した','cpr-confirm',{class:'primary'})}${btn('戻る','cpr-cancel')}</div></div>`:''}<div class="branch-hint"><b>訓練を受け、技術と意思がある場合：30：2</b><br>難しければ胸骨圧迫のみ。</div>`,{step:'4',class:'critical',detailLabel:'圧迫・人工呼吸の方法／記録',detail:'<p>手のひらの付け根を胸の真ん中に当て、他方の手を重ね、肘を伸ばし垂直に圧迫します。圧迫位置を確認するためだけに衣服を脱がせる必要はありません。</p><p>人工呼吸は訓練を受け、技術と意思がある場合。頭部後屈・あご先挙上で気道を確保。鼻をつまみ、約1秒で胸が上がる程度に、吹き込みは2回まで。すぐ胸骨圧迫へ戻ります。防護具があれば使用。</p><p>人工呼吸・AED・交代による圧迫の中断は極力短く。記録のために処置を止めません。</p>'});
}

function aedCard(s){
 const stale=restored.has(incident().id)&&['analyzing','shock','resume'].includes(s.aed);
 return card('aed','AED：音声に従う',`${stale?'<div class="notice warn"><strong>前回の記録です。</strong> AEDの現在の音声を確認。</div>':''}<ol class="aed-steps">
 <li><div class="aed-step-title"><em>1</em>電源を入れる</div>${action(s.actions.power?'✓ 電源ON':'電源を入れた','aed-power','aed-power',{label:'電源を入れた'})}</li>
 <li><div class="aed-step-title"><em>2</em>素肌にパッドを貼る</div><p>パッドの図に従う。${['analyzing','shock'].includes(s.aed)&&!stale?'解析・ショック中は全員離れる。':'複数人なら準備中も圧迫を継続。'}</p>${action(s.actions.pads?'✓ 装着済み':'貼った','pads','pads',{label:'パッドを貼った'})}</li>
 <li><div class="aed-step-title"><em>3</em>解析中は全員離れる</div><p>誰も傷病者に触れない。</p>${btn('解析が始まった','analysis-request',{class:'danger-outline',disabled:!editable()})}
 ${pendingAed?`<div class="notice warn mt"><strong>実際のAEDが解析中ですか？</strong><div class="button-group">${btn('解析中・全員離れた','analysis-confirm',{class:'danger'})}${btn('戻る','analysis-cancel')}</div></div>`:''}</li>
 <li><div class="aed-step-title"><em>4</em>AEDの指示を確認</div><div class="aed-branches"><div><strong>必要</strong> → 全員離れる。機器の指示に従いショック。</div><div><strong>不要</strong> → すぐ胸骨圧迫。</div></div><div class="button-group">${btn('ショック必要','aed-shock-required',{class:'danger-outline',disabled:!editable()||s.aed!=='analyzing'||stale})}${btn('ショック不要','aed-no-shock',{disabled:!editable()||s.aed!=='analyzing'||stale})}</div>
 ${s.aed==='shock'&&!stale?`<div class="notice error mt"><strong>誰も触れていないことを確認。</strong><p>AEDの音声・機器の指示に従う。</p>${btn('離隔確認・ショック実施','shock-done',{class:'danger full mt',disabled:!editable()})}</div>`:''}</li>
 <li><div class="aed-step-title"><em>5</em>すぐ胸骨圧迫を再開</div><p>ショック後・不要の指示、どちらも。</p>${btn('圧迫を再開した','aed-resume',{class:'primary full',disabled:!editable()||(s.aed!=='resume'&&!stale)})}</li>
 </ol><div class="loop">再解析 → 全員離れる（パッドは貼ったまま）</div>`,{step:'5',detailLabel:'パッド位置・注意点／記録',detail:'<ul><li>成人は小学生〜大人用のパッド・モード。</li><li>パッドの図に従い、右胸上部と左胸下側に貼る。</li><li>濡れた胸は拭き、貼り薬は剥がす。植込み機器を避ける。</li><li>救命を最優先し、正しい位置の素肌に貼る。下着は位置をずらして貼れるなら完全に外す必要はない。支障のない範囲で布などで人目に配慮。</li><li>複数人で対応できる場合は、準備・装着中も圧迫を続ける。</li><li>解析・ショック時は全員離れる。オートショック型も機器の音声に従う。</li></ul><p>アプリはショックの要否を判断しません。ショック前後の圧迫中断は極力短くし、入力を待たず機器の指示に従ってください。</p>'});
}

function recoveryCard(s){
 return card('recovery','継続・引き継ぎ',`<p class="instruction">実際に引き継ぐまで救命処置を継続。</p><div class="branch-hint"><b>普段の呼吸・目的ある動きが戻ったら</b><br>圧迫を止めて呼吸を再確認。</div>${btn('回復の兆候が戻った','recovery',{class:'full mt',disabled:!editable()||s.handed})}
 ${s.recheck?`<div class="notice mt"><strong>呼吸を10秒以内で再確認</strong><div class="stack mt">${Object.entries(BREATH).map(([v,l])=>choice(l,'breath',v,s.breath)).join('')}</div></div>`:''}<p class="caption mt">AEDは電源ON・パッドは貼ったまま。</p><div class="button-group">${action(s.arrived?'✓ 到着済み':'救急隊が到着','arrival','arrival',{label:'救急隊が到着した'})}${btn(s.handed?'✓ 引き継ぎ済み':'処置を引き継いだ','handover',{class:'primary',disabled:!editable()||s.handed})}</div><p class="caption mt">到着だけでは処置を終了しない。</p>`,{step:'6',detail:'<p>呼吸を確認し直し、普段どおりなら状態の変化を観察。普段どおりでない、または不明なら必要な胸骨圧迫に戻ります。救急隊へ状態・処置・時刻を伝えます。</p>'});
}

// The phase selection only changes presentation. All instructions remain
// available immediately, with no required input or sequential gate.
function medicalPhase(s,i){
 if(s.handed)return 'recovery';
 if(s.safety==='danger')return 'initial';
 if(s.recheck)return 'recovery';
 if(pendingCpr)return 'cpr';
 if(restored.has(i.id)||['analyzing','shock','resume'].includes(s.aed))return 'aed';
 if(s.response==='yes'||s.breath==='normal')return 'recovery';
 if(pendingAed)return 'aed';
 // AED transport or earlier pad records must not displace ongoing compressions.
 // The AED phase can always be opened independently, including during CPR.
 if(needsCpr(s)||s.cpr==='compressing')return 'cpr';
 if(s.response==='no'||s.response==='unknown')return 'breath';
 return 'initial';
}
function guidePhase(i,key,name,hint,body,focus,all,ico){
 const recommended=key===focus;
 const expanded=all||recommended||manualPhases.get(i.id)?.has(key);
 return `<details class="guide-phase ${recommended?'is-current':''}" data-phase="${key}" ${expanded?'open':''}><summary><span class="phase-icon">${icon(ico)}</span><span class="phase-text"><strong>${name}</strong><small>${hint}</small></span><span class="phase-chevron" aria-hidden="true">›</span></summary><div class="phase-content">${body}</div></details>`;
}
function medicalFlow(s){
 const i=incident(),focus=medicalPhase(s,i),all=fullGuides.has(i.id);
 const urgent=s.response==='no'||s.response==='unknown';
 const phase=(key,name,hint,body,ico)=>guidePhase(i,key,name,hint,body,focus,all,ico);
 return `<section class="simple-flow phase-flow" aria-label="成人の救命フローチャート"><div class="flow-heading flow-toolbar"><h2>救命の手順</h2>${btn(all?'必要な手順を表示':'全手順を表示','toggle-full-guide',{class:'quiet compact',attrs:`aria-pressed="${all}"`})}</div><p class="guide-help">どの手順も選べます。入力より行動を優先。</p>
 ${phase('initial','安全・反応','危険がないか、呼びかけに反応するか',`<div class="central-top">${medicalTop(s)}</div>`,'shield')}
 ${phase('help','119番・AED手配','反応なし・不明なら応援・通報・AEDを依頼',`<div class="parallel-panel ${urgent?'attention':''}"><div class="parallel-title"><strong>呼吸確認・処置と並行</strong><span>通報・AED到着を待たずに必要な対応へ</span></div><div class="parallel-cards"><div>${callLane(s)}</div><div>${transportLane(s)}</div></div></div>`,'phone')}
 ${phase('breath','呼吸の確認','胸・お腹の動き｜10秒以内',breathCard(s),'lungs')}
 ${phase('cpr','胸骨圧迫','反応なし・不明 ＋ 呼吸なし・異常・不明',cprCard(s),'heart')}
 ${phase('aed','AEDを使う','機器の音声に従う',aedCard(s),'aed')}
 ${phase('recovery','継続・引き継ぎ','状態の変化を確認し、必要な対応を続ける',recoveryCard(s),'people')}
 </section>`;
}
function sourceBlock(template,key,recorded=template){
 return details(key,'採用した手順・版・参照資料を開く',`<p><strong>${esc(template.name)}</strong></p><p>現在表示する案内：${esc(template.edition)}<br>資料確認日：${esc(template.checkedAt)}</p>${recorded.id!==template.id?`<p class="notice mt">この事案を開始した時の記録版：${esc(recorded.edition)}。当時の版と記録は変更せず、画面の案内は最新実装版を表示します。</p>`:''}<p class="small subtle">${esc(template.scope||'')}</p><ul class="sources-list">${template.sources.map(s=>`<li><a href="${esc(/^https:\/\//.test(s.url)?s.url:'#')}" rel="noreferrer">${esc(s.name)}</a><small>${esc(s.edition)}</small></li>`).join('')}</ul><p class="small subtle">開始時の参照版を事案ごとに保持します。外部資料のリンクはオンライン時に閲覧できます。</p>`,false);
}
const compactHazardSummary={"fire-alert": "大声で火災を知らせ、避難を始める。", "fire-assess": "小さな火・安全な退路・危険なしの場合のみ消火。", "fire-evacuate": "持ち物より避難。エレベーター禁止。戻らない。", "fire-handover": "逃げ遅れ・火元・消火状況を消防隊へ。", "quake-protect": "頭を守る。落下・転倒物から離れ、丈夫な机の下などへ。", "quake-tsunami": "沿岸で強い／長い揺れ → 警報を待たず高台へ。", "quake-check": "揺れが収まってから、火の元・出口を確認。", "quake-people": "安全な場所で安否・負傷・出火を確認。", "quake-continue": "公式情報を確認。津波警報・注意報解除まで避難。", "flood-info": "避難情報・ハザードマップ・キキクルを確認。", "flood-imminent": "レベル5を待たない。切迫時は川・崖から離れた頑丈な建物の上層階などで安全確保。", "flood-continue": "安全な場所で公式情報と避難状況を確認。"};
function hazardFlow(kind,template){
 const s=derive(incident()),t=template||HAZARDS[kind];
 if(!t?.nodes) return `<div class="notice warn mt"><strong>${TYPES[kind].name}：手順未確認・記録用</strong><p>この版には本番用の確認済み手順がありません。所属施設の確認済み手順と関係機関の指示に従い、対応開始・終了時刻の記録だけを利用できます。</p></div>`;
 return `<section class="hazard-flow" aria-label="${TYPES[kind].name}のフロー"><div class="flow-heading"><h2>${t.title}</h2><span class="badge">共通初動</span></div><p class="small subtle mb">施設の手順・公式情報を優先。入力より安全確保。</p>${t.nodes.map((n,index)=>`${index?arrow():''}${card(n.id,n.title,`${n.summary?`<p>${esc(compactHazardSummary[n.id]||n.summary)}</p>`:''}${n.branches?`<div class="hazard-branches">${n.branches.map((b,k)=>`<div class="hazard-branch ${s.observations[n.id]===String(k)?'selected':''}"><strong>${esc(b.condition)}</strong><p>→ ${esc(b.action)}</p>${choice('この状態を記録','hazard-observation',String(k),s.observations[n.id],n.id)}</div>`).join('')}</div>`:`<div class="button-group">${action(s.actions[n.id]?'✓ 実施の記録あり':'実施を記録','action',n.id,{attrs:`data-card="${n.id}"`,label:n.title+'：実施'})}</div>`}`,{step:index+1,detail:`<p>${esc(n.summary||'')}</p><p>記録は安全確認や対応終了を意味しません。</p>`})}`).join('')}<div class="parallel-rail"><span class="rail-label">↔ 並行して進める</span></div>${t.parallel.map((p,k)=>card(`${kind}-parallel-${k}`,p.title,`<p>${esc(p.summary)}</p><div class="mt">${action('実施を記録','action',`${kind}-parallel-${k}`,{attrs:`data-card="${kind}-parallel-${k}"`,label:p.title+'：実施'})}</div>`,{icon:k?'people':'phone',detail:''})).join('')}<div class="card sources">${sourceBlock(t,'sources-'+kind)}</div></section>`;
}
function summaryAndLog(s){
 const i=incident(),events=effectiveEvents(i);
 const mapped=new Map(events.map(e=>[e.id,e]));
 return `<section class="handover-section" id="handover"><div class="row between"><h2 class="row">${icon('record')}引き継ぎ・記録</h2><span class="small subtle">時刻はこの端末の時刻・${Intl.DateTimeFormat().resolvedOptions().timeZone}</span></div><div>
  <div class="card"><div class="card-heading"><span class="icon-box">${icon('record')}</span><h3>対応の概要</h3></div><div class="card-body"><p><strong>${TYPES[i.kind].name}</strong> ／ ${i.mode==='training'?'訓練':'実対応'}</p>${adult(i)?`<dl class="summary-grid"><div class="summary-item"><dt>反応</dt><dd>${RESPONSE[s.response]||'未回答'}</dd></div><div class="summary-item"><dt>呼吸</dt><dd>${BREATH[s.breath]||'未回答'}</dd></div><div class="summary-item"><dt>処置の最終記録</dt><dd>${CPR[s.cpr]}</dd></div><div class="summary-item"><dt>AEDの搬送</dt><dd>${TRANSPORT[s.transport]}</dd></div><div class="summary-item"><dt>救急隊の到着</dt><dd>${s.arrived?'到着を記録':'未記録'}</dd></div><div class="summary-item"><dt>実際の引き継ぎ</dt><dd>${s.handed?'引き継いだ':'未記録'}</dd></div></dl>`:''}<p class="small subtle">開始 ${date(i.startedAt)} ${time(i.startedAt)}${i.closedAt?` ／ 記録終了 ${time(i.closedAt)}`:''}</p><div class="row mt">${btn('この事案を書き出す','export-one',{icon:'record'})}${btn('印刷','print',{class:'quiet'})}</div></div></div></div>
 <div class="card mt"><div class="card-heading"><span class="icon-box">${icon('clock')}</span><h3>時刻と記録の履歴</h3></div><div class="card-body"><p class="caption">「訂正」では元の内容と記録時刻も保持します。${adult(i)?'補記は過去の実施記録として残し、現在の機器指示には反映しません。':''}</p><div class="log">${i.events.length?i.events.map(e=>{
 const effective=mapped.get(e.id)||e;
 return `<div class="log-item ${e.type==='correction'?'correction':''}"><time datetime="${esc(e.occurredAt)}">${time(effective.occurredAt)}<small>${date(effective.occurredAt)}</small></time><div class="log-label"><strong>${esc(effective.label)}</strong>${e.historical?'<span class="badge">補記</span>':''}${effective.correctionId?'<span class="badge">訂正済み</span>':''}<small>記録 ${date(e.recordedAt)} ${time(e.recordedAt)}${effective.correctionId?` ／ 訂正前：${esc(e.label)}・${time(e.occurredAt)}`:''}</small></div>${e.type!=='correction'?`<button class="text-button" data-cmd="edit-event" data-id="${e.id}">${i.closedAt?'内容を確認':'訂正'}</button>`:''}${editId===e.id?editForm(effective,i.closedAt):''}</div>`;
 }).join(''):'<p class="empty">実施や観察を記録すると、ここに時刻が残ります。</p>'}</div></div>${adult(i)?details('late-entry','救命処置の過去の時刻・実施内容を補記する',`<label class="field">出来事<select id="late-type" ${i.closedAt?'disabled':''}><option value="cpr">胸骨圧迫開始／再開</option><option value="analysis">AED解析</option><option value="shock">AEDショック</option><option value="swap">交代</option><option value="transport">AED到着</option><option value="pads">パッド装着</option><option value="handover">実際の引き継ぎ</option></select></label><label class="field">実際の時刻<input type="datetime-local" step="1" id="late-time" value="${localInput(iso())}" ${i.closedAt?'disabled':''}></label>${btn('過去の記録を追加','late-add',{class:'primary mt',disabled:!editable()})}`,false):''}</div>
 <div class="add-event card">${details('add-branch','この事案に事象を追加する',`<p>同じ事案で起きた複合事象に、必要な対応を追加します。今の記録は保持します。</p><label class="field">追加する事象<select id="add-kind">${Object.entries(TYPES).filter(([k])=>k!==i.kind&&!i.branches.some(b=>b.kind===k)).map(([k,t])=>`<option value="${k}">${t.name}${k==='medical'?'（成人）':''}</option>`).join('')}</select></label><label class="field"><input type="checkbox" id="branch-confirm" ${i.closedAt?'disabled':''}> 同じ事案であることを確認</label>${btn('同じ事案に枝を追加','add-branch',{class:'primary mt',disabled:!editable()})}<p class="small subtle mt">別の事案は統合せず、事象を選ぶ画面から新しく開始してください。</p>`,false)}</div>
 <div class="end-section"><h3>${i.closedAt?'対応記録は終了しています':'対応記録を終了する'}</h3><p>記録を閉じる操作です。実際の対応や処置を中止する指示ではありません。</p>${i.closedAt?`<p><strong>終了時刻 ${date(i.closedAt)} ${time(i.closedAt)}</strong></p>${btn('記録を再開して補記・訂正','reopen',{class:'quiet'})}`:btn('対応記録を終了','close-request',{class:'quiet'})}
 ${showClose&&!i.closedAt?`<div class="end-confirm"><h4>実際の対応状況を確認</h4>${adult(i)?`<p>処置の最終記録：<strong>${CPR[s.cpr]}</strong> ／ 引き継ぎ：<strong>${s.handed?'実施済み':'未記録'}</strong></p>`:''}<p>必要な${adult(i)?'対応・処置':'対応'}は記録の終了に関係なく継続してください。</p><label class="field">現在の状況<select id="close-disposition"><option value="">選択してください</option><option value="handed">実際に${adult(i)?'処置':'対応'}を引き継いだ</option><option value="continuing">${adult(i)?'対応・処置':'対応'}は続け、記録だけを閉じる</option><option value="other">その他</option></select></label><div class="button-group">${btn('状態を確認して記録を終了','close-confirm',{class:'primary'})}${btn('記録を続ける','close-cancel')}</div></div>`:''}</div></section>`;
}
function editForm(e,readonly=false){
 const options=e.type==='response'?RESPONSE:e.type==='breath'?BREATH:null;
 return `<div class="edit-form"><p class="small">元の記録を残して訂正します。時刻の訂正だけでは、現在の機器指示を変更しません。</p><div class="field-grid"><label class="field">実際の時刻<input type="datetime-local" step="1" id="edit-time" value="${localInput(e.occurredAt)}" ${readonly?'disabled':''}></label>${options?`<label class="field">観察結果<select id="edit-value" ${readonly?'disabled':''}>${Object.entries(options).map(([v,l])=>`<option value="${v}" ${e.value===v?'selected':''}>${l}</option>`).join('')}</select></label>`:''}</div><div class="button-group">${btn('訂正を保存','save-correction',{class:'primary',attrs:`data-id="${e.id}"`,disabled:readonly})}${btn('閉じる','edit-cancel')}</div></div>`;
}
function hazardCurrent(i){
 const templates=[i.template,...i.branches.map(b=>b.template)];
 const observation=[...effectiveEvents(i)].reverse().find(e=>!e.historical&&e.type==='hazard-observation');
 if(observation){
   const node=templates.flatMap(t=>t.nodes||[]).find(n=>n.id===observation.card);
   const branch=node?.branches?.[Number(observation.value)];
   if(branch)return {title:branch.action,detail:`確認した状況：${branch.condition}`,tone:'blue'};
 }
 return {title:i.template.nodes?.[0]?.title||'状態と実施した対応を記録',detail:i.template.nodes?'具体的な状況に応じた枝を確認し、必要な対応を続けます。':'確認済みの施設手順と関係機関の指示に従ってください。',tone:'blue'};
}
function incidentPage(){
 const i=incident(),s=derive(i),t=TYPES[i.kind],isAdult=adult(i);
 let a=isAdult?currentAction(s,restored.has(i.id)):hazardCurrent(i);
 if(isAdult&&s.safety==='danger'&&!s.handed) a={title:'危険に近づかない',detail:'安全を確保し、専門機関に通報。',tone:'red'};
 return `<main id="main" class="layout"><nav class="breadcrumbs" aria-label="現在地"><button data-cmd="home">事象を選ぶ</button> <span aria-hidden="true"> / </span> ${t.name} <span aria-hidden="true"> / </span> 対応ページ</nav><div class="incident-title-row"><div class="incident-title"><span class="incident-symbol">${icon(t.icon)}</span><div><h1>${t.name}</h1><div class="incident-meta"><span class="badge ${i.mode==='training'?'training':'red'}">${i.mode==='training'?'訓練':'実対応'}</span><span>${isAdult?'成人の救命対応':t.subtitle}</span><span>開始 ${time(i.startedAt)}</span><span>${i.closedAt?'記録終了':'対応中'}</span></div></div></div></div>
 ${i.mode==='training'?'<div class="notice warn training-strip"><strong>訓練モード</strong>　実際の電話発信はありません。</div>':''}
 ${i.closedAt?`<div class="notice warn mb"><strong>対応記録を終了した事案です。</strong> 下の${isAdult?'処置状態':'対応状況'}は最終記録です。記録終了は${isAdult?'処置':'対応'}を止める指示ではありません。</div>`:''}
 <div class="current-action ${a.tone==='red'?'red':''}"><div class="current-label">${i.closedAt?'最終記録':'今すること'}</div><div class="current-call">${callButton(i)}</div><div class="current-text" role="status" aria-live="polite"><h2>${a.title}</h2><p>${a.detail}</p></div></div>
 <div id="toast" role="status">${esc(uiMessage)}</div>
 ${i.kind==='medical'?medicalFlow(s):hazardFlow(i.kind,i.template)}
 ${i.branches.map(b=>`<section class="added-branch"><div class="row"><span class="badge blue">複合事象</span><h2>${TYPES[b.kind].name}</h2></div>${b.kind==='medical'?medicalFlow(s):hazardFlow(b.kind,b.template)}</section>`).join('')}
 <div class="continuity">${icon('info')}<p>入力を待たず行動。記録は後から。</p></div>
 <details class="record-drawer" data-detail="record-panel" ${i.open["record-panel"]?"open":""}><summary>引き継ぎ・記録 <span class="drawer-chevron">＋</span></summary>${summaryAndLog(s)}</details>${isAdult?`<div class="card sources">${sourceBlock(templateFor('medical'),'adult-sources',i.kind==='medical'?i.template:i.branches.find(b=>b.kind==='medical').template)}</div>`:''}${footer()}</main>`;
}
function render(preserve=true){
 const y=window.scrollY;
 ignoreDetails=true;
 $('#app').innerHTML=header()+(incident()?incidentPage():homePage());
 if(preserve)window.scrollTo(0,y);
 updateSaveLabel();queueMicrotask(()=>{ignoreDetails=false;});
}
function message(text){
 uiMessage=text;const el=$('#toast');if(el)el.textContent=text;
 const container=lastControl?.closest('.card-body,.details-body,.end-section');
 if(container?.isConnected){let feedback=container.querySelector('.action-feedback');if(!feedback){feedback=document.createElement('div');feedback.className='notice mt action-feedback';feedback.setAttribute('role','status');container.append(feedback);}feedback.textContent=text;}
}
function log(type,value,label,extra={}){
 const i=incident();if(!i||i.closedAt)return;
 const oldPhase=i.kind==='medical'?medicalPhase(derive(i),i):null;
 addEvent(i,type,value,label,extra);persist();render();
 // Keep the newly recommended phase in view after an observation changes.
 if(oldPhase&&oldPhase!==medicalPhase(derive(incident()),incident())&&!fullGuides.has(i.id)){
   requestAnimationFrame(()=>document.querySelector('.guide-phase.is-current')?.scrollIntoView?.({block:'start'}));
 }
}
function start(kind,mode){
 if(incident())incident().scroll=window.scrollY;else homeScroll=window.scrollY;
 const i=newIncident(kind,mode);db.incidents.push(i);currentId=i.id;db.activeId=i.id;
 addEvent(i,'start',mode,mode==='training'?'訓練を開始':'対応を開始');
 uiMessage='';showClose=false;pendingCpr=false;pendingAed=false;editId=null;persist();render(false);window.scrollTo(0,0);
}
function goHome(){
 if(incident())incident().scroll=window.scrollY;
 currentId=null;db.activeId=null;showClose=false;pendingCpr=false;pendingAed=false;editId=null;uiMessage='';persist();render(false);window.scrollTo(0,homeScroll);
}
function resume(id){
 const i=db.incidents.find(x=>x.id===id);if(!i)return;
 homeScroll=window.scrollY;currentId=id;db.activeId=id;uiMessage='';persist();render(false);window.scrollTo(0,i.scroll||0);
 if(['analyzing','shock','resume'].includes(derive(i).aed)){restored.add(i.id);render();}
}
function backup(one=false){
 if(one&&!incident())return;
 let data;try{data=exportSnapshot(db,one?incident().id:null);}catch{message('記録を書き出せませんでした。端末内の記録は変更していません。');return;}
 const file=new Blob([JSON.stringify({...data,exportedAt:iso()},null,2)],{type:'application/json'});
 const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=`ACTION-OS-${one?'incident':'backup'}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);message('記録ファイルの書き出しを開始しました。保管先・共有先と、ダウンロード状況を確認してください。');
}
document.addEventListener('click',event=>{
 const call=event.target.closest('[data-call-link]');
 if(call&&incident()){
   if(incident().mode==='training'){event.preventDefault();return;}
   if(editable())addEvent(incident(),'phone-open',call.dataset.callLink,`${call.dataset.callLink}発信画面を開く操作（通報完了ではない）`);
   incident().scroll=window.scrollY;persist();
   return;
 }
 const control=event.target.closest('[data-cmd]');if(!control)return;lastControl=control;
 const cmd=control.dataset.cmd,i=incident(),s=i?derive(i):null;
 switch(cmd){
 case 'home':goHome();break;
 case 'toggle-full-guide':if(i){if(fullGuides.has(i.id))fullGuides.delete(i.id);else fullGuides.add(i.id);render();}break;
 case 'start':start(control.dataset.kind,control.dataset.mode);break;
 case 'resume':resume(control.dataset.id);break;
 case 'export':backup();break;
 case 'export-one':backup(true);break;
 case 'print':window.print();break;
 case 'remove-closed':{
   const target=db.incidents.find(record=>record.id===control.dataset.id&&record.closedAt);
   if(!target||!window.confirm('この終了済みの記録を端末から削除します。元に戻すことはできません。削除しますか？'))return;
   const original=clone(db),originalCurrent=currentId;
   db.incidents=db.incidents.filter(record=>record.id!==target.id);if(db.activeId===target.id)db.activeId=null;
   if(currentId===target.id)currentId=null;
   if(!persist()){db=original;currentId=originalCurrent;uiMessage='削除できませんでした。保存状態を確認してください。';}
   else uiMessage='終了済みの記録を端末から削除しました。';
   render();break;
 }
 case 'remove-legacy':{
   if(!legacyPresent||incident()||!storageAvailable)return;
   if(!window.confirm('旧版の端末内データを削除します。旧版の自由記述や未移行の記録は元に戻せません。必要な記録を別途保存しましたか？'))return;
   if(!persist()){uiMessage='新しい記録を保存できなかったため、旧版は削除していません。';render();break;}
   try{localStorage.removeItem(LEGACY_STORAGE_KEY);if(localStorage.getItem(LEGACY_STORAGE_KEY)!==null)throw Error();legacyPresent=false;legacyImported=false;legacyError=false;uiMessage='旧版のデータを端末から削除しました。';}
   catch{uiMessage='旧版のデータは削除できませんでした。';}
   render();break;
 }
 case 'practice-call':
   message('訓練の通報操作を記録しました。実際の発信はしていません。');
   log('practice-call','simulated','訓練：通報操作（実際の発信なし）');break;
 case 'record':{
   if(!editable())return;
   const {type,value,label,card:cardKey}=control.dataset;
   if(type==='breath'&&['analyzing','shock'].includes(s.aed)&&!restored.has(i.id)) {
     message('AEDの解析・ショック中は全員離れてください。実際に普段どおりの呼吸／目的のある動きが戻った場合は、回復の再確認へ進みます。');return;
   }
   const prefix={safety:'周囲の安全',response:'反応',breath:'呼吸',transport:'AED搬送',call:'119通報', 'hazard-observation':cardKey};
   let eventLabel=prefix[type]?`${prefix[type]}：${label}`:label;
   if(type==='hazard-observation'){
     const node=[i.template,...i.branches.map(b=>b.template)].flatMap(t=>t.nodes||[]).find(n=>n.id===cardKey);
     eventLabel=node?`${node.title}：${node.branches[Number(value)].condition}`:label;
   }
   if(['response','breath'].includes(type))pendingCpr=false;
   log(type,value,eventLabel,cardKey?{card:cardKey}:{});
   break;
 }
 case 'cpr-start':{
   if(!editable()||s.handed)return;
   if((s.response==='yes'||s.breath==='normal')&&!s.recheck){message('現在の記録は反応あり、または普段どおりの呼吸です。実際の状態が変化した場合は、反応と呼吸を確認し直してください。');return;}
   if(['analyzing','shock'].includes(s.aed)&&!restored.has(i.id)){message('解析・ショック中は全員離れます。AEDの最新の音声に従ってください。');return;}
   if(!needsCpr(s)||restored.has(i.id)){pendingCpr=true;render();return;}
   log('cpr','compressing','胸骨圧迫を開始・再開');break;
 }
 case 'cpr-confirm':
   pendingCpr=false;restored.delete(i.id);log('cpr','compressing','実際の反応・呼吸の適用条件を確認して胸骨圧迫を開始・再開',{conditionsConfirmed:true});break;
 case 'cpr-cancel':pendingCpr=false;render();break;
 case 'analysis-request':
   if(!editable())return;
   if(s.handed||s.response==='yes'||s.breath==='normal'){message('現場の反応・呼吸を確認してください。普段どおりの呼吸がある場合にAED解析へ誘導しません。');return;}
   if(!s.actions.pads||restored.has(i.id)||(!needsCpr(s)&&s.cpr!=='compressing')){pendingAed=true;render();return;}
   restored.delete(i.id);log('analysis','analyzing','AEDの最新の音声で解析開始・全員離れた');break;
 case 'analysis-confirm':
   pendingAed=false;restored.delete(i.id);log('analysis','analyzing','現場のAED解析を確認・全員離れた',{conditionsConfirmed:true});break;
 case 'analysis-cancel':pendingAed=false;render();break;
 case 'aed-shock-required':
   if(s.aed!=='analyzing'||restored.has(i.id))return;
   log('aed-instruction','shock','AEDの指示：ショックが必要');break;
 case 'aed-no-shock':
   if(s.aed!=='analyzing'||restored.has(i.id))return;
   log('aed-instruction','no-shock','AEDの指示：ショック不要・直ちに胸骨圧迫から再開');break;
 case 'shock-done':
   if(s.aed!=='shock'||restored.has(i.id))return;
   log('shock','delivered','誰も触れていないことを確認・AEDの指示でショックを実施');break;
 case 'aed-resume':
   if(restored.has(i.id)){pendingCpr=true;render();message('AEDの現在の音声と実際の状態を確認し、胸骨圧迫カードで再開を記録してください。');return;}
   if(s.aed!=='resume')return;
   log('cpr','compressing','AEDの指示に従い、胸骨圧迫を再開');break;
 case 'recovery':
   restored.delete(i.id);log('recovery','signs','普段どおりの呼吸／目的のある動きが戻ったため、胸骨圧迫を止めて再確認');break;
 case 'handover':restored.delete(i.id);log('handover','handed','救急隊等に実際に処置を引き継いだ');break;
 case 'edit-event':editId=control.dataset.id;render();break;
 case 'edit-cancel':editId=null;render();break;
 case 'save-correction':{
   if(!editable())return;
   const old=effectiveEvents(i).find(e=>e.id===control.dataset.id),v=$('#edit-time')?.value;
   if(!old||!v||!Number.isFinite(Date.parse(v))){message('正しい時刻を選択してください。');return;}
   const newValue=$('#edit-value')?.value??old.value;
   const newLabel=old.type==='response'?'反応：'+RESPONSE[newValue]:old.type==='breath'?'呼吸：'+BREATH[newValue]:old.label;
   addEvent(i,'correction','amend',`記録の訂正：${newLabel}`,{targetId:old.id,patch:{value:newValue,occurredAt:new Date(v).toISOString()}});
   // Corrected history must never become a fresh AED command.
   if(['analyzing','shock','resume'].includes(derive(i).aed))restored.add(i.id);
   editId=null;persist();render();break;
 }
 case 'late-add':{
   if(!editable()||!adult(i))return;
   const type=$('#late-type').value,v=$('#late-time').value;
   if(!v||!Number.isFinite(Date.parse(v))){message('実際の時刻を選択してください。');return;}
   const labels={cpr:'胸骨圧迫開始／再開',analysis:'AED解析',shock:'AEDショック',swap:'交代',transport:'AED到着',pads:'パッド装着',handover:'引き継ぎ'};
   log(type,'historical',`補記：${labels[type]}`,{occurredAt:new Date(v).toISOString(),historical:true});break;
 }
 case 'add-branch':{
   if(!editable())return;
   const kind=$('#add-kind').value,confirmed=$('#branch-confirm').checked;
   if(!Object.hasOwn(TYPES,kind)||!confirmed){message('同じ事案であることを確認してください。別の事案は新しく開始します。');return;}
   if(kind===i.kind||i.branches.some(b=>b.kind===kind))return;
   i.branches.push({kind,addedAt:iso(),template:templateFor(kind)});
   log('branch',kind,`複合事象を追加：${TYPES[kind].name}`);break;
 }
 case 'close-request':showClose=true;render();break;
 case 'close-cancel':showClose=false;render();break;
 case 'close-confirm':{
   const disposition=$('#close-disposition').value;
   if(!['handed','continuing','other'].includes(disposition)){message('実際の状況を選択してください。');return;}
   if(disposition==='handed'&&adult(i)&&!s.handed)addEvent(i,'handover','handed','記録終了時に実際の処置引き継ぎを確認');
   i.closedAt=iso();addEvent(i,'close',disposition,'対応記録を終了（処置の中止指示ではない）',{occurredAt:i.closedAt});
   showClose=false;persist();render();break;
 }
 case 'reopen':
   i.closedAt=null;addEvent(i,'reopen','open','対応記録を再開');persist();render();break;
 case 'import-cancel':importDraft=null;render();break;
 case 'import-confirm':{
   if(!importDraft)return;
   const result=mergeBackup(db,importDraft);db=result.db;importDraft=null;persist();
   uiMessage=`${result.count}件を復元しました。同一内容の${result.skipped}件は追加していません。`;render();break;
 }
 }
});
document.addEventListener('change',async event=>{
 const el=event.target;
 if(el.matches('[data-obstacle]')&&editable()&&el.value){
   const key=el.dataset.obstacle,label=el.selectedOptions[0].textContent;
   log('obstacle',el.value,`${document.getElementById(key)?.querySelector('h3')?.textContent||key}：${label}`,{card:key});
 }
 if(el.id==='import-file'){
   const file=el.files?.[0];if(!file)return;
   if(file.size>20*1024*1024){message('20MB以下の記録ファイルを選んでください。');return;}
   try {importDraft=validateBackup(JSON.parse(await file.text()));render();}
   catch{message('復元できませんでした。対応する記録形式か確認してください。');}
 }
});
document.addEventListener('toggle',event=>{
 const el=event.target;if(ignoreDetails||!el.matches('details'))return;
 if(el.dataset.homeDetail){homeOpen[el.dataset.homeDetail]=el.open;return;}
 if(el.dataset.phase&&incident()){
   if(!el.isConnected||fullGuides.has(incident().id)||el.classList.contains('is-current'))return;
   const set=manualPhases.get(incident().id)||new Set();
   if(el.open)set.add(el.dataset.phase);else set.delete(el.dataset.phase);
   manualPhases.set(incident().id,set);return;
 }
 const i=incident();if(i&&el.dataset.detail){i.open[el.dataset.detail]=el.open;persist();}
},true);
let scrollTimer;
window.addEventListener('scroll',()=>{
 clearTimeout(scrollTimer);
 scrollTimer=setTimeout(()=>{const i=incident();if(i){i.scroll=window.scrollY;persist();}},250);
},{passive:true});
window.addEventListener('pagehide',()=>{if(incident())incident().scroll=window.scrollY;persist();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){if(incident())incident().scroll=window.scrollY;persist();}
 else if(incident()&&['analyzing','shock','resume'].includes(derive(incident()).aed)){
   restored.add(incident().id);render();
 }
});
window.addEventListener('storage',event=>{
 if(event.key===STORAGE_KEY){storageAvailable=false;saveError='別の画面で記録が更新されました。この画面の記録を書き出してから再読み込みしてください。';saveStatus='保存停止・競合あり';updateSaveLabel();}
 if(event.key===LEGACY_STORAGE_KEY){legacyPresent=event.newValue!==null;legacyImported=false;legacyError=false;if(!incident())render();}
});
window.addEventListener('offline',()=>render());
window.addEventListener('online',()=>render());
render(false);
if(storageAvailable)persist();
if(incident())requestAnimationFrame(()=>window.scrollTo(0,incident().scroll||0));
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(async()=>{
   const cache=await caches.open('action-os-shell-v3');
   offlineReady=!!(await cache.match(new URL('./app.js',location.href)));
   const status=$('#offline-status');if(status&&offlineReady)status.textContent='オフライン準備済み。この端末の同じブラウザーで、通信がなくても利用できます。';
   const foot=$('.footer');if(foot)foot.outerHTML=footer();
 }).catch(()=>{offlineReady=false;const status=$('#offline-status');if(status)status.textContent='オフラインの準備に失敗しました。オンラインで開き直してください。端末内の記録の保存状態は上部で確認できます。';});
}
