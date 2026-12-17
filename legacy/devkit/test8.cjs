// Day summary: events fold to lane, title, place and summary; details open on demand. Builds its own timeline.
const {JSDOM}=require('jsdom'); const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'threads.html','utf8'); const store={};
function mk(){return new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',beforeParse(w){
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
  w.Element.prototype.scrollTo=function(){}; w.Element.prototype.scrollIntoView=function(){}; w.matchMedia=()=>({matches:false});}});}
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
(async()=>{
  let dom=mk(), w=dom.window, d=w.document, $=s=>d.querySelector(s), $$=s=>[...d.querySelectorAll(s)]; await wait(60);
  const pick=async n=>{$$('#tl .colhit')[n-1].dispatchEvent(new w.Event('click',{bubbles:true})); await wait(5);};
  const file={title:'Fold test',dayCount:4,lanes:[{id:'A',name:'Ashfolk'},{id:'B',name:'Brineborn'}],
    events:[{lane:'A',day:2,title:'The bell tower',where:'Old Hollin',summary:'The party climbs the tower.',beats:['Mira finds the rope','Tobin rings the bell'],quotes:[{who:'Mira',text:'Up we go.'}],notes:'Session 4'},
            {lane:'B',day:2,title:'Low tide',where:'The flats',summary:'The Brineborn wait out the tide.'},
            {lane:'A',day:3,title:'Aftermath',summary:'Quiet.',beats:['Counting coins']}]};
  $('#impBtn').click(); await wait(5); $('#iText').value=JSON.stringify(file); $('#iGo').click(); await wait(20);
  await pick(2);
  const f=$('#panel details.fold');
  ok(!!f&&!f.open,'an event with details starts folded');
  const s=f.querySelector('summary').textContent;
  ok(/Ashfolk/.test(s)&&/The bell tower/.test(s)&&/Old Hollin/.test(s)&&/The party climbs the tower\./.test(s),'folded, it still shows lane, title, place and summary');
  ok(!/Mira finds the rope/.test(s)&&!/Up we go/.test(s),'but not the beats or quotes');
  ok(/Show 2 beats, 1 quote, notes/.test(s),'it says what’s inside: '+f.querySelector('.more .show').textContent);
  ok($$('#panel article.event').length===1&&/Low tide/.test($('#panel article.event').textContent),'an event with nothing more stays plain');
  f.open=true; f.dispatchEvent(new w.Event('toggle')); await wait(5);
  await pick(3); await pick(2);
  ok($('#panel details.fold').open,'an event you opened stays open when you come back to the day');
  ok(/Show all details/.test($('#foldAll').textContent),'there’s a Show all details switch');
  $('#foldAll').click(); await wait(5);
  ok($$('#panel details.fold').every(x=>x.open)&&/Hide all details/.test($('#foldAll').textContent),'which opens every event');
  await pick(3); ok($('#panel details.fold').open,'and stays on for other days');
  // remembered on this device
  dom=mk(); w=dom.window; d=w.document; await wait(60);
  const $2=s=>d.querySelector(s), $$2=s=>[...d.querySelectorAll(s)];
  $$2('#tl .colhit')[2].dispatchEvent(new w.Event('click',{bubbles:true})); await wait(5);
  ok($2('#panel details.fold')&&$2('#panel details.fold').open,'the choice is remembered next visit');
  $2('#foldAll').click(); await wait(5); ok(!$2('#panel details.fold').open,'Hide all details folds them again');
  // follow opens an event when the name is only inside
  const fo=$2('#fol'); $$2('#tl .colhit')[1].dispatchEvent(new w.Event('click',{bubbles:true})); await wait(5);
  fo.value='Tobin'; fo.dispatchEvent(new w.Event('input')); await wait(300);
  const tf=$$2('#panel details.fold').find(x=>/The bell tower/.test(x.textContent));
  ok(tf&&tf.open&&/Tobin is mentioned inside/.test(tf.querySelector('summary').textContent),'following a name found only in the details opens that event and says why');
  fo.value=''; fo.dispatchEvent(new w.Event('input')); await wait(300);
  // editor preview is never folded
  $2('#editBtn').click(); await wait(5); $$2('#panel [data-edit]')[0].click(); await wait(5);
  ok(!$2('#edPrev details')&&/Mira finds the rope/.test($2('#edPrev').textContent),'the editor’s preview always shows everything');
  console.log('done');
})();
