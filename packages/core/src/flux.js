// Spans where time runs faster or slower on one lane.
import { num } from './util.js';

export function parseFlux(f){ if(!f||typeof f!=="object"||(f.mode!=="fast"&&f.mode!=="slow")) return null;
  return {mode:f.mode,n:Math.min(f.mode==="fast"?12:999,Math.max(2,num(f.n,2))),start:Math.max(1,num(f.start,1))}; }
export function slowSpan(t,lane,d){for(var i=0;i<t.spans.length;i++){var s=t.spans[i]; if(s.flux&&s.flux.mode==="slow"&&s.lane===lane&&s.from<=d&&d<=s.to) return s;} return null;}
export function blockOf(t,lane,d){var s=slowSpan(t,lane,d); if(!s) return null; var st=s.from+Math.floor((d-s.from)/s.flux.n)*s.flux.n; return {start:st,end:Math.min(s.to,st+s.flux.n-1),span:s};}
/* move events inside slow spans to the first day of their day there; returns [moved, clashes] */
export function snapSlow(t){var moved=0, clash=0; t.events.forEach(function(e){var b=blockOf(t,e.lane,e.day); if(!b||e.day===b.start) return;
  if(t.events.some(function(o){return o!==e&&o.lane===e.lane&&o.day>=b.start&&o.day<=b.end&&(o.day===b.start||t.events.indexOf(o)<t.events.indexOf(e));})){clash++; return;} e.day=b.start; moved++;}); return [moved,clash];}
export function fastSlots(t,lane,d){var n=1; t.spans.forEach(function(s){if(s.flux&&s.flux.mode==="fast"&&s.lane===lane&&s.from<=d&&d<=s.to) n=Math.max(n,s.flux.n);}); return n;}
export function laneDay(t,lane,d){var b=blockOf(t,lane,d); return b?b.start:d;}
export function fluxAt(t,lane,d){for(var i=0;i<t.spans.length;i++){var s=t.spans[i]; if(s.flux&&s.lane===lane&&s.from<=d&&d<=s.to) return s;} return null;}
export function localDay(s,d,sub){return s.flux.mode==="fast"?s.flux.start+(d-s.from)*s.flux.n+((sub||1)-1):s.flux.start+Math.floor((d-s.from)/s.flux.n);}
