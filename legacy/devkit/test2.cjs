const {JSDOM}=require('jsdom'); const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'threads.html','utf8');
const store={}; let published=null;
function mk(h,claude){return new JSDOM(h,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',beforeParse(w){
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
  w.Element.prototype.scrollTo=function(){}; w.matchMedia=()=>({matches:false});
  if(claude) w.claude={use:n=>Promise.resolve(n==='artifact'?{publish:x=>{published=x;return Promise.resolve({})}}:n==='user'?{canEdit:()=>Promise.resolve(claude==='owner')}:null)};}});}
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
(async()=>{
  // Player opens v1, edits their own copy
  let p=mk(html,'player'); await wait(60); let d=p.window.document;
  ok(!d.querySelector('#pubBtn'),'player without edit rights sees no publish button');
  d.querySelector('#editBtn').click(); await wait(5);
  const t=d.querySelector('#setTitle'); t.dispatchEvent(new p.window.Event('focus')); t.value='My notes on the campaign'; t.dispatchEvent(new p.window.Event('input')); await wait(500);
  const playerStore=JSON.stringify(store);
  // Owner (separate browser) publishes v2
  for(const k in store) delete store[k];
  let o=mk(html,'owner'); await wait(60); let od=o.window.document;
  od.querySelector('#pubBtn').click(); await wait(5); od.querySelector('#pGo').click(); await wait(20);
  const ownerStore=JSON.stringify(store);
  // Owner reloads the published page: no nag
  let o2=mk(published,'owner'); await wait(60);
  ok(!o2.window.document.querySelector('#notices .notice'),'owner is not nagged about their own publish');
  // Player comes back to the new version with their old copy
  for(const k in store) delete store[k]; Object.assign(store,JSON.parse(playerStore));
  let p2=mk(published,'player'); await wait(60); let pd=p2.window.document;
  ok(pd.querySelector('h1').textContent==='My notes on the campaign','player keeps their own edits');
  ok(/newer version/.test(pd.querySelector('#notices').textContent),'player is offered the newer published version');
  pd.querySelector('[data-both]').click(); await wait(30);
  ok(/\(published\)/.test(pd.querySelector('h1').textContent),'player can load it as a separate copy');
  ok(pd.querySelectorAll('#tlSel option').length===3,'both versions now in their list');
  console.log('done');
})();
