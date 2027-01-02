// Makes the preview page: the real index.html with made-up data and no link to Supabase. node tools/preview.mjs out.html
import { readFileSync, writeFileSync } from "node:fs";
import { RULES } from "../supabase/functions/assistant/rules.ts";
import { demo } from "../tests/assistant/demo.mjs";
import { cases } from "../tests/assistant/cases.mjs";
const at = (p) => new URL(p, import.meta.url);
let s = readFileSync(at("../index.html"), "utf8");
const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error("index.html changed, not found once: " + a); s = s.replace(a, () => b); };
const J = (x) => JSON.stringify(x).replace(/</g, "\\u003c");
const all = JSON.parse(readFileSync(at("../tests/assistant/answers.json"), "utf8"));
const use = ["log-messy", "log-many", "ask-two-players", "w-pitch", "w-push", "w-spanish", "q-today", "q-owed", "money-deal", "target-new", "s-send"];
const rec = Object.fromEntries(use.map((id) => { const c = cases.find((x) => x.id === id); return [c.say, all[id + "#0"]]; }));
rec["Luca Brandt, free agent winger"] = all["c-pick-luca#1"];
swap("<title>Agentside</title>", `<title>Agentside assistant preview</title>\n<meta name="claude:search" content="A working preview of the assistant in Agentside, a phone app for football agents. Type what happened on a call and it fills in the log, ask where a player stands, or have it write a message to a club. Black with purple, made-up players and clubs.">`);
s = s.replace(/<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\n/g, "");
swap("const LK='pitch.dev';", "const LK='agentside.preview2';"); swap("const AK='pitch.chat'", "const AK='agentside.preview2.chat'");
swap("boot();\n}\n</script>", "boot();$('#home').classList.add('gone');go('ai');window.AGENTSIDE_DRAW=()=>{if(tab==='ai'&&!AI.log.length)render()};\n}\n</script>");
swap('<div id="ask"><form id="askF">', '<div id="ask"><p id="pvn"></p><form id="askF">');
swap("#ask form{", "#app.ait #view{padding-bottom:124px}\n#pvn{max-width:488px;margin:0 auto 7px;font-size:13px;color:var(--mute);text-align:center}\n#ask form{");
swap("<style>\n:root{--bg:#000", `<script>
// Preview only. Made-up data, kept apart from the real app's
{
const demo=${demo.toString()};
try{if(!localStorage.getItem('agentside.preview2'))localStorage.setItem('agentside.preview2',JSON.stringify(demo()))}catch(e){}
const RULES=${J(RULES)};
const REC=${J(rec)},RECDAY='2027-01-02';
const key=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const day=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const moved=v=>{const n=Math.round((new Date().setHours(0,0,0,0)-day(RECDAY))/864e5);return JSON.parse(JSON.stringify(v).replace(/"(20\\d\\d-\\d\\d-\\d\\d)"/g,(z,s)=>{const d=day(s);d.setDate(d.getDate()+n);return'"'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'"'}))};
const NOTE={wait:'Preview, made-up players. Connecting to Claude...',live:'Preview, made-up players. Live answers from Claude, on your Claude plan.',rec:'Preview, made-up players. Recorded answers, not live.'};
let mode='wait',sample=null;
const set=m=>{mode=m;const e=document.getElementById('pvn');if(e)e.textContent=NOTE[m];window.AGENTSIDE_NOTE=m==='rec'?'This view can\\'t reach Claude, so tap an example. Each shows the answer Claude gave in testing.':'In the real app, your message and your player and club info go to Claude, made by Anthropic, to answer. Saved phone numbers and photos stay on your phone.';window.AGENTSIDE_EXAMPLES=m==='rec'?Object.keys(REC).slice(0,6):null;if(window.AGENTSIDE_DRAW)window.AGENTSIDE_DRAW()};
const ready=(async()=>{try{sample=window.claude&&await window.claude.use('sample')}catch(e){}set(sample?'live':'rec')})();
document.addEventListener('DOMContentLoaded',()=>set(mode));
window.AGENTSIDE_ASK=async({book,turns})=>{
  await ready;
  if(mode==='live'){
    try{return(await sample([{role:'user',content:RULES+'\\n\\n'+book},...turns],{modelTier:'complex',effort:'medium',cache:false})).text}
    catch(e){
      const c=e&&e.code;
      if(['not_granted','sampling_disabled','not_declared','capability_disabled','capability_removed'].includes(c)){set('rec');throw{code:'down',say:'Claude isn\\'t allowed on this page, so only the recorded examples work here. Tap New chat to see them.'}}
      if(c==='rate_limited')throw{code:'down',say:'Your Claude plan is at its limit right now. Try again later.'};
      throw{code:'down'};
    }
  }
  await new Promise(r=>setTimeout(r,700));
  const t=key(turns[turns.length-1].content.replace(/^\\[App\\][^\\n]*\\n/,'')),k=Object.keys(REC).find(x=>key(x)===t);
  return JSON.stringify(k?moved(REC[k]):{reply:'This view can\\'t reach Claude, so I only have recorded answers. Try one of these.',options:Object.keys(REC).filter(x=>x.length<=80&&!/,.*winger/.test(x)).slice(0,5)});
};
// Club search needs the real app, so the preview has one made-up club to find
const real=window.fetch;window.fetch=(u,o)=>/supabase\\.co/.test(String(u))?Promise.resolve(new Response(JSON.stringify(/clubs\\?q=/.test(u)?[{id:'90001',name:'Fort Kessler FC',league:'USL League One',country:'USA',logo:'',tm:''}]:{error:'preview'}))):real(u,o);
}
</script>
<style>
:root{--bg:#000`);
writeFileSync(process.argv[2] || "preview.html", s);
console.log("preview", s.length);
