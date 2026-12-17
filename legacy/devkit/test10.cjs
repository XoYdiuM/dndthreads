// Self-hosted pages: Export saves a real file through the browser. Works with any seed.
const {JSDOM}=require('jsdom'); const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'threads.html','utf8');
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
function mk(opts){ const store={'threads-welcomed':'1'}, saves=[];
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://threads.example.org/',beforeParse(w){
    Object.defineProperty(w,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)}}});
    w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
    w.Element.prototype.scrollTo=function(){}; w.Element.prototype.scrollIntoView=function(){}; w.matchMedia=()=>({matches:false});
    if(opts.blob){ const blobs={}; let n=0;
      w.URL.createObjectURL=b=>{const u='blob:x/'+(++n); blobs[u]=b; return u;}; w.URL.revokeObjectURL=()=>{};
      w.HTMLAnchorElement.prototype.click=function(){ if(this.download) saves.push({name:this.download,blob:blobs[this.href],inPage:w.document.body.contains(this)}); }; }
    if(opts.claude) w.claude={use:()=>Promise.resolve(null)};
    if(opts.picker){ w.showSaveFilePicker=o=>{ saves.picks=(saves.picks||[]).concat([o]);
      if(opts.picker==='cancel') return Promise.reject(Object.assign(new Error('x'),{name:'AbortError'}));
      if(opts.picker==='blocked') return Promise.reject(Object.assign(new Error('x'),{name:'SecurityError'}));
      return Promise.resolve({name:o.suggestedName,createWritable:()=>Promise.resolve({write:t=>{saves.written=t;},close:()=>{saves.closed=true;}})}); }; }
  }}); return {dom,saves}; }
(async()=>{
  let {dom,saves}=mk({blob:true}), d=dom.window.document, $=s=>d.querySelector(s); await wait(60);
  $('#expBtn').click(); await wait(5); $('#xGo').click(); await wait(10);
  const s=saves[0];
  ok(s&&/\.json$/.test(s.name)&&s.inPage,'on a self-hosted page, Export saves a .json file through the browser');
  const txt=s?await new Promise(r=>{const fr=new dom.window.FileReader(); fr.onload=()=>r(fr.result); fr.readAsText(s.blob);}):''; let parsed=null; try{parsed=JSON.parse(txt);}catch(e){}
  ok(parsed&&parsed.format==='threads-timeline'&&Array.isArray(parsed.lanes),'the file holds the timeline');
  ok(s&&/application\/json/.test(s.blob.type),'saved as JSON');
  ok(!$('#dlg').hasAttribute('open')&&/Downloaded .*\.json/.test($('#status').textContent)&&!$('#xTxt'),'no wall of text: the dialog closes and says where it went');
  $('#expBtn').click(); await wait(5); d.querySelector('input[name=xw][value=app]').checked=true; $('#xGo').click(); await wait(10);
  ok(saves[1]&&saves[1].name==='threads.html'&&/text\/html/.test(saves[1].blob.type),'the blank copy of the app saves as an .html file');
  // a browser that can't do this still gets the text
  ({dom,saves}=mk({blob:false})); d=dom.window.document; await wait(60);
  d.querySelector('#expBtn').click(); await wait(5); d.querySelector('#xGo').click(); await wait(10);
  ok(!!d.querySelector('#xTxt'),'if the browser can’t save files, the text is shown to copy');
  // on claude.ai, links can't download, so without the downloads capability it shows text
  ({dom,saves}=mk({blob:true,claude:true})); d=dom.window.document; await wait(60);
  d.querySelector('#expBtn').click(); await wait(5); d.querySelector('#xGo').click(); await wait(10);
  ok(!saves.length&&!!d.querySelector('#xTxt'),'on claude.ai it doesn’t try a browser download');
  ok(/Threads 1\.0\.2/.test(d.querySelector('#credit').textContent),'version is 1.0.2');
  // Save as (Chrome/Edge on a computer)
  ({dom,saves}=mk({blob:true,picker:'ok'})); d=dom.window.document; await wait(60);
  d.querySelector('#expBtn').click(); await wait(5);
  ok(d.querySelector('#xGo').textContent==='Save as…','where the browser allows it, the button says Save as…');
  d.querySelector('#xGo').click(); await wait(10);
  const pk=(saves.picks||[])[0];
  ok(pk&&/\.json$/.test(pk.suggestedName)&&pk.id==='threads-export'&&pk.types[0].accept['application/json'][0]==='.json','it opens a Save as window with the usual file name, so the old file can be replaced');
  let w2=null; try{w2=JSON.parse(saves.written);}catch(e){}
  ok(w2&&w2.format==='threads-timeline'&&saves.closed,'and writes the timeline to the chosen file');
  ok(!d.querySelector('#dlg').hasAttribute('open')&&/^Saved .*\.json$/.test(d.querySelector('#status').textContent)&&!saves.length,'without also downloading a copy');
  ({dom,saves}=mk({blob:true,picker:'cancel'})); d=dom.window.document; await wait(60);
  d.querySelector('#expBtn').click(); await wait(5); d.querySelector('#xGo').click(); await wait(10);
  ok(d.querySelector('#dlg').hasAttribute('open')&&!saves.length&&!d.querySelector('#xTxt'),'cancelling Save as just leaves the Export box open');
  ({dom,saves}=mk({blob:true,picker:'blocked'})); d=dom.window.document; await wait(60);
  d.querySelector('#expBtn').click(); await wait(5); d.querySelector('#xGo').click(); await wait(10);
  ok(saves.length===1&&/\.json$/.test(saves[0].name),'if Save as isn’t allowed, it downloads the file instead');
  console.log('done');
})();
