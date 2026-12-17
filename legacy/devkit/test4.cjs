// Group workflow: merge a player's copy, help, blank app copy. Works with any seed.
const {JSDOM}=require('jsdom'); const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'threads.html','utf8');
const store={}; let saved=[];
function mk(h,claude){return new JSDOM(h,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',beforeParse(w){
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>delete store[k]}});
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
  w.Element.prototype.scrollTo=function(){}; w.matchMedia=()=>({matches:false});
  if(claude) w.claude={use:n=>Promise.resolve(n==='artifact'?{publish:()=>Promise.resolve({})}:n==='downloads'?{save:r=>{saved.push(r);return Promise.resolve({})}}:n==='user'?{canEdit:()=>Promise.resolve(true)}:null)};}});}
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
const seed=JSON.parse(html.match(/<script type="application\/json" id="seed">([\s\S]*?)<\/script>/)[1]);
(async()=>{
  const S=seed.timelines[0], L0=S.lanes[0].id, L1=(S.lanes[1]||S.lanes[0]).id;
  const ev=S.events.find(e=>e.lane===L0), free=(lane)=>{for(let d=1;d<5000;d++) if(!S.events.some(e=>e.lane===lane&&e.day===d)) return d;};
  // a player's copy: one changed event, one new event, a new lane with an event, a day note, a new character, a private note, and a deletion
  const P=JSON.parse(JSON.stringify(S)); delete P.publishedAt;
  const pe=P.events.find(e=>e.id===ev.id); pe.beats=pe.beats.concat(['A new beat from a player']); pe.secret='PLAYER SECRET';
  const nd=free(L1); P.events.push({id:'pnew1',lane:L1,day:nd,title:'Player-added event',summary:'Something the DM missed',beats:[],quotes:[],status:'confirmed'});
  P.lanes.push({id:'lnew',name:'World events',color:'#6B7A3A',now:null}); P.events.push({id:'pnew2',lane:'lnew',day:2,title:'The comet',beats:[],quotes:[]});
  P.dayNotes={...P.dayNotes,'3':'A day note from a player'};
  P.characters=(P.characters||[]).concat([{id:'cpl',name:'Newcomer',memberships:[{lane:L1,from:nd,to:null,note:''}]}]);
  const deleted=P.events.find(e=>e.id!==ev.id&&e.lane===L0); P.events=P.events.filter(e=>e!==deleted);
  const file=JSON.stringify(Object.assign(P,{format:'threads-timeline',version:1}));

  let dom=mk(html,true), w=dom.window, d=w.document; await wait(60);
  const $=s=>d.querySelector(s), $$=s=>[...d.querySelectorAll(s)];
  // help
  ok(!!$('#helpBtn'),'How this works button in the bar');
  $('#helpBtn').click(); await wait(5);
  ok($('#dlg').hasAttribute('open')&&/Sending additions/.test($('#dlg').textContent)&&/Starting another campaign/.test($('#dlg').textContent),'help explains the group loop');
  ok(/that’s you/.test($('#dlg').textContent),'help tells the page keeper which part is theirs');
  $('#hClose').click(); await wait(5);
  // give the owner a private note on the changed event, to check it survives
  let WS={format:'threads-workspace',version:1,current:S.id,timelines:[Object.assign(JSON.parse(JSON.stringify(S)),{basedOn:S.publishedAt||''})]}; WS.timelines[0].events.find(e=>e.id===ev.id).secret='DM SECRET'; store['threads-workspace-v1']=JSON.stringify(WS);
  dom=mk(html,true); w=dom.window; d=w.document; await wait(60);
  const before=JSON.parse(store['threads-workspace-v1']).timelines.length;
  const evCount=$$('#tl .node').length;
  // import the player's file -> review, not a copy
  $('#impBtn').click(); await wait(5); $('#iText').value=file; $('#iGo').click(); await wait(20);
  ok(/Changes in/.test($('#dlg h2').textContent),'importing a copy of an existing timeline opens a review');
  const labels=$$('#mBox .mi').map(li=>li.textContent);
  ok(labels.some(t=>/Player-added event/.test(t))&&labels.some(t=>/The comet/.test(t))&&labels.some(t=>/New lane: World events/.test(t)),'review lists new events and the new lane');
  ok(labels.some(t=>t.includes(ev.title)&&/adds 1 beat/.test(t)),'review lists the changed event with what changed');
  ok(labels.some(t=>/Notes for/.test(t))&&labels.some(t=>/Character: Newcomer/.test(t)),'review lists day notes and new characters');
  ok(!labels.some(t=>t.includes(deleted.title)),'an event missing from their copy is not offered as a deletion');
  // dependency: unchecking the new lane unchecks its event
  const box=t=>$$('#mBox .mi').find(li=>t.test(li.textContent)).querySelector('input');
  const lb=box(/New lane: World events/); lb.checked=false; lb.dispatchEvent(new w.Event('change')); await wait(5);
  ok(!box(/The comet/).checked,'unchecking a new lane unchecks events on it');
  const cb=box(/The comet/); cb.checked=true; cb.dispatchEvent(new w.Event('change')); await wait(5);
  ok(box(/New lane: World events/).checked,'checking an event on a new lane checks the lane');
  // leave the day note out
  const dn=box(/Notes for/); dn.checked=false; dn.dispatchEvent(new w.Event('change'));
  $('#mGo').click(); await wait(20);
  const tl=()=>JSON.parse(store['threads-workspace-v1']).timelines.find(t=>t.id===S.id);
  await wait(500); let M=tl();
  ok(JSON.parse(store['threads-workspace-v1']).timelines.length===before,'merging adds no extra timeline');
  ok(M.events.some(e=>e.title==='Player-added event')&&M.events.some(e=>e.title==='The comet')&&M.lanes.some(l=>l.name==='World events'),'chosen additions are brought in');
  const me=M.events.find(e=>e.id===ev.id);
  ok(me.beats.includes('A new beat from a player')&&me.secret==='DM SECRET','changed event updated, keeper’s private note kept, player’s ignored');
  ok(M.events.some(e=>e.id===deleted.id),'nothing is deleted by a merge');
  ok(!M.dayNotes['3']||M.dayNotes['3']!=='A day note from a player','unchecked items are left out');
  ok(M.characters.some(c=>c.name==='Newcomer'),'new character brought in');
  ok($$('#tl .node').length===evCount+2,'timeline redraws with the merged events');
  // undo the whole merge in one step
  $('#editBtn').click(); await wait(5); $('#undoBtn').click(); await wait(520); M=tl();
  ok(!M.events.some(e=>e.title==='Player-added event')&&!M.lanes.some(l=>l.id==='lnew'),'one undo takes the whole merge back');
  // redo it fully, then importing the same file again finds nothing new except the note
  $('#impBtn').click(); await wait(5); $('#iText').value=file; $('#iGo').click(); await wait(20); $('#mAll').click(); $('#mGo').click(); await wait(20);
  $('#impBtn').click(); await wait(5); $('#iText').value=file; $('#iGo').click(); await wait(20);
  ok(/Nothing new/.test($('#dlg h2').textContent),'re-importing the same file says there is nothing new');
  $('#mCopy').click(); await wait(20);
  ok(/\(imported\)/.test($('h1').textContent),'can still add it as a separate copy');
  // a file from a copy (linked by origin) is recognized too
  const Q=JSON.parse(file); Q.id='someone-elses-copy'; Q.origin=S.id; Q.title='Their copy'; Q.dayNotes={'4':'Linked by origin'};
  $('#impBtn').click(); await wait(5); $('#iText').value=JSON.stringify(Q); $('#iGo').click(); await wait(20);
  ok(/Changes in “Their copy”/.test($('#dlg h2').textContent)&&/Linked by origin/.test($('#mBox').textContent),'a copy of a copy is matched by origin');
  $('#mCancel').click(); await wait(5);
  // unrelated timelines still import as new ones
  $('#impBtn').click(); await wait(5); $('#iText').value=JSON.stringify({title:'Another group',lanes:[{id:'a',name:'Heroes'}],events:[{lane:'a',day:1,title:'Start'}]}); $('#iGo').click(); await wait(20);
  ok($('h1').textContent==='Another group'&&!$('#dlg').hasAttribute('open'),'an unrelated file still imports as its own timeline');
  // blank app copy for another group
  $('#expBtn').click(); await wait(5); d.querySelector('input[name=xw][value=app]').checked=true; $('#xGo').click(); await wait(20);
  const app=saved.find(s=>s.filename==='threads.html');
  ok(app&&app.data.startsWith('<!doctype html>'),'export can save a blank copy of the app as threads.html');
  ok(app&&!app.data.includes(S.title)&&!app.data.includes('Player-added event'),'the blank copy carries none of this campaign');
  for(const k in store) delete store[k];
  const d2=mk(app.data,false).window.document; await wait(60);
  ok(d2.querySelector('h1').textContent==='Untitled campaign'&&!d2.querySelector('#pubBtn')&&!!d2.querySelector('#helpBtn'),'the blank copy boots on its own, with help and no publish');
  console.log('done');
})();
