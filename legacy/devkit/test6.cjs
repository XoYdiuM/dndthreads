// Tabbed settings, span cards, and inserting or removing a day on one lane. Builds its own timeline.
const {JSDOM}=require('jsdom'); const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'threads.html','utf8'); const store={};
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',beforeParse(w){
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
  w.Element.prototype.scrollTo=function(){}; w.Element.prototype.scrollIntoView=function(){}; w.matchMedia=()=>({matches:false});}});
const w=dom.window,d=w.document,$=s=>d.querySelector(s),$$=s=>[...d.querySelectorAll(s)];
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
const set=(el,v)=>{el.dispatchEvent(new w.Event('focus')); el.value=v; el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input')); el.dispatchEvent(new w.Event('change'));};
const flush=()=>wait(480); const tl=()=>JSON.parse(store['threads-workspace-v1']).timelines.find(t=>t.title==='Shift test');
const pick=async n=>{$$('#tl .colhit')[n-1].dispatchEvent(new w.Event('click',{bubbles:true})); await wait(5);};
const blk=name=>$$('.laneblk').find(b=>b.querySelector('h3').textContent===name);
const days=lane=>tl().events.filter(e=>e.lane===lane).map(e=>e.day).sort((a,b)=>a-b).join(',');
(async()=>{ await wait(60);
  const file={title:'Shift test',dayCount:10,lanes:[{id:'A',name:'Alphas',now:5},{id:'B',name:'Betas'}],
    events:[{lane:'A',day:2,title:'A2'},{lane:'A',day:3,title:'A3'},{lane:'A',day:5,title:'A5'},{lane:'B',day:3,title:'B3'},{lane:'B',day:4,title:'B4'}],
    crossings:[{from:{lane:'A',day:3},to:{lane:'B',day:4},text:'touch'}],spans:[{lane:'A',from:3,to:5,label:'Journey'}],
    dayNotes:{'3':'Shared note'},characters:[{name:'Zed',memberships:[{lane:'A',from:1,to:4},{lane:'B',from:5,to:null}]}]};
  $('#impBtn').click(); await wait(5); $('#iText').value=JSON.stringify(file); $('#iGo').click(); await wait(20);
  $('#editBtn').click(); await wait(5); $('#settingsBox details').open=true; $('#settingsBox').dataset.open='1';
  // --- tabs
  const tabs=$$('#settingsBox .tab').map(t=>t.textContent);
  ok(tabs.join('|')==='Timeline|Lanes (2)|Spans (1)|Characters (1)','settings are split into tabs, with counts');
  const vis=()=>$$('#settingsBox .tabp').filter(p=>!p.hidden).map(p=>p.dataset.p).join();
  ok(vis()==='general'&&!!$('#setTitle'),'only the Timeline tab shows at first');
  $$('#settingsBox .tab')[1].click(); await wait(2);
  ok(vis()==='lanes'&&$$('#settingsBox .tab')[1].getAttribute('aria-selected')==='true','choosing a tab shows just that panel');
  ok(/Now at day/.test($('#laneTbl .r').textContent),'lane rows label the “now” box');
  $('#addLane').click(); await wait(5); ok(vis()==='lanes'&&$$('#laneTbl .r').length===3,'adding a lane stays on the Lanes tab');
  $('#undoBtn').click(); await wait(5);
  // --- span card
  $$('#settingsBox .tab')[2].click(); await wait(2);
  let sp=$('#spanTbl .sp');
  ok(/Alphas, days 3 to 5\./.test(sp.querySelector('.fprev').textContent),'each span says where it is in words: '+sp.querySelector('.fprev').textContent);
  sp.querySelector('[data-fmb="slow"]').click(); await wait(5); await flush(); sp=$('#spanTbl .sp');
  ok(vis()==='spans'&&/Each day there lasts/.test(sp.textContent),'slower time reads “each day there lasts N days here”');
  set(sp.querySelector('[data-f=fn]'),'2'); await wait(5);
  ok(sp.querySelector('.fprev').textContent==='Alphas, days 3 to 5. Days 3 to 5 here are days 1 to 2 there. Day 2 there is cut short by the end of the span.','and the preview spells out the result: '+sp.querySelector('.fprev').textContent);
  sp.querySelector('[data-fmb="fast"]').click(); await wait(5); sp=$('#spanTbl .sp');
  ok(/Each day here holds/.test(sp.textContent)&&/Days 3 to 5 here are days 1 to 6 there\./.test(sp.querySelector('.fprev').textContent),'faster time reads “each day here holds N days there”');
  sp.querySelector('[data-fmb=""]').click(); await wait(5); await flush();
  ok(tl().spans[0].flux===null,'“the same” turns time flux off');
  await pick(7); $('#settingsBox details').open=true; sp=$('#spanTbl .sp'); sp.querySelector('[data-setd="to"]').click(); await wait(5); await flush();
  ok(tl().spans[0].to===7,'“use day 7” sets the end from the selected day');
  $('#undoBtn').click(); await wait(5); await flush();
  // --- insert a day on one lane
  await pick(3);
  ok(!!blk('Alphas').querySelector('[data-lins]')&&/on every lane/.test($('#insD').textContent),'each lane block has its own insert and remove, apart from the every-lane buttons');
  blk('Alphas').querySelector('[data-lins]').click(); await wait(5); await flush();
  let T=tl();
  ok(days('A')==='2,4,6'&&days('B')==='3,4','inserting on one lane moves only its later events: A '+days('A')+', B '+days('B'));
  ok(T.crossings[0].from.day===4&&T.crossings[0].to.day===4,'connections move at this lane’s end only');
  ok(T.spans[0].from===4&&T.spans[0].to===6,'the lane’s span moves with it');
  ok(T.characters[0].memberships.map(m=>m.lane+m.from+'-'+m.to).join(' ')==='A1-5 B5-null','stints on that lane move; other lanes’ stay');
  ok(T.lanes[0].now===6&&T.dayNotes['3']==='Shared note','its “now” moves; shared day notes stay put');
  $('#undoBtn').click(); await wait(5); await flush(); ok(days('A')==='2,3,5','undo puts it back');
  // --- remove a day on one lane
  await pick(3); blk('Betas').querySelector('[data-lrm]').click(); await wait(5);
  ok($('#dlg').hasAttribute('open')&&/“B3”/.test($('#dlg').textContent),'removing a day with an event asks first, naming it');
  $('#cYes').click(); await wait(5); await flush(); T=tl();
  ok(days('B')==='3'&&T.events.find(e=>e.lane==='B').title==='B4'&&days('A')==='2,3,5','the event goes and the lane’s later days close up');
  ok(T.crossings.length===1&&T.crossings[0].to.day===3,'connections to its later days follow');
  await pick(1); blk('Alphas').querySelector('[data-lrm]').click(); await wait(5); await flush();
  ok(!$('#dlg').hasAttribute('open')&&days('A')==='1,2,4','an empty lane day is removed without asking: A '+days('A'));
  ok(tl().dayCount===10,'the timeline keeps its length');
  // --- the Slower button on a span with an event every day (regression)
  const daily={title:'Daily fey',lanes:[{id:'F',name:'Fey party'}],spans:[{lane:'F',from:1,to:4,label:'Feywild'}],events:[1,2,3,4].map(n=>({lane:'F',day:n,title:'Fey '+n}))};
  $('#impBtn').click(); await wait(5); $('#iText').value=JSON.stringify(daily); $('#iGo').click(); await wait(20);
  $('#settingsBox details').open=true; $('#settingsBox').dataset.open='1'; $$('#settingsBox .tab')[2].click();
  $('#spanTbl .sp [data-fmb="slow"]').click(); await wait(5);
  ok($('#dlg').hasAttribute('open')&&/days 1 and 2/.test($('#dlg').textContent),'Slower on a span with an event every day asks to combine instead of doing nothing');
  $('#cYes').click(); await wait(5); await flush();
  const DF=JSON.parse(store['threads-workspace-v1']).timelines.find(t=>t.title==='Daily fey');
  ok(DF.spans[0].flux.mode==='slow'&&DF.events.map(e=>e.title+'@'+e.day).join()==='Fey 1@1,Fey 3@3','then time runs slower, with one event per day there');
  ok($('#spanTbl .sp [data-fmb="slow"]').getAttribute('aria-pressed')==='true','and the Slower button shows as chosen');
  console.log('done');
})();
