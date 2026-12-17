// Welcome screen, version, guide and changelog links, credit. Works with any seed.
const {JSDOM}=require('jsdom'); const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'threads.html','utf8'); let store={};
function mk(){return new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',beforeParse(w){
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open'); this.dispatchEvent(new w.Event('close'));};
  w.Element.prototype.scrollTo=function(){}; w.Element.prototype.scrollIntoView=function(){}; w.matchMedia=()=>({matches:false});}});}
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
const GUIDE='https://github.com/XoYdiuM/dndthreads/blob/main/GUIDE.md', CHANGES='https://github.com/XoYdiuM/dndthreads/blob/main/CHANGELOG.md';
(async()=>{
  let dom=mk(), d=dom.window.document, $=s=>d.querySelector(s), $$=s=>[...d.querySelectorAll(s)]; await wait(60);
  const w=$('#welcome');
  ok(w&&w.hasAttribute('open'),'a first-time visitor sees the welcome screen');
  ok(!$('#dlg').hasAttribute('open'),'it’s separate from the page’s other dialogs');
  ok(new RegExp('You’re looking at '+$('h1').textContent.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).test(w.textContent),'it names the timeline on the page');
  ok(/Pick a day/.test(w.textContent)&&/Follow/.test(w.textContent)&&/Edit/.test(w.textContent),'it gives the three things to try');
  ok(!!$$('#welcome a').find(a=>a.href===GUIDE&&a.target==='_blank'),'it links to the full guide in a new tab');
  ok(/Threads \d+\.\d+\.\d+/.test(w.textContent)&&/Created by XoYdiuM with Claude/.test(w.textContent),'it shows the version and the credit');
  $('#wGo').click(); await wait(5);
  ok(!w.hasAttribute('open')&&store['threads-welcomed']==='1','Start exploring closes it and remembers');
  dom=mk(); d=dom.window.document; await wait(60);
  ok(!d.querySelector('#welcome').hasAttribute('open'),'it doesn’t come back on the next visit');
  // someone who used Threads before this screen existed isn't shown it
  store={'threads-workspace-v1':JSON.stringify({format:'threads-workspace',version:1,current:'x',timelines:[{id:'x',title:'Old notes',lanes:[{id:'a',name:'A'}],events:[]}]})};
  dom=mk(); d=dom.window.document; await wait(60);
  ok(!d.querySelector('#welcome').hasAttribute('open'),'people with notes already saved skip it');
  // closing with Escape counts too, and Start my own timeline opens New timeline
  store={}; dom=mk(); d=dom.window.document; await wait(60);
  d.querySelector('#welcome').close(); await wait(5); ok(store['threads-welcomed']==='1','closing it any other way also remembers');
  store={}; dom=mk(); d=dom.window.document; await wait(60);
  d.querySelector('#wNew').click(); await wait(5);
  ok(!d.querySelector('#welcome').hasAttribute('open')&&/New timeline/.test(d.querySelector('#dlg h2').textContent),'Start my own timeline goes straight to New timeline');
  // footer and help
  const cr=d.querySelector('#credit');
  ok(cr&&/Threads \d+\.\d+\.\d+/.test(cr.textContent)&&/Created by XoYdiuM with Claude/.test(cr.textContent),'the page footer shows the version and credit');
  const hrefs=[...cr.querySelectorAll('a')].map(a=>a.href);
  ok(hrefs.includes(GUIDE)&&hrefs.includes(CHANGES)&&hrefs.includes('https://github.com/XoYdiuM/dndthreads'),'with links to the guide, the changelog and the project');
  ok(!/·/.test(cr.textContent),'without middle-dot separators');
  d.querySelector('#dlg').close(); d.querySelector('#helpBtn').click(); await wait(5);
  ok([...d.querySelectorAll('#dlg a')].some(a=>a.href===GUIDE)&&/full guide/.test(d.querySelector('#dlg').textContent),'How this works links to the full guide');
  d.querySelector('#hWel').click(); await wait(5);
  ok(d.querySelector('#welcome').hasAttribute('open'),'and can show the welcome screen again');
  console.log('done');
})();
