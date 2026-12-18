// The timeline document: blank timelines, normalize (cleans any imported file), day count, private notes.
import { PALETTE, STATUS, uid, now, hex, num, str, clone } from './util.js';
import { parseFlux, fastSlots, blockOf } from './flux.js';

export function blankTimeline(title){
  return {format:"threads-timeline",version:1,id:uid("tl"),title:title||"Untitled campaign",subtitle:"",dayLabel:"Day",dayCount:10,updated:now(),
    lanes:[{id:uid("l"),name:"Party",color:PALETTE[0],now:null,roster:true},{id:uid("l"),name:"World events",color:PALETTE[3],now:null,roster:false}],
    events:[],crossings:[],spans:[],dayNotes:{},characters:[]};
}
export function normalize(raw){
  var t=blankTimeline();
  raw=raw||{};
  t.id=str(raw.id,80)||t.id; t.title=str(raw.title,200)||"Untitled campaign"; t.subtitle=str(raw.subtitle,600);
  t.dayLabel=str(raw.dayLabel,30)||"Day"; t.updated=str(raw.updated,40)||now();
  if(raw.publishedAt) t.publishedAt=str(raw.publishedAt,40);
  if(raw.basedOn) t.basedOn=str(raw.basedOn,40);
  if(raw.origin) t.origin=str(raw.origin,80);
  var lanes=Array.isArray(raw.lanes)?raw.lanes:[];
  t.lanes=lanes.slice(0,40).map(function(l,i){return {id:str(l.id,60)||uid("l"),name:str(l.name,80)||("Lane "+(i+1)),color:hex(l.color,i),now:(l.now==null||l.now==="")?null:num(l.now,null),roster:l.roster!==false};});
  if(!t.lanes.length) t.lanes=blankTimeline().lanes;
  var ids={}; t.lanes.forEach(function(l){ids[l.id]=1;});
  var seen={};
  t.events=(Array.isArray(raw.events)?raw.events:[]).slice(0,5000).filter(function(e){return e&&ids[e.lane]&&num(e.day,0)>0;}).map(function(e){
    return {id:str(e.id,60)||uid("e"),lane:e.lane,day:num(e.day,1),title:str(e.title,200)||"Untitled",where:str(e.where,200),
      status:STATUS[e.status]?e.status:"confirmed",summary:str(e.summary,6000),
      beats:(Array.isArray(e.beats)?e.beats:[]).map(function(b){return str(b,600).trim();}).filter(Boolean).slice(0,80),
      quotes:(Array.isArray(e.quotes)?e.quotes:[]).map(function(q){return {who:str(q&&q.who,120),text:str(q&&q.text,1200)};}).filter(function(q){return q.text;}).slice(0,30),
      notes:str(e.notes,2000),secret:str(e.secret,6000),sub:num(e.sub,0)>1?Math.min(99,num(e.sub,0)):undefined};
  });
  t.crossings=(Array.isArray(raw.crossings)?raw.crossings:[]).slice(0,500).filter(function(c){return c&&c.from&&c.to&&ids[c.from.lane]&&ids[c.to.lane];}).map(function(c){
    return {id:str(c.id,60)||uid("x"),from:{lane:c.from.lane,day:num(c.from.day,1)},to:{lane:c.to.lane,day:num(c.to.day,1)},text:str(c.text,600)};});
  t.spans=(Array.isArray(raw.spans)?raw.spans:[]).slice(0,200).filter(function(s){return s&&ids[s.lane];}).map(function(s,i){
    var a=num(s.from,1),b=num(s.to,a); return {id:str(s.id,60)||uid("s"),lane:s.lane,from:Math.min(a,b),to:Math.max(a,b),label:str(s.label,80),color:hex(s.color,4+i),flux:parseFlux(s.flux)};});
  t.events.forEach(function(e){ if(!e.sub||e.sub>fastSlots(t,e.lane,e.day)) delete e.sub; var b=blockOf(t,e.lane,e.day); if(b) e.day=b.start; });
  t.events=t.events.filter(function(e){var k=e.lane+"|"+e.day+"|"+(e.sub||1); if(seen[k]) return false; seen[k]=1; return true;});
  t.dayNotes={}; if(raw.dayNotes&&typeof raw.dayNotes==="object") Object.keys(raw.dayNotes).slice(0,2000).forEach(function(k){var v=str(raw.dayNotes[k],4000); if(v&&num(k,0)>0) t.dayNotes[num(k,1)]=v;});
  var chars=Array.isArray(raw.characters)?raw.characters:null;
  if(!chars){ chars=[]; lanes.forEach(function(l,i){ var lid=t.lanes[i]&&t.lanes[i].id, first=null;
      t.events.forEach(function(e){ if(e.lane===lid&&(first==null||e.day<first)) first=e.day; });
      (Array.isArray(l.cast)?l.cast:[]).forEach(function(n){ n=str(n,80).trim(); if(n&&lid) chars.push({name:n,memberships:[{lane:lid,from:first||1,to:null}]}); }); }); }
  t.characters=chars.slice(0,500).map(function(c){ return {id:str(c&&c.id,60)||uid("c"),name:str(c&&c.name,80).trim(),
      memberships:(Array.isArray(c&&c.memberships)?c.memberships:[]).filter(function(m){return m&&ids[m.lane];}).slice(0,40).map(function(m){
        var a=Math.max(1,num(m.from,1)), b=(m.to==null||m.to==="")?null:Math.max(a,num(m.to,a)); return {lane:m.lane,from:a,to:b,note:str(m.note,120)};})};
    }).filter(function(c){return c.name;});
  var maxDay=1; t.events.forEach(function(e){maxDay=Math.max(maxDay,e.day);}); t.spans.forEach(function(s){maxDay=Math.max(maxDay,s.to);});
  t.characters.forEach(function(c){c.memberships.forEach(function(m){maxDay=Math.max(maxDay,m.to||m.from);});});
  t.dayCount=Math.min(2000,Math.max(num(raw.dayCount,10),maxDay,1));
  return t;
}
export function fitDayCount(T){var mx=T.dayCount; T.events.forEach(function(e){mx=Math.max(mx,e.day);}); T.spans.forEach(function(s){mx=Math.max(mx,s.to);}); T.crossings.forEach(function(c){mx=Math.max(mx,c.from.day,c.to.day);});
  T.characters.forEach(function(c){c.memberships.forEach(function(m){mx=Math.max(mx,m.to||m.from);});}); T.lanes.forEach(function(l){if(l.now!=null) mx=Math.max(mx,l.now);}); Object.keys(T.dayNotes).forEach(function(k){mx=Math.max(mx,+k);}); T.dayCount=Math.min(2000,mx);}
export function stripSecrets(t){var c=clone(t); c.events.forEach(function(e){e.secret="";}); return c;}
