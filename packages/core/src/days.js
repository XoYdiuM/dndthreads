// Inserting and removing days, on every lane or just one.
import { laneById } from './roster.js';

export function shiftFrom(t,d,delta){
  t.events.forEach(function(e){if(e.day>=d) e.day+=delta;});
  t.spans.forEach(function(s){if(s.from>=d) s.from+=delta; if(s.to>=d) s.to+=delta;});
  t.crossings.forEach(function(c){if(c.from.day>=d) c.from.day+=delta; if(c.to.day>=d) c.to.day+=delta;});
  var dn={}; Object.keys(t.dayNotes).forEach(function(k){var n=+k; dn[n>=d?n+delta:n]=t.dayNotes[k];}); t.dayNotes=dn;
  t.characters.forEach(function(c){c.memberships.forEach(function(m){if(m.from>=d) m.from+=delta; if(m.to!=null&&m.to>=d) m.to+=delta;});});
  t.lanes.forEach(function(l){if(l.now!=null&&l.now>=d) l.now+=delta;});
  t.dayCount+=delta;
}
export function shiftLane(t,lid,d,delta){
  var mv=function(v){return delta>0?(v>=d?v+1:v):(v>d?v-1:v);};
  t.events.forEach(function(e){if(e.lane===lid) e.day=mv(e.day);});
  t.crossings.forEach(function(c){if(c.from.lane===lid) c.from.day=mv(c.from.day); if(c.to.lane===lid) c.to.day=mv(c.to.day);});
  t.spans.forEach(function(s){ if(s.lane!==lid) return; if(delta>0){ if(s.from>=d) s.from++; if(s.to>=d) s.to++; } else { if(s.to>=d) s.to--; if(s.from>d) s.from--; } });
  t.spans=t.spans.filter(function(s){return s.to>=s.from;});
  t.characters.forEach(function(c){ c.memberships.forEach(function(m){ if(m.lane!==lid) return; if(delta>0){ if(m.from>=d) m.from++; if(m.to!=null&&m.to>=d) m.to++; } else { if(m.to!=null&&m.to>=d) m.to--; if(m.from>d) m.from--; } });
    c.memberships=c.memberships.filter(function(m){return m.to==null||m.to>=m.from;}); });
  var l=laneById(t,lid); if(l&&l.now!=null){ if(delta>0){ if(l.now>=d) l.now++; } else { if(l.now>d) l.now--; else if(l.now===d) l.now=d>1?d-1:null; } }
}
