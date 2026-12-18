// Small helpers and constants shared by every part of Threads.
export const PALETTE=["#C0566E","#4F7DB8","#3A9A89","#C08A2E","#8A6FD0","#6B7A3A","#B55A2E","#5C6B7F"];
export const STATUS={confirmed:{label:"Confirmed"},partial:{label:"Partly known",note:"Partly known: pieced together from later references."},placeholder:{label:"Placeholder",note:"A placeholder. Details still to come."},upcoming:{label:"Upcoming",note:"Hasn’t happened yet."}};

export function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
export function uid(p){return (p||"e")+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
export function clone(o){return JSON.parse(JSON.stringify(o));}
export function now(){return new Date().toISOString();}
export function slug(s){return (String(s||"timeline").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"timeline").slice(0,60);}
export function hex(c,i){return /^#[0-9a-f]{6}$/i.test(c||"")?c:PALETTE[(i||0)%PALETTE.length];}
export function num(v,d){v=parseInt(v,10);return isFinite(v)?v:d;}
export function str(v,max){return String(v==null?"":v).slice(0,max||4000);}
export function sameJSON(a,b){return JSON.stringify(a)===JSON.stringify(b);}
export function clip(s,n){s=String(s||""); return s.length>n?s.slice(0,n-1)+"…":s;}
