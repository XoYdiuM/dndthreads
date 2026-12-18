// Comparing two copies of a timeline: the list of changes the review screen offers.
import { STATUS, clone, uid, sameJSON, clip } from './util.js';
import { fastSlots } from './flux.js';

export function diffTimelines(M,R){
  var items=[], dw=R.dayLabel||M.dayLabel||"Day", dwl=dw.toLowerCase();
  var mineLane={}; M.lanes.forEach(function(l){mineLane[l.id]=l;});
  var laneName=function(id){var l=mineLane[id]||R.lanes.filter(function(x){return x.id===id;})[0]; return l?l.name:"?";};
  var needLane=function(ids){return ids.filter(function(id,i){return !mineLane[id]&&ids.indexOf(id)===i;}).map(function(id){return "lane:"+id;});};
  var add=function(o){o.needs=o.needs||[]; items.push(o);};
  R.lanes.forEach(function(l){
    if(!mineLane[l.id]) add({key:"lane:"+l.id,group:"new",label:"New lane: "+l.name,apply:function(T){if(!T.lanes.some(function(x){return x.id===l.id;})) T.lanes.push({id:l.id,name:l.name,color:l.color,now:l.now,roster:l.roster});}});
    else if(l.now!=null&&l.now!==mineLane[l.id].now) add({key:"now:"+l.id,group:"changed",label:"Where "+l.name+" is now: "+dwl+" "+l.now,detail:"Yours: "+(mineLane[l.id].now==null?"not set":dwl+" "+mineLane[l.id].now),apply:function(T){var x=T.lanes.filter(function(y){return y.id===l.id;})[0]; if(x) x.now=l.now;}});
  });
  var F=[["title","title"],["where","place"],["status","status"],["summary","summary"],["notes","notes"]];
  R.events.forEach(function(e){
    var byId=M.events.filter(function(x){return x.id===e.id;})[0], m=byId||M.events.filter(function(x){return x.lane===e.lane&&x.day===e.day&&(x.sub||1)===(e.sub||1);})[0];
    var where=dw+" "+e.day+", "+laneName(e.lane)+": "+e.title;
    if(!m){ add({key:"ev:"+e.id,group:"new",label:where,detail:clip(e.summary||e.beats.join(". "),160),needs:needLane([e.lane]),
      apply:function(T){ if((e.sub||1)>fastSlots(T,e.lane,e.day)||T.events.some(function(x){return x.lane===e.lane&&x.day===e.day&&(x.sub||1)===(e.sub||1);})) return false; var c=clone(e); c.secret=""; if(T.events.some(function(x){return x.id===c.id;})) c.id=uid("e"); T.events.push(c); }}); return; }
    var what=[], show=[], moved=(m.lane!==e.lane||m.day!==e.day||(m.sub||1)!==(e.sub||1));
    F.forEach(function(f){ if(e[f[0]]!==m[f[0]]&&(e[f[0]]||f[0]!=="notes"||m[f[0]])){ what.push(f[1]+" changed"); if(f[0]!=="status"&&e[f[0]]) show.push(f[1].charAt(0).toUpperCase()+f[1].slice(1)+": "+clip(e[f[0]],300)); else if(f[0]==="status") show.push("Status: "+STATUS[e.status].label); } });
    if(!sameJSON(e.beats,m.beats)){ var newB=e.beats.filter(function(b){return m.beats.indexOf(b)<0;}), gone=m.beats.filter(function(b){return e.beats.indexOf(b)<0;});
      what.push(newB.length&&!gone.length?("adds "+newB.length+" beat"+(newB.length>1?"s":"")):"beats changed"); newB.forEach(function(b){show.push("+ "+clip(b,200));}); }
    if(!sameJSON(e.quotes,m.quotes)){ var key=function(q){return q.who+"|"+q.text;}, mk=m.quotes.map(key), nq=e.quotes.filter(function(q){return mk.indexOf(key(q))<0;}), ek=e.quotes.map(key), gq=m.quotes.filter(function(q){return ek.indexOf(key(q))<0;});
      what.push(nq.length&&!gq.length?("adds "+nq.length+" quote"+(nq.length>1?"s":"")):"quotes changed"); nq.forEach(function(q){show.push("“"+clip(q.text,200)+"”"+(q.who?" "+q.who:""));}); }
    var blocked=false;
    if(moved&&byId){ var occ=M.events.filter(function(x){return x!==m&&x.lane===e.lane&&x.day===e.day&&(x.sub||1)===(e.sub||1);})[0]; if(occ) blocked=true; what.unshift("moved from "+dwl+" "+m.day+(m.lane!==e.lane?" on "+laneName(m.lane):"")); }
    if(!what.length) return;
    add({key:"ev:"+m.id,group:"changed",label:where,detail:what.join(", "),show:show,blocked:blocked&&("Can’t move it: you already have an event there."),needs:needLane([e.lane]),
      apply:function(T){ var x=T.events.filter(function(y){return y.id===m.id;})[0]; if(!x) return false; if(moved&&((e.sub||1)>fastSlots(T,e.lane,e.day)||T.events.some(function(y){return y!==x&&y.lane===e.lane&&y.day===e.day&&(y.sub||1)===(e.sub||1);}))) return false;
        ["lane","day","title","where","status","summary","notes"].forEach(function(f){x[f]=e[f];}); if(e.sub) x.sub=e.sub; else delete x.sub; x.beats=e.beats.slice(); x.quotes=clone(e.quotes); }});
  });
  var xl=function(c){return laneName(c.from.lane)+" "+c.from.day+" to "+laneName(c.to.lane)+" "+c.to.day;};
  R.crossings.forEach(function(c){
    var m=M.crossings.filter(function(x){return x.id===c.id;})[0]||M.crossings.filter(function(x){return sameJSON(x.from,c.from)&&sameJSON(x.to,c.to);})[0];
    if(!m) add({key:"x:"+c.id,group:"new",label:"Connection, "+xl(c),detail:clip(c.text,160),needs:needLane([c.from.lane,c.to.lane]),apply:function(T){var k=clone(c); if(T.crossings.some(function(y){return y.id===k.id;})) k.id=uid("x"); T.crossings.push(k);}});
    else if(!sameJSON([m.from,m.to,m.text],[c.from,c.to,c.text])) add({key:"x:"+m.id,group:"changed",label:"Connection, "+xl(c),detail:clip(c.text,160),needs:needLane([c.from.lane,c.to.lane]),apply:function(T){var y=T.crossings.filter(function(z){return z.id===m.id;})[0]; if(!y) return false; y.from=clone(c.from); y.to=clone(c.to); y.text=c.text;}});
  });
  R.spans.forEach(function(s){
    var m=M.spans.filter(function(x){return x.id===s.id;})[0]||M.spans.filter(function(x){return x.lane===s.lane&&x.from===s.from&&x.to===s.to;})[0];
    var lab="Span on "+laneName(s.lane)+", "+dwl+"s "+s.from+" to "+s.to+(s.label?": "+s.label:"")+(s.flux?(", time runs "+(s.flux.mode==="fast"?"faster":"slower")):"");
    if(!m) add({key:"s:"+s.id,group:"new",label:lab,needs:needLane([s.lane]),apply:function(T){var k=clone(s); if(T.spans.some(function(y){return y.id===k.id;})) k.id=uid("s"); T.spans.push(k);}});
    else if(!sameJSON([m.lane,m.from,m.to,m.label,m.color,m.flux],[s.lane,s.from,s.to,s.label,s.color,s.flux])) add({key:"s:"+m.id,group:"changed",label:lab,needs:needLane([s.lane]),apply:function(T){var y=T.spans.filter(function(z){return z.id===m.id;})[0]; if(!y) return false; var keep=clone(y); y.lane=s.lane; y.from=s.from; y.to=s.to; y.label=s.label; y.color=s.color; y.flux=s.flux?clone(s.flux):null;
      if(T.events.some(function(ev){return ev.sub&&ev.sub>fastSlots(T,ev.lane,ev.day);})){Object.keys(keep).forEach(function(k){y[k]=keep[k];}); return false;}}});
  });
  Object.keys(R.dayNotes).forEach(function(k){ var v=R.dayNotes[k], mv=M.dayNotes[k]; if(v===mv) return;
    add({key:"dn:"+k,group:mv?"changed":"new",label:"Notes for "+dwl+" "+k,detail:clip(v,200),apply:function(T){T.dayNotes[k]=v;}}); });
  var stints=function(c){return c.memberships.slice().sort(function(a,b){return a.from-b.from;}).map(function(m){var n=laneName(m.lane); return m.to==null?(n+" from "+dwl+" "+m.from):(m.from===m.to?(n+" on "+dwl+" "+m.from):(n+", "+dwl+"s "+m.from+" to "+m.to))+(m.note?" ("+m.note+")":"");}).join(", then ");};
  R.characters.forEach(function(c){
    var m=M.characters.filter(function(x){return x.id===c.id;})[0]||M.characters.filter(function(x){return x.name.toLowerCase()===c.name.toLowerCase();})[0];
    var lanes=c.memberships.map(function(x){return x.lane;});
    if(!m) add({key:"c:"+c.id,group:"new",label:"Character: "+c.name,detail:stints(c)?"With "+stints(c):"",needs:needLane(lanes),apply:function(T){var k=clone(c); if(T.characters.some(function(y){return y.id===k.id;})) k.id=uid("c"); T.characters.push(k);}});
    else if(!sameJSON(c.memberships,m.memberships)||c.name!==m.name) add({key:"c:"+m.id,group:"changed",label:"Character: "+c.name,detail:"With "+stints(c),needs:needLane(lanes),apply:function(T){var y=T.characters.filter(function(z){return z.id===m.id;})[0]; if(!y) return false; y.name=c.name; y.memberships=clone(c.memberships);}});
  });
  // an event placed within a stretched day needs the span that stretches it
  items.forEach(function(it){ if(it.key.indexOf("ev:")) return; var e=R.events.filter(function(x){return "ev:"+x.id===it.key;})[0]||R.events.filter(function(x){return M.events.some(function(m){return "ev:"+m.id===it.key&&m.id===x.id;});})[0];
    if(!e||!e.sub) return; R.spans.forEach(function(s){ if(s.flux&&s.flux.mode==="fast"&&s.lane===e.lane&&s.from<=e.day&&e.day<=s.to){ var k=items.filter(function(o){return o.key==="s:"+s.id||(o.key.indexOf("s:")===0&&M.spans.some(function(ms){return "s:"+ms.id===o.key&&(ms.id===s.id||(ms.lane===s.lane&&ms.from===s.from&&ms.to===s.to));}));})[0]; if(k&&it.needs.indexOf(k.key)<0) it.needs.push(k.key);} }); });
  return items;
}
