// Who's where, round 3: joins/rejoins, same-day moves and undoing them, stays after all, adding many,
// "been there all along", editing a stint's dates, and selecting events/days in edit mode. Builds its own timeline.
const {JSDOM}=require('jsdom'); const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'threads.html','utf8'); const store={};
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',beforeParse(w){
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
  w.Element.prototype.scrollTo=function(){}; w.Element.prototype.scrollIntoView=function(){}; w.matchMedia=()=>({matches:false});}});
const w=dom.window,d=w.document,$=s=>d.querySelector(s),$$=s=>[...d.querySelectorAll(s)];
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
const flush=()=>wait(480); const tl=()=>JSON.parse(store['threads-workspace-v1']).timelines.find(t=>t.title==='Roster test');
const st=n=>{const c=tl().characters.find(c=>c.name===n); return c?c.memberships.map(m=>m.lane+m.from+'-'+(m.to==null?'':m.to)).join(' '):'none';};
const pick=async n=>{$$('#tl .colhit')[n-1].dispatchEvent(new w.Event('click',{bubbles:true})); await wait(5);};
const li=name=>{const x=$$('.roster li').find(l=>l.textContent.startsWith(name+':')); return x?x.textContent:'';};
const inEdit=()=>!!$('#settingsBox details');
const edit=async()=>{ if(!inEdit()){ $('#editBtn').click(); await wait(5);} };
const view=async n=>{ if(inEdit()){ $('#editBtn').click(); await wait(5);} await pick(n); return {P:li('Pines'),Q:li('Quays')}; };
const chip=(lane,name,dep)=>{const b=$$('#rosterEd .rost').find(x=>x.dataset.rl===lane); return b&&[...b.querySelectorAll(dep?'.dep .pchip':'.pchip')].find(c=>c.firstChild.textContent===name);};
const person=async(lane,name,dep)=>{chip(lane,name,dep).click(); await wait(5);};
(async()=>{ await wait(60);
  const ev=[]; for(let n=1;n<=10;n++){ev.push({lane:'P',day:n,title:'P'+n}); ev.push({lane:'Q',day:n,title:'Q'+n});}
  const file={title:'Roster test',dayCount:10,lanes:[{id:'P',name:'Pines'},{id:'Q',name:'Quays'},{id:'R',name:'Rest',now:5}],events:ev.concat([{lane:'R',day:1,title:'R1'}]),
    characters:[{name:'Ann',memberships:[{lane:'P',from:1,to:null}]},{name:'Ben',memberships:[{lane:'P',from:1,to:4},{lane:'Q',from:5,to:null}]},
      {name:'Cal',memberships:[{lane:'P',from:1,to:3},{lane:'P',from:6,to:null}]},{name:'Eve',memberships:[{lane:'P',from:1,to:5,note:'wounded'},{lane:'P',from:6,to:null}]},
      {name:'Ron',memberships:[{lane:'R',from:1,to:null}]}]};
  $('#impBtn').click(); await wait(5); $('#iText').value=JSON.stringify(file); $('#iGo').click(); await wait(20);
  // --- joins, rejoins, and not-joins
  let v=await view(1); ok(!/joins/.test(v.P+v.Q),'nobody “joins” on the day a lane begins');
  v=await view(5); ok(/Ben \(joins from Pines\)/.test(v.Q),'moving to a new lane is a join, from the old one: '+v.Q);
  v=await view(4); ok(/Departs: Ben \(to Quays\)/.test(v.P),'and the old lane shows the departure the day before');
  v=await view(6); ok(/Cal \(rejoins\)/.test(v.P),'coming back after a gap is a rejoin: '+v.P);
  ok(/Eve/.test(v.P)&&!/Eve \(/.test(v.P),'someone with the lane the day before isn’t marked as joining');
  // --- same-day move, then back again
  await edit(); await pick(7);
  await person('P','Ann'); $('#pmLane').value='Q'; $('#pmMove').click(); await wait(5); await flush();
  ok(st('Ann')==='P1-7 Q7-','a move happens on the day: '+st('Ann'));
  v=await view(7); ok(/Departs: Ann \(to Quays\)/.test(v.P)&&/Ann \(joins from Pines\)/.test(v.Q),'both lanes show the same-day move');
  await edit(); await pick(7);
  await person('Q','Ann'); $('#pmLane').value='P'; $('#pmMove').click(); await wait(5); await flush();
  ok(st('Ann')==='P1-','moving her straight back undoes the move: '+st('Ann'));
  // --- stays after all
  await person('P','Ann'); $('#pmLane').value='Q'; $('#pmMove').click(); await wait(5); await flush();
  await person('P','Ann',true); ok(!!$('#pmStay'),'a departing person offers “Stays after all”');
  $('#pmStay').click(); await wait(5); await flush();
  ok(st('Ann')==='P1-'&&/doesn’t join Quays/.test($('#status').textContent),'stays after all cancels the move too: '+st('Ann'));
  await pick(4); await person('P','Ben',true); $('#pmStay').click(); await wait(5); await flush();
  ok(st('Ben')==='P1-','it also cancels an overnight move: '+st('Ben'));
  $('#undoBtn').click(); await wait(5); await flush(); ok(st('Ben')==='P1-4 Q5-','and undo brings it back');
  // --- adding many to one lane
  await pick(7); $('#rAddLane').value='Q'; $('#rAddLane').dispatchEvent(new w.Event('change'));
  $('#rAddName').value='Fay'; $('#rAddGo').click(); await wait(5);
  ok($('#rAddLane').value==='Q'&&d.activeElement===$('#rAddName'),'after adding, the lane choice stays and the name box is ready');
  $('#rAddName').value='Gus'; $('#rAddGo').click(); await wait(5); await flush();
  ok(st('Fay')==='Q7-'&&st('Gus')==='Q7-','so several people can be added to the same lane in a row');
  // --- been there all along
  $('#rAddName').value='Hal'; $('#rAddFrom').value='1'; $('#rAddGo').click(); await wait(5); await flush();
  ok(st('Hal')==='Q1-','“from day 1” adds someone who’s been there all along');
  v=await view(7); ok(/Hal/.test(v.Q)&&!/Hal \(/.test(v.Q)&&/Fay \(joins\)/.test(v.Q),'they aren’t marked as joining, while newcomers are');
  await edit(); await pick(7);
  $('#rAddName').value='Ann'; $('#rAddFrom').value='2'; $('#rAddGo').click(); await wait(5);
  ok(st('Ann')==='P1-'&&/Ann was with Pines on day 2/.test($('#status').textContent),'it won’t overlap them with another lane, and says why');
  // --- editing a stint's dates in place
  await person('Q','Fay'); $('#pmFrom').value='3'; $('#pmSave').click(); await wait(5); await flush();
  ok(st('Fay')==='Q3-','the person window edits that stint’s dates');
  await person('Q','Fay'); $('#pmTo').value='2'; $('#pmSave').click(); await wait(5);
  ok(!$('#pmErr').hidden&&st('Fay')==='Q3-','and won’t accept an end before the start'); $('#pmClose').click(); await wait(5);
  // --- "now at" note
  await pick(8); ok(/Rest is “now at” day 5/.test($('#rosterEd').textContent),'a lane past its “now at” day explains why its list is empty');
  // --- selecting events and days in edit mode
  const node=$$('#tl .node').find(g=>/^Day 9, Pines/.test(g.getAttribute('aria-label')));
  node.dispatchEvent(new w.Event('click',{bubbles:true})); await wait(5);
  ok($('#panel h2').textContent==='Day 9'&&!!$('#rosterEd'),'clicking an event in edit mode selects its day and keeps who’s where in view');
  ok(!!$('.laneblk.pick .btn.hi[data-edit]')&&/Edit “P9”/.test($('.laneblk.pick').textContent),'and highlights that event in its lane block');
  $$('#tl .node').find(g=>/^Day 9, Pines/.test(g.getAttribute('aria-label'))).dispatchEvent(new w.Event('dblclick',{bubbles:true})); await wait(5);
  ok($('#panel h2').textContent==='Editing','double-clicking it opens the editor'); $('#edDone').click(); await wait(5);
  const css=[...d.styleSheets].map(s=>[...s.cssRules].map(r=>r.cssText).join('\n')).join('\n');
  ok(/#tl \.dayn[^{]*\{[^}]*pointer-events: none/.test(css)&&/#tl \.spanr/.test(css),'day numbers and span shading let clicks through to the day');
  console.log('done');
})();
