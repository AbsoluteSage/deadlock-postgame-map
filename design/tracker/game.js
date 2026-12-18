'use strict';
/* StreakChecker in-game page. Reads ?m=<match id> and &you=<account id>. Everything comes over https from
   api.deadlock-api.com (the match metadata document); nothing is read from disk. When it has drawn match X it sets
   document.title to "2DPS:MATCH X"; the close button sets "2DPS:CLOSE"; errors set "2DPS-ERROR: ...". */
var API='https://api.deadlock-api.com/v1';
function qparams(){var o={},s=(location.search||'').replace(/^\?/,'')+'&'+(location.hash||'').replace(/^#/,'');s.split('&').forEach(function(kv){var m=/^([a-z]+)=(.+)$/.exec(kv);if(m&&!(m[1] in o))o[m[1]]=decodeURIComponent(m[2])});return o}
var QP=qparams();
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
async function jget(u){var r=await fetch(u);if(r.status===429){var e=new Error('rate limited');e.rate=r.headers.get('retry-after')||'a minute';throw e}if(!r.ok){var e2=new Error('HTTP '+r.status);e2.status=r.status;throw e2}return r.json()}
function fail(e){var msg=e&&e.rate?'The data service is busy. Try again in '+e.rate+' seconds.':e&&e.status===404?'No data for this match yet. It may be too new or too old.':'Could not load this match ('+(e&&e.message||e)+').';
  document.title='2DPS-ERROR: '+(e&&e.message||e);
  document.getElementById('pane').innerHTML='<section class="card"><h2>Could not open this match</h2><p style="font-size:16px;margin:0 0 8px">'+esc(msg)+'</p><p class="muted" style="margin:0">Match '+esc(QP.m||'')+'</p></section>';
  document.getElementById('mi').textContent='Match '+esc(QP.m||'')}
function picker(){document.getElementById('mi').textContent='Pick a match';
  document.getElementById('pane').innerHTML='<section class="card"><h2>Which match?</h2><p style="font-size:16px;margin:0 0 12px">The game did not say which match you just played. Enter a match number or choose one below.</p><form id="pf" style="display:flex;gap:8px"><input id="pi" inputmode="numeric" placeholder="Match number" style="flex:1;padding:10px;border-radius:8px;border:1px solid #4b4468;background:#1b1730;color:inherit;font:inherit"><button class="chip" style="--c:#f5b042">Open</button></form></section><section class="card" id="recent" style="display:none"><h2>Your recent matches</h2><div id="rl"></div></section>';
  document.getElementById('pf').onsubmit=function(e){e.preventDefault();var v=(document.getElementById('pi').value||'').trim();if(/^\d{6,20}$/.test(v))go(v)};
  if(QP.you&&/^\d+$/.test(QP.you))jget(API+'/players/'+QP.you+'/match-history').then(function(h){h=(h||[]).slice(0,10);if(!h.length)return;document.getElementById('recent').style.display='';
    document.getElementById('rl').innerHTML='<table><tbody>'+h.map(function(m){var d=m.start_time?new Date(m.start_time*1000).toLocaleDateString('en-GB'):'';return '<tr class="click" data-m="'+esc(m.match_id)+'"><td class="l">'+d+'</td><td class="l">Match '+esc(m.match_id)+'</td><td class="num">'+esc(m.player_kills)+' / '+esc(m.player_deaths)+' / '+esc(m.player_assists)+'</td></tr>'}).join('')+'</tbody></table>';
    document.querySelectorAll('#rl tr').forEach(function(r){r.onclick=function(){go(r.getAttribute('data-m'))}})}).catch(function(){})}
function go(id){var u=new URLSearchParams(location.search);u.set('m',id);location.search=u.toString()}
var GEN={Bullet:1,Melee:1,Ability:1,UnknownAbility:1};
function prettyName(n){var cls=n;n=String(n).replace(/^(citadel_ability_|citadel_weapon_|ability_|upgrade_|citadel_pickup_|Citadel_Graph_|modifier_)/,'').replace(/_set(_crit)?$/,function(a,c){return c?' headshot':' weapon'}).replace(/_crit$/,' headshot').replace(/\/.*$/,'').replace(/_/g,' ').trim();return n.charAt(0).toUpperCase()+n.slice(1)}
function srcType(n){if(/^Bullet$|_weapon_|weapon_/.test(n)||/_set(_crit)?$/.test(n))return'Weapons';if(/melee/i.test(n))return'Melee';if(/^upgrade_/.test(n))return'Items';if(/^(Citadel_Graph|modifier_|base_stat|Misc|UnknownAbility|Ability$|ability_unknown)/.test(n))return'Other';return'Abilities'}
var BOXES=['http://127.0.0.1:47615','https://2d-poststats.fly.dev'];
function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
async function boxMeta(base,id){var c=new AbortController(),t=setTimeout(function(){c.abort()},base.indexOf('127.')>0?1500:20000);try{var r=await fetch(base+'/match/'+id+'/metadata.json',{signal:c.signal});return r.ok?await r.json():null}finally{clearTimeout(t)}}
function waiting(msg){document.getElementById('pane').innerHTML='<section class="card"><h2>Getting this match ready</h2><p style="font-size:16px;margin:0 0 8px">'+esc(msg)+'</p><p class="muted" style="margin:0">The first open of a new match downloads and reads its replay. This can take up to two minutes.</p></section>'}
/* Order: a helper on this PC, then the shared box, then (if the box has never seen the match) ask the box to fetch it
   and wait, then the provider API as a last resort. The API allows only ~3 requests an hour per address. */
async function getMeta(id){
  for(var i=0;i<BOXES.length;i++){try{var m=await boxMeta(BOXES[i],id);if(m)return m}catch(e){}}
  var box=BOXES[1];
  try{var r=await fetch(box+'/seen?m='+id);
    if(r.status===204){var st=r.headers.get('x-poststats');
      if(st==='fetching'){for(var k=1;k<=4;k++){waiting('Waiting for the replay to be read (check '+k+' of 4).');await sleep(30000);try{var m2=await boxMeta(box,id);if(m2)return m2}catch(e){}}}
      else{try{var m3=await boxMeta(box,id);if(m3)return m3}catch(e){}}}
    else if(r.status===429){/* the box's own budget is spent; fall through to the provider */}
  }catch(e){}
  return jget(API+'/matches/'+id+'/metadata')}
async function load(){
  var id=QP.m&&/^\d{6,20}$/.test(QP.m)?QP.m:'';if(!id){picker();return null}
  document.getElementById('mi').textContent='Loading match '+id+'…';
  document.title='2DPS:MATCH '+id;
  var p=await Promise.all([getMeta(id),PSQ.getManifest(id,BOXES),jget(API+'/assets/heroes'),jget(API+'/assets/items'),jget(API+'/assets/map')]);
  var info=p[0].match_info||p[0],MF=p[1],heroes=p[2],items=p[3],map=p[4];
  var H={};heroes.forEach(function(h){H[h.id]={name:h.name,class:h.class_name,icon:h.images&&h.images.minimap_image}});
  var CAT={},byClass={};items.forEach(function(i){var img=i.shop_image_webp||i.shop_image||i.image||i.icon||(i.images&&i.images.icon)||'';var o={n:i.name,t:i.type,f:img};CAT[i.id]=o;if(i.class_name)byClass[i.class_name]=o});
  var names={};try{var ids=info.players.map(function(x){return x.account_id}).join(',');(await jget(API+'/players/steam?account_ids='+ids)).forEach(function(x){names[x.account_id]=x.personaname})}catch(e){}
  var DUR=info.duration_s,M={mid:id,duration:DUR,radius:10752,players:[],pos:{},alive:{},net:{},deaths:[],items:[],result:[]},D={players:{},dmgSrc:{},mat:{},heroDamage:0,hits:[],casts:[]};
  var team={};info.players.forEach(function(pl){team[pl.player_slot]=pl.team});
  var paths={};(info.match_paths&&info.match_paths.paths||[]).forEach(function(q){paths[q.player_slot]=q});
  var xr=(info.match_paths&&info.match_paths.x_resolution)||16383,yr=(info.match_paths&&info.match_paths.y_resolution)||16383;
  var dmg={};(info.damage_matrix&&info.damage_matrix.damage_dealers||[]).forEach(function(dd){dmg[dd.dealer_player_slot]=dd});
  var sd=(info.damage_matrix&&info.damage_matrix.source_details)||{},srcNames=sd.source_name||[],srcTypes=sd.stat_type||[];
  info.players.forEach(function(pl){var s=pl.player_slot,st=pl.stats||[],last=st[st.length-1]||{};
    var final={kills:pl.kills,deaths:pl.deaths,assists:pl.assists,net:pl.net_worth,level:pl.level,last_hits:pl.last_hits,denies:pl.denies,hero_dmg:0,hero_heal:last.player_healing||0};
    // positions
    var path=paths[s],pos=new Array((DUR+1)*2),al=new Array(DUR+1),lx=0,ly=0;
    for(var t=0;t<=DUR;t++){var live=true;if(path){var i=Math.min(t,path.x_pos.length-1);live=path.health[i]>0;if(live){lx=path.x_min+path.x_pos[i]/xr*(path.x_max-path.x_min);ly=path.y_min+path.y_pos[i]/yr*(path.y_max-path.y_min)}}pos[t*2]=Math.round(lx);pos[t*2+1]=Math.round(ly);al[t]=live?'1':'0'}
    M.pos[s]=pos;M.alive[s]=al.join('');
    // net worth every 10 s, interpolated between the stat samples
    var nets=[],k=0;for(var t2=0;t2<=DUR;t2+=10){while(k<st.length-1&&st[k+1].time_stamp_s<=t2)k++;var a=st[k],b=st[k+1],v;if(!a)v=0;else if(!b||t2<=a.time_stamp_s)v=a.net_worth;else v=a.net_worth+(b.net_worth-a.net_worth)*(t2-a.time_stamp_s)/(b.time_stamp_s-a.time_stamp_s);nets.push(Math.round(v))}M.net[s]=nets;
    // deaths
    var dl=[];(pl.death_details||[]).forEach(function(d){M.deaths.push({t:d.game_time_s,victim:s,killer:d.killer_player_slot||0,assists:[],headshot:false});dl.push([d.game_time_s,d.killer_player_slot||0,d.death_duration_s,d.death_pos&&d.death_pos.x,d.death_pos&&d.death_pos.y])});
    D.players[s]={stats:st,gold_sources:(last.gold_sources||[]).map(function(g){return{s:g.source,gold:g.gold||0}}),accolades:pl.accolades||[],mvp:pl.mvp_rank,items:(pl.items||[]).map(function(i){return[i.game_time_s,i.item_id,i.upgrade_id,i.sold_time_s]}),deaths:dl,lane:pl.assigned_lane};
    M.players.push({slot:s,account:pl.account_id,name:names[pl.account_id]||'',team:pl.team,hero:pl.hero_id,lane:pl.assigned_lane,final:final});
  });
  M.deaths.sort(function(a,b){return a.t-b.t});
  // damage grid: whole-match totals are the last sample of each cumulative array
  info.players.forEach(function(pl){var s=pl.player_slot;D.mat[s]={};D.dmgSrc[s]=[];var dd=dmg[s];if(!dd)return;var by={};
    (dd.damage_sources||[]).forEach(function(src){if(srcTypes[src.source_details_index]!==0)return;var nm=srcNames[src.source_details_index]||'Unknown';(src.damage_to_players||[]).forEach(function(tg){var arr=tg.damage||[],tot=arr.length?arr[arr.length-1]:0,gen=GEN[nm]===1;if(!gen||nm==='UnknownAbility')D.mat[s][tg.target_player_slot]=(D.mat[s][tg.target_player_slot]||0)+tot;if(team[tg.target_player_slot]!==undefined&&team[tg.target_player_slot]!==pl.team){by[nm]=(by[nm]||0)+tot}})});
    var agg={},cat={Weapons:0,Melee:0,Abilities:0,Other:0};Object.keys(by).forEach(function(nm){if(GEN[nm]===1){var ck=nm==='Bullet'?'Weapons':nm==='Melee'?'Melee':nm==='Ability'?'Abilities':'Other';if(nm!=='UnknownAbility'){cat[ck]+=by[nm];return}}var c=byClass[nm],label=nm==='UnknownAbility'?'Unknown source':c?c.n:prettyName(nm),ty=nm==='UnknownAbility'?'Other':srcType(nm),key=label+'|'+ty;(agg[key]=agg[key]||{name:label,type:ty,hero:0,img:c&&c.f||''}).hero+=by[nm]});D.cat=D.cat||{};D.cat[s]=cat;
    D.dmgSrc[s]=Object.keys(agg).map(function(k){return agg[k]});
    var hd=0;Object.keys(D.mat[s]).forEach(function(t){if(team[t]!==undefined&&team[t]!==pl.team)hd+=D.mat[s][t]});M.players.forEach(function(m){if(m.slot===s)m.final.hero_dmg=hd});D.heroDamage+=hd});
  var kt=[0,0];M.deaths.forEach(function(e){var k=team[e.killer];if(k!==undefined)kt[k]++});
  M.result=[{team:0,score:kt[0],win:info.winning_team===0?1:0},{team:1,score:kt[1],win:info.winning_team===1?1:0}];
  M.players.sort(function(a,b){return a.team-b.team||a.slot-b.slot});
  M.you=null;if(QP.you){M.players.forEach(function(m){if(String(m.account)===String(QP.you))M.you=m.slot})}
  var want=['items','deaths','heroDamage'],fam={},got=await PSQ.getFamilies(MF,id,want);
  want.forEach(function(n,i){if(got[n])fam[n]=got[n]});
  var SLOTS=PSQ.slotMap(MF,M.players);
  if(fam.deaths&&fam.deaths.length){
    if(!M.deaths.length)fam.deaths.forEach(function(r){M.deaths.push({t:r.t,victim:r.victim,killer:r.killer||0,headshot:!!r.headshot,assists:[r.a1,r.a2,r.a3,r.a4,r.a5].filter(function(x){return x>0&&x!==r.victim})})});
    else{var byT={};fam.deaths.forEach(function(r){byT[r.t]=r});M.deaths.forEach(function(d){var r=byT[d.t];if(r&&(!d.assists||!d.assists.length))d.assists=[r.a1,r.a2,r.a3,r.a4,r.a5].filter(function(x){return x>0&&x!==r.victim})})}
    M.deaths.sort(function(a,b){return a.t-b.t});
  }
  var HAVE=PSQ.have(MF);
  return{M:M,D:D,CAT:CAT,H:H,fam:fam,HAVE:HAVE,MF:MF,SLOTS:SLOTS,mapUrl:(map.images&&(map.images.minimap||map.images.plain))||''};
}

(async function(){
'use strict';
'use strict';
// ---------- data ----------
const $=id=>document.getElementById(id);let ctx;try{ctx=await load()}catch(e){fail(e);return}if(!ctx)return;const {M,D,CAT,H,fam,HAVE,MF,SLOTS}=ctx,DUR=M.duration,R=M.radius;
const C=['#f5b042','#6aa5ff'],TN=['Amber','Sapphire'];
const P=M.players,bySlot=Object.fromEntries(P.map(p=>[p.slot,p])),Q=new URLSearchParams(location.search);
const st={t:0,play:false,spd:20,trail:'tail',tab:Q.get('tab')||'overview',sel:(bySlot[M.you]?M.you:P.some(p=>p.slot==+Q.get('me'))?+Q.get('me'):P[0].slot),fight:null};
// ---------- helpers ----------
const fmtN=n=>Math.round(n).toLocaleString('en'),fmtK=n=>Math.abs(n)>=10000?(n/1000).toFixed(1)+'k':fmtN(n);
const fmtT=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'),pct=(a,b)=>b?Math.round(a/b*100):0;
const hname=p=>H[p.hero]?H[p.hero].name:'Hero '+p.hero,pname=p=>p.name||hname(p),icon=p=>(H[p.hero]&&H[p.hero].icon)||'';
const px=(s,t)=>M.pos[s][Math.min(DUR,Math.max(0,Math.floor(t)))*2],py=(s,t)=>M.pos[s][Math.min(DUR,Math.max(0,Math.floor(t)))*2+1];
const mapX=wx=>(wx+R)/(2*R)*100,mapY=wy=>(R-wy)/(2*R)*100;
const dead=(s,t)=>M.alive[s][Math.min(Math.floor(t),M.alive[s].length-1)]==='0';
const netAt=(s,t)=>M.net[s][Math.min(Math.floor(t/10),M.net[s].length-1)];
const teamNet=(tm,t)=>P.filter(p=>p.team===tm).reduce((a,p)=>a+netAt(p.slot,t),0);
const kdaAt=(s,t)=>{let k=0,d=0,a=0;for(const e of M.deaths){if(e.t>t)break;if(e.killer===s)k++;if(e.victim===s)d++;if(e.assists.includes(s))a++}return[k,d,a]};
const region=(x,y)=>Math.abs(y)>8600?(y>0?'Sapphire base':'Amber base'):x<-3800?'Left lane':x>3800?'Right lane':y>3500?'Sapphire side of the middle':y<-3500?'Amber side of the middle':'Center of the map';
const nm=s=>bySlot[s]?`<span style="color:${C[bySlot[s].team]}">${pname(bySlot[s])}</span>`:'a creep or boss';
const who=p=>`<span class="who" style="--c:${C[p.team]}"><img src="${icon(p)}" alt=""><span>${pname(p)}<small>${hname(p)}</small></span></span>`;
const stats=s=>{const a=D.players[s]&&D.players[s].stats;return a&&a.length?a[a.length-1]:null};
const lastSamples=s=>(D.players[s]&&D.players[s].stats)||[];
const catName=id=>(CAT[id]&&CAT[id].n)||'Unknown source',catImg=id=>CAT[id]&&CAT[id].f?`<img src="${CAT[id].f}" alt="">`:'';
// ---------- derived: fights ----------
const fights=PSQ.fightsFrom(fam.deaths&&fam.deaths.length?PSQ.deathsOf(fam.deaths):M.deaths,fam.heroDamage||[],SLOTS,px,py);

// ---------- derived: per-player metrics ----------
const metrics={};for(const p of P){const s=p.slot,mine=M.deaths.filter(e=>e.victim===s);let deadS=0;for(let t=0;t<=DUR;t++)if(dead(s,t))deadS++;
 let alone=0,aloneList=[];for(const e of mine){const mates=P.filter(q=>q.team===p.team&&q.slot!==s&&!dead(q.slot,e.t-1));const dist=mates.length?Math.min(...mates.map(q=>Math.hypot(px(q.slot,e.t)-px(s,e.t),py(q.slot,e.t)-py(s,e.t)))):99999;if(dist>4500){alone++;aloneList.push({t:e.t,dist})}}
 const cells={};for(const e of mine){const k=Math.round(px(s,e.t)/3000)+','+Math.round(py(s,e.t)/3000);cells[k]=(cells[k]||0)+1}const topCell=Object.values(cells).sort((a,b)=>b-a)[0]||0;
 const inF=fights.filter(f=>f.part.has(s)).length,firstStrikes=fights.filter(f=>f.first===s).length,firstDeaths=fights.filter(f=>{const d=M.deaths.find(e=>e.t>=f.start-2&&e.t<=f.end+3&&bySlot[e.victim]&&bySlot[e.victim].team===p.team);return d&&d.victim===s}).length;
 const sm=stats(s)||{},acc=sm.shots_hit!=null?pct(sm.shots_hit,sm.shots_hit+sm.shots_missed):null;
 metrics[s]={deaths:mine.length,deadS,deadPct:pct(deadS,DUR),alone,aloneList,topCell,inF,fightPct:pct(inF,fights.length),firstStrikes,firstDeaths,acc,lost:sm.gold_death_loss||0}}
// ---------- UI state ----------
const mb=$('mb'),cv=$('cv'),cx=cv.getContext('2d'),toks={};
for(const p of P){const b=document.createElement('button');b.className='tok';b.style.setProperty('--c',C[p.team]);b.style.backgroundImage=`url(${icon(p)})`;b.setAttribute('aria-label',pname(p));b.innerHTML=`<span class="n">${pname(p)}</span>`;b.onclick=()=>select(p.slot);mb.appendChild(b);toks[p.slot]=b}
const NEED={fights:['deaths'],abilities:['items']};
const HAS=k=>(NEED[k]||[]).every(f=>!!HAVE[f]);
const TABS=[['overview','Overview'],['players','Players'],['fights','Fights'],['souls','Souls'],['damage','Damage'],['abilities','Abilities'],['verdicts','Verdicts']];
$('tabs').innerHTML=TABS.map(([k,l])=>`<button role="tab" data-k="${k}" aria-selected="${k===st.tab}" aria-disabled="${HAS(k)?'false':'true'}" style="${HAS(k)?'':'opacity:.45'}" title="${HAS(k)?'':'needs '+NEED[k].join(' + ')}">${l}</button>`).join('');
$('tabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.tab=b.dataset.k;for(const x of $('tabs').children)x.setAttribute('aria-selected',x===b);pane()};
function seg(id,key){$(id).onclick=e=>{const b=e.target.closest('button');if(!b)return;for(const x of $(id).children)x.setAttribute('aria-pressed',x===b);st[key]=key==='spd'?+b.dataset.v:b.dataset.v;draw()}}seg('spd','spd');seg('trail','trail');
function select(s){st.sel=s;selcard();if(['players','souls','damage','abilities','verdicts'].includes(st.tab))pane();draw()}
function selcard(){const p=bySlot[st.sel],sm=stats(st.sel)||{};$('selcard').style.setProperty('--c',C[p.team]);$('selcard').innerHTML=`<img src="${icon(p)}" alt=""><div><b>${pname(p)}</b><small>${hname(p)} · ${TN[p.team]}${D.players[p.slot]&&D.players[p.slot].mvp?' · MVP rank '+D.players[p.slot].mvp:''}</small></div>`}
const chipsHtml=()=>[0,1].map(t=>`<div class="chips" style="margin-bottom:6px">${P.filter(p=>p.team===t).map(p=>`<button class="chip" data-s="${p.slot}" style="--c:${C[t]}" aria-pressed="${p.slot===st.sel}"><img src="${icon(p)}" alt="">${pname(p)}</button>`).join('')}</div>`).join('');
const bindChips=()=>document.querySelectorAll('.chip').forEach(b=>b.onclick=()=>select(+b.dataset.s));
// ---------- panes ----------
function missingCard(title,need){
 const have=Object.keys(HAVE);
 const why=MF&&MF.doc
  ?`This match's manifest came from the ${MF.source} and lists ${have.length} families: ${have.join(', ')||'none'}. ${need.join(' and ')} ${need.length>1?'are':'is'} not among them.`
  :'Nothing answered on 127.0.0.1:47615, so this page has no replay data for this match. Start the helper and reopen the match.';
 return `<section class="card"><h2>${title}</h2><p style="font-size:16px;line-height:1.5;margin:0 0 8px">Not available for this match.</p><p class="muted" style="margin:0">${why}</p></section>`}
function fightsPane(){
 if(!HAS('fights')||!fights.length)return missingCard('Fights',NEED.fights);
 const dmg=f=>f.dmg[0]||f.dmg[1]?`${fmtN(f.dmg[0])} / ${fmtN(f.dmg[1])}`:'—';
 const who=f=>f.winner===null?'—':`<span style="color:${C[f.winner]}">${TN[f.winner]}</span>`;
 return `<section class="card"><h2>Fights</h2><p class="muted">Deaths within 8 s of each other, with the damage each side dealt in that window. Kills from the deaths family, damage from heroDamage, positions from the metadata document.</p>
 <table><thead><tr><th>Clock</th><th>Where</th><th>Kills</th><th>Damage Amber / Sapphire</th><th>Won by</th></tr></thead><tbody>${fights.map((f,i)=>`<tr class="click" data-f="${i}"><td class="num">${fmtT(f.start)}</td><td>${isFinite(f.cx)?region(f.cx,f.cy):'—'}</td><td class="num">${f.kills[0]} / ${f.kills[1]}</td><td class="num">${dmg(f)}</td><td>${who(f)}</td></tr>`).join('')}</tbody></table></section>`}
function abilitiesPane(){
 if(!HAS('abilities'))return missingCard('Abilities',NEED.abilities);
 const rows=(fam.items||[]).slice().sort((a,b)=>a.t-b.t);
 if(!rows.length)return missingCard('Abilities',NEED.abilities);
 const counts={};rows.forEach(r=>{counts[r.slot]=(counts[r.slot]||0)+1});
 return `<div class="row2">${[0,1].map(t=>`<section class="card"><h2 style="color:${C[t]}">${TN[t]} builds</h2>${P.filter(p=>p.team===t).map(p=>`<div class="muted" style="margin:0 0 6px"><b>${pname(p)}</b> · ${counts[p.slot]||0} purchases</div>`).join('')}</section>`).join('')}</div>
 <section class="card"><h2>Every purchase and upgrade</h2><p class="muted">What each player bought or upgraded, and when.${HAVE.casts?'':' Cast counts are a different family and this manifest does not carry them.'}</p>
 <table><thead><tr><th>Clock</th><th>Player</th><th>Item</th><th>How</th></tr></thead><tbody>${rows.map(r=>{const p=bySlot[r.slot],c=CAT[r.item];return `<tr><td class="num">${fmtT(r.t)}</td><td>${p?pname(p):'slot '+r.slot}</td><td>${c?esc(c.n):'#'+r.item}</td><td>${r.sell?'sold':(r.quickbuy?'quickbuy':'bought')}</td></tr>`}).join('')}</tbody></table></section>`}
function pane(){const el=$('pane'),k=st.tab;el.innerHTML=({overview,players,fights:fightsPane,souls,damage,abilities:abilitiesPane,verdicts})[k]();bindChips();
 el.querySelectorAll('tr.click[data-f]').forEach(r=>r.onclick=()=>{const f=fights[+r.dataset.f];st.t=Math.max(0,f.start-3);st.fight=+r.dataset.f;draw()});
 el.querySelectorAll('tr.click[data-s]').forEach(r=>r.onclick=()=>select(+r.dataset.s));live()}
function live(){if(st.tab!=='overview')return;const t=Math.floor(st.t);for(const p of P){const [k,d,a]=kdaAt(p.slot,t),e=document.getElementById('ov'+p.slot);if(e)e.innerHTML=`<td>${who(p)}</td><td class="num">${k} / ${d}</td><td class="num">${fmtN(netAt(p.slot,t))}</td>`;}
 for(const tm of[0,1]){const e=document.getElementById('ovh'+tm);if(e){const k=M.deaths.filter(x=>x.t<=t&&bySlot[x.killer]&&bySlot[x.killer].team===tm).length;e.innerHTML=`${k} kills · ${fmtN(teamNet(tm,t))} souls`}}
 const done=M.deaths.filter(e=>e.t<=t),f=document.getElementById('feed');if(f)f.innerHTML=done.slice(-10).reverse().map(e=>`<div><b class="num">${fmtT(e.t)}</b> ${nm(e.killer)} killed ${nm(e.victim)}${e.headshot?' · headshot':''}</div>`).join('')||'<div>No kills yet</div>'}
function overview(){const win=M.result.find(r=>r.win==1);const tbl=t=>`<div class="team-h" style="--c:${C[t]}"><span>${TN[t].toUpperCase()}${win&&win.team===t?' · WINNER':''}</span><small id="ovh${t}"></small></div><table><thead><tr><th>Player</th><th>Kills / deaths</th><th>Souls</th></tr></thead><tbody>${P.filter(p=>p.team===t).map(p=>`<tr class="click" data-s="${p.slot}" id="ov${p.slot}"></tr>`).join('')}</tbody></table>`;
 const f0=[0,1].map(t=>fights.filter(f=>f.winner===t).length);
 return `<div class="row2"><section class="card">${tbl(0)}</section><section class="card">${tbl(1)}</section></div>
 <section class="card"><h2>The match in numbers</h2><div class="tiles"><div class="tile"><b>${fmtT(DUR)}</b><span>match length</span></div><div class="tile"><b>${M.deaths.length}</b><span>kills in the match</span></div><div class="tile"><b>${fmtN(P.reduce((a,p)=>a+(D.players[p.slot].accolades||[]).length,0))}</b><span>accolades earned</span></div><div class="tile"><b>${win?TN[win.team]:'?'}</b><span>won, ${M.result.map(r=>r.score).join(' to ')}</span></div><div class="tile"><b>${fmtK(D.heroDamage)}</b><span>damage between heroes</span></div><div class="tile"><b>${M.deaths.length}</b><span>deaths with positions</span></div></div></section>
 <section class="card"><h2>Kill feed up to the clock</h2><div class="feed" id="feed"></div></section>`}
function players(){const p=bySlot[st.sel],s=st.sel,sm=stats(s)||{},mt=metrics[s],f=p.final,dp=D.players[s]||{};const lead=teamNet(p.team,1200)-teamNet(1-p.team,1200);
 const tile=(b,l,c='')=>`<div class="tile ${c}"><b>${b}</b><span>${l}</span></div>`;
 const deaths=M.deaths.filter(e=>e.victim===s),kills=M.deaths.filter(e=>e.killer===s);
 const items=(dp.items||[]).filter(i=>CAT[i[1]]&&CAT[i[1]].t==='upgrade'||CAT[i[1]]&&CAT[i[1]].f).slice().sort((a,b)=>a[0]-b[0]);
 return `<section class="card"><h2>Pick a player</h2>${chipsHtml()}</section>
 <section class="card"><h2>${pname(p)} · ${hname(p)} · level ${f.level}</h2><div class="tiles">
 ${tile(`${f.kills} / ${f.deaths} / ${f.assists}`,'kills / deaths / assists')}${tile(fmtN(f.net),'souls at the end')}${tile(fmtN(f.net/(DUR/60)),'souls per minute')}
 ${tile(fmtK(f.hero_dmg),'damage to heroes')}${tile(fmtK(sm.player_damage_taken||0),'damage taken')}${tile(fmtK(f.hero_heal),'healing done')}
 ${tile(f.last_hits,'last hits')}${tile(f.denies,'denies')}${mt.acc!=null?tile(mt.acc+'%','shots that hit<br>'+fmtN(sm.shots_hit)+' of '+fmtN(sm.shots_hit+sm.shots_missed)):''}
 ${tile(sm.headshot_kills!=null?sm.headshot_kills:'-','kills by headshot')}${tile(fmtT(mt.deadS),'time spent dead ('+mt.deadPct+'% of the match)',mt.deadPct>20?'bad':'')}${tile((lead>=0?'+':'-')+fmtK(Math.abs(lead)),'team souls '+(lead>=0?'ahead':'behind')+' at 20:00',lead>=0?'good':'bad')}</div></section>
 <div class="row2"><section class="card"><h2>Deaths <small>${deaths.length}</small></h2><table><thead><tr><th>Time</th><th>Killed by</th><th>Where</th><th>Dead for</th></tr></thead><tbody>${deaths.map(e=>{const dd=(dp.deaths||[]).find(x=>Math.abs(x[0]-e.t)<=2);return `<tr><td class="num">${fmtT(e.t)}</td><td class="l">${nm(e.killer)}</td><td class="l muted">${region(px(s,e.t),py(s,e.t))}</td><td class="num">${dd?dd[2]+' s':'-'}</td></tr>`}).join('')||'<tr><td colspan=4>No deaths</td></tr>'}</tbody></table></section>
 <section class="card"><h2>Kills <small>${kills.length}</small></h2><table><thead><tr><th>Time</th><th>Killed</th><th>Where</th><th></th></tr></thead><tbody>${kills.map(e=>`<tr><td class="num">${fmtT(e.t)}</td><td class="l">${nm(e.victim)}</td><td class="l muted">${region(px(e.victim,e.t),py(e.victim,e.t))}</td><td>${e.headshot?'headshot':''}</td></tr>`).join('')||'<tr><td colspan=4>No kills</td></tr>'}</tbody></table></section></div>
 <section class="card"><h2>Build, in the order bought <small>faded = sold</small></h2><div class="items">${items.map(i=>`<div class="it ${i[3]?'sold':''}" title="${catName(i[1])}">${catImg(i[1])}${fmtT(i[0])}</div>`).join('')||'<span class="muted">No item data</span>'}</div></section>`}
const SRC={1:'Hero kills',2:'Lane creeps',3:'Neutral camps',4:'Bosses',5:'Treasure',6:'Assists',7:'Denies'};const srcName=k=>SRC[k]||('Other source '+k);
const SRCC=['#f5b042','#69e0a2','#6aa5ff','#c58aff','#ffd166','#7fd4ff','#ff9ec4','#9ad1a5','#b0a4d9','#e0a060'];
function souls(){const s=st.sel,p=bySlot[s],gs=(D.players[s]&&D.players[s].gold_sources||[]).filter(g=>g.gold>0).sort((a,b)=>b.gold-a.gold),tot=gs.reduce((a,g)=>a+g.gold,0)||1,sm=stats(s)||{};
 const all=P.map(q=>{const g=(D.players[q.slot]&&D.players[q.slot].gold_sources)||[],get=k=>(g.find(x=>x.s===k)||{gold:0}).gold;return{q,hero:get(1),lane:get(2),neu:get(3),boss:get(4),oth:g.reduce((a,x)=>a+x.gold,0)-get(1)-get(2)-get(3)-get(4),lost:(stats(q.slot)||{}).gold_death_loss||0,net:q.final.net}});
 const mx=Math.max(...all.map(a=>a.net),1);
 return `<section class="card"><h2>Pick a player</h2>${chipsHtml()}</section>
 <div class="row2"><section class="card"><h2>${pname(p)}: where the souls came from <small>${fmtN(tot)} souls counted</small></h2>${gs.map((g,i)=>`<div style="display:grid;grid-template-columns:150px 1fr 70px 44px;gap:8px;align-items:center;margin:5px 0"><span>${srcName(g.s)}</span><div class="bar"><i style="width:${pct(g.gold,gs[0].gold)}%;background:${SRCC[i%SRCC.length]}"></i></div><span class="num" style="text-align:right">${fmtN(g.gold)}</span><span class="num muted" style="text-align:right">${pct(g.gold,tot)}%</span></div>`).join('')}
 <div class="insight bad"><b>Lost to dying:</b> ${fmtN(sm.gold_death_loss||0)} souls (${pct(sm.gold_death_loss||0,tot)}% of what they earned).</div></section>
 <section class="card"><h2>Everyone: farm and fights</h2><table><thead><tr><th>Player</th><th>Lane creeps</th><th>Neutrals</th><th>Hero kills</th><th>Lost to deaths</th></tr></thead><tbody>${all.map(a=>`<tr class="click ${a.q.slot===s?'me':''}" data-s="${a.q.slot}"><td>${who(a.q)}</td><td class="num">${fmtK(a.lane)}</td><td class="num">${fmtK(a.neu)}</td><td class="num">${fmtK(a.hero)}</td><td class="num neg">-${fmtK(a.lost)}</td></tr>`).join('')}</tbody></table></section></div>
 <section class="card"><h2>Souls at the end <small>net worth</small></h2>${all.slice().sort((a,b)=>b.net-a.net).map(a=>`<div style="display:grid;grid-template-columns:170px 1fr 70px;gap:8px;align-items:center;margin:4px 0"><span>${who(a.q)}</span><div class="bar"><i style="width:${pct(a.net,mx)}%;background:${C[a.q.team]}"></i></div><span class="num" style="text-align:right">${fmtN(a.net)}</span></div>`).join('')}</section>`}
function damage(){const s=st.sel,p=bySlot[s],list=(D.dmgSrc[s]||[]).slice().sort((a,b)=>b.hero-a.hero).filter(x=>x.hero>0),totH=list.reduce((a,x)=>a+x.hero,0)||1;
 const grp={};Object.entries(D.cat[s]||{}).forEach(([k,v])=>{if(v>0)grp[k]=v});const sm=stats(s)||{};
 const idx=Object.fromEntries(P.map((q,i)=>[q.slot,i]));const mat=P.map(a=>P.map(b=>(D.mat[a.slot]&&D.mat[a.slot][b.slot])||0));const mm=Math.max(...mat.flat(),1);
 return `<section class="card"><h2>Pick a player</h2>${chipsHtml()}</section>
 <div class="row2"><section class="card"><h2>${pname(p)}: damage to heroes by source <small>${fmtN(totH)} total</small></h2>
 <div class="tiles" style="margin-bottom:10px">${Object.entries(grp).sort((a,b)=>b[1]-a[1]).map(([g,v])=>`<div class="tile"><b>${pct(v,Object.values(grp).reduce((a,b)=>a+b,0))}%</b><span>${g}<br>${fmtK(v)} to heroes</span></div>`).join('')}</div>
 <table><thead><tr><th>Source</th><th>To heroes</th><th>Share</th></tr></thead><tbody>${list.slice(0,14).map(x=>`<tr><td><span class="who" style="--c:#999">${x.img?`<img src="${x.img}" alt="">`:''}<span>${x.name}<small>${x.type}</small></span></span></td><td class="num">${fmtN(x.hero)}</td><td class="num muted">${pct(x.hero,totH)}%</td></tr>`).join('')||'<tr><td colspan=3>No damage recorded</td></tr>'}</tbody></table></section>
 <section class="card"><h2>${pname(p)}: aim and tankiness</h2><div class="tiles">
 <div class="tile"><b>${metrics[s].acc!=null?metrics[s].acc+'%':'-'}</b><span>shots that hit<br>${fmtN(sm.shots_hit||0)} hit, ${fmtN(sm.shots_missed||0)} missed</span></div>
 <div class="tile"><b>${sm.hero_bullets_hit?pct(sm.hero_bullets_hit_crit,sm.hero_bullets_hit)+'%':'-'}</b><span>of hero hits were headshots<br>${fmtN(sm.hero_bullets_hit_crit||0)} of ${fmtN(sm.hero_bullets_hit||0)}</span></div>
 <div class="tile"><b>${fmtK(sm.player_damage_taken||0)}</b><span>damage taken from heroes</span></div><div class="tile"><b>${fmtK(sm.damage_mitigated||0)}</b><span>damage blocked by armor and resists</span></div>
 <div class="tile"><b>${fmtK(sm.player_healing||0)}</b><span>healing done</span></div><div class="tile"><b>${fmtK(sm.boss_damage||0)}</b><span>damage to bosses and towers</span></div></div></section></div>
 <section class="card"><h2>Who hurt whom <small>damage between heroes over the whole match, rows hit columns</small></h2><div style="overflow:auto"><table class="matrix"><thead><tr><th></th>${P.map(q=>`<th><img src="${icon(q)}" style="width:26px;height:26px;border-radius:50%;border:2px solid ${C[q.team]}" title="${pname(q)}"></th>`).join('')}<th>Total</th></tr></thead><tbody>${P.map((a,i)=>`<tr><td class="l">${who(a)}</td>${mat[i].map((v,j)=>{const same=a.team===P[j].team;return `<td class="num" style="background:${v&&!same?`hsl(${a.team?215:35} 70% ${18+v/mm*34}%)`:'transparent'};color:${same?'#6f6890':'inherit'}">${v?fmtK(v):''}</td>`}).join('')}<td class="num"><b>${fmtK(mat[i].reduce((x,y,j)=>x+(P[j].team!==a.team?y:0),0))}</b></td></tr>`).join('')}</tbody></table></div>
 <p class="muted" style="margin:10px 0 0;font-size:13px">The game records this grid every 3 minutes, so it shows totals and sources but not single fights.</p></section>`}
function locked(t,d){return `<section class="card"><h2>${t}</h2><p style="font-size:16px;line-height:1.5;margin:0 0 8px">${d}.</p><p class="muted" style="margin:0">This view needs the replay file, which the game's match data does not include. It shows up on the replay version of the page when a replay is available for this match.</p></section>`}
function verdicts(){const L=p=>{const m=metrics[p.slot],sm=stats(p.slot)||{},out=[];
  if(m.deaths>=3&&m.alone>=Math.ceil(m.deaths/2))out.push(`<li>Died <b>alone ${m.alone} times</b> out of ${m.deaths}, with no teammate within ${fmtN(4500)} units. <span>Stay closer to the group.</span></li>`);else if(m.deaths>0)out.push(`<li>${m.alone} of ${m.deaths} deaths came alone. <span>The rest were with the team nearby.</span></li>`);
  if(m.deadPct>=20)out.push(`<li>Spent <b>${m.deadPct}% of the match dead</b> (${fmtT(m.deadS)}). <span>That is a fifth of the game watching the death screen.</span></li>`);else out.push(`<li>Spent ${m.deadPct}% of the match dead (${fmtT(m.deadS)}).</li>`);
  if(m.topCell>=3)out.push(`<li>Died <b>${m.topCell} times in the same area</b> of the map.</li>`);
  if(fights.length)out.push(`<li>Joined <b>${m.inF} of ${fights.length} fights</b> (${m.fightPct}%), started ${m.firstStrikes}, was the first of their team to go down ${m.firstDeaths} ${m.firstDeaths===1?"time":"times"}.</li>`);
  if(m.acc!=null)out.push(`<li>Aim: <b>${m.acc}%</b> of shots hit.</li>`);
  if(m.lost)out.push(`<li>Lost <b>${fmtK(m.lost)} souls</b> to dying.</li>`);
  return out.join('')};
 const aw=[['Lone wolf','most deaths while alone',p=>metrics[p.slot].alone],['Respawn enjoyer','most time spent dead',p=>metrics[p.slot].deadS],['Sharpshooter','best shot accuracy',p=>metrics[p.slot].acc||0],['Soul donor','lost the most souls to deaths',p=>metrics[p.slot].lost]];
 return `<section class="card"><h2>Crew awards <small>computed from this match</small></h2><div class="tiles" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${aw.map(([t,d,f])=>{const b=P.slice().sort((x,y)=>f(y)-f(x))[0];return `<div class="award" style="--c:${C[b.team]}"><img src="${icon(b)}" alt=""><div><b>${t}</b><span>${pname(b)} · ${d}: ${t==='Respawn enjoyer'?fmtT(f(b)):t==='Soul donor'?fmtK(f(b)):t==='Sharpshooter'?f(b)+'%':f(b)}</span></div></div>`}).join('')}</div></section>
 <section class="card"><h2>Everyone's verdict</h2>${P.map(p=>`<div class="verdict" style="--c:${C[p.team]}"><img src="${icon(p)}" alt=""><div><b>${pname(p)}</b> <span class="muted">${hname(p)} · ${TN[p.team]}</span><ul>${L(p)}</ul></div></div>`).join('')}</section>`}
// ---------- map + timeline ----------
function draw(){const t=Math.min(DUR,Math.floor(st.t)),W=cv.width;cx.clearRect(0,0,W,W);
 for(const p of P){const s=p.slot,tk=toks[s];tk.style.left=mapX(px(s,t))+'%';tk.style.top=mapY(py(s,t))+'%';tk.classList.toggle('dead',dead(s,t));tk.classList.toggle('sel',s===st.sel);
  if(st.trail==='off')continue;if(st.trail==='full'&&s!==st.sel)continue;const from=st.trail==='full'?0:Math.max(0,t-45),step=st.trail==='full'?4:1;let prev=null;
  for(let q=from;q<=t;q+=step){const X=(px(s,q)+R)/(2*R)*W,Y=(R-py(s,q))/(2*R)*W;if(prev&&!dead(s,q)&&Math.hypot(X-prev[0],Y-prev[1])<1500/(2*R)*W*Math.max(1,step)){const age=st.trail==='full'?1:(q-from)/(t-from+1);cx.strokeStyle=C[p.team];cx.globalAlpha=(s===st.sel?.95:.55)*(st.trail==='full'?.9:age);cx.lineWidth=s===st.sel?5:3;cx.lineCap='round';cx.beginPath();cx.moveTo(prev[0],prev[1]);cx.lineTo(X,Y);cx.stroke()}prev=[X,Y]}}
 cx.globalAlpha=1;for(const e of M.deaths){if(e.t>t||t-e.t>25)continue;const v=bySlot[e.victim];if(!v)continue;cx.strokeStyle=C[v.team];cx.lineWidth=4;cx.globalAlpha=1-(t-e.t)/25;cx.beginPath();cx.arc((px(e.victim,e.t)+R)/(2*R)*W,(R-py(e.victim,e.t))/(2*R)*W,24+(t-e.t),0,7);cx.stroke()}cx.globalAlpha=1;
 $('clock').innerHTML=fmtT(t)+' <small>/ '+fmtT(DUR)+'</small>';live();drawSc()}
const sc=$('sc'),scc=$('scc'),sx=scc.getContext('2d'),lead=[];for(let t=0;t<=DUR;t+=10)lead.push(teamNet(0,t)-teamNet(1,t));
function drawSc(){const r=sc.getBoundingClientRect(),dpr=window.devicePixelRatio||1;if(scc.width!==Math.round(r.width*dpr)){scc.width=Math.round(r.width*dpr);scc.height=Math.round(r.height*dpr)}const W=scc.width,Hh=scc.height,m=Hh/2;sx.clearRect(0,0,W,Hh);
 const mx=Math.max(1,...lead.map(Math.abs))*1.15,X=s=>s/DUR*W,Y=v=>m-v/mx*(m-14*dpr);
 for(const f of fights){sx.fillStyle=C[f.winner]+'22';sx.fillRect(X(f.start),0,Math.max(2,X(f.end)-X(f.start)),Hh)}
 sx.fillStyle='#ffffff14';sx.fillRect(0,m-1,W,2);
 for(const sg of[1,-1]){sx.beginPath();sx.moveTo(0,m);lead.forEach((v,i)=>sx.lineTo(X(i*10),sg>0?Math.min(m,Y(v)):Math.max(m,Y(v))));sx.lineTo(W,m);sx.closePath();sx.fillStyle=(sg>0?C[0]:C[1])+'55';sx.fill()}
 sx.beginPath();lead.forEach((v,i)=>sx[i?'lineTo':'moveTo'](X(i*10),Y(v)));sx.strokeStyle='#fffc';sx.lineWidth=2*dpr;sx.stroke();
 for(const e of M.deaths){const k=bySlot[e.killer];if(!k)continue;sx.fillStyle=C[k.team];const x=X(e.t),up=k.team===0;sx.beginPath();sx.moveTo(x,up?8*dpr:Hh-8*dpr);sx.lineTo(x-3*dpr,up?15*dpr:Hh-15*dpr);sx.lineTo(x+3*dpr,up?15*dpr:Hh-15*dpr);sx.fill()}
 sx.fillStyle='#fff';sx.fillRect(X(st.t)-1*dpr,0,2*dpr,Hh);sx.fillStyle='#c4bdd8';sx.font=`${11*dpr}px sans-serif`;for(let m2=0;m2<=DUR/60;m2+=5)sx.fillText(m2+':00',X(m2*60)+4*dpr,Hh-4*dpr);sx.fillText('Amber ahead in souls',4*dpr,13*dpr);sx.fillText('Sapphire ahead in souls',4*dpr,Hh-18*dpr)}
function scrub(e){const r=sc.getBoundingClientRect();st.t=Math.max(0,Math.min(DUR,(e.clientX-r.left)/r.width*DUR));draw()}
let drag=0;sc.onpointerdown=e=>{drag=1;sc.setPointerCapture(e.pointerId);scrub(e)};sc.onpointermove=e=>drag&&scrub(e);sc.onpointerup=()=>drag=0;
let last=0;function loop(ts){if(st.play){const dt=Math.min(.1,(ts-last)/1000);st.t+=dt*st.spd;if(st.t>=DUR){st.t=DUR;st.play=false;$('play').textContent='▶'}draw()}last=ts;requestAnimationFrame(loop)}
$('play').onclick=()=>{if(st.t>=DUR-1)st.t=0;st.play=!st.play;$('play').textContent=st.play?'❚❚':'▶'};
if(Q.get('t'))st.t=+Q.get('t')*60;if(Q.get('trail'))st.trail=Q.get('trail');for(const b of $('trail').children)b.setAttribute('aria-pressed',b.dataset.v===st.trail);
const win=M.result.find(r=>r.win==1);$('mi').textContent=`Match ${M.mid} · ${fmtT(DUR)} · ${win?TN[win.team]+' won':''} ${M.result.map(r=>r.score).join(' – ')}`;
addEventListener('resize',draw);selcard();pane();document.title='2DPS:MATCH '+M.mid;$('map').src=ctx.mapUrl;$('close').onclick=()=>{document.title='2DPS:CLOSE'};requestAnimationFrame(t=>{last=t;draw();requestAnimationFrame(loop)});
})();
