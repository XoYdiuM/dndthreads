// Characters and their stints: who is with which lane on which day, and moving people between lanes.
export function laneById(t,id){return t.lanes.filter(function(l){return l.id===id;})[0];}
export function lastEventDay(t,lid){var m=0; t.events.forEach(function(e){if(e.lane===lid&&e.day>m) m=e.day;}); return m;}
export function memberEnd(t,m){ if(m.to!=null) return Math.min(m.to,t.dayCount); var l=laneById(t,m.lane), e=(l&&l.now!=null&&l.now>=m.from)?l.now:(lastEventDay(t,m.lane)||t.dayCount); return Math.min(t.dayCount,Math.max(m.from,e)); }
export function membersOn(t,lid,day){var out=[]; (t.characters||[]).forEach(function(c){c.memberships.forEach(function(m){if(m.lane===lid&&m.from<=day&&day<=memberEnd(t,m)) out.push({c:c,m:m});});}); return out.sort(function(a,b){return a.c.name.localeCompare(b.c.name);});}
export function stintText(t,m){var l=laneById(t,m.lane), n=l?l.name:"?", dw=(t.dayLabel||"Day").toLowerCase();
  var r=m.to==null?(n+" from "+dw+" "+m.from):(m.from===m.to?(n+" on "+dw+" "+m.from):(n+", "+dw+"s "+m.from+" to "+m.to)); return r+(m.note?" ("+m.note+")":"");}
export function tidyStints(c){ c.memberships.sort(function(a,b){return a.from-b.from||((a.to==null?1e9:a.to)-(b.to==null?1e9:b.to));});
  for(var i=c.memberships.length-1;i>0;i--){var a=c.memberships[i-1], b=c.memberships[i];
    if(a.lane===b.lane&&a.to!=null&&a.to+1>=b.from&&!a.note){a.to=(b.to==null)?null:Math.max(a.to,b.to); a.note=b.note; c.memberships.splice(i,1);}} }
export function nextStart(c,d,except){var n=c.memberships.filter(function(m){return m!==except&&m.from>d;}).sort(function(a,b){return a.from-b.from;})[0]; return n?n.from-1:null;}
export function firstLaneDay(t,lid){var d=null; t.events.forEach(function(e){if(e.lane===lid&&(d==null||e.day<d)) d=e.day;}); (t.characters||[]).forEach(function(c){c.memberships.forEach(function(m){if(m.lane===lid&&(d==null||m.from<d)) d=m.from;});}); return d||1;}
export function arrivalOf(t,c,m,d){ if(m.from!==d||d<=firstLaneDay(t,m.lane)) return null;
  if(c.memberships.some(function(x){return x!==m&&x.lane===m.lane&&x.from<d&&(x.to==null||x.to>=d-1);})) return null;
  var p=c.memberships.filter(function(x){return x!==m&&x.lane!==m.lane&&x.from<=d&&(x.to===d||x.to===d-1);})[0], pl=p&&laneById(t,p.lane);
  var before=c.memberships.some(function(x){return x!==m&&x.lane===m.lane&&x.from<d;});
  return (before?"rejoins":"joins")+(pl?" from "+pl.name:""); }
export function departureOf(t,c,m,d){ if(m.to!==d) return null; if(m.note) return m.note;
  var n=c.memberships.filter(function(x){return x!==m&&x.lane!==m.lane&&(x.from===d||x.from===d+1);})[0], l=n&&laneById(t,n.lane); return l?"to "+l.name:"leaves"; }
export function rosterOn(t,lid,d){ var ms=membersOn(t,lid,d); return {stay:ms.filter(function(x){return x.m.to!==d;}),dep:ms.filter(function(x){return x.m.to===d;})}; }
export function onward(c,d){return c.memberships.filter(function(m){return m.from<=d&&(m.to==null||m.to>d);})[0]||null;}
export function covers(m,d){return m.from<=d&&(m.to==null||m.to>=d);}
export function moveChar(c,m,d,lane){
  if(m.lane===lane) return false;
  var goesOn=m.to==null||m.to>d, endTo=goesOn?m.to:nextStart(c,d,m), note=goesOn?m.note:"";
  var back=c.memberships.filter(function(x){return x!==m&&x.lane===lane&&x.to===d;})[0];
  if(back){ back.to=endTo; back.note=note; if(m.from>=d) c.memberships.splice(c.memberships.indexOf(m),1); else { m.to=d; m.note=""; } tidyStints(c); return true; }
  if(c.memberships.some(function(x){return x!==m&&x.lane===lane&&covers(x,d);})) return false;
  if(goesOn){ m.to=d; m.note=""; }
  c.memberships.push({lane:lane,from:d,to:endTo,note:note}); tidyStints(c); return true;
}
/* cancel a departure on day d: if they moved to another lane, that move is undone too */
export function staysAfterAll(t,c,m,d){
  var dest=c.memberships.filter(function(x){return x!==m&&x.lane!==m.lane&&(x.from===d||x.from===d+1);}).sort(function(a,b){return a.from-b.from;})[0];
  if(dest){ m.to=dest.to; m.note=dest.note; c.memberships.splice(c.memberships.indexOf(dest),1); }
  else { m.to=nextStart(c,d,m); m.note=""; }
  tidyStints(c); return dest?laneById(t,dest.lane):null;
}
/* add c to lane on day d, with them since day f (default d) */
export function joinChar(c,d,lane,f){ f=Math.max(1,Math.min(d,f||d));
  if(c.memberships.some(function(x){return x.lane===lane&&covers(x,d);})) return {err:"already"};
  if(f===d){ var m=onward(c,d); if(m){ return moveChar(c,m,d,lane)?{ok:1}:{err:"already"}; } }
  else { var cl=c.memberships.filter(function(x){return x.lane!==lane&&x.from<=d&&(x.to==null||x.to>=f);}).sort(function(a,b){return a.from-b.from;})[0];
    if(cl) return {err:"clash",lane:cl.lane,day:Math.max(f,cl.from)}; }
  c.memberships.push({lane:lane,from:f,to:nextStart(c,d),note:""}); tidyStints(c); return {ok:1}; }
