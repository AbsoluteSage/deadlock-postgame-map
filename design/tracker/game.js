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
// Third source: the public archive of parsed matches on GitHub (plain files, one folder per match).
// Its demo.json lists artifacts as demo/N.parquet relative to the match folder, which PSQ.joinArtifact already resolves from this base.
var ARCHIVE='https://raw.githubusercontent.com/Greamos/2d-poststats-archive/main';
async function archiveManifest(id){var c=new AbortController(),t=setTimeout(function(){c.abort()},15000);
  try{var r=await fetch(ARCHIVE+'/matches/'+id+'/demo.json',{signal:c.signal});if(!r.ok)return{base:null,doc:null,source:''};var doc=await r.json();
    if(!doc||!doc.families||!doc.families.length)return{base:null,doc:null,source:''};return{base:ARCHIVE,doc:doc,source:'archive'}}
  catch(e){return{base:null,doc:null,source:''}}finally{clearTimeout(t)}}
async function replaySource(id){if(QP.src==='archive')return archiveManifest(id);var m=await PSQ.getManifest(id,BOXES);return m&&m.doc?m:archiveManifest(id)}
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
  var p=await Promise.all([getMeta(id),replaySource(id),jget(API+'/assets/heroes'),jget(API+'/assets/items'),jget(API+'/assets/map')]);
  var info=p[0].match_info||p[0],MF=p[1],heroes=p[2],items=p[3],map=p[4];
  var H={};heroes.forEach(function(h){var it=h.items||{};H[h.id]={name:h.name,class:h.class_name,icon:h.images&&h.images.minimap_image,sig:[it.signature1,it.signature2,it.signature3,it.signature4]}});
  var CAT={},byClass={};items.forEach(function(i){var img=i.shop_image_webp||i.shop_image||i.image||i.icon||(i.images&&i.images.icon)||'';var o={n:i.name,t:i.type,f:img,s:i.item_slot_type,cls:i.class_name,at:i.ability_type,hero:i.hero,tier:i.item_tier,cost:i.cost,shop:i.shopable};CAT[i.id]=o;if(i.class_name)byClass[i.class_name]=o});
  var names={};try{var ids=info.players.map(function(x){return x.account_id}).join(',');(await jget(API+'/players/steam?account_ids='+ids)).forEach(function(x){names[x.account_id]=x.personaname})}catch(e){}
  var DUR=info.duration_s,M={mid:id,duration:DUR,radius:10752,players:[],pos:{},alive:{},net:{},deaths:[],items:[],result:[]},D={cusNames:info.custom_user_stats||[],players:{},dmgSrc:{},mat:{},heroDamage:0,hits:[],casts:[]};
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
    M.net[s]=SRCX.netSeries(st,DUR,10);
    // deaths
    var dl=[];(pl.death_details||[]).forEach(function(d){M.deaths.push({t:d.game_time_s,victim:s,killer:d.killer_player_slot&&d.killer_player_slot!==s?d.killer_player_slot:0,assists:[],headshot:false});dl.push([d.game_time_s,d.killer_player_slot||0,d.death_duration_s,d.death_pos&&d.death_pos.x,d.death_pos&&d.death_pos.y])});
    D.players[s]={stats:st,gold_sources:(last.gold_sources||[]).map(function(g){return{s:g.source,gold:g.gold||0}}),accolades:pl.accolades||[],mvp:pl.mvp_rank,rank:(pl.player_rank_data||{}).initial_display_rank||0,items:(pl.items||[]).map(function(i){return[i.game_time_s,i.item_id,i.upgrade_id,i.sold_time_s]}),deaths:dl,lane:pl.assigned_lane};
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
  var want=['items','deaths','heroDamage','board','casts','heroHits','heroStatus','abilityNotice'],fam={},got=await PSQ.getFamilies(MF,id,want);
  want.forEach(function(n,i){if(got[n])fam[n]=got[n]});
  var SLOTS=PSQ.slotMap(MF,M.players);
  if(fam.deaths&&fam.deaths.length){
    if(!M.deaths.length)fam.deaths.forEach(function(r){M.deaths.push({t:r.t,victim:r.victim,killer:r.killer&&r.killer!==r.victim?r.killer:0,headshot:!!r.headshot,assists:[r.a1,r.a2,r.a3,r.a4,r.a5].filter(function(x){return x>0&&x!==r.victim})})});
    else{var byT={};fam.deaths.forEach(function(r){byT[r.t]=r});M.deaths.forEach(function(d){var r=byT[d.t];if(r&&(!d.assists||!d.assists.length))d.assists=[r.a1,r.a2,r.a3,r.a4,r.a5].filter(function(x){return x>0&&x!==r.victim})})}
    M.deaths.sort(function(a,b){return a.t-b.t});
  }
  // A death the replay credits to the victim (fell, own ability) is nobody's kill: no team gets it, as on the scoreboard.
  M.deaths.forEach(function(d){if(d.killer===d.victim)d.killer=0});
  var RN={};((MF&&MF.doc&&MF.doc.players)||[]).forEach(function(x){if(x.name)RN[x.account]=x.name});M.players.forEach(function(p){if(!p.name&&RN[p.account])p.name=RN[p.account]});
  var HAVE=PSQ.have(MF);
  return{M:M,D:D,CAT:CAT,H:H,fam:fam,HAVE:HAVE,MF:MF,SLOTS:SLOTS,OBJ:info.objectives||[],MID:info.mid_boss||[],OP:map.objective_positions||{},mapUrl:(map.images&&(map.images.minimap||map.images.plain))||''};
}

(async function(){
'use strict';
'use strict';
// ---------- data ----------
const $=id=>document.getElementById(id);let ctx;try{ctx=await load()}catch(e){fail(e);return}if(!ctx)return;const {M,D,CAT,H,fam,HAVE,MF,SLOTS}=ctx,DUR=M.duration,R=M.radius;
const C=['#f5b042','#6aa5ff'],TN=['Amber','Sapphire'];
const P=M.players,bySlot=Object.fromEntries(P.map(p=>[p.slot,p])),Q=new URLSearchParams(location.search);
const st={t:0,play:false,spd:20,trail:'tail',tab:Q.get('tab')||'overview',sel:(bySlot[M.you]?M.you:P.some(p=>p.slot==+Q.get('me'))?+Q.get('me'):P[0].slot),fight:null,cfg:{ring:true,ringLen:25,ringSize:1,color:'team',pc:{},trailLen:45,trailAll:true,trailW:1,tokSize:1,names:'sel'}};
const PAL=['#ff6b6b','#ffa94d','#ffe066','#69db7c','#38d9a9','#3bc9db','#4dabf7','#748ffc','#b197fc','#f783ac','#e599f7','#a9e34b'];
const pcol=p=>st.cfg.color==='player'?(st.cfg.pc[p.slot]||PAL[P.indexOf(p)%PAL.length]):C[p.team];
// ---------- helpers ----------
const fmtN=n=>Math.round(n).toLocaleString('en'),fmtK=n=>Math.abs(n)>=10000?(n/1000).toFixed(1)+'k':fmtN(n);
const fmtT=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'),pct=(a,b)=>b?Math.round(a/b*100):0;
const hname=p=>H[p.hero]?H[p.hero].name:'Hero '+p.hero,pname=p=>p.name||hname(p),icon=p=>(H[p.hero]&&H[p.hero].icon)||'';
const px=(s,t)=>M.pos[s][Math.min(DUR,Math.max(0,Math.floor(t)))*2],py=(s,t)=>M.pos[s][Math.min(DUR,Math.max(0,Math.floor(t)))*2+1];
const lerpPos=(s,t)=>{t=Math.min(DUR,Math.max(0,t));const i=Math.floor(t),f=t-i,a=M.pos[s],x0=a[i*2],y0=a[i*2+1];if(!f||i>=DUR)return[x0,y0];
 const x1=a[i*2+2],y1=a[i*2+3];if(Math.abs(x1-x0)+Math.abs(y1-y0)>1800||M.alive[s][i]!==M.alive[s][i+1])return[x0,y0];return[x0+(x1-x0)*f,y0+(y1-y0)*f]};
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
// Item colours by slot type (weapon, vitality, spirit). Values from the deadlock.wiki colour table, which says they are wiki-standardised.
const SLOTCOL={weapon:'#d5903f',vitality:'#74b01c',spirit:'#c288f0'};
const itemCol=id=>(CAT[id]&&SLOTCOL[CAT[id].s])||'var(--tx)';
// ---------- derived: fights ----------
const fights=PSQ.fightsFrom(fam.deaths&&fam.deaths.length?PSQ.deathsOf(fam.deaths):M.deaths,fam.heroDamage||[],SLOTS,px,py);

// ---------- derived: per-player metrics ----------
// "Alone" = no living teammate within this many map units when they died. If every teammate was already dead it is a wipe, not being alone.
const ALONE=4500;
const metrics={};for(const p of P){const s=p.slot,mine=M.deaths.filter(e=>e.victim===s);let deadS=0;for(let t=0;t<=DUR;t++)if(dead(s,t))deadS++;
 let alone=0,wiped=0,aloneList=[];for(const e of mine){const mates=P.filter(q=>q.team===p.team&&q.slot!==s&&!dead(q.slot,e.t-1));if(!mates.length){wiped++;continue}const dist=Math.min(...mates.map(q=>Math.hypot(px(q.slot,e.t)-px(s,e.t),py(q.slot,e.t)-py(s,e.t))));if(dist>ALONE){alone++;aloneList.push({t:e.t,dist})}}
 const cells={};for(const e of mine){const k=Math.round(px(s,e.t)/3000)+','+Math.round(py(s,e.t)/3000);cells[k]=(cells[k]||0)+1}const topCell=Object.values(cells).sort((a,b)=>b-a)[0]||0;
 const inF=fights.filter(f=>f.part.has(s)).length,firstStrikes=fights.filter(f=>f.first===s).length,firstDeaths=fights.filter(f=>{const d=M.deaths.find(e=>e.t>=f.start-2&&e.t<=f.end+3&&bySlot[e.victim]&&bySlot[e.victim].team===p.team);return d&&d.victim===s}).length;
 const sm=stats(s)||{},acc=sm.shots_hit!=null?pct(sm.shots_hit,sm.shots_hit+sm.shots_missed):null;
 metrics[s]={deaths:mine.length,deadS,deadPct:pct(deadS,DUR),alone,wiped,aloneList,topCell,inF,fightPct:pct(inF,fights.length),firstStrikes,firstDeaths,acc,lost:sm.gold_death_loss||0}}
// ---------- derived: match summary, turning points, death read ----------
const kn=n=>n+(n===1?' kill':' kills'),leadOf=(tm,t)=>teamNet(tm,t)-teamNet(1-tm,t),sgn=n=>(n>=0?'+':'-')+fmtK(Math.abs(n));
// Living players within ALONE units of player s at time t: [teammates, enemies].
const near=(s,t)=>{const me=bySlot[s];let a=0,b=0;for(const q of P){if(q.slot===s||dead(q.slot,t-1))continue;if(Math.hypot(px(q.slot,t)-px(s,t),py(q.slot,t)-py(s,t))>ALONE)continue;q.team===me.team?a++:b++}return[a,b]};
// One plain-words reading of a death, from positions only (it says what was around, not why it happened).
function deathRead(s,t){const me=bySlot[s],alive=P.filter(q=>q.team===me.team&&q.slot!==s&&!dead(q.slot,t-1)).length;if(!alive)return 'Rest of the team was already down';
 const [a,b]=near(s,t);if(!a)return b?`Alone, ${b} enem${b===1?'y':'ies'} close`:'Alone, no teammate close';if(b>a+1)return `Outnumbered ${a+1} to ${b}`;return `With the team, ${a+1} to ${b}`}
// What happened in the 15 s before a death: other deaths on the board, in plain words (positions-free, from the death record only).
function leadUp(s,t){const me=bySlot[s],out=[];for(const e of M.deaths){if(e.t>=t||e.t<t-15||e.victim===s)continue;const v=bySlot[e.victim];if(!v)continue;
  const ago=Math.round(t-e.t);if(v.team===me.team)out.push(`${esc(pname(v))} (team) died ${ago} s earlier`);else if(e.killer===s)out.push(`you killed ${esc(pname(v))} ${ago} s earlier`);else out.push(`${esc(pname(v))} (enemy) died ${ago} s earlier`)}
 return out.slice(-2).join('; ')||'Nothing else on the death record just before'}
function summaryOf(s){const p=bySlot[s],m=metrics[s],tm=p.team,mates=P.filter(q=>q.team===tm),good=[],better=[],f=p.final;
 const rank=k=>1+mates.filter(q=>q.slot!==s&&(q.final[k]||0)>(f[k]||0)).length;
 const T=Math.min(1200,DUR),lead=leadOf(tm,T),accs=P.map(q=>metrics[q.slot].acc).filter(v=>v!=null),lobby=accs.length?accs.reduce((a,b)=>a+b,0)/accs.length:null;
 if(rank('hero_dmg')===1&&f.hero_dmg>0)good.push(['Most damage to heroes on the team',`${fmtK(f.hero_dmg)}.`]);
 if(rank('net')===1)good.push(['Most souls on the team',`${fmtN(f.net)} at the end.`]);
 if(mates.length>1&&m.deaths<Math.max(...mates.map(q=>metrics[q.slot].deaths))&&mates.every(q=>q.slot===s||m.deaths<=metrics[q.slot].deaths))good.push(['Fewest deaths on the team',`${m.deaths}.`]);
 if(m.acc!=null&&lobby!=null&&m.acc>=lobby+3)good.push(['Aim above the lobby',`${m.acc}% of shots hit against ${Math.round(lobby)}% for everyone.`]);
 if(fights.length>=3&&m.firstStrikes>=2)good.push(['Started fights',`${m.firstStrikes} of ${fights.length}.`]);
 if(lead>=3000)good.push([`Team ahead at ${fmtT(T)}`,`${sgn(lead)} souls.`]);
 if(m.deaths>=3&&m.alone>=Math.ceil(m.deaths/2))better.push(['Deaths away from the group',`${m.alone} of ${m.deaths} came with no living teammate within ${fmtN(ALONE)} units.`]);
 if(m.deadPct>=20)better.push(['Time spent dead',`${m.deadPct}% of the match (${fmtT(m.deadS)}).`]);
 if(fights.length>=3&&m.firstDeaths>=2)better.push(['First of the team to go down',`in ${m.firstDeaths} of ${fights.length} fights.`]);
 if(m.topCell>=3)better.push(['Same spot, again',`${m.topCell} deaths in one area of the map.`]);
 if(m.lost>=3000&&rank('net')>1)better.push(['Souls lost to dying',`${fmtK(m.lost)}.`]);
 if(lead<=-3000)better.push([`Team behind at ${fmtT(T)}`,`${sgn(lead)} souls.`]);
 if(fights.length>=4&&m.fightPct<40)better.push(['Few fights joined',`${m.inF} of ${fights.length}.`]);
 // turning points: souls are only sampled every 3 minutes, so the lead is compared across the 3-minute stretch the fight sits in
 const swings=fights.map((x,i)=>({x,i,b:Math.floor(x.start/180),sw:leadOf(tm,Math.min(DUR,(Math.floor(x.start/180)+1)*180))-leadOf(tm,Math.floor(x.start/180)*180)})).filter(o=>Math.abs(o.sw)>=1000).sort((a,b)=>Math.abs(b.sw)-Math.abs(a.sw)).reduce((acc,o)=>acc.length<2&&acc.every(q=>q.b!==o.b)?[...acc,o]:acc,[]).sort((a,b)=>a.x.start-b.x.start);
 const mine=fights.filter(x=>x.part.has(s)).map(x=>({x,d:x.kills[tm]-x.kills[1-tm]})).sort((a,b)=>b.d-a.d)[0];
 const dd=(D.players[s]&&D.players[s].deaths||[]).slice().sort((a,b)=>(b[2]||0)-(a[2]||0))[0];
 // souls lost to deaths are only totalled at each 3-minute sample, so find the stretch where the most were lost
 const smp=lastSamples(s);let lostMax=null;smp.forEach((x,i)=>{const d=(x.gold_death_loss||0)-(i?(smp[i-1].gold_death_loss||0):0);if(d>0&&(!lostMax||d>lostMax.v))lostMax={v:d,from:i?smp[i-1].time_stamp_s:0,to:x.time_stamp_s}});
 return{p,m,good:good.slice(0,2),better:better.slice(0,2),swings,best:mine&&mine.d>=2?mine:null,costly:dd&&dd[2]>0?dd:null,lostMax,tm}}
// ---------- UI state ----------
const mb=$('mb'),cv=$('cv'),cx=cv.getContext('2d'),toks={};
for(const p of P){const b=document.createElement('button');b.className='tok';b.style.setProperty('--c',pcol(p));b.style.backgroundImage=`url(${icon(p)})`;b.setAttribute('aria-label',pname(p));b.innerHTML=`<span class="n">${pname(p)}</span>`;b.onclick=()=>select(p.slot);mb.appendChild(b);toks[p.slot]=b}
const NEED={board:['board'],fights:['deaths'],kills:['deaths'],abilities:['casts']};
const HAS=k=>(NEED[k]||[]).every(f=>!!HAVE[f]);
const TABS=[['overview','Overview'],['board','Scoreboard'],['players','Players'],['fights','Fights'],['kills','Kills'],['objectives','Objectives'],['teams','Teams'],['vs','VS'],['career','Career'],['souls','Souls'],['damage','Damage'],['abilities','Abilities'],['coach','Coach'],['verdicts','Verdicts']];
$('tabs').innerHTML=TABS.map(([k,l])=>`<button role="tab" data-k="${k}" aria-selected="${k===st.tab}" aria-disabled="${HAS(k)?'false':'true'}" style="${HAS(k)?'':'opacity:.45'}" title="${HAS(k)?'':'needs '+NEED[k].join(' + ')}">${l}</button>`).join('');
$('tabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.tab=b.dataset.k;for(const x of $('tabs').children)x.setAttribute('aria-selected',x===b);pane()};
function seg(id,key){$(id).onclick=e=>{const b=e.target.closest('button');if(!b)return;for(const x of $(id).children)x.setAttribute('aria-pressed',x===b);st[key]=key==='spd'?+b.dataset.v:b.dataset.v;draw()}}seg('spd','spd');seg('trail','trail');
function select(s){st.sel=s;selcard();if(['overview','career','vs','board','players','kills','souls','damage','abilities','coach','verdicts'].includes(st.tab))pane();draw()}
function followBox(){const p=bySlot[st.sel],b=$('fbox');if(!p){b.innerHTML='';return}let notes='';
 if(st.follow){const L=coachList(p).filter(x=>x.jump!=null).slice(0,4),[k,d,a]=kdaAt(st.sel,Math.floor(st.t));
  notes=`<div class="fb-kda"><b id="fb-k">${k} / ${d} / ${a}</b> <span class="muted">kills, deaths, assists so far</span></div>`+(L.length?`<ul class="fb-notes">${L.map(x=>`<li><button data-ot="${x.jump}" class="${x.tone}"><span>${fmtT(x.jump)}</span>${x.head} <small class="inf">${x.src==='seen'?'seen':'inferred'}</small></button></li>`).join('')}</ul>`:'<p class="muted">No coach notes with a time on them.</p>')}
 b.innerHTML=`<button class="fbtn fb-btn" id="follow" aria-pressed="${!!st.follow}">${st.follow?'Following '+esc(pname(p)):'Follow this player'}</button><small class="muted">${st.follow?'Only their trail, kills and deaths show. Others fade.':'Fades the others and shows only their trail, kills and deaths.'}</small>`+notes;
 $('follow').onclick=()=>{st.follow=!st.follow;followBox();draw()};b.querySelectorAll('[data-ot]').forEach(x=>x.onclick=()=>{st.t=Math.max(0,+x.dataset.ot-5);draw()})}
function selcard(){followBox();const p=bySlot[st.sel],sm=stats(st.sel)||{};$('selcard').style.setProperty('--c',C[p.team]);$('selcard').innerHTML=`<img src="${icon(p)}" alt=""><div><b>${pname(p)}</b><small>${hname(p)} · ${TN[p.team]}${D.players[p.slot]&&D.players[p.slot].mvp?' · MVP rank '+D.players[p.slot].mvp:''}</small></div>`}
const chipsHtml=()=>[0,1].map(t=>`<div class="chips" style="margin-bottom:6px">${P.filter(p=>p.team===t).map(p=>`<button class="chip" data-s="${p.slot}" style="--c:${C[t]}" aria-pressed="${p.slot===st.sel}"><img src="${icon(p)}" alt="">${pname(p)}</button>`).join('')}</div>`).join('');
const bindChips=()=>document.querySelectorAll('.chip[data-s]').forEach(b=>b.onclick=()=>select(+b.dataset.s));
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
// ---------- kill feed ----------
// Every death in the replay's own record, oldest first. A death more than 8 s after the one before starts a new fight,
// and the row gets a gap above it, so the list reads in the same groups as the Fights tab.
const feed=(fam.deaths||[]).map(r=>({t:r.t,victim:r.victim,killer:r.killer&&r.killer!==r.victim?r.killer:0,self:r.killer>0&&r.killer===r.victim,headshot:!!r.headshot,
 assists:[r.a1,r.a2,r.a3,r.a4,r.a5].filter(x=>x>0&&x!==r.victim&&x!==r.killer)})).sort((a,b)=>a.t-b.t);
const kfWho=(s,cls,self)=>{const p=SLOTS[s];if(!s||!p)return `<span class="kf-p kf-env ${cls}">${self?'Own death':'Creep or boss'}</span>`;
 return `<span class="kf-p ${cls}" style="--c:${C[p.team]}">${icon(p)?`<img src="${icon(p)}" alt="">`:''}<span>${esc(pname(p))}</span></span>`};
const kfMate=s=>{const p=SLOTS[s];if(!p)return '';return icon(p)?`<img src="${icon(p)}" alt="${esc(pname(p))}" title="${esc(pname(p))}" style="--c:${C[p.team]}">`:`<i style="--c:${C[p.team]}">${esc(pname(p))}</i>`};
function killsPane(){
 if(!HAS('kills')||!feed.length)return missingCard('Kills',NEED.kills);
 const sel=st.sel,mode=st.kf==='sel'?'sel':'all',selP=bySlot[sel];
 // The board's slots and the replay's slots are matched through SLOTS by account, so compare players, not numbers.
 const isSel=s=>SLOTS[s]&&selP&&SLOTS[s]===selP;
 const rows=mode==='sel'?feed.filter(e=>isSel(e.killer)||isSel(e.victim)||e.assists.some(isSel)):feed;
 const byTeam=[0,1].map(t=>feed.filter(e=>SLOTS[e.killer]&&SLOTS[e.killer].team===t).length),env=feed.filter(e=>!SLOTS[e.killer]).length;
 const mine=selP?{k:feed.filter(e=>isSel(e.killer)).length,d:feed.filter(e=>isSel(e.victim)).length,a:feed.filter(e=>e.assists.some(isSel)).length}:null;
 let last=-99;
 const body=rows.map(e=>{const gap=e.t-last>8;last=e.t;const k=SLOTS[e.killer];
  return `${gap?'<tr class="kf-gap" aria-hidden="true"><td colspan="4"></td></tr>':''}<tr class="click kf-row" data-kt="${e.t}" data-v="${e.victim}" style="--k:${k?C[k.team]:'var(--mute)'}">
   <td class="num kf-t">${fmtT(e.t)}</td><td class="l">${kfWho(e.killer,'kf-killer',e.self)}</td>
   <td class="l">${kfWho(e.victim,'kf-victim')}${e.headshot?'<span class="kf-hs">headshot</span>':''}</td>
   <td class="l kf-as">${e.assists.map(kfMate).join('')||'<span class="muted">—</span>'}</td></tr>`}).join('');
 return `<section class="card"><h2>Kill feed <small>${feed.length} deaths from the replay</small></h2>
  <div class="kf-sum"><span style="color:${C[0]}">${TN[0]} ${byTeam[0]}</span><span style="color:${C[1]}">${TN[1]} ${byTeam[1]}</span>${env?`<span class="muted">${env} by ${feed.some(e=>e.self)?'creeps, bosses or themselves':'creeps or bosses'}</span>`:''}</div>
  <div class="kf-mode" role="group" aria-label="Which kills to list"><button data-kf="all" aria-pressed="${mode==='all'}">Every kill</button><button data-kf="sel" aria-pressed="${mode==='sel'}" style="--c:${selP?C[selP.team]:'var(--tx)'}">Only ${selP?esc(pname(selP)):'the selected player'}</button>
  ${mode==='sel'&&mine?`<span class="muted">${mine.k} kills, ${mine.d} deaths, ${mine.a} assists. Pick another player on the map to switch.</span>`:''}</div>
  <div class="kf-wrap"><table class="kf"><thead><tr><th>Clock</th><th class="l">Killed by</th><th class="l">Died</th><th class="l">Assists</th></tr></thead><tbody>${body||`<tr><td colspan="4" class="l muted">No kills, deaths or assists for this player.</td></tr>`}</tbody></table></div>
  <p class="muted kf-note">Click a row to jump the map to a few seconds before that kill. A gap between rows means a new fight.</p></section>`}
// ---------- scoreboard ----------
// The end-of-match line for each player, taken from the last second the replay's board family recorded for them,
// and the items they still held: every purchase in the items family, minus the ones they later sold.
const finalRow={};(fam.board||[]).forEach(r=>{if(!finalRow[r.slot]||r.t>finalRow[r.slot].t)finalRow[r.slot]=r});
const heldItems={};(fam.items||[]).slice().sort((a,b)=>a.t-b.t).forEach(r=>{const h=heldItems[r.slot]=heldItems[r.slot]||[];
 if(r.sell){const i=h.lastIndexOf(r.item);if(i>=0)h.splice(i,1)}else h.push(r.item)});
const statAt=(s,t,k)=>{const a=lastSamples(s);let p0={time_stamp_s:0},v0=0;for(const x of a){const v=x[k]||0;if(x.time_stamp_s>=t){const span=x.time_stamp_s-p0.time_stamp_s;return span>0?v0+(v-v0)*(t-p0.time_stamp_s)/span:v}p0=x;v0=v}return v0};
const farmEnd=s=>{const x=stats(s)||{};return{tk:x.creep_kills||0,ck:x.neutral_kills||0,ts:x.gold_lane_creep||0,cs:x.gold_neutral_creep||0}};
// ---------- souls and damage by source (own code, see sources.js) ----------
const SGROUPS=[['hero','Hero kills','#f5b042'],['assist','Assists','#ffd166'],['lane','Lane troopers','#69e0a2'],['camp','Camp monsters','#6aa5ff'],['boss','Bosses','#c58aff'],['treasure','Treasure','#7fd4ff'],['deny','Denies','#ff9ec4'],['other','Other','#b0a4d9']];
const DGROUPS=[['weapons','Weapons','#f5b042'],['melee','Melee','#ff9ec4'],['abilities','Abilities','#6aa5ff'],['other','Other','#b0a4d9']];
const soulsOf=s=>SRCX.soulsBySource(D.players[s]&&D.players[s].gold_sources);
const dmgOf=s=>SRCX.damageBySource(D.cat&&D.cat[s],(D.dmgSrc[s]||[]).filter(x=>x.type==='Items').reduce((a,x)=>a+x.hero,0),stats(s));
const stackBar=(groups,o,tot)=>`<div class="bar sx-bar" role="img" aria-label="${groups.map(([k,l])=>l+' '+pct(o[k],tot)+'%').join(', ')}">${groups.map(([k,l,c])=>o[k]>0?`<i style="width:${o[k]/tot*100}%;background:${c}" title="${l}: ${fmtN(o[k])} (${pct(o[k],tot)}%)"></i>`:'').join('')}</div>`;
const legend=groups=>`<div class="sx-leg">${groups.map(([k,l,c])=>`<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>`;
function boardSrc(view){
 const win=M.result.find(r=>r.win==1),souls=view==='souls',G=souls?SGROUPS:DGROUPS;
 const val=p=>souls?soulsOf(p.slot):dmgOf(p.slot),tot=o=>souls?o.total:o.heroes;
 const extra=souls?[['lost','Lost to deaths']]:[['items','Item damage'],['troopers','To troopers'],['camps','To camps'],['boss','To bosses and towers']];
 const lost=p=>(stats(p.slot)||{}).gold_death_loss||0;
 const team=t=>{const list=P.filter(p=>p.team===t).sort((a,b)=>tot(val(b))-tot(val(a))),sum=k=>list.reduce((a,p)=>a+(k==='lost'?lost(p):val(p)[k]||0),0),big={};
  [...G.map(g=>g[0]),...extra.map(e=>e[0]),'tot'].forEach(k=>big[k]=Math.max(...list.map(p=>k==='tot'?tot(val(p)):k==='lost'?lost(p):val(p)[k]||0)));
  const c=(p,k)=>{const v=k==='tot'?tot(val(p)):k==='lost'?lost(p):val(p)[k]||0;return `<td class="num${v&&v===big[k]?' sb-top':''}">${v?fmtK(v):'-'}</td>`};
  return `<section class="card sb-team" style="--c:${C[t]}"><div class="team-h" style="--c:${C[t]}"><span>${TN[t]}${win&&win.team===t?' won':''}</span><small>${fmtN(list.reduce((a,p)=>a+tot(val(p)),0))} ${souls?'souls counted':'damage to enemy heroes'}</small></div>
  <div class="sb-wrap"><table class="sb"><thead><tr><th class="l">Player</th><th>${souls?'Souls':'To heroes'}</th>${G.map(g=>`<th>${g[1]}</th>`).join('')}${extra.map(e=>`<th>${e[1]}</th>`).join('')}<th class="l">Share</th></tr></thead><tbody>
  ${list.map(p=>`<tr class="click${st.sel===p.slot?' me':''}" data-sb="${p.slot}"><td class="l">${who(p)}</td>${c(p,'tot')}${G.map(g=>c(p,g[0])).join('')}${extra.map(e=>c(p,e[0])).join('')}<td class="l sx-cell">${stackBar(G,val(p),tot(val(p))||1)}</td></tr>`).join('')}
  </tbody><tfoot><tr><td class="l">Team</td><td class="num">${fmtK(list.reduce((a,p)=>a+tot(val(p)),0))}</td>${G.map(g=>`<td class="num">${fmtK(sum(g[0]))}</td>`).join('')}${extra.map(e=>`<td class="num">${fmtK(sum(e[0]))}</td>`).join('')}<td></td></tr></tfoot></table></div></section>`};
 const note=souls?'Souls are counted by where they came from, up to the last recorded sample. Treasure is souls from pickups; denies are souls from denying enemy troopers. Lost to deaths is shown on its own and is not part of the total.'
  :'Damage is what the match log credits to each source against the enemy team. Weapons, melee and abilities add up to the total. Item damage is already counted inside those, so it is shown on its own. This log counts more than the replay\'s own "damage to heroes" total, so use it for the split rather than the exact number.';
 return legend(G)+team(0)+team(1)+`<p class="muted sb-note">${note} Click a player to follow them on the map.</p>`}
function boardTabs(){return `<div class="seg sx-seg" role="group" aria-label="Scoreboard view">${[['main','Overview'],['souls','Souls by source'],['damage','Damage by source']].map(([k,l])=>`<button data-bv="${k}" aria-pressed="${(st.bv||'main')===k}">${l}</button>`).join('')}</div>`}
function boardPane(){
 if(st.bv==='souls'||st.bv==='damage')return boardTabs()+boardSrc(st.bv);
 return boardTabs()+boardMain()}
function boardMain(){
 const rows=Object.values(finalRow);
 if(!HAS('board')||!rows.length)return missingCard('Scoreboard',NEED.board);
 const cols=[['level','Level'],['kda','K / D / A'],['net','Souls'],['hero_dmg','Hero damage'],['obj_dmg','Objective damage'],['hero_heal','Healing'],['last_hits','Last hits'],['tk','Troopers killed'],['ck','Camp monsters killed']];
 // The best value in each column across all twelve is set in the team colour of whoever holds it.
 rows.forEach(r=>{const p=SLOTS[r.slot],f=p?farmEnd(p.slot):{};r.tk=f.tk||0;r.ck=f.ck||0;r.ts=f.ts||0;r.cs=f.cs||0});
 const best={};cols.forEach(([k])=>{if(k!=='kda')best[k]=Math.max(...rows.map(r=>r[k]||0))});
 const minutes=Math.max(1,DUR/60),win=M.result.find(r=>r.win==1);
 const team=t=>{const list=rows.filter(r=>r.team===t).sort((a,b)=>b.net-a.net),tot=k=>list.reduce((a,r)=>a+(r[k]||0),0);
  const cell=(r,k,txt)=>`<td class="num${r[k]&&r[k]===best[k]?' sb-top':''}">${txt}</td>`;
  return `<section class="card sb-team" style="--c:${C[t]}"><div class="team-h" style="--c:${C[t]}"><span>${TN[t]}${win&&win.team===t?' won':''}</span><small>${tot('kills')} kills, ${fmtN(tot('net'))} souls</small></div>
  <div class="sb-wrap"><table class="sb"><thead><tr><th class="l">Player</th>${cols.map(([k,l])=>`<th>${l}</th>`).join('')}<th class="l">Items held at the end</th></tr></thead><tbody>
  ${list.map(r=>{const p=SLOTS[r.slot],hero=H[r.hero],it=heldItems[r.slot]||[];
   const sel=p&&bySlot[st.sel]===p;
   return `<tr class="click${sel?' me':''}" data-sb="${p?p.slot:''}">
    <td class="l"><span class="who" style="--c:${C[t]}">${hero&&hero.icon?`<img src="${hero.icon}" alt="">`:''}<span>${esc(p?pname(p):'Slot '+r.slot)}<small>${esc(hero?hero.name:'Hero '+r.hero)}</small></span></span></td>
    ${cell(r,'level',r.level)}<td class="num">${r.kills} / ${r.deaths} / ${r.assists}</td>
    ${cell(r,'net',fmtN(r.net))}${cell(r,'hero_dmg',fmtK(r.hero_dmg))}${cell(r,'obj_dmg',fmtK(r.obj_dmg))}${cell(r,'hero_heal',fmtK(r.hero_heal))}
    <td class="num${r.last_hits===best.last_hits?' sb-top':''}">${r.last_hits}<small class="muted"> / ${r.denies}</small></td>
    <td class="num${r.tk&&r.tk===best.tk?' sb-top':''}" title="${fmtN(r.ts)} souls from troopers">${r.tk}</td><td class="num${r.ck&&r.ck===best.ck?' sb-top':''}" title="${fmtN(r.cs)} souls from camps">${r.ck}</td>
    <td class="l sb-items">${it.map(id=>CAT[id]&&CAT[id].f?`<img src="${CAT[id].f}" alt="${esc(CAT[id].n)}" title="${esc(CAT[id].n)}">`:'').join('')||'<span class="muted">none</span>'}</td></tr>`}).join('')}
  </tbody><tfoot><tr><td class="l">Team</td><td></td><td class="num">${tot('kills')} / ${tot('deaths')} / ${tot('assists')}</td><td class="num">${fmtN(tot('net'))}</td><td class="num">${fmtK(tot('hero_dmg'))}</td><td class="num">${fmtK(tot('obj_dmg'))}</td><td class="num">${fmtK(tot('hero_heal'))}</td><td class="num">${tot('last_hits')}</td><td class="num">${tot('tk')}</td><td class="num">${tot('ck')}</td><td class="l muted">${fmtN(tot('net')/minutes)} souls a minute</td></tr></tfoot></table></div></section>`};
 return team(0)+team(1)+`<p class="muted sb-note">From the replay's last recorded second. Bold values are the best in the match. Last hits are shown with denies after the slash. Troopers and camp monsters killed come from the game's match record; hover them for the souls they gave. Click a player to follow them on the map.</p>`}
// ---------- objectives ----------
// Names follow the in-game structures. Lane is read from the objective id: guardians 1-4, walkers 5-8, base guardians 12-15.
const LANE={1:'left',2:'left-middle',3:'middle',4:'right'};
function objName(id){if(id>=1&&id<=4)return LANE[id]+' Guardian';if(id>=5&&id<=8)return LANE[id-4]+' Walker';if(id>=12&&id<=15)return LANE[id-11]+' base Guardian';
 if(id===10||id===11)return 'Shrine';if(id===9)return 'Titan';if(id===0)return 'Patron';return 'Structure '+id}
const OBJEV0=[...ctx.OBJ.filter(o=>o.destroyed_time_s>0).map(o=>({t:o.destroyed_time_s,kind:'obj',lost:o.team,taker:1-o.team,id:o.team_objective_id,name:objName(o.team_objective_id),siege:o.first_damage_time_s?o.destroyed_time_s-o.first_damage_time_s:null})),
 ...ctx.MID.map(m=>({t:m.destroyed_time_s,kind:'mid',taker:m.team_claimed,killer:m.team_killed}))].sort((a,b)=>a.t-b.t);
const objShape=(e,c)=>{const sz=14;
 if(e.kind==='idol')return `<svg class="ob-i" viewBox="0 0 16 16" width="${sz}" height="${sz}" aria-hidden="true"><path d="M8 1 10 6 15 6.2 11 9.4 12.4 14.5 8 11.6 3.6 14.5 5 9.4 1 6.2 6 6Z" fill="#ffd34d" stroke="${c}" stroke-width="1.6"/></svg>`;
 if(e.kind==='rift')return `<svg class="ob-i" viewBox="0 0 16 16" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="${c}" stroke-width="2.6"/><circle cx="8" cy="8" r="2" fill="${c}"/></svg>`;
 if(e.kind==='mid')return `<svg class="ob-i" viewBox="0 0 16 16" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="${c}" stroke="#000a" stroke-width="1.5"/><circle cx="8" cy="8" r="2.2" fill="#0009"/></svg>`;
 const dia=e.id===9||e.id===0||e.id===10||e.id===11;return `<svg class="ob-i" viewBox="0 0 16 16" width="${sz}" height="${sz}" aria-hidden="true">${dia?`<path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill="${c}" stroke="#000a" stroke-width="1.5"/>`:`<rect x="${e.id>=5&&e.id<=8?2:3.5}" y="${e.id>=5&&e.id<=8?2:3.5}" width="${e.id>=5&&e.id<=8?12:9}" height="${e.id>=5&&e.id<=8?12:9}" fill="${c}" stroke="#000a" stroke-width="1.5"/>`}</svg>`};
function objPane(){const OBJEV=[...OBJEV0,...(LD.wev||[])].sort((a,b)=>a.t-b.t);
 if(!OBJEV.length)return `<section class="card"><h2>Objectives</h2><p class="muted">This match's record has no structure or Mid-Boss times.</p></section>`;
 const lost=[0,1].map(tm=>OBJEV.filter(e=>e.kind==='obj'&&e.lost===tm).length),mids=[0,1].map(tm=>OBJEV.filter(e=>e.kind==='mid'&&e.taker===tm).length);
 const strip=OBJEV.map(e=>{const cc=e.taker==null?'#8a8494':C[e.taker];return `<button class="ob-dot ${e.taker===1?'dn':'up'}" style="left:${e.t/DUR*100}%;--c:${cc}" data-ot="${e.kind==='idol'||e.kind==='rift'?Math.max(0,e.t-8):e.t}" title="${fmtT(e.t)} ${e.kind==='mid'?'Mid-Boss':e.kind==='idol'?'Idol delivered':e.kind==='rift'?'Rift '+e.num:esc(e.name)}" aria-label="Jump to ${fmtT(e.t)}">${objShape(e,cc)}</button>`}).join('');
 const idols=[0,1].map(tm=>OBJEV.filter(e=>e.kind==='idol'&&e.taker===tm).length),rifts=[0,1].map(tm=>OBJEV.filter(e=>e.kind==='rift'&&e.taker===tm).length),hasW=!!(LD.wev&&LD.wev.length);
 const row=e=>{const cc=e.taker==null?'#8a8494':C[e.taker];
  if(e.kind==='idol')return `<li class="ob-row" data-ot="${Math.max(0,e.t-8)}" style="--c:${cc}"><b class="num">${fmtT(e.t)}</b>${objShape(e,cc)}<span><span style="color:${cc}">${TN[e.taker]}</span> delivered the Idol${e.p?` <small class="muted">carried in by ${esc(pname(e.p))} (${esc(hname(e.p))})</small>`:''}</span></li>`;
  if(e.kind==='rift')return `<li class="ob-row" data-ot="${Math.max(0,e.t-8)}" style="--c:${cc}"><b class="num">${fmtT(e.t)}</b>${objShape(e,cc)}<span>${e.taker==null?`Rift ${e.num} closed with no team scoring it`:`<span style="color:${cc}">${TN[e.taker]}</span> captured Rift ${e.num}`}${e.opened!=null&&e.taker!=null?` <small class="muted">${e.t-e.opened} s after it opened</small>`:''}</span></li>`;
  if(e.kind==='mid'){const steal=e.taker!==e.killer;return `<li class="ob-row" data-ot="${e.t}" style="--c:${C[e.taker]}"><b class="num">${fmtT(e.t)}</b>${objShape(e,C[e.taker])}<span><span style="color:${C[e.taker]}">${TN[e.taker]}</span> ${steal?`stole the Mid-Boss after <span style="color:${C[e.killer]}">${TN[e.killer]}</span> killed it`:'killed the Mid-Boss and took the Rejuvenator'}</span></li>`}
  return `<li class="ob-row" data-ot="${e.t}" style="--c:${C[e.taker]}"><b class="num">${fmtT(e.t)}</b>${objShape(e,C[e.taker])}<span><span style="color:${C[e.taker]}">${TN[e.taker]}</span> destroyed ${TN[e.lost]}'s ${esc(e.name)}${e.siege!=null&&e.siege>0?` <small class="muted">${e.siege<90?e.siege+' s':Math.round(e.siege/60)+' min'} after the first hit</small>`:''}</span></li>`};
 return `<section class="card"><h2>Objectives <small>structures, Mid-Boss${LD.wev&&LD.wev.length?', Idol and Rifts':''}, in order</small></h2>
 <div class="ob-sum">${[0,1].map(tm=>`<div style="--c:${C[1-tm]}"><b style="color:${C[1-tm]}">${TN[1-tm]}</b><span>destroyed ${lost[tm]} structures, took the Mid-Boss ${mids[1-tm]}×${hasW?`, delivered the Idol ${idols[1-tm]}×, captured ${rifts[1-tm]} Rift${rifts[1-tm]===1?'':'s'}`:''}</span></div>`).join('')}</div>
 <div class="ob-strip" aria-label="Objectives over the match">${strip}<span class="ob-mid"></span>${Array.from({length:Math.floor(DUR/300)+1},(_,i)=>`<span class="ob-tick" style="left:${i*300/DUR*100}%">${i*5}:00</span>`).join('')}</div>
 <ol class="ob-list">${OBJEV.map(row).join('')}</ol>
 <p class="muted ob-note">Amber's events sit above the line, Sapphire's below. Click any of them to jump the map there. Towers on the map turn grey when they fall.</p></section>`}
// ---------- teams ----------
// Small SVG line chart drawn in a fixed 800-wide box that scales with the card.
function lines(series,{h=230,fmt=fmtK,mid=false,W=520}={}){const pad=8,top=12,bot=22,xs=t=>pad+t/DUR*(W-pad*2-46);let lo=0,hi=1;for(const s of series)for(const [,v] of s.pts){hi=Math.max(hi,v);lo=Math.min(lo,v)}
 if(mid){const m=Math.max(Math.abs(lo),hi);lo=-m;hi=m}const ys=v=>top+(hi-v)/(hi-lo||1)*(h-top-bot);
 const grid=Array.from({length:Math.floor(DUR/300)+1},(_,i)=>`<line x1="${xs(i*300)}" x2="${xs(i*300)}" y1="${top}" y2="${h-bot}" class="g"/><text x="${xs(i*300)+3}" y="${h-6}">${i*5}:00</text>`).join('');
 const zero=mid||lo<0?`<line x1="${pad}" x2="${W-46}" y1="${ys(0)}" y2="${ys(0)}" class="z"/>`:'';
 const paths=series.map(s=>{const d=s.pts.map(([t,v],i)=>(i?'L':'M')+xs(t).toFixed(1)+' '+ys(v).toFixed(1)).join('');const [lt,lv]=s.pts[s.pts.length-1];return `<path d="${d}" stroke="${s.c}" class="ln"${s.dash?' stroke-dasharray="6 5"':''}/><text x="${xs(lt)+5}" y="${ys(lv)+4}" fill="${s.c}" class="end">${fmt(lv)}</text>`}).join('');
 return `<svg class="ch" viewBox="0 0 ${W} ${h}" role="img" aria-label="${series.map(s=>s.label).join(' and ')} over time">${grid}${zero}${paths}</svg>`}
const DKIND={1:['Weapon','#f0d48a'],2:['Spirit','#b58cff'],3:['Melee','#ff8f7d'],7:['Other','#7fd6c2']};
function teamsPane(){const step=30,ts=[];for(let t=0;t<=DUR;t+=step)ts.push(t);if(ts[ts.length-1]!==DUR)ts.push(DUR);
 const nw=[0,1].map(tm=>({c:C[tm],label:TN[tm]+' souls',pts:ts.map(t=>[t,teamNet(tm,t)])}));
 const bins=Math.ceil(DUR/300),kb=[0,1].map(tm=>{const a=new Array(bins).fill(0);for(const e of M.deaths){const k=bySlot[e.killer];if(k&&k.team===tm)a[Math.min(bins-1,Math.floor(e.t/300))]++}return a});
 const kmax=Math.max(1,...kb[0],...kb[1]);
 const kbars=`<div class="kb">${kb[0].map((_,i)=>`<div class="kb-c"><div class="kb-b"><i style="height:${kb[0][i]/kmax*100}%;background:${C[0]}" title="Amber ${kb[0][i]}"><b>${kb[0][i]||''}</b></i><i style="height:${kb[1][i]/kmax*100}%;background:${C[1]}" title="Sapphire ${kb[1][i]}"><b>${kb[1][i]||''}</b></i></div><small>${i*5}–${Math.min(i*5+5,Math.ceil(DUR/60))}</small></div>`).join('')}</div>`;
 let troopers='<p class="muted">Loading the replay\'s trooper data…</p>';
 if(!HAVE.minions)troopers='<p class="muted">This match has no replay trooper data, so this chart is not available.</p>';
 else if(LD.troop){if(!LD.tcount){LD.tcount=[[],[]];for(let t=0;t<=DUR;t++){const a=LD.troop[t]||[];let n0=0,n1=0;for(let i=2;i<a.length;i+=3)a[i]===0?n0++:n1++;LD.tcount[0][t]=n0;LD.tcount[1][t]=n1}}
  troopers=lines([0,1].map(tm=>({c:C[tm],label:TN[tm]+' troopers',pts:ts.map(t=>{let sum=0,n=0;for(let q=Math.max(0,t-29);q<=t;q++){sum+=LD.tcount[tm][q]||0;n++}return[t,Math.round(sum/n)]})})),{fmt:v=>String(v)})}
 const farmT=(tm,t,k)=>P.filter(p=>p.team===tm).reduce((a,p)=>a+statAt(p.slot,t,k),0);
 const farmSeries=[0,1].flatMap(tm=>[{c:C[tm],label:TN[tm]+' troopers',pts:ts.map(t=>[t,farmT(tm,t,'creep_kills')])},{c:C[tm],dash:1,label:TN[tm]+' camp monsters',pts:ts.map(t=>[t,farmT(tm,t,'neutral_kills')])}]);
 const farmEndT=(tm,k)=>P.filter(p=>p.team===tm).reduce((a,p)=>a+(farmEnd(p.slot)[k]||0),0);
 const fr=Object.values(finalRow),tot=(tm,k)=>fr.filter(r=>r.team===tm).reduce((a,r)=>a+(r[k]||0),0);
 const farm=fr.length?`<table class="tm-farm"><thead><tr><th class="l"></th><th>Last hits</th><th>Denies</th><th>Troopers killed</th><th>Camp monsters killed</th><th>Objective damage</th><th>Healing</th></tr></thead><tbody>${[0,1].map(tm=>`<tr><td class="l"><b style="color:${C[tm]}">${TN[tm]}</b></td><td class="num">${fmtN(tot(tm,'last_hits'))}</td><td class="num">${fmtN(tot(tm,'denies'))}</td><td class="num" title="${fmtN(farmEndT(tm,'ts'))} souls">${fmtN(farmEndT(tm,'tk'))}</td><td class="num" title="${fmtN(farmEndT(tm,'cs'))} souls">${fmtN(farmEndT(tm,'ck'))}</td><td class="num">${fmtK(tot(tm,'obj_dmg'))}</td><td class="num">${fmtK(tot(tm,'hero_heal'))}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">Needs the replay\'s board data.</p>';
 let dmg='<p class="muted">Needs the replay\'s hero damage data.</p>';
 if(fam.heroDamage&&fam.heroDamage.length){const by={};for(const r of fam.heroDamage){const p=SLOTS[r.slot];if(!p||!r.dealt)continue;const o=by[p.slot]=by[p.slot]||{1:0,2:0,3:0,7:0};o[DKIND[r.kind]?r.kind:7]+=r.dealt}
  const mx=Math.max(1,...Object.values(by).map(o=>o[1]+o[2]+o[3]+o[7]));
  dmg=`<div class="dk-key">${Object.values(DKIND).map(([n,c])=>`<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>`+[0,1].map(tm=>`<div class="dk-team"><b style="color:${C[tm]}">${TN[tm]}</b>${P.filter(p=>p.team===tm&&by[p.slot]).sort((a,b)=>{const s=o=>o[1]+o[2]+o[3]+o[7];return s(by[b.slot])-s(by[a.slot])}).map(p=>{const o=by[p.slot],sum=o[1]+o[2]+o[3]+o[7];
   return `<div class="dk-row">${who(p)}<div class="dk-bar" style="width:${sum/mx*100}%">${[1,2,3,7].map(k=>o[k]?`<i style="flex:${o[k]};background:${DKIND[k][1]}" title="${DKIND[k][0]} ${fmtN(o[k])}"></i>`:'').join('')}</div><span class="num">${fmtK(sum)}</span></div>`}).join('')}</div>`).join('')}
 return `<div class="row2"><section class="card"><h2>Souls per team <small>every 30 seconds</small></h2>${lines(nw)}</section>
 <section class="card"><h2>Kills per team <small>in 5-minute blocks</small></h2>${kbars}</section></div>
 <div class="row2"><section class="card"><h2>Troopers on the map <small>alive per team, 30-second average</small></h2>${troopers}</section>
 <section class="card"><h2>Lane and jungle work <small>end of match</small></h2>${farm}</section></div>
 <section class="card"><h2>Troopers and camps killed <small>running total per team · solid troopers, dashed camp monsters</small></h2>${lines(farmSeries,{fmt:v=>fmtN(v),W:1040,h:260})}<p class="muted tm-src">Souls from troopers: <b style="color:${C[0]}">${fmtK(farmEndT(0,'ts'))}</b> Amber, <b style="color:${C[1]}">${fmtK(farmEndT(1,'ts'))}</b> Sapphire. From camps: <b style="color:${C[0]}">${fmtK(farmEndT(0,'cs'))}</b> Amber, <b style="color:${C[1]}">${fmtK(farmEndT(1,'cs'))}</b> Sapphire.</p></section>
 <section class="card"><h2>Hero damage by type <small>damage dealt to enemy heroes</small></h2>${dmg}</section>`}
// ---------- VS: two players side by side ----------
function playerVs(){const A=bySlot[st.sel];
 // default rival: the enemy who killed the selected player most, else the enemy in the same lane, else the first enemy
 if(!st.vs||st.vs===st.sel||!bySlot[st.vs]){const foes=P.filter(p=>p.team!==A.team),cnt=s=>M.deaths.filter(e=>e.victim===A.slot&&e.killer===s).length;st.vs=(foes.slice().sort((x,y)=>cnt(y.slot)-cnt(x.slot)||(y.lane===A.lane)-(x.lane===A.lane))[0]||P.find(p=>p!==A)).slot}
 const B=bySlot[st.vs],fA=A.final,fB=B.final,rA=Object.values(finalRow).find(r=>SLOTS[r.slot]===A)||{},rB=Object.values(finalRow).find(r=>SLOTS[r.slot]===B)||{};
 const v=(r,f,k,fk)=>r[k]!=null?r[k]:f[fk||k]||0;
 const rows=[['Kills',v(rA,fA,'kills'),v(rB,fB,'kills'),fmtN],['Deaths',v(rA,fA,'deaths'),v(rB,fB,'deaths'),fmtN,true],['Assists',v(rA,fA,'assists'),v(rB,fB,'assists'),fmtN],
  ['Souls',v(rA,fA,'net'),v(rB,fB,'net'),fmtN],['Hero damage',v(rA,fA,'hero_dmg'),v(rB,fB,'hero_dmg'),fmtK],['Objective damage',rA.obj_dmg||0,rB.obj_dmg||0,fmtK],
  ['Healing',v(rA,fA,'hero_heal'),v(rB,fB,'hero_heal'),fmtK],['Last hits',v(rA,fA,'last_hits'),v(rB,fB,'last_hits'),fmtN],['Level',v(rA,fA,'level'),v(rB,fB,'level'),fmtN],
  ['Time dead',metrics[A.slot].deadS,metrics[B.slot].deadS,fmtT,true]];
 const bar=([l,a,b,f,low])=>{const tot=a+b||1,wa=low?b>=a:a>=b,wb=low?a>=b:b>=a;return `<div class="vs-row"><span class="num${wa&&a!==b?' win':''}" style="--c:${C[A.team]}">${f(a)}</span><div class="vs-mid"><small>${l}</small><div class="vs-bar"><i style="width:${a/tot*100}%;background:${C[A.team]}"></i><i style="width:${b/tot*100}%;background:${C[B.team]}"></i></div></div><span class="num${wb&&a!==b?' win':''}" style="--c:${C[B.team]}">${f(b)}</span></div>`};
 const kAB=M.deaths.filter(e=>e.killer===A.slot&&e.victim===B.slot).length,kBA=M.deaths.filter(e=>e.killer===B.slot&&e.victim===A.slot).length;
 const dAB=(D.mat[A.slot]||{})[B.slot]||0,dBA=(D.mat[B.slot]||{})[A.slot]||0,same=A.team===B.team;
 const ts=[];for(let t=0;t<=DUR;t+=30)ts.push(t);
 const chart=lines([{c:C[A.team],label:pname(A),pts:ts.map(t=>[t,netAt(A.slot,t)])},{c:same?'#e7e1f2':C[B.team],label:pname(B),pts:ts.map(t=>[t,netAt(B.slot,t)])}],{h:200});
 const picks=P.filter(p=>p!==A).map(p=>`<button class="vs-pick${p===B?' on':''}" data-vs="${p.slot}" style="--c:${C[p.team]}" aria-pressed="${p===B}" title="${esc(pname(p))}"><img src="${icon(p)}" alt="${esc(pname(p))}"></button>`).join('');
 return `<section class="card"><h2>Player vs player <small>pick a player on the map for the left side, and a rival here</small></h2>
 <div class="vs-picks">${picks}</div>
 <div class="vs-head"><div style="--c:${C[A.team]}">${who(A)}</div><b>vs</b><div style="--c:${C[B.team]}">${who(B)}</div></div>
 ${rows.map(bar).join('')}
 <p class="muted vs-note">The bigger number is lit up, except for deaths and time dead, where less is better.</p></section>
 <div class="row2"><section class="card"><h2>Head to head</h2>${same?`<p class="muted">Both play for ${TN[A.team]}, so they never fought each other.</p>`:`
  <div class="vs-h2h"><div><b style="color:${C[A.team]}">${kAB}</b><span>times ${esc(pname(A))} killed ${esc(pname(B))}</span></div><div><b style="color:${C[B.team]}">${kBA}</b><span>times ${esc(pname(B))} killed ${esc(pname(A))}</span></div>
  <div><b style="color:${C[A.team]}">${fmtK(dAB)}</b><span>damage ${esc(pname(A))} did to ${esc(pname(B))}</span></div><div><b style="color:${C[B.team]}">${fmtK(dBA)}</b><span>damage ${esc(pname(B))} did to ${esc(pname(A))}</span></div></div>`}</section>
 <section class="card"><h2>Souls over the match</h2>${chart}</section></div>`}
// Team vs team: Amber against Sapphire, summed over each side's players. Written for this page from the same board data the player view uses.
function teamVs(){
 const pl=tm=>P.filter(p=>p.team===tm),rowOf=p=>Object.values(finalRow).find(r=>SLOTS[r.slot]===p)||{};
 const sum=(tm,k,fk)=>pl(tm).reduce((a,p)=>{const r=rowOf(p);return a+(r[k]!=null?r[k]:(p.final&&p.final[fk||k])||0)},0);
 const rows=[['Kills',sum(0,'kills'),sum(1,'kills'),fmtN],['Deaths',sum(0,'deaths'),sum(1,'deaths'),fmtN,true],['Assists',sum(0,'assists'),sum(1,'assists'),fmtN],
  ['Souls',sum(0,'net'),sum(1,'net'),fmtK],['Hero damage',sum(0,'hero_dmg'),sum(1,'hero_dmg'),fmtK],['Objective damage',pl(0).reduce((a,p)=>a+(rowOf(p).obj_dmg||0),0),pl(1).reduce((a,p)=>a+(rowOf(p).obj_dmg||0),0),fmtK],
  ['Healing',sum(0,'hero_heal'),sum(1,'hero_heal'),fmtK],['Last hits',sum(0,'last_hits'),sum(1,'last_hits'),fmtN],
  ['Time dead (all players)',pl(0).reduce((a,p)=>a+metrics[p.slot].deadS,0),pl(1).reduce((a,p)=>a+metrics[p.slot].deadS,0),fmtT,true]];
 const bar=([l,a,b,f,low])=>{const tot=a+b||1,wa=low?b>=a:a>=b,wb=low?a>=b:b>=a;return `<div class="vs-row"><span class="num${wa&&a!==b?' win':''}" style="--c:${C[0]}">${f(a)}</span><div class="vs-mid"><small>${l}</small><div class="vs-bar"><i style="width:${a/tot*100}%;background:${C[0]}"></i><i style="width:${b/tot*100}%;background:${C[1]}"></i></div></div><span class="num${wb&&a!==b?' win':''}" style="--c:${C[1]}">${f(b)}</span></div>`};
 const ts=[];for(let t=0;t<=DUR;t+=30)ts.push(t);if(ts[ts.length-1]!==DUR)ts.push(DUR);
 const lead=lines([{c:C[0],label:TN[0],pts:ts.map(t=>[t,Math.max(0,teamNet(0,t)-teamNet(1,t))])},{c:C[1],label:TN[1],pts:ts.map(t=>[t,Math.max(0,teamNet(1,t)-teamNet(0,t))])}],{h:200,fmt:fmtK});
 // damage each side did to the other, from the same damage matrix the Damage tab uses
 const dmgTo=(a,b)=>pl(a).reduce((x,p)=>x+pl(b).reduce((y,q)=>y+((D.mat[p.slot]||{})[q.slot]||0),0),0);
 // who stood out on each side
 const star=(tm,k,lab,f)=>{const best=pl(tm).map(p=>({p,v:rowOf(p)[k]!=null?rowOf(p)[k]:(p.final&&p.final[k])||0})).sort((x,y)=>y.v-x.v)[0];return best?`<div class="tvs-star"><small>${lab}</small>${who(best.p)}<b>${f(best.v)}</b></div>`:''};
 const col=tm=>`<div class="tvs-col"><h3 style="color:${C[tm]}">${TN[tm]}</h3>${star(tm,'kills','Most kills',fmtN)}${star(tm,'hero_dmg','Most hero damage',fmtK)}${star(tm,'net','Most souls',fmtK)}${star(tm,'hero_heal','Most healing',fmtK)}</div>`;
 const kd=tm=>{const k=sum(tm,'kills'),d=sum(tm,'deaths'),a=sum(tm,'assists');return ((k+a)/Math.max(1,d)).toFixed(2)};
 return `<section class="card"><h2>Team vs team <small>every player on each side added together</small></h2>
 <div class="vs-head"><div style="--c:${C[0]}"><b class="tvs-name" style="color:${C[0]}">${TN[0]}</b></div><b>vs</b><div style="--c:${C[1]}"><b class="tvs-name" style="color:${C[1]}">${TN[1]}</b></div></div>
 ${rows.map(bar).join('')}
 <p class="muted vs-note">The bigger number is lit up, except for deaths and time dead, where less is better.</p></section>
 <div class="row2"><section class="card"><h2>Fighting each other</h2><div class="vs-h2h">
  <div><b style="color:${C[0]}">${fmtK(dmgTo(0,1))}</b><span>damage ${TN[0]} did to ${TN[1]}</span></div><div><b style="color:${C[1]}">${fmtK(dmgTo(1,0))}</b><span>damage ${TN[1]} did to ${TN[0]}</span></div>
  <div><b style="color:${C[0]}">${kd(0)}</b><span>${TN[0]} kills + assists per death</span></div><div><b style="color:${C[1]}">${kd(1)}</b><span>${TN[1]} kills + assists per death</span></div></div></section>
 <section class="card"><h2>Who was ahead in souls <small>the lead, in souls, over the match</small></h2>${lead}</section></div>
 <div class="row2"><section class="card">${col(0)}</section><section class="card">${col(1)}</section></div>`}
function vsPane(){st.vm=st.vm||'player';
 const tog=`<div class="seg vs-mode"><button data-vm="player" aria-pressed="${st.vm==='player'}">Player vs player</button><button data-vm="team" aria-pressed="${st.vm==='team'}">Team vs team</button></div>`;
 return tog+(st.vm==='team'?teamVs():playerVs())}
// ---------- career: one player's rank and record, fetched only when this tab is opened ----------
// Uses the provider's per-player endpoints (match history, rank) and its rank, season and patch lists.
const CAR={},CARG={};
function careerLoad(acc){if(CAR[acc])return CAR[acc];
 const j=u=>fetch(API+u).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()});
 if(!CARG.p)CARG.p=Promise.all([j('/assets/ranks').catch(()=>[]),j('/assets/ranked-seasons').catch(()=>[]),fetch(API.replace(/\/v1$/,'')+'/v2/patches').then(r=>r.ok?r.json():[]).catch(()=>[])]).catch(()=>[[],[],[]]);
 if(!CARG.d)CARG.d=j('/players/rank/distribution').catch(()=>[]);
 return CAR[acc]=Promise.all([j('/players/'+acc+'/match-history'),j('/players/'+acc+'/rank').catch(()=>null),CARG.p,CARG.d,j('/players/hero-stats?account_ids='+acc).catch(()=>[]),j('/players/'+acc+'/mate-stats').catch(()=>[])]).then(async([mh,rank,[ranks,seasons,patches],dist,hs,mates])=>{
  const out={mh:mh||[],rank,ranks,seasons,patches,dist:dist||[],hs:hs||[],mates:(mates||[]).filter(x=>x.mate_id!==Number(acc)).sort((a,b)=>b.matches_played-a.matches_played).slice(0,6),tier:null,tierPrev:null,names:{}};
  // average players at the same rank tier: last 30 days, and the 30 days before (for stronger/weaker heroes)
  const b=rank&&rank.badge;
  if(b){const lo=Math.floor(b/10)*10,hi=lo+9,now=Math.floor(Date.now()/1000),q=`/analytics/hero-stats?bucket=avg_badge&min_average_badge=${lo}&max_average_badge=${hi}`;
   const byHero=a=>{const o={};(a||[]).forEach(r=>{const h=o[r.hero_id]=o[r.hero_id]||{n:0,w:0,k:0,d:0,a:0,sh:0,sm:0};h.n+=r.matches;h.w+=r.wins;h.k+=r.total_kills;h.d+=r.total_deaths;h.a+=r.total_assists;h.sh+=r.total_shots_hit||0;h.sm+=r.total_shots_missed||0});return o};
   const [t1,t0]=await Promise.all([j(q+'&min_unix_timestamp='+(now-30*86400)).catch(()=>null),j(q+'&min_unix_timestamp='+(now-60*86400)+'&max_unix_timestamp='+(now-30*86400)).catch(()=>null)]);
   out.tier=t1&&byHero(t1);out.tierPrev=t0&&byHero(t0)}
  if(out.mates.length)try{(await j('/players/steam?account_ids='+out.mates.map(x=>x.mate_id).join(','))).forEach(x=>{out.names[x.account_id]=x.personaname;out.av=out.av||{};out.av[x.account_id]=x.avatar})}catch(e){}
  return out})}
const badgeName=(ranks,b)=>{if(!b)return 'Unranked';const r=ranks.find(x=>x.tier===Math.floor(b/10));return (r?r.name:'Tier '+Math.floor(b/10))+' '+(b%10)};
const badgeImg=(ranks,b,cls)=>{const r=b&&ranks.find(x=>x.tier===Math.floor(b/10)),u=r&&r.images&&(r.images['small_subrank'+(b%10)+'_webp']||r.images.large_webp||r.images.large);return u?`<img class="${cls}" src="${esc(u)}" alt="">`:''};
function careerPane(){const A=bySlot[st.sel];st.cm=st.cm||'all';st.cw=st.cw||'all';
 if(!A.account)return `<section class="card"><h2>Career</h2><p class="muted">This player hides their account, so there is no career to show.</p></section>`;
 const key=A.account;if(!CAR[key]||!CAR[key].done){careerLoad(key).then(d=>{CAR[key].done=d;if(st.tab==='career'&&bySlot[st.sel].account===key)pane()},e=>{CAR[key].failed=String(e.message||e);if(st.tab==='career')pane()})}
 if(CAR[key].failed){const f=CAR[key].failed;delete CAR[key];return `<section class="card"><h2>Career</h2><p class="muted">Couldn't load ${esc(pname(A))}'s history from deadlock-api.com (${esc(f)}). Open the tab again to retry.</p></section>`}
 if(!CAR[key].done)return `<section class="card"><h2>Career <small>${esc(pname(A))}</small></h2><p class="muted">Loading match history and rank…</p></section>`;
 const {mh,rank,ranks,seasons,patches,dist,hs,mates,tier,tierPrev,names,av}=CAR[key].done,now=Date.now()/1000;
 const forum=(patches||[]).filter(x=>x.source==='forum').map(x=>Date.parse(x.pub_date)/1000).filter(Boolean).sort((a,b)=>b-a)[0];
 let season=null;for(const s2 of seasons||[])for(const iv of s2.intervals||[])if(iv.start_timestamp<=now&&now<=iv.end_timestamp)season={name:s2.name,from:iv.start_timestamp};
 const WIN=[['all','All time',0],['7','7 days',now-7*86400],['30','30 days',now-30*86400],['patch','This patch',forum],['season','This season',season&&season.from]];
 const MODE=[['all','All modes',()=>true],['ranked','Ranked',m=>m.match_mode===4],['standard','Standard',m=>m.match_mode===1]];
 const wsel=WIN.find(w=>w[0]===st.cw)||WIN[0],msel=MODE.find(m=>m[0]===st.cm)||MODE[0];
 const list=mh.filter(m=>msel[2](m)&&(!wsel[2]||m.start_time>=wsel[2])).sort((a,b)=>a.start_time-b.start_time);
 const won=m=>m.match_result===m.player_team,W=list.filter(won).length,Lc=list.length-W;
 const avg=k=>list.length?list.reduce((a,m)=>a+(m[k]||0),0)/list.length:0;
 // rank card
 const b=rank&&rank.badge,lm=rank&&rank.last_match;
 const rankCard=`<div class="cr-rank">${b?badgeImg(ranks,b,'cr-badge'):'<div class="cr-badge none"></div>'}<div><b>${esc(badgeName(ranks,b))}</b><span>${b&&lm?`after their last ranked match, ${new Date(lm.start_time*1000).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}${lm.player_rank_desired_progress_change?` (${lm.player_rank_desired_progress_change>0?'+':''}${lm.player_rank_desired_progress_change} points)`:''}`:'No ranked result on record'}</span>${season?`<small>${esc(season.name)}</small>`:''}${lm&&lm.player_rank_final_flat_progress!=null?`<small>${lm.player_rank_final_flat_progress.toLocaleString('en-GB')} rank points</small>`:''}</div></div>`;
 // rank progression over ranked games that carry a badge
 const rk=mh.filter(m=>m.match_mode===4&&m.ranked_display_badge).sort((a,b)=>a.start_time-b.start_time).filter(m=>!wsel[2]||m.start_time>=wsel[2]);
 let prog='<p class="muted">No ranked games with a rank in this time range.</p>';
 if(rk.length>1){const Wd=520,h=200,top=14,bot=24,left=96,vals=rk.map(m=>m.ranked_display_badge),lo=Math.min(...vals),hi=Math.max(...vals),span=Math.max(1,hi-lo);
  const xs=i=>left+i/(rk.length-1)*(Wd-left-10),ys=v=>top+(hi-v)/span*(h-top-bot);
  const levels=[...new Set(vals)].sort((a,b)=>b-a),showL=levels.length>6?levels.filter((_,i)=>i%Math.ceil(levels.length/6)===0):levels;
  prog=`<svg class="ch" viewBox="0 0 ${Wd} ${h}" role="img" aria-label="Rank over ranked games">${showL.map(v=>`<line x1="${left}" x2="${Wd-10}" y1="${ys(v)}" y2="${ys(v)}" class="g"/><text x="4" y="${ys(v)+4}">${esc(badgeName(ranks,v))}</text>`).join('')}
   <path d="${rk.map((m,i)=>(i?'L':'M')+xs(i).toFixed(1)+' '+ys(m.ranked_display_badge).toFixed(1)).join('')}" class="ln" stroke="var(--ac)"/>${rk.map((m,i)=>`<circle cx="${xs(i).toFixed(1)}" cy="${ys(m.ranked_display_badge).toFixed(1)}" r="3" fill="${won(m)?'var(--win)':'var(--loss)'}"><title>${new Date(m.start_time*1000).toLocaleDateString('en-GB')} ${won(m)?'win':'loss'} · ${esc(badgeName(ranks,m.ranked_display_badge))}</title></circle>`).join('')}
   <text x="${left}" y="${h-6}">${new Date(rk[0].start_time*1000).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</text><text x="${Wd-10}" y="${h-6}" text-anchor="end">${new Date(rk[rk.length-1].start_time*1000).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</text></svg>`}
 // wins minus losses over the filtered games
 let run=0;const pts=list.map((m,i)=>[i,run+=won(m)?1:-1]);
 let form='';if(list.length>1){const Wd=520,h=150,top=10,bot=10,lo=Math.min(0,...pts.map(p=>p[1])),hi=Math.max(0,...pts.map(p=>p[1])),span=Math.max(1,hi-lo),xs=i=>8+i/(list.length-1)*(Wd-16),ys=v=>top+(hi-v)/span*(h-top-bot);
  form=`<svg class="ch" viewBox="0 0 ${Wd} ${h}" role="img" aria-label="Wins minus losses"><line x1="8" x2="${Wd-8}" y1="${ys(0)}" y2="${ys(0)}" class="z"/><path d="${pts.map(([i,v])=>(i?'L':'M')+xs(i).toFixed(1)+' '+ys(v).toFixed(1)).join('')}" class="ln" stroke="${run>=0?'var(--win)':'var(--loss)'}"/></svg>`}
 const last=list.slice(-40);
 const strip=`<div class="cr-strip">${last.map(m=>`<a href="?m=${m.match_id}&you=${encodeURIComponent(key)}" class="${won(m)?'w':'l'}" title="${new Date(m.start_time*1000).toLocaleDateString('en-GB')} · ${esc(H[m.hero_id]?H[m.hero_id].name:'Hero')} · ${m.player_kills}/${m.player_deaths}/${m.player_assists} · ${won(m)?'win':'loss'}"></a>`).join('')}</div>`;
 const heroes={};for(const m of list){const o=heroes[m.hero_id]=heroes[m.hero_id]||{n:0,w:0};o.n++;if(won(m))o.w++}
 const top=Object.entries(heroes).sort((a,b)=>b[1].n-a[1].n).slice(0,6);
 const seg=(arr,cur,attr)=>`<div class="seg">${arr.map(([k,l,v])=>`<button data-${attr}="${k}" aria-pressed="${k===cur}" ${attr==='cw'&&k!=='all'&&!v?'disabled title="Not known from the data"':''}>${l}</button>`).join('')}</div>`;
 // you beat X% of ranked players (share of players below this badge, same badge counts half)
 let beat='';if(b&&dist.length){const tot=dist.reduce((a,x)=>a+x.players,0),below=dist.filter(x=>x.badge<b).reduce((a,x)=>a+x.players,0),same=(dist.find(x=>x.badge===b)||{}).players||0;
  if(tot)beat=`<div class="cr-rec"><b>${Math.round((below+same/2)/tot*100)}%</b><span>of ranked players are below ${esc(pname(A))}</span></div>`}
 // rank points won or lost per ranked match
 const rd=mh.filter(m=>m.match_mode===4&&m.ranked_delta!=null&&(!wsel[2]||m.start_time>=wsel[2])).sort((a,b)=>a.start_time-b.start_time).slice(-30);
 let delta='<p class="muted">No ranked games with a rank change in this time range.</p>';
 if(rd.length){const Wd=520,h=170,mx=Math.max(1,...rd.map(m=>Math.abs(m.ranked_delta))),mid=h/2,bw=Math.min(22,(Wd-16)/rd.length-2),tot=rd.reduce((a,m)=>a+m.ranked_delta,0);
  delta=`<p class="muted" style="margin:0 0 6px"><b style="color:${tot>=0?'var(--win)':'var(--loss)'}">${tot>0?'+':''}${tot}</b> points over the last ${rd.length} ranked games</p><svg class="ch" viewBox="0 0 ${Wd} ${h}" role="img" aria-label="Rank points per ranked match"><line x1="8" x2="${Wd-8}" y1="${mid}" y2="${mid}" class="z"/>${rd.map((m,i)=>{const x=8+i*((Wd-16)/rd.length),hh=Math.abs(m.ranked_delta)/mx*(mid-6);return `<a href="?m=${m.match_id}&you=${encodeURIComponent(key)}"><rect x="${x.toFixed(1)}" y="${(m.ranked_delta>=0?mid-hh:mid).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,hh).toFixed(1)}" rx="2" fill="${m.ranked_delta>=0?'var(--win)':'var(--loss)'}"><title>${new Date(m.start_time*1000).toLocaleDateString('en-GB')} · ${esc(H[m.hero_id]?H[m.hero_id].name:'Hero')} · ${m.ranked_delta>0?'+':''}${m.ranked_delta} points</title></rect></a>`}).join('')}</svg>`}
 // against the average player at the same rank tier, hero for hero
 let cmp='<p class="muted">Needs a ranked badge and the player\'s hero stats.</p>';
 const mine=(hs||[]).filter(x=>x.matches_played>=3&&tier&&tier[x.hero_id]&&tier[x.hero_id].n>=50);
 if(mine.length&&b){const sum=f=>mine.reduce((a,x)=>a+f(x),0),M=sum(x=>x.matches_played);
  const my={win:sum(x=>x.wins)/M*100,k:sum(x=>x.kills)/M,d:sum(x=>x.deaths)/M,a:sum(x=>x.assists)/M,acc:sum(x=>x.accuracy*x.matches_played)/M*100};
  const ex=f=>sum(x=>f(tier[x.hero_id])*x.matches_played)/M;
  const av={win:ex(t=>t.w/t.n*100),k:ex(t=>t.k/t.n),d:ex(t=>t.d/t.n),a:ex(t=>t.a/t.n),acc:ex(t=>t.sh+t.sm?t.sh/(t.sh+t.sm)*100:NaN)};
  const kda=o=>(o.k+o.a)/Math.max(1,o.d);my.kda=kda(my);av.kda=kda(av);
  const row=(l,k,fmt,good)=>{const d=my[k]-av[k],ok=isNaN(d)?null:(good>0?d>=0:d<=0);return `<tr><td>${l}</td><td class="num">${fmt(my[k])}</td><td class="num">${isNaN(av[k])?'–':fmt(av[k])}</td><td class="num" style="color:${ok==null?'inherit':ok?'var(--win)':'var(--loss)'}">${isNaN(d)?'–':(d>0?'+':'')+fmt(d)}</td></tr>`};
  const f1=v=>v.toFixed(1),f0=v=>Math.round(v)+'%';
  cmp=`<table><thead><tr><th></th><th class="num">${esc(pname(A))}</th><th class="num">Rank average</th><th class="num">Gap</th></tr></thead><tbody>${row('Win rate','win',f0,1)}${row('KDA','kda',v=>v.toFixed(2),1)}${row('Kills per game','k',f1,1)}${row('Deaths per game','d',f1,-1)}${row('Assists per game','a',f1,1)}${isNaN(av.acc)?'':row('Shot accuracy','acc',f0,1)}</tbody></table><p class="muted" style="margin:8px 0 0">Same heroes, same games played, against everyone averaging ${esc(badgeName(ranks,Math.floor(b/10)*10+1).replace(/ \d$/,''))} over the last 30 days. Based on ${M} games.</p>`}
 // teammates
 const mt=mates.length?`<div class="cr-heroes">${mates.map(x=>`<div>${av&&av[x.mate_id]&&/^https:\/\/avatars\.steamstatic\.com\//.test(av[x.mate_id])?`<img src="${esc(av[x.mate_id])}" alt="">`:'<span class="cr-av"></span>'}<b>${esc(names[x.mate_id]||'Player '+x.mate_id)}</b><span>${x.matches_played} games together · ${Math.round(x.wins/x.matches_played*100)}% wins</span></div>`).join('')}</div>`:'<p class="muted">No teammates on record.</p>';
 // heroes getting stronger or weaker at this rank (win rate, last 30 days vs the 30 before)
 let trend='<p class="muted">Needs a ranked badge and enough games.</p>';
 if(tier&&tierPrev){const rows=(hs||[]).slice().sort((a,b2)=>b2.matches_played-a.matches_played).slice(0,6).map(x=>{const n=tier[x.hero_id],o=tierPrev[x.hero_id];if(!n||!o||n.n<100||o.n<100)return '';const a=n.w/n.n*100,p=o.w/o.n*100,d=a-p,cls=d>=1?'up':d<=-1?'dn':'';
   return `<div class="cr-tr ${cls}">${H[x.hero_id]&&H[x.hero_id].icon?`<img src="${H[x.hero_id].icon}" alt="">`:''}<b>${esc(H[x.hero_id]?H[x.hero_id].name:'Hero '+x.hero_id)}</b><span>${a.toFixed(1)}% wins at this rank <i>${d>=1?'▲':d<=-1?'▼':'●'} ${d>0?'+':''}${d.toFixed(1)}</i></span></div>`}).join('');
  if(rows)trend=`<div class="cr-heroes">${rows}</div><p class="muted" style="margin:8px 0 0">Win rate of everyone at this rank tier on the player's most played heroes, last 30 days compared with the 30 before.</p>`}
 return `<section class="card"><h2>Career <small>${esc(pname(A))} · from deadlock-api.com</small></h2>
 <div class="cr-top">${rankCard}${beat}<div class="cr-rec"><b><span style="color:var(--win)">${W}</span> – <span style="color:var(--loss)">${Lc}</span></b><span>${list.length?Math.round(W/list.length*100)+'% wins over '+list.length+' games':'No games in this range'}</span></div>
 <div class="cr-rec"><b>${avg('player_kills').toFixed(1)} / ${avg('player_deaths').toFixed(1)} / ${avg('player_assists').toFixed(1)}</b><span>average kills, deaths, assists</span></div></div>
 <div class="cr-filters">${seg(MODE,msel[0],'cm')}${seg(WIN,wsel[0],'cw')}</div>
 ${list.length?`<h3 class="cr-h">Last ${last.length} games <small>oldest to newest, click one to open it</small></h3>${strip}`:''}</section>
 <div class="row2"><section class="card"><h2>Rank over time <small>ranked games${wsel[0]!=='all'?', '+wsel[1].toLowerCase():''}</small></h2>${prog}</section>
 <section class="card"><h2>Wins minus losses <small>running total</small></h2>${form||'<p class="muted">Needs at least two games in this range.</p>'}</section></div>
 <div class="row2"><section class="card"><h2>Rank points per game <small>ranked, newest on the right</small></h2>${delta}</section>
 <section class="card"><h2>Against the average at this rank</h2>${cmp}</section></div>
 <div class="row2"><section class="card"><h2>Most played teammates</h2>${mt}</section>
 <section class="card"><h2>Heroes getting stronger or weaker</h2>${trend}</section></div>
 <section class="card"><h2>Most played heroes <small>in this range</small></h2>${top.length?`<div class="cr-heroes">${top.map(([h,o])=>`<div>${H[h]&&H[h].icon?`<img src="${H[h].icon}" alt="">`:''}<b>${esc(H[h]?H[h].name:'Hero '+h)}</b><span>${o.n} games · ${Math.round(o.w/o.n*100)}% wins</span></div>`).join('')}</div>`:'<p class="muted">No games in this range.</p>'}</section>`}
// ---------- abilities: casts from the helper's casts family ----------
// One row per ability use the game announces (ImportantAbilityUsed). The ability id is the same id space as items,
// so names and icons come from /assets/items; slots are the replay's, matched to players through SLOTS by account.
function abilitiesCasts(){
 const rows=fam.casts||[];
 if(!HAS('abilities')||!rows.length)return `<section class="card"><h2>Abilities</h2><p style="font-size:16px;line-height:1.5;margin:0 0 8px">No ability casts for this match.</p><p class="muted" style="margin:0">${MF&&MF.doc?`Cast counts come from the helper's casts family. This match's data came from the ${MF.source} and has no casts, most likely because it was read before casts were added. Reading the replay again with the current helper adds them.`:'Nothing answered on 127.0.0.1:47615, so this page has no replay data for this match. Start the helper and reopen the match.'}</p></section>`;
 const by={},all={};let total=0;
 for(const r of rows){const p=SLOTS[r.slot];if(!p)continue;const o=by[p.slot]=by[p.slot]||{n:0,ab:{}};o.n++;o.ab[r.ability]=(o.ab[r.ability]||0)+1;total++;
  const a=all[r.ability]=all[r.ability]||{n:0,who:{}};a.n++;a.who[p.slot]=(a.who[p.slot]||0)+1}
 const isAb=id=>!CAT[id]||CAT[id].t==='ability',mins=Math.max(1,DUR/60);
 const order=(p,ids)=>{const sig=(H[p.hero]&&H[p.hero].sig)||[],ix=id=>{const i=CAT[id]?sig.indexOf(CAT[id].cls):-1;return i<0?9:i};return ids.sort((a,b)=>ix(a)-ix(b)||by[p.slot].ab[b]-by[p.slot].ab[a])};
 const abIcon=(id,cls='ca-i')=>CAT[id]&&CAT[id].f?`<img class="${cls}" src="${esc(CAT[id].f)}" alt="">`:`<span class="${cls} ca-none"></span>`;
 const teamN=t=>P.filter(p=>p.team===t).reduce((a,p)=>a+((by[p.slot]||{}).n||0),0);
 const top=Object.entries(all).filter(([id])=>isAb(+id)).sort((a,b)=>b[1].n-a[1].n);
 const busiest=P.slice().sort((a,b)=>((by[b.slot]||{}).n||0)-((by[a.slot]||{}).n||0))[0];
 const ult=Object.entries(all).filter(([id])=>CAT[id]&&CAT[id].at==='ultimate').reduce((a,[,o])=>a+o.n,0);
 const block=p=>{const o=by[p.slot]||{n:0,ab:{}},ids=Object.keys(o.ab).map(Number),abs=order(p,ids.filter(isAb)),items=ids.filter(id=>!isAb(id)).sort((a,b)=>o.ab[b]-o.ab[a]),mx=Math.max(1,...abs.map(id=>o.ab[id]));
  return `<div class="ca-p click${p.slot===st.sel?' me':''}" data-ca="${p.slot}" style="--c:${C[p.team]}"><div class="ca-h">${who(p)}<span class="num"><b>${o.n}</b> casts<small>${(o.n/mins).toFixed(1)} a minute</small></span></div>
   ${abs.map(id=>`<div class="ca-r">${abIcon(id)}<span class="ca-n">${esc(CAT[id]?CAT[id].n:'Ability '+id)}${CAT[id]&&CAT[id].at==='ultimate'?'<em>ult</em>':''}</span><div class="bar"><i style="width:${o.ab[id]/mx*100}%;background:${C[p.team]}"></i></div><b class="num">${o.ab[id]}</b></div>`).join('')||'<p class="muted" style="margin:4px 0">No ability casts recorded.</p>'}
   ${items.length?`<div class="ca-it"><small>Item actives</small>${items.map(id=>`<span title="${esc(CAT[id]?CAT[id].n:'Item '+id)}">${abIcon(id,'ca-ii')}<b class="num">${o.ab[id]}</b></span>`).join('')}</div>`:''}</div>`};
 return `<section class="card"><h2>Ability casts <small>from the replay</small></h2><div class="tiles">
  <div class="tile"><b>${fmtN(total)}</b><span>casts in the match<br>${(total/mins).toFixed(0)} a minute</span></div>
  <div class="tile"><b style="white-space:nowrap;font-size:24px;line-height:1.25"><em style="font-style:normal;color:${C[0]}">${fmtN(teamN(0))}</em> <em style="font-style:normal;color:var(--mute)">/</em> <em style="font-style:normal;color:${C[1]}">${fmtN(teamN(1))}</em></b><span>casts by Amber / Sapphire</span></div>
  ${top[0]?`<div class="tile ca-top">${abIcon(+top[0][0])}<div><b>${top[0][1].n}</b><span>${esc(CAT[top[0][0]]?CAT[top[0][0]].n:'?')}, the most used ability</span></div></div>`:''}
  ${busiest&&by[busiest.slot]?`<div class="tile"><b style="color:${C[busiest.team]}">${by[busiest.slot].n}</b><span>${esc(pname(busiest))} cast the most</span></div>`:''}
  <div class="tile"><b>${fmtN(ult)}</b><span>ultimates used</span></div></div></section>
 <div class="row2">${[0,1].map(t=>`<section class="card"><div class="team-h" style="--c:${C[t]}"><span>${TN[t].toUpperCase()}</span><small>${fmtN(teamN(t))} casts</small></div>${P.filter(p=>p.team===t).sort((a,b)=>((by[b.slot]||{}).n||0)-((by[a.slot]||{}).n||0)).map(block).join('')}</section>`).join('')}</div>
 <section class="card"><h2>Most used abilities <small>whole match</small></h2><table><thead><tr><th class="l">Ability</th><th class="l">Used by</th><th>Casts</th><th>A minute</th></tr></thead><tbody>${top.slice(0,12).map(([id,o])=>{const s=+Object.keys(o.who).sort((a,b)=>o.who[b]-o.who[a])[0],p=bySlot[s];
  return `<tr class="click" data-s="${s}"><td class="l"><span class="ca-tn">${abIcon(+id)}${esc(CAT[id]?CAT[id].n:'Ability '+id)}</span></td><td class="l">${p?who(p):''}</td><td class="num">${o.n}</td><td class="num muted">${(o.n/mins).toFixed(1)}</td></tr>`}).join('')}</tbody></table>
  <p class="muted" style="margin:10px 0 0;font-size:13px">Counted from the casts the game announces. Movement (dash, jump, slide, parry, ziplines) is not part of it, and an ability that is held or channelled counts once per use.</p></section>`}

// ---------- did it land? hits, statuses and parries from the helper's heroHits / heroStatus / abilityNotice families ----------
// The replay logs hits, never misses. A cast "landed" when, within 10 s, an enemy hero took damage from that ability or got a
// status (with a duration) from it. Lock-ons have a duration of 0 and do not count, so a whiffed lock-on shows as not landed.
// Not landed can still mean it hit a trooper or nothing, so the page says "no enemy hero hit", not "missed".
const PARRY_ID=664285540,WIN=10;
// one row per player and ability: casts, and how many had an enemy hero hit within WIN s. Shared by the Abilities tab, Overview and Verdicts.
let _land=null;
function landData(){if(_land)return _land;
 const enemy=(a,b)=>SLOTS[a]&&SLOTS[b]&&SLOTS[a].team!==SLOTS[b].team,idx={},add=(slot,ab,t)=>{const k=slot+'|'+ab;(idx[k]=idx[k]||[]).push(t)};
 (fam.heroHits||[]).forEach(r=>{if(enemy(r.atk,r.vic))add(r.atk,r.ability,r.t)});
 (fam.heroStatus||[]).forEach(r=>{if(r.change===1&&r.dur_ms!==0&&enemy(r.caster,r.slot))add(r.caster,r.ability,r.t)});
 Object.values(idx).forEach(a=>a.sort((x,y)=>x-y));
 const landed=(slot,ab,t)=>{const a=idx[slot+'|'+ab];return !!a&&a.some(x=>x>=t&&x<=t+WIN)};
 const isAb=id=>!CAT[id]||CAT[id].t==='ability',rows={},team=[{n:0,hit:0},{n:0,hit:0}];
 for(const r of fam.casts||[]){const p=SLOTS[r.slot];if(!p||!isAb(r.ability))continue;const k=p.slot+'|'+r.ability,o=rows[k]=rows[k]||{p,ab:r.ability,n:0,hit:0,ult:!!(CAT[r.ability]&&CAT[r.ability].at==='ultimate')};o.n++;team[p.team].n++;if(landed(r.slot,r.ability,r.t)){o.hit++;team[p.team].hit++}}
 return _land={rows:Object.values(rows),team}}

function hitsPane(){
 const miss=['heroHits','heroStatus','abilityNotice'].filter(f=>!fam[f]);
 if(!fam.casts||miss.length===3)return `<section class="card"><h2>Did it land?</h2><p class="muted" style="margin:0">This match was read before the helper saved hits and statuses (heroHits, heroStatus, abilityNotice). Update the helper and read the replay again to see which casts hit an enemy hero, and who parried whom.</p></section>`;
 const enemy=(a,b)=>SLOTS[a]&&SLOTS[b]&&SLOTS[a].team!==SLOTS[b].team;
 const L=landData(),list=L.rows.filter(o=>o.n>=3);
 const abIcon=id=>CAT[id]&&CAT[id].f?`<img class="ca-i" src="${esc(CAT[id].f)}" alt="">`:`<span class="ca-i ca-none"></span>`;
 const lrow=o=>`<div class="ca-r lr${o.ult?' lr-ult':''}">${abIcon(o.ab)}<span class="ca-n">${esc(CAT[o.ab]?CAT[o.ab].n:'Ability '+o.ab)}${o.ult?'<em>ult</em>':''}</span><div class="bar lbar" title="${o.hit} of ${o.n} casts had an enemy hero hit within ${WIN} s"><i style="width:${o.hit/o.n*100}%;background:${C[o.p.team]}"></i></div><b class="num">${o.hit}<small class="muted"> of ${o.n}</small></b><span class="lp num">${pct(o.hit,o.n)}%</span></div>`;
 const pblock=p=>{const mine=list.filter(o=>o.p.slot===p.slot).sort((a,b)=>b.ult-a.ult||b.n-a.n),hit=mine.filter(o=>o.hit>0),none=mine.filter(o=>!o.hit),all=mine.reduce((a,o)=>a+o.n,0),ok=mine.reduce((a,o)=>a+o.hit,0);
  return `<div class="ca-p click${p.slot===st.sel?' me':''}" data-s="${p.slot}" style="--c:${C[p.team]}"><div class="ca-h">${who(p)}<span class="num"><b>${pct(ok,all)}%</b> landed<small>${ok} of ${all} casts</small></span></div>${hit.map(lrow).join('')}${none.length?`<div class="ca-it lr-none"><small>Never hit an enemy hero (buffs, heals, self-casts, or misses)</small>${none.map(o=>`<span title="${esc(CAT[o.ab]?CAT[o.ab].n:'Ability '+o.ab)}: ${o.n} casts">${abIcon(o.ab)}<b class="num">${o.n}</b></span>`).join('')}</div>`:''}</div>`};
 const hitsCard=!(fam.heroHits||fam.heroStatus)?`<section class="card"><h2>Did it land?</h2><p class="muted" style="margin:0">Missing from this match: ${miss.join(', ')}.</p></section>`:
 `<section class="card" id="landcard"><h2>Did it land? <small>casts with an enemy hero hit within ${WIN} s</small></h2>
  <div class="row2">${[0,1].map(t=>`<div><div class="team-h" style="--c:${C[t]}"><span>${TN[t].toUpperCase()}</span><small>${pct(L.team[t].hit,L.team[t].n)}% of casts landed</small></div>${P.filter(p=>p.team===t).map(pblock).join('')}</div>`).join('')}</div>
  <p class="muted" style="margin:10px 0 0;font-size:13px"><b>Seen in the replay:</b> every hit and status. <b>Inferred:</b> a miss. The replay records hits, not misses, so "landed" means an enemy hero took damage or a status from that ability within ${WIN} s of the cast. A cast that did not land can also have hit a trooper or a wall, been a self-buff, or landed later. Abilities cast fewer than 3 times are left out.</p></section>`;
 let noteCard='';
 if(fam.abilityNotice){
  const n=fam.abilityNotice,par=n.filter(r=>r.ability===PARRY_ID&&enemy(r.atk,r.vic)).sort((a,b)=>a.t-b.t),oth={};
  n.filter(r=>r.ability!==PARRY_ID&&!r.refresh).forEach(r=>{const k=r.atk+'|'+r.ability;(oth[k]=oth[k]||{atk:r.atk,ab:r.ability,n:0}).n++});
  const sl=Object.values(oth).sort((a,b)=>b.n-a.n).slice(0,12);
  noteCard=`<div class="row2"><section class="card"><h2>Parries <small>${par.length} on enemy heroes</small></h2>${par.length?`<table><thead><tr><th class="l">Time</th><th class="l">Parried by</th><th class="l">Stunned</th></tr></thead><tbody>${par.map(r=>`<tr><td class="l num">${fmtT(r.t)}</td><td class="l">${SLOTS[r.atk]?who(SLOTS[r.atk]):''}</td><td class="l">${SLOTS[r.vic]?who(SLOTS[r.vic]):''}</td></tr>`).join('')}</tbody></table>`:'<p class="muted" style="margin:0">No successful parry on an enemy hero in this match.</p>'}
   <p class="muted" style="margin:10px 0 0;font-size:13px">A successful parry stuns the attacker for 2.75 s. The replay does not say which attack was parried.</p></section>
  <section class="card"><h2>Statuses landed <small>the game's own notices</small></h2>${sl.length?`<table><thead><tr><th class="l">Ability</th><th class="l">Cast by</th><th>Times</th></tr></thead><tbody>${sl.map(o=>`<tr><td class="l"><span class="ca-tn">${abIcon(o.ab)}${esc(CAT[o.ab]?CAT[o.ab].n:'Ability '+o.ab)}</span></td><td class="l">${SLOTS[o.atk]?who(SLOTS[o.atk]):''}</td><td class="num">${o.n}</td></tr>`).join('')}</tbody></table>`:'<p class="muted" style="margin:0">None recorded.</p>'}
   <p class="muted" style="margin:10px 0 0;font-size:13px">Only abilities that put a stun, root or similar status on a hero send this notice, so many abilities never appear here.</p></section></div>`}
 return hitsCard+noteCard}
// ---------- parry: the game's own totals per player, plus who parried whom from the abilityNotice family ----------
function parryTotals(){const id={};D.cusNames.forEach(c=>{if(c.name==='Parry Success')id.s=c.id;if(c.name==='Parry Miss')id.m=c.id});if(id.s==null)return null;
 const o={};P.forEach(p=>{const v={};((stats(p.slot)||{}).custom_user_stats||[]).forEach(u=>v[u.id]=u.value||0);o[p.slot]={ok:v[id.s]||0,miss:v[id.m]||0}});return o}
function parriedBy(){const o={};(fam.abilityNotice||[]).forEach(r=>{if(r.ability===PARRY_ID&&SLOTS[r.atk]&&SLOTS[r.vic]&&SLOTS[r.atk].team!==SLOTS[r.vic].team){const k=r.vic;(o[k]=o[k]||{n:0,by:{}}).n++;o[k].by[r.atk]=(o[k].by[r.atk]||0)+1}});return o}
function parryCard(){const t=parryTotals();if(!t)return '';const pb=parriedBy(),have=!!fam.abilityNotice;
 const rows=P.map(p=>({p,o:t[p.slot],all:t[p.slot].ok+t[p.slot].miss,got:(pb[p.slot]||{n:0}).n})),tot=rows.reduce((a,r)=>({ok:a.ok+r.o.ok,all:a.all+r.all}),{ok:0,all:0});
 return `<section class="card" id="parrycard"><h2>Parry <small>the game's own totals${have?', and how often each player got parried':''}</small></h2>
 <div class="tiles" style="margin-bottom:10px"><div class="tile"><b>${fmtN(tot.ok)}</b><span>successful parries<br>${pct(tot.ok,tot.all)}% of ${fmtN(tot.all)} tries</span></div>${rows.slice().sort((a,b)=>b.o.ok-a.o.ok)[0].o.ok?`<div class="tile"><b style="color:${C[rows.slice().sort((a,b)=>b.o.ok-a.o.ok)[0].p.team]}">${rows.slice().sort((a,b)=>b.o.ok-a.o.ok)[0].o.ok}</b><span>${esc(pname(rows.slice().sort((a,b)=>b.o.ok-a.o.ok)[0].p))} parried the most</span></div>`:''}</div>
 <table><thead><tr><th class="l">Player</th><th>Parried</th><th>Missed</th><th>Success</th>${have?'<th>Got parried</th><th class="l">Mostly by</th>':''}</tr></thead><tbody>${rows.sort((a,b)=>a.p.team-b.p.team||b.o.ok-a.o.ok).map(r=>{const top=(pb[r.p.slot]||{by:{}}).by,k=Object.keys(top).sort((a,b)=>top[b]-top[a])[0];
  return `<tr class="click" data-s="${r.p.slot}"><td class="l">${who(r.p)}</td><td class="num">${r.o.ok}</td><td class="num muted">${r.o.miss}</td><td class="num">${r.all?pct(r.o.ok,r.all)+'%':'-'}</td>${have?`<td class="num">${r.got}</td><td class="l">${k!=null?`${who(SLOTS[k])} <small class="muted">${top[k]}x</small>`:'<span class="muted">-</span>'}</td>`:''}</tr>`}).join('')}</tbody></table>
 <p class="muted" style="margin:10px 0 0;font-size:13px"><b>Seen in the game's stats:</b> parry successes and misses per player. A miss is the game's own count of a parry that did not succeed. <b>Seen in the replay:</b> who got stunned by whose parry. These two can disagree a little (my guess is the game also counts parries that blocked a hit without a stun, which I could not verify), so the totals above come from the game. The replay does not say which attack was parried.</p></section>`}
// ---------- crowd control given and taken: stuns, slows, silences, roots, knockdowns from the heroStatus family ----------
const CCN={S:'stun',L:'slow',M:'silence',R:'root',K:'knockdown'};
let _cc=null;
function ccData(){if(_cc)return _cc;if(!fam.heroStatus||typeof CCMODS==='undefined')return null;return _cc=SRCX.ccTotals(fam.heroStatus,CCMODS.CC,s=>SLOTS[s]?SLOTS[s].team:null)}
function ccCard(){const c=ccData();if(!c)return '';
 const rows=P.map(p=>({p,g:(c.given[p.slot]||{}),t:(c.taken[p.slot]||{})})),mx=Math.max(1,...rows.map(r=>Math.max(r.g.all||0,r.t.all||0)));
 const hard=o=>(o.S||0)+(o.K||0)+(o.M||0)+(o.R||0);
 return `<section class="card" id="cccard"><h2>Crowd control <small>seconds put on enemy heroes and taken from them</small></h2>
 <div class="ccl"><span><i style="background:#e6e8ee"></i>given (team colour)</span><span><i class="tk"></i>taken</span></div>
 ${[0,1].map(t=>`<div class="team-h" style="--c:${C[t]}"><span>${TN[t].toUpperCase()}</span><small>${fmtN(Math.round(rows.filter(r=>r.p.team===t).reduce((a,r)=>a+(r.g.all||0),0)))} s given</small></div>${rows.filter(r=>r.p.team===t).map(r=>`<div class="cc-r click${r.p.slot===st.sel?' me':''}" data-s="${r.p.slot}">${who(r.p)}<div class="cc-b"><div class="bar"><i style="width:${(r.g.all||0)/mx*100}%;background:${C[r.p.team]}"></i></div><div class="bar tk"><i style="width:${(r.t.all||0)/mx*100}%"></i></div></div><span class="num cc-n"><b>${Math.round(r.g.all||0)} s</b> given<small>${Math.round(r.t.all||0)} s taken</small></span><span class="cc-k muted" title="stun, silence, root and knockdown, in seconds">${Math.round(hard(r.g))} s hard CC given, ${Math.round(hard(r.t))} taken</span></div>`).join('')}`).join('')}
 <p class="muted" style="margin:10px 0 0;font-size:13px"><b>Seen in the replay:</b> who got a status from whom, and for how long. <b>Inferred:</b> the kind. I sort each status as stun, slow, silence, root or knockdown from the game's own data for that effect. Slows from items count too, overlapping effects are counted once, and an effect cut short (death, cleanse) still counts its full time. Hard CC means stun, silence, root and knockdown without slows.</p></section>`}
function abilitiesPane(){return abilitiesCasts()+hitsPane()+parryCard()+ccCard()}
function pane(){const el=$('pane'),k=st.tab;el.innerHTML=({overview,board:boardPane,players,fights:fightsPane,kills:killsPane,objectives:objPane,teams:teamsPane,vs:vsPane,career:careerPane,souls,damage,abilities:abilitiesPane,coach:coachPane,verdicts})[k]();bindChips();
 el.querySelectorAll('tr.click[data-sb]').forEach(r=>r.onclick=()=>{if(r.dataset.sb!=='')select(+r.dataset.sb)});
 el.querySelectorAll('button[data-bv]').forEach(b=>b.onclick=()=>{st.bv=b.dataset.bv;pane()});
 el.querySelectorAll('button[data-cm]').forEach(b=>b.onclick=()=>{st.cm=b.dataset.cm;pane()});
 el.querySelectorAll('button[data-cw]').forEach(b=>b.onclick=()=>{st.cw=b.dataset.cw;pane()});
 el.querySelectorAll('button[data-vm]').forEach(b=>b.onclick=()=>{st.vm=b.dataset.vm;pane()});
 el.querySelectorAll('button[data-vs]').forEach(b=>b.onclick=()=>{st.vs=+b.dataset.vs;pane()});
 el.querySelectorAll('button[data-gotab]').forEach(b=>b.onclick=()=>{st.tab=b.dataset.gotab;for(const x of $('tabs').children)x.setAttribute('aria-selected',x.dataset.k===st.tab);pane()});
 el.querySelectorAll('button[data-hit]').forEach(b=>b.onclick=()=>{st.layers.add('hits');layerUI();st.t=Math.max(0,+b.dataset.hit+3);draw()});
 el.querySelectorAll('[data-ot]').forEach(r=>r.onclick=()=>{const z=r.closest('.ob-dot,.obj-row,svg')?null:{slot:st.sel};jumpTo(+r.dataset.ot-5,r.dataset.f!=null?{f:+r.dataset.f}:z||{})});
 el.querySelectorAll('[data-kt]').forEach(r=>r.onclick=()=>jumpTo(+r.dataset.kt-3,r.dataset.v?{slot:+r.dataset.v}:{}));
 el.querySelectorAll('button[data-kf]').forEach(b=>b.onclick=()=>{st.kf=b.dataset.kf;pane()});
 el.querySelectorAll('tr.click[data-f]').forEach(r=>r.onclick=()=>jumpTo(fights[+r.dataset.f].start-3,{f:+r.dataset.f}));
 el.querySelectorAll('tr.click[data-s]').forEach(r=>r.onclick=()=>select(+r.dataset.s));
 el.querySelectorAll('[data-ca]').forEach(r=>r.onclick=()=>select(+r.dataset.ca));live();if(k==='souls')raceInit()}
$('pane').addEventListener('click',e=>{const r=e.target.closest('#feed [data-kt]');if(r)jumpTo(+r.dataset.kt-3,{slot:+r.dataset.v})});
function fbLive(){const e=document.getElementById('fb-k');if(e&&st.follow){const [k,d,a]=kdaAt(st.sel,Math.floor(st.t));e.textContent=k+' / '+d+' / '+a}}
// Items held at second t: bought by then and not yet sold. Shop items only: the replay logs ability upgrade points in the same list, and those have another upgrade id.
function itemsNow(s,t){const a=((D.players[s]||{}).items||[]).filter(i=>i[0]<=t&&(!i[3]||i[3]>t)&&i[2]===1&&CAT[i[1]]&&CAT[i[1]].f).sort((x,y)=>x[0]-y[0]);return a.length?a.map(i=>`<span class="ovi" style="--ic:${itemCol(i[1])}" title="${esc(catName(i[1]))}">${catImg(i[1])}</span>`).join(''):'<span class="muted">none yet</span>'}
function live(){fbLive();if(st.tab!=='overview')return;wcLive();const t=Math.floor(st.t);for(const p of P){const [k,d,a]=kdaAt(p.slot,t),e=document.getElementById('ov'+p.slot);if(e){const hh=`<td>${who(p)}</td><td class="num">${k} / ${d}${dead(p.slot,t)?' <small class="muted">dead</small>':''}</td><td class="num">${fmtN(netAt(p.slot,t))}</td><td class="l ov-items">${itemsNow(p.slot,t)}</td>`;if(e._h!==hh){e._h=hh;e.innerHTML=hh}}}
 for(const tm of[0,1]){const e=document.getElementById('ovh'+tm);if(e){const k=M.deaths.filter(x=>x.t<=t&&bySlot[x.killer]&&bySlot[x.killer].team===tm).length;e.innerHTML=`${k} kills · ${fmtN(teamNet(tm,t))} souls`}}
 const done=M.deaths.filter(e=>e.t<=t),f=document.getElementById('feed');if(f)f.innerHTML=done.slice(-10).reverse().map(e=>`<div class="click" data-kt="${e.t}" data-v="${e.victim}"><b class="num">${fmtT(e.t)}</b> ${nm(e.killer)} killed ${nm(e.victim)}${e.headshot?' · headshot':''}</div>`).join('')||'<div>No kills yet</div>'}
// ---------- player insights from the replay: shown on the Overview summary and in the Verdicts ----------
// Each insight says where it came from: "seen" (the replay or the game's stats show it), or "inferred" (my reading of the data).
// Some things cannot be known at all; Verdicts lists them under "Not possible".
// Items that answer stuns, silences, roots, knockdowns or other debuffs, matched to the game's class names in /assets/items (Dec 2026).
// Confirmed on deadlock.wiki: Unstoppable, Dispel Magic (formerly Debuff Remover), Indomitable. Debuff Reducer is their upgrade base on the wiki too.
// From guide sites only (deadlockhandbook.com counter-building, deadlockitembuilder.com): Counterspell, Reactive Barrier, Divine Barrier, Spellbreaker.
// Offensive answers (Knockdown, Phantom Strike, Cursed Relic, Slowing Hex...) are matched per enemy hero in HERO_COUNTER below.
const CC_COUNTER=['upgrade_unstoppable','upgrade_auto_cleanse','upgrade_reduce_debuff_duration','upgrade_counterspell','upgrade_vex_barrier','upgrade_debuff_reducer','upgrade_divine_barrier','upgrade_spellbreaker'];
let _ri=null;
function replayData(){if(_ri)return _ri;
 if(!fam.casts||!(fam.heroHits||fam.heroStatus))return _ri={ok:false};
 const isUlt=id=>!!(CAT[id]&&CAT[id].at==='ultimate'),enemy=(a,b)=>SLOTS[a]&&SLOTS[b]&&SLOTS[a].team!==SLOTS[b].team;
 // enemy ultimates that reached each player: one per attacker, ability and victim, hits within 8 s of each other count once
 const ev={};const add=(a,ab,v,t)=>{if(!isUlt(ab)||!enemy(a,v))return;const k=a+'|'+ab+'|'+v;(ev[k]=ev[k]||[]).push(t)};
 (fam.heroHits||[]).forEach(r=>add(r.atk,r.ability,r.vic,r.t));(fam.heroStatus||[]).forEach(r=>{if(r.change===1&&r.dur_ms!==0)add(r.caster,r.ability,r.slot,r.t)});
 const ultTaken={},ultBy={};Object.entries(ev).forEach(([k,a])=>{const [at,ab,v]=k.split('|').map(Number);a.sort((x,y)=>x-y);let last=-99,n=0;a.forEach(t=>{if(t-last>8)n++;last=t});
  const vp=SLOTS[v],ap=SLOTS[at];if(!vp||!ap)return;ultTaken[vp.slot]=(ultTaken[vp.slot]||0)+n;const o=ultBy[vp.slot]=ultBy[vp.slot]||{};o[ap.slot]=(o[ap.slot]||0)+n});
 const L=landData(),ult={},per={};L.rows.forEach(o=>{const u=ult[o.p.slot]=ult[o.p.slot]||{n:0,hit:0};if(o.ult){u.n+=o.n;u.hit+=o.hit}(per[o.p.slot]=per[o.p.slot]||[]).push(o)});
 const cc=ccData(),pt=typeof parryTotals==='function'?parryTotals():null,pb=fam.abilityNotice?parriedBy():null;
 const hard=(m,s)=>{const o=(m&&m[s])||{};return (o.S||0)+(o.K||0)+(o.M||0)+(o.R||0)};
 const counters={};P.forEach(p=>{const have=new Set();((D.players[p.slot]||{}).items||[]).forEach(i=>{const c=CAT[i[1]];if(c&&CC_COUNTER.includes(c.cls)&&!(i[3]>0))have.add(c.n)});counters[p.slot]=[...have]});
 return _ri={ok:true,ult,ultTaken,ultBy,per,cc,pt,pb,hard,counters}}
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
// Heroes and the items players commonly buy against them. Sources: deadlockhandbook.com/items/counter-building (Vindicta, Grey Talon, Lash,
// Wraith, Haze), deadlockitembuilder.com FAQ (Seven, Bebop, Infernus), esportsinsider.com "counter every hero" (the rest). Community guides, not
// the game's own data, so every line built from this is tagged inferred. Any one of the listed items counts as a counter.
const HERO_COUNTER={
 'Vindicta':[['Knockdown','Phantom Strike'],'a flying hero'],'Grey Talon':[['Knockdown','Phantom Strike'],'a flying hero'],'Bebop':[['Knockdown','Phantom Strike'],'a hero that hooks and hovers'],
 'Holliday':[['Knockdown','Phantom Strike'],'a flying hero'],'Ivy':[['Knockdown','Phantom Strike','Counterspell'],'a flying hero with a big ultimate'],'Pocket':[['Knockdown','Phantom Strike','Counterspell'],'his ultimate and Affliction'],
 'Lash':[['Knockdown','Phantom Strike','Counterspell'],'his ultimate grab'],'Seven':[['Knockdown','Cursed Relic','Phantom Strike'],'a channelled ultimate'],
 'Dynamo':[['Knockdown'],'an ultimate you can cancel'],'McGinnis':[['Knockdown'],'an ultimate you can cancel'],'Mo & Krill':[['Knockdown'],'an ultimate you can cancel'],
 'Wraith':[['Unstoppable','Indomitable','Debuff Reducer'],'a lockdown ultimate'],'Haze':[['Disarming Hex','Counterspell','Metal Skin'],'sleep, fixation and bullet burst'],
 'Infernus':[['Dispel Magic','Disarming Hex'],'Afterburn and burst damage'],'Mirage':[['Dispel Magic','Disarming Hex'],'marks and burst damage'],'Paradox':[['Dispel Magic','Disarming Hex'],'a swap and wall'],
 'Lady Geist':[['Silence Wave','Silencer','Focus Lens'],'an ability-heavy caster'],'Yamato':[['Silence Wave','Silencer','Counterspell'],'an ability-heavy hero'],'Viscous':[['Silence Wave','Silencer','Focus Lens'],'an ability-heavy hero'],
 'Calico':[['Slowing Hex'],'a dashing hero'],'Apollo':[['Slowing Hex'],'a dashing hero'],'Celeste':[['Slowing Hex'],'a dashing hero'],'Shiv':[['Slowing Hex','Dispel Magic','Counterspell'],'slows and ultimates']};
const COUNTER_KILLS=6;
function counterBuys(team){const out=[];P.filter(p=>p.team!==team).forEach(en=>{const def=HERO_COUNTER[(H[en.hero]||{}).name];if(!def)return;
  const k=M.deaths.filter(e=>e.killer===en.slot&&bySlot[e.victim]&&bySlot[e.victim].team===team).length;if(k<COUNTER_KILLS)return;
  const bought={};P.filter(p=>p.team===team).forEach(p=>{((D.players[p.slot]||{}).items||[]).forEach(i=>{const c=CAT[i[1]];if(c&&def[0].includes(c.n))(bought[c.n]=bought[c.n]||new Set()).add(p.slot)})});
  out.push({en,k,items:def[0],why:def[1],bought:Object.entries(bought).map(([n,s])=>[n,[...s]])})});
 return out.sort((a,b)=>b.k-a.k)}
const joinOr=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' or '+a[a.length-1];
function replayInsights(p){const R=replayData();if(!R.ok)return[];const out=[],s=p.slot,peers=P.map(q=>q.slot);
 const u=R.ult[s];if(u&&u.n>=3){const r=u.hit/u.n;
  if(r<.5)out.push({tone:'bad',src:'inferred',w:3+(.5-r)*4,head:'Ultimates that found nobody',text:`${u.n-u.hit} of ${u.n} ultimates hit no enemy hero within ${WIN} s (${pct(u.hit,u.n)}% landed).`,short:`${u.n-u.hit} of ${u.n} ultimates hit no enemy hero`});
  else if(r>=.8)out.push({tone:'good',src:'inferred',w:2,head:'Ultimates that land',text:`${u.hit} of ${u.n} ultimates hit an enemy hero (${pct(u.hit,u.n)}%).`,short:`${u.hit} of ${u.n} ultimates landed`})}
 const ut=R.ultTaken[s]||0,uavg=avg(peers.map(x=>R.ultTaken[x]||0));
 if(ut>=4&&ut>=uavg*1.4){const by=R.ultBy[s]||{},k=Object.keys(by).sort((a,b)=>by[b]-by[a])[0];out.push({tone:'bad',src:'seen',w:2.5,head:'Caught by enemy ultimates',text:`Enemy ultimates reached them ${ut} times (one ultimate can reach several heroes)${k!=null&&bySlot[k]?`, most often by ${pname(bySlot[k])} (${by[k]})`:''}. The match average is ${uavg.toFixed(1)}.`,short:`reached by enemy ultimates ${ut} times`})}
 if(R.pb){const g=(R.pb[s]||{n:0}),top=g.by&&Object.keys(g.by).sort((a,b)=>g.by[b]-g.by[a])[0];if(g.n>=3)out.push({tone:'bad',src:'seen',w:2+g.n/3,head:'Got parried a lot',text:`Was stunned by an enemy parry ${g.n} times${top!=null&&bySlot[top]?`, ${g.by[top]} of them by ${pname(bySlot[top])}`:''}.`,short:`parried ${g.n} times`});}
 if(R.pt&&R.pt[s]){const o=R.pt[s],all=o.ok+o.miss;if(all>=8&&o.ok/all<.3)out.push({tone:'bad',src:'seen',w:1.5,head:'Parries that missed',text:`${o.miss} of ${all} parries did not succeed (${pct(o.ok,all)}% success, from the game's stats).`,short:`${o.miss} of ${all} parries missed`});
  else if(all>=6&&o.ok/all>=.5)out.push({tone:'good',src:'seen',w:1.5,head:'Good parries',text:`${o.ok} of ${all} parries succeeded (${pct(o.ok,all)}%, from the game's stats).`,short:`${o.ok} of ${all} parries succeeded`})}
 if(R.cc){const tk=R.hard(R.cc.taken,s),gv=R.hard(R.cc.given,s),tavg=avg(peers.map(x=>R.hard(R.cc.taken,x)));
  if(tk>=40&&tk>=tavg*1.4){out.push({tone:'bad',src:'inferred',w:2+tk/60,head:'Crowd controlled a lot',text:`Spent about ${Math.round(tk)} s stunned, silenced, rooted or knocked down by enemies. The match average is ${Math.round(tavg)} s.`,short:`${Math.round(tk)} s of hard crowd control taken`});
   const have=R.counters[s]||[];out.push({tone:have.length?'good':'bad',src:'inferred',w:have.length?1:2.2,head:have.length?'Had a counter item':'No counter item',text:have.length?`Bought ${have.join(', ')} while taking that much crowd control.`:`Took that much crowd control and bought none of the usual answers: Unstoppable, Indomitable, Dispel Magic, Counterspell, Reactive Barrier, Debuff Reducer, Divine Barrier or Spellbreaker (list from community guides). The replay cannot say whether one would have fit the build.`,short:have.length?`had ${have.join(', ')}`:'no CC counter item bought'})}
  const gavg=avg(peers.map(x=>R.hard(R.cc.given,x)));if(gv>=40&&gv>=gavg*1.4)out.push({tone:'good',src:'inferred',w:1.8,head:'Locks enemies down',text:`Put about ${Math.round(gv)} s of stun, silence, root or knockdown on enemies. The match average is ${Math.round(gavg)} s.`,short:`${Math.round(gv)} s of hard CC given`})}
 const pa=(R.per[s]||[]).filter(o=>o.n>=15&&!o.ult);const worst=pa.slice().sort((a,b)=>a.hit/a.n-b.hit/b.n)[0],best=pa.slice().sort((a,b)=>b.hit/b.n-a.hit/a.n)[0];
 if(worst&&worst.hit/worst.n<.25&&worst.hit>0)out.push({tone:'bad',src:'inferred',w:1.6,head:'Ability that rarely lands',text:`${CAT[worst.ab]?CAT[worst.ab].n:'An ability'}: only ${worst.hit} of ${worst.n} casts hit an enemy hero (${pct(worst.hit,worst.n)}%).`,short:`${CAT[worst.ab]?CAT[worst.ab].n:'an ability'} landed ${pct(worst.hit,worst.n)}%`});
 if(best&&best.hit/best.n>=.75)out.push({tone:'good',src:'inferred',w:1.2,head:'Ability that rarely misses',text:`${CAT[best.ab]?CAT[best.ab].n:'An ability'}: ${best.hit} of ${best.n} casts hit an enemy hero (${pct(best.hit,best.n)}%).`,short:`${CAT[best.ab]?CAT[best.ab].n:'an ability'} landed ${pct(best.hit,best.n)}%`});
 counterBuys(p.team).forEach(c=>{const nm=pname(c.en)+' ('+hname(c.en)+')';
  if(!c.bought.length)out.push({team:1,tone:'bad',src:'inferred',w:3.4,head:'No counter-buy',text:`Played against ${esc(hname(c.en))} (${esc(pname(c.en))}), who got ${c.k} kills on your team. Nobody on your team bought ${joinOr(c.items)}, the usual answer${c.items.length>1?'s':''} to ${c.why}.`,short:`no counter to ${hname(c.en)}`});
  else out.push({team:1,tone:'good',src:'inferred',w:1.4,head:'Countered '+esc(hname(c.en)),text:`${esc(hname(c.en))} got ${c.k} kills on your team, but ${c.bought.map(([n,sl])=>n+' ('+sl.map(x=>esc(pname(bySlot[x]))).join(', ')+')').join(' and ')} ${c.bought.length>1?'were':'was'} bought as an answer.`,short:`countered ${hname(c.en)}`})});
 return out.sort((a,b)=>b.w-a.w)}
const SRCTAG={seen:'seen in the replay',inferred:'inferred',cmp:'vs this match',rank:'vs higher rank'};
const tagHtml=x=>`<em class="rtag ${x.src}" title="${x.src==='rank'?'Compared with the average of the same hero in a higher rank, from deadlock-api.com (outside data, last 30 days).':x.src==='seen'?'The replay or the game stats record this directly.':x.src==='cmp'?'Compared with the other players in this match.':'My reading of the data, not recorded directly.'}">${x.tag||SRCTAG[x.src]}</em>`;
// ---------- coach notes: what this player could do better, from this match's own data ----------
// Comparisons are against the other 11 players in the same match (a baseline from this match, not outside data). Heroes play different roles,
// so a jungle gap is a hint, not a verdict.
function rankIn(vals,s){const v=vals[s],all=P.map(p=>vals[p.slot]),below=all.filter(x=>x<v).length;return{v,below,above:all.filter(x=>x>v).length,med:all.slice().sort((a,b)=>a-b)[Math.floor(all.length/2)],max:Math.max(...all),top:P.slice().sort((a,b)=>vals[b.slot]-vals[a.slot])[0]}}
let _cs=null;
function coachData(){if(_cs)return _cs;const mins=DUR/60,camp={},lane={},campK={};P.forEach(p=>{const x=stats(p.slot)||{};camp[p.slot]=(x.gold_neutral_creep||0)/mins;lane[p.slot]=(x.gold_lane_creep||0)/mins;campK[p.slot]=x.neutral_kills||0});
 // what each death was finished by: the killer's last hit on the victim in the 4 s before it
 const hits={};(fam.heroHits||[]).forEach(r=>{const k=r.atk+'|'+r.vic;(hits[k]=hits[k]||[]).push(r)});
 const deathBy={};(fam.deaths||[]).forEach(d=>{const v=SLOTS[d.victim],k=SLOTS[d.killer];if(!v||!k||v.team===k.team)return;const a=(hits[d.killer+'|'+d.victim]||[]).filter(r=>r.t<=d.t&&r.t>=d.t-4).sort((x,y)=>y.t-x.t)[0];
  const o=deathBy[v.slot]=deathBy[v.slot]||[];o.push({t:d.t,killer:k,ab:a?a.ability:null,ult:!!(a&&CAT[a.ability]&&CAT[a.ability].at==='ultimate')})});
 return _cs={camp,lane,campK,deathBy}}
function coachInsights(p){const C0=coachData(),out=[],s=p.slot;
 const jr=rankIn(C0.camp,s);
 if(jr.below<=2&&jr.v<jr.med*.75)out.push({tone:'bad',src:'cmp',w:2.8,head:'Light on the jungle',text:`Took ${C0.campK[s]} camps and earned ${Math.round(jr.v)} souls a minute from them. The match median is ${Math.round(jr.med)}, and ${pname(jr.top)} earned ${Math.round(jr.max)}. If your hero can jungle, more camps between fights is free souls. (Some heroes lane more by design.)`});
 else if(jr.above<=2&&jr.v>jr.med*1.25)out.push({tone:'good',src:'cmp',w:1.6,head:'Strong jungle income',text:`Earned ${Math.round(jr.v)} souls a minute from camps, against a match median of ${Math.round(jr.med)} (${C0.campK[s]} camps).`});
 const lr=rankIn(C0.lane,s);if(lr.below<=1&&lr.v<lr.med*.7)out.push({tone:'bad',src:'cmp',w:2.2,head:'Low lane income',text:`Earned ${Math.round(lr.v)} souls a minute from lane troopers, against a match median of ${Math.round(lr.med)}.`});
 // deaths finished by an enemy ultimate, and the counter item for it
 const db=C0.deathBy[s]||[],byHero={};db.filter(d=>d.ult).forEach(d=>{const h=d.killer.slot;byHero[h]=(byHero[h]||0)+1});
 const ULTC=h=>{const d=HERO_COUNTER[hname(h)];return d&&/ultimate/.test(d[1])?d:null};
 const dk=Object.keys(byHero).sort((a,b)=>byHero[b]-byHero[a])[0];
 if(dk!=null&&byHero[dk]>=2){const en=bySlot[dk],def=ULTC(en),mine=new Set(((D.players[s]||{}).items||[]).map(i=>CAT[i[1]]&&CAT[i[1]].n));const have=def?def[0].filter(n=>mine.has(n)):[];
  out.push({tone:'bad',src:'inferred',w:3.2,head:`Killed by ${esc(hname(en))}'s ultimate`,text:`${byHero[dk]} of ${db.length} deaths were finished by ${esc(pname(en))}'s ultimate (the last hit before dying).${def?(have.length?` You had ${joinOr(have)}, so the timing is the lesson.`:` You bought none of ${joinOr(def[0])}, the usual answer${def[0].length>1?'s':''} to ${def[1]}.`):''}`})}
 // repeatedly reached by one enemy ultimate (not always a death)
 const R=replayData();if(R.ok){const by=R.ultBy[s]||{},k=Object.keys(by).sort((a,b)=>by[b]-by[a])[0];
  if(k!=null&&by[k]>=3&&bySlot[k]&&(+k!==+dk||byHero[dk]<2)){const en=bySlot[k],def=ULTC(en),mine=new Set(((D.players[s]||{}).items||[]).map(i=>CAT[i[1]]&&CAT[i[1]].n)),have=def?def[0].filter(n=>mine.has(n)):[];
   if(def&&!have.length)out.push({tone:'bad',src:'inferred',w:2.9,head:`Hit by ${esc(hname(en))}'s ultimate again and again`,text:`${esc(pname(en))}'s ultimate reached you ${by[k]} times and you bought none of ${joinOr(def[0])}, the usual answer${def[0].length>1?'s':''} to ${def[1]}.`})}}
 const dl=db.length;const dr=rankIn(Object.fromEntries(P.map(q=>[q.slot,(metrics[q.slot]||{}).deaths||0])),s);
 if(dr.above<=1&&dr.v>=dr.med+3)out.push({tone:'bad',src:'cmp',w:2.4,head:'Most deaths in the match',text:`${dr.v} deaths against a match median of ${dr.med}. Each one is a respawn timer and lost souls.`});
 return out}
function coachStory(p){const C0=coachData(),s=p.slot,parts=[];const m=metrics[s]||{};
 const jr=rankIn(C0.camp,s),lr=rankIn(C0.lane,s),dmg=rankIn(Object.fromEntries(P.map(q=>[q.slot,q.final.hero_dmg||0])),s),dr=rankIn(Object.fromEntries(P.map(q=>[q.slot,(metrics[q.slot]||{}).deaths||0])),s);
 const style=jr.above<=3&&jr.v>jr.med*1.15?'a jungle-heavy farmer':lr.above<=3&&lr.v>lr.med*1.1?'a lane-focused farmer':'a balanced farmer';
 parts.push(`This match ${esc(pname(p))} played ${esc(hname(p))} as ${style}: ${Math.round(jr.v)} souls a minute from camps (median ${Math.round(jr.med)}) and ${Math.round(lr.v)} from lanes (median ${Math.round(lr.med)}).`);
 parts.push(`Hero damage ranked ${dmg.above+1} of ${P.length}. ${dr.v} deaths (match median ${dr.med})${m.deadPct?`, ${m.deadPct}% of the match spent dead`:''}.`);
 return parts.join(' ')}
// ---- fights around the player, and rifts / the Mid-Boss: from the deaths record, the position data and the rift family ----
const NEARF=6500,TOWERR=2200;
const nearOwnTower=(p,t)=>towers.some(o=>o.team===p.team&&t<o.dead&&Math.hypot(px(p.slot,t)-(o.x*2*R-R),py(p.slot,t)-(R-o.y*2*R))<TOWERR);
function fightCoach(p){const s=p.slot,out={joined:0,reach:0,missed:[],missedLost:[],joinedWon:0,joinedLost:0};
 for(const f of fights){const mates=[...f.part].filter(x=>x!==s&&bySlot[x]&&bySlot[x].team===p.team).length;
  if(f.part.has(s)){out.joined++;out.reach++;if(f.winner===p.team)out.joinedWon++;else if(f.winner===1-p.team)out.joinedLost++;continue}
  if(mates<2||dead(s,f.start)||!isFinite(f.cx))continue;
  if(Math.hypot(px(s,f.start)-f.cx,py(s,f.start)-f.cy)>NEARF||nearOwnTower(p,f.start))continue;
  out.reach++;const m={f,res:f.winner===p.team?'won':f.winner===1-p.team?'lost':'drawn',dist:Math.hypot(px(s,f.start)-f.cx,py(s,f.start)-f.cy),mates};out.missed.push(m);if(m.res==='lost')out.missedLost.push(m)}
 return out}
function riftCoach(p){const s=p.slot,out={on:[],outnumbered:[],ok:!!LD.rift};if(!LD.rift)return out;const rr=Object.values(LD.rift).filter(r=>r&&r.x!=null);
 const at=(t)=>{const r=LD.rift[t];if(!r||r.x==null||r.state!==1)return null;return r};
 const dist=(r,t)=>Math.hypot(px(s,t)-(plotX(r.x)*2*R-R),py(s,t)-(R-plotY(r.y)*2*R));const secs={};
 for(let t=0;t<=DUR;t++){const r=at(t);if(!r||dead(s,t))continue;if(dist(r,t)<2000)secs[r.num]=(secs[r.num]||0)+1}
 const nums=[...new Set(rr.filter(r=>r.state===1).map(r=>r.num))];out.on=nums.map(n=>({num:n,secs:secs[n]||0,opened:Math.min(...rr.filter(r=>r.num===n&&r.state===1).map(r=>r.t))}));
 for(const e of M.deaths){if(e.victim!==s)continue;const r=at(e.t)||at(e.t-1);if(!r||dist(r,e.t)>2500)continue;const own=p.team===0?r.n0:r.n1,en=p.team===0?r.n1:r.n0;if(en>own)out.outnumbered.push({t:e.t,own,en,num:r.num})}
 return out}
function midCoach(p){const s=p.slot,out=[];for(const m of (ctx.MID||[])){const T=m.destroyed_time_s;if(!T)continue;let near=0,alive=0;for(let t=Math.max(0,T-25);t<=T;t++){if(dead(s,t))continue;alive++;if(Math.hypot(px(s,t),py(s,t))<3500)near++}
  out.push({t:T,alive,near,own:m.team_claimed===p.team})}return out}
function coachPersonal(p){const s=p.slot,m=metrics[s]||{},C0=coachData(),out=[],T=t=>fmtT(t);
 const med=f=>rankIn(Object.fromEntries(P.map(q=>[q.slot,f(q)])),s);
 // fights near the player
 const fc=fightCoach(p);
 if(fc.missed.length>=2){const lost=fc.missedLost.length;out.push({tone:'bad',src:'inferred',w:3.5+lost*.3,head:'Missing fights that were close to you',jump:fc.missedLost[0]?fc.missedLost[0].f.start:fc.missed[0].f.start,
  text:`${fc.missed.length} team fights started near you, with ${esc(fc.missed[0].mates>1?'two or more teammates':'teammates')} already in them, and you were not in them${lost?`. Your team lost ${lost} of those (${fc.missedLost.slice(0,4).map(x=>T(x.f.start)).join(', ')})`:''}. Your team fought without you. The data cannot tell if you were farming a wave, rotating or avoiding the fight.`,
  fix:'When a fight starts within a few seconds of you and teammates are already in it, drop the camp or wave and join, unless the wave is under your own tower.'})}
 else if(fc.missed.length===1&&fc.missedLost.length)out.push({tone:'bad',src:'inferred',w:2.6,head:'Missed a fight close to you',jump:fc.missedLost[0].f.start,text:`A fight at ${T(fc.missedLost[0].f.start)} started near you and your team lost it. You were not in it.`,fix:'Join fights that start near you.'});
 if(fc.reach>=4&&fc.joined/fc.reach>=.75)out.push({tone:'good',src:'inferred',w:2.8,head:'You show up to fights',text:`You joined ${fc.joined} of the ${fc.reach} fights that were within reach of you (${pct(fc.joined,fc.reach)}%)${fc.joinedWon?`, and your team won ${fc.joinedWon} of them`:''}. Keep doing this.`});
 else if(fights.length>=10){const fp=med(q=>(metrics[q.slot]||{}).fightPct||0);if(fp.above<=2&&fp.v>fp.med)out.push({tone:'good',src:'cmp',w:2,head:'In more fights than most',text:`You were in ${m.inF} of ${fights.length} fights (${m.fightPct}%), against a match median of ${fp.med}%.`})}
 // rifts and mid-boss
 const rc=riftCoach(p);
 rc.outnumbered.slice(0,3).forEach((o,i)=>{if(i===0)out.push({tone:'bad',src:'seen',w:3.4,head:'Fighting on a Rift without your team',jump:o.t,text:`You died on a Rift at ${rc.outnumbered.map(x=>`${T(x.t)} (your team had ${x.own} on it, the enemy ${x.en})`).join(', ')}. Rifts are worth fighting for, but not into a fight you are outnumbered in.`,fix:'If you are on a Rift with fewer allies than enemies, back off and wait for the team. Rifts come back; dying alone gives the enemy a free fight.'})});
 const onN=rc.on.filter(r=>r.secs>=8).length;
 if(rc.ok&&rc.on.length>=2){if(onN>=Math.ceil(rc.on.length/2)&&onN>=2)out.push({tone:'good',src:'seen',w:2.2,head:'You contest the Rifts',text:`You spent time (8 s or more) on ${onN} of ${rc.on.length} Rifts. Keep fighting for them when your team is with you.`});
  else if(onN===0)out.push({tone:'bad',src:'seen',w:2.1,head:'Ignoring the Rifts',text:`You were not on any of the ${rc.on.length} Rifts that opened (under 8 s each). Rifts are free pressure and souls.`,fix:'Check the Rift timer and be there when it opens, with your team.'})}
 const mc=midCoach(p),miss=mc.filter(x=>x.alive>=10&&x.near<=2),take=mc.filter(x=>x.near>=10);
 if(mc.length>=2&&miss.length>=Math.ceil(mc.length/2)+0&&miss.length>=2)out.push({tone:'bad',src:'inferred',w:2.3,head:'Not at the Mid-Boss',jump:miss[0].t-20,text:`You were alive but not near the middle for ${miss.length} of ${mc.length} Mid-Boss kills (${miss.map(x=>T(x.t)).join(', ')}). The boss pit is roughly the map centre, which is my estimate from where players stood.`,fix:'Be near the middle when your team starts the Mid-Boss; it is a big souls and buff swing.'});
 else if(take.length>=2)out.push({tone:'good',src:'inferred',w:1.8,head:'You show up for the Mid-Boss',text:`You were near the middle for ${take.length} of ${mc.length} Mid-Boss kills.`});
 // deaths
 if(m.deaths>=3&&m.alone>=Math.ceil(m.deaths/2))out.push({tone:'bad',src:'seen',w:3.1,head:'Dying alone',text:`${m.alone} of your ${m.deaths} deaths came with no living teammate within ${fmtN(ALONE)} units.`,fix:'Stay within reach of a teammate when you push into the unknown. Solo deaths are the cheapest to fix.'});
 const dd=med(q=>(metrics[q.slot]||{}).deadS||0);if(m.deadPct>=18||(dd.above<=1&&dd.v>=dd.med*1.3))out.push({tone:'bad',src:'seen',w:2.6,head:'A lot of time dead',text:`${m.deadPct}% of the match (${fmtT(m.deadS)}) on the death screen. The match median is ${fmtT(dd.med)}.`,fix:'Every death costs you the respawn time and the souls you were carrying. Trade less, retreat earlier.'});
 const lo=med(q=>(metrics[q.slot]||{}).lost||0);if(m.lost>=1500&&m.lost>=lo.med*1.4)out.push({tone:'bad',src:'cmp',w:2.3,head:'Souls lost to dying',text:`${fmtK(m.lost)} souls lost to deaths, against a match median of ${fmtK(lo.med)}.`,fix:'Spend your souls before a fight; unspent souls are what you lose when you die.'});
 if(m.topCell>=3)out.push({tone:'bad',src:'seen',w:2,head:'Dying in the same spot',text:`${m.topCell} deaths in the same area of the map.`,fix:'If a spot keeps killing you, stop walking through it alone.'});
 if(m.firstDeaths>=3)out.push({tone:'bad',src:'seen',w:2.2,head:'First one down',text:`You were the first of your team to die in ${m.firstDeaths} fights.`,fix:'Let a tankier teammate take the first hit, or start the fight from further back.'});
 const db=C0.deathBy[s]||[],kb={};db.forEach(d=>{kb[d.killer.slot]=(kb[d.killer.slot]||0)+1});const kk=Object.keys(kb).sort((a,b)=>kb[b]-kb[a])[0];
 if(kk!=null&&kb[kk]>=3){const en=bySlot[kk],def=HERO_COUNTER[hname(en)],mine=new Set(((D.players[s]||{}).items||[]).map(i=>CAT[i[1]]&&CAT[i[1]].n)),have=def?def[0].filter(n=>mine.has(n)):[];
  out.push({tone:'bad',src:'seen',w:3.3,head:`Dying to ${esc(hname(en))}`,text:`${esc(pname(en))} finished ${kb[kk]} of your ${db.length} deaths.${def?(have.length?` You had ${joinOr(have)}, so the lesson is timing and spacing.`:` You bought none of ${joinOr(def[0])}, the usual answer${def[0].length>1?'s':''} to ${def[1]}.`):''}`,fix:def&&!have.length?`Next time you play against ${hname(en)}, buy ${joinOr(def[0].slice(0,2))} early.`:`Keep more distance from ${hname(en)}, and do not fight them alone.`})}
 // counter items: only if this player bought them
 P.filter(q=>q.team!==p.team).forEach(en=>{const def=HERO_COUNTER[hname(en)];if(!def)return;const mine=new Set(((D.players[s]||{}).items||[]).map(i=>CAT[i[1]]&&CAT[i[1]].n)),have=def[0].filter(n=>mine.has(n));if(!have.length)return;
  const k=M.deaths.filter(e=>e.killer===en.slot&&bySlot[e.victim]&&bySlot[e.victim].team===p.team).length;if(k>=4)out.push({tone:'good',src:'inferred',w:1.5,head:`Bought an answer to ${esc(hname(en))}`,text:`You bought ${joinOr(have)} against ${esc(hname(en))}, who got ${k} kills on your team.`})});
 // strongest enemy: the one with the most souls at the end, and whether this player bought an answer
 {const top=P.filter(q=>q.team!==p.team).sort((a,b)=>b.final.net-a.final.net)[0],def=top&&HERO_COUNTER[hname(top)];
  if(def){const mine=new Set(((D.players[s]||{}).items||[]).map(i=>CAT[i[1]]&&CAT[i[1]].n)),have=def[0].filter(n=>mine.has(n));
   if(!have.length)out.push({tone:'bad',src:'inferred',w:2.9,head:`Strongest enemy: ${esc(hname(top))}`,text:`${esc(pname(top))} finished with the most souls on their team (${fmtK(top.final.net)}). You bought none of ${joinOr(def[0])}, the usual answer${def[0].length>1?'s':''} to ${def[1]}.`,fix:(M.deaths.some(e=>e.victim===s&&e.killer===top.slot)&&(C0.deathBy[s]||[]).filter(d=>d.killer.slot===top.slot).length>=3)?null:`Against a strong ${hname(top)}, buy ${joinOr(def[0].slice(0,2))} by the mid game.`});
   else out.push({tone:'good',src:'inferred',w:1.6,head:`Answered the strongest enemy`,text:`${esc(pname(top))} (${esc(hname(top))}) finished with the most souls on their team, and you bought ${joinOr(have)} against them.`})}}
 // fighting outnumbered and alone: living teammates and enemies within reach, at each death and at the start of each fight you joined
 {const sit=[];for(const e of M.deaths){if(e.victim!==s)continue;const [a,b]=near(s,e.t);if(b>=2&&a===0&&P.some(q=>q.team===p.team&&q.slot!==s&&!dead(q.slot,e.t-1)))sit.push({t:e.t,a,b,died:true})}
  for(const f of fights){if(!f.part.has(s))continue;const [a,b]=near(s,f.start);if(b>=2&&a===0&&!sit.some(x=>Math.abs(x.t-f.start)<12))sit.push({t:f.start,a,b,died:M.deaths.some(e=>e.victim===s&&e.t>=f.start-2&&e.t<=f.end+3)})}
  sit.sort((x,y)=>x.t-y.t);const died=sit.filter(x=>x.died);
  if(sit.length>=3)out.push({tone:'bad',src:'seen',w:3.3+Math.min(1,died.length/6),head:'Fighting alone against several enemies',jump:(died[0]||sit[0]).t,text:`${sit.length} times you were in a fight with no teammate close and ${Math.min(...sit.map(x=>x.b))} or more enemies around you (${sit.slice(0,4).map(x=>`1v${x.b} at ${T(x.t)}`).join(', ')}), and ${died.length} of those ended with you dead. "Close" means within ${fmtN(ALONE)} units.`,fix:'Keep an eye on the minimap and on where your teammates are. If you have no team around you, do not take the fight; retreat toward them.'})}
 // laning phase: deaths to enemies who came from another lane
 {const LANE=600,lane=bySlot[s].lane,gk=[];for(const e of M.deaths){if(e.victim!==s||e.t>LANE)continue;const foes=P.filter(q=>q.team!==p.team&&!dead(q.slot,e.t-1)&&Math.hypot(px(q.slot,e.t-1)-px(s,e.t-1),py(q.slot,e.t-1)-py(s,e.t-1))<ALONE);
   const outsiders=foes.filter(q=>q.lane!==lane);if(outsiders.length&&foes.length>=2)gk.push({t:e.t,n:foes.length,from:outsiders.map(q=>hname(q))})}
  if(gk.length>=2)out.push({tone:'bad',src:'inferred',w:3,head:'Getting ganked in lane',jump:gk[0].t,text:`${gk.length} of your first ${M.deaths.filter(e=>e.victim===s&&e.t<=LANE).length} deaths (${gk.slice(0,4).map(x=>`${T(x.t)} against ${x.n} enemies, including ${esc(x.from[0])} from another lane`).join('; ')}) came while enemies from other lanes were with the lane opponent. This is my reading from positions and assigned lanes.`,fix:'In the laning phase, watch for enemy heroes who disappear from their lane. When someone is missing, play closer to your tower and keep your escape ready.'});
  else if(gk.length===1)out.push({tone:'bad',src:'inferred',w:2,head:'Ganked in lane',jump:gk[0].t,text:`You died at ${T(gk[0].t)} to ${gk[0].n} enemies, including ${esc(gk[0].from[0])} from another lane.`,fix:'Watch for enemies missing from their lane and play safer when you are unsure.'})}
 // lane opponent
 {const op=P.filter(q=>q.team!==p.team&&q.lane===bySlot[s].lane)[0];if(op){const mine=(stats(s)||{}).gold_lane_creep||0,his=(stats(op.slot)||{}).gold_lane_creep||0;if(his>0&&mine<his*.7&&mine<(stats(s)||{}).gold_neutral_creep*3)out.push({tone:'bad',src:'cmp',w:1.8,head:'Outfarmed by your lane opponent',text:`${esc(pname(op))} (${esc(hname(op))}), who started in your lane, earned ${fmtK(his)} souls from lane troopers against your ${fmtK(mine)}.`,fix:'Last-hit more troopers early; the souls compound.'})}}
 // aim, damage, KDA
 const ac=med(q=>(metrics[q.slot]||{}).acc||0);if(m.acc!=null){if(m.acc>=ac.med+6)out.push({tone:'good',src:'cmp',w:1.7,head:'Good aim',text:`${m.acc}% of your shots hit, against a match median of ${ac.med}%.`});else if(m.acc<=ac.med-6&&m.acc>0)out.push({tone:'bad',src:'cmp',w:1.7,head:'Aim below the match',text:`${m.acc}% of your shots hit, against a match median of ${ac.med}%.`,fix:'Take fewer shots from long range and aim for the head when targets are still.'})}
 const dm=med(q=>q.final.hero_dmg||0);if(dm.above<=2&&dm.v>0)out.push({tone:'good',src:'cmp',w:1.9,head:'High hero damage',text:`${fmtK(dm.v)} damage to heroes, rank ${dm.above+1} of ${P.length}.`});else if(dm.below<=2&&dm.v<dm.med*.6)out.push({tone:'bad',src:'cmp',w:1.9,head:'Low hero damage',text:`${fmtK(dm.v)} damage to heroes, against a match median of ${fmtK(dm.med)}.`,fix:'Look for more fights to join, and keep your abilities on cooldown for them.'});
 const kd=med(q=>(q.final.kills+q.final.assists)/Math.max(1,q.final.deaths));if(kd.above<=2)out.push({tone:'good',src:'cmp',w:1.6,head:'Strong kills and assists',text:`${p.final.kills} kills, ${p.final.assists} assists, ${p.final.deaths} deaths.`});
 // deaths that cost a tower
 const cost=M.deaths.filter(e=>e.victim===s&&towers.some(o=>o.team===p.team&&o.dead>=e.t&&o.dead<=e.t+45));
 if(cost.length>=2)out.push({tone:'bad',src:'inferred',w:2.5,head:'Deaths that cost towers',jump:cost[0].t,text:`${cost.length} of your deaths (${cost.slice(0,4).map(e=>T(e.t)).join(', ')}) were followed by your team losing a tower within 45 s.`,fix:'When your team is already stretched, a death is worth more to the enemy than a kill.'});
 return out}
const FIXES={'Ultimates that found nobody':'Use your ultimate when two or more enemies are close together, or on a target that cannot move.','Got parried a lot':'Do not melee into a player who is holding parry; poke or wait out the window.','Crowd controlled a lot':'Keep your distance from stun and slow heroes, and buy a counter item once it keeps happening.','No counter item':'If you keep getting locked down, buy a debuff answer (Unstoppable, Indomitable, Dispel Magic).','Ability that rarely lands':'Only use that ability when the target cannot dodge it.','Light on the jungle':'If your hero can jungle, take camps between fights.','Low lane income':'Do not leave lane waves behind; last hits are free souls.','Parries that missed':'Parry on a read, not a guess; a missed parry leaves you open.','Caught by enemy ultimates':'Watch for the enemy ultimate and keep distance when it is ready.'};

// ---------- same hero, higher rank (outside baseline from deadlock-api.com game-stats) ----------
// Bar: Oracle for anyone below Oracle, the top ranks (Eternus, else Ascendant + Eternus) for Oracle and up. Needs 300+ games.
// One match is noisy, so a row only counts as a real gap past its threshold; everything else reads "in line".
const RKC={};let RKR=null;
function rkPlan(p){const t=Math.floor(((D.players[p.slot]||{}).rank||0)/10);if(!t)return null;return t<8?{name:'Oracle',tier:8,lo:81,hi:86}:{name:'Eternus',tier:11,lo:111,hi:116,alt:{name:'Ascendant and Eternus',tier:11,lo:101,hi:116}}}
async function rkFetch(h,pl){const q=`bucket=avg_badge&min_average_badge=${pl.lo}&max_average_badge=${pl.hi}`,get=async u=>{const r=await fetch(`${API}/analytics/${u}`);if(!r.ok)throw new Error(r.status);return r.json()};
 // the API ignores hero_id on hero-stats and game-stats, so pick the hero out of the rows; game-stats is all heroes (duration, boxes)
 const [hs,gs]=await Promise.all([get('hero-stats?'+q),get('game-stats?'+q)]),rows=hs.filter(x=>x.hero_id===h),n=rows.reduce((x,r)=>x+r.matches,0),sum=k=>rows.reduce((x,r)=>x+(r[k]||0),0),gn=gs.reduce((x,r)=>x+r.total_matches,0),gw=k=>gs.reduce((x,r)=>x+(r[k]||0)*r.total_matches,0)/(gn||1);
 let itm={};try{const ir=await fetch(`${API}/analytics/item-stats?hero_id=${h}&min_average_badge=${pl.lo}&max_average_badge=${pl.hi}`);if(ir.ok)(await ir.json()).forEach(x=>{itm[x.item_id]={m:x.matches/(n||1),t:x.avg_buy_time_s}})}catch(e){}
 const sh=sum('total_shots_hit'),sx=sum('total_shots_missed');
 return{n,items:itm,dur:gw('avg_duration_s'),deaths:sum('total_deaths')/(n||1),nw:sum('total_net_worth')/(n||1),lh:sum('total_last_hits')/(n||1),den:sum('total_denies')/(n||1),dmg:sum('total_player_damage')/(n||1),acc:sh+sx?sh/(sh+sx):0,box:gw('avg_gold_breakable'),name:pl.name,tier:pl.tier}}
function rkEnsure(p){const pl=rkPlan(p);if(!pl)return null;const key=p.hero;if(RKC[key])return RKC[key].v||null;RKC[key]={};
 (async()=>{try{if(!RKR)RKR=jget(API+'/assets/ranks').catch(()=>[]);const rk=await RKR;let v=await rkFetch(p.hero,pl);if(v.n<300&&pl.alt)v=await rkFetch(p.hero,pl.alt);v.ranks=rk;RKC[key].v=v.n>=300?v:null}catch(e){RKC[key].v=null}if(['overview','coach','verdicts'].includes(st.tab))pane()})();return null}
function rankRows(p){const b=rkEnsure(p);if(!b)return null;const s=p.slot,x=stats(s)||{},mins=DUR/60,bm=b.dur/60,sm=(D.players[s]||{}).gold_sources||[],boxG=(sm.find(g=>g.s===12)||{}).gold||0,hit=x.shots_hit||0,miss=x.shots_missed||0,fin=p.final||{};
 const R=[{k:'deaths',n:'Deaths',u:'per 10 min',v:(x.deaths||0)/mins*10,b:b.deaths/bm*10,f:v=>v.toFixed(1),lowGood:true,th:.2},
  {k:'souls',n:'Souls',u:'per min',v:(x.net_worth||0)/mins,b:b.nw/bm,f:v=>Math.round(v).toLocaleString('en'),th:.15},
  {k:'dmg',n:'Hero damage',u:'per min',v:(x.player_damage||0)/mins,b:b.dmg/bm,f:v=>Math.round(v).toLocaleString('en'),th:.15},
  {k:'lh',n:'Last hits',u:'per min',v:(fin.last_hits||0)/mins,b:b.lh/bm,f:v=>v.toFixed(1),th:.15},
  {k:'den',n:'Denies',u:'per 10 min',v:(fin.denies||0)/mins*10,b:b.den/bm*10,f:v=>v.toFixed(1),th:.25,minAbs:1},
  {k:'box',n:'Boxes and statues',u:'souls/min*',v:boxG/mins,b:b.box/bm,f:v=>Math.round(v),th:.2}];
 if(hit+miss>50&&b.acc>0)R.push({k:'acc',n:'Accuracy',u:'',v:hit/(hit+miss)*100,b:b.acc*100,f:v=>Math.round(v)+'%',pts:true,th:4});
 R.forEach(r=>{if(!(r.b>0)){r.st='na';return}const d=r.pts?r.v-r.b:r.v/r.b-1,sig=r.pts?Math.abs(d)>=r.th:Math.abs(d)>=r.th&&(!r.minAbs||Math.abs(r.v-r.b)>=r.minAbs);r.d=d;r.st=!sig?'eq':((d>0)===!r.lowGood?'up':'down')});
 return{b,rows:R.filter(r=>r.st!=='na')}}
function rankItems(p,b){const have=new Map(((D.players[p.slot]||{}).items||[]).map(i=>[i[1],i[0]])),I=b.items||{},ok=id=>{const c=CAT[id];return c&&c.t==='upgrade'&&c.shop!==false&&c.tier>=2};
 const miss=Object.keys(I).map(Number).filter(id=>ok(id)&&!have.has(id)&&I[id].m>=.4).sort((a,c)=>I[c].m-I[a].m).slice(0,3);
 const late=[...have].filter(([id,t])=>ok(id)&&CAT[id].tier>=3&&I[id]&&I[id].m>=.25&&t-I[id].t>=240).sort((a,c)=>(c[1]-I[c[0]].t)-(a[1]-I[a[0]].t)).slice(0,2);
 if(!miss.length&&!late.length)return '';const bg=badgeImg(b.ranks||[],b.tier*10,'rkb2'),row=(id,txt)=>`<li>${CAT[id].f?`<img src="${esc(CAT[id].f)}" alt="">`:''}<div><b>${esc(CAT[id].n)}</b><span>${txt}</span></div></li>`;
 return `<div class="rki"><h4>Items</h4><ul>${miss.map(id=>row(id,`Bought in ${Math.round(I[id].m*100)}% of ${bg}${esc(b.name)} ${esc(hname(p))} games. You did not buy it.`)).join('')}${late.map(([id,t])=>row(id,`You bought it at ${fmtT(t)}. ${bg}${esc(b.name)} AVG ${fmtT(I[id].t)}.`)).join('')}</ul></div>`}
function rankCard(p){const q=rankRows(p),pl=rkPlan(p);if(!pl)return '';if(!q)return `<div class="rkc muted">Comparing with higher-rank ${hname(p)} players…</div>`;const {b,rows}=q,nm=`${b.name} ${hname(p)}`;
 const up=rows.filter(r=>r.st==='up').map(r=>r.n.toLowerCase()),dn=rows.filter(r=>r.st==='down').map(r=>r.n.toLowerCase());
 const sum=up.length||dn.length?`${up.length?`Ahead of the average ${badgeImg(b.ranks||[],b.tier*10,'rkb2')}${esc(nm)} on <b class="g">${up.join(', ')}</b>. Keep focusing on ${up.length>1?'these':'this'}.`:''} ${dn.length?`Behind on <b class="r">${dn.join(', ')}</b>.`:''}`:`Close to the average ${badgeImg(b.ranks||[],b.tier*10,'rkb2')}${esc(nm)} on every measure.`;
 return `<div class="rkc"><div class="rkh">${badgeImg(b.ranks||[],b.tier*10,'rkb')}<div><b>Compared with ${esc(nm)}</b><span>You against the average ${esc(hname(p))} player in ${esc(b.name)}</span></div></div>
 <p class="rks">${sum}</p>
 <div class="rkg">${rows.map(r=>`<div class="rk ${r.st}"><div class="rkl">${r.n}${r.u?`<small>${r.u}</small>`:''}</div><div class="rkv">${r.f(r.v)}<em class="rkp">${r.pts?(r.d>0?'+':'−')+Math.abs(Math.round(r.d))+' pts':(r.d>0?'+':'−')+Math.round(Math.abs(r.d)*100)+'%'}</em></div><div class="rka"><span>${badgeImg(b.ranks||[],b.tier*10,'rkb2')}${esc(b.name)} AVG</span><b>${r.f(r.b)}</b></div></div>`).join('')}</div>${rankItems(p,b)}
 <p class="rkn">${badgeImg(b.ranks||[],b.tier*10,'rkb2')}${esc(nm)} averages: ${b.n.toLocaleString('en')} games, last 30 days, deadlock-api.com. *Boxes use the average of all Oracle players, the API has no per-hero box number. Your numbers are from this match only. The percentage is the gap to that average. A green or red tile marks a clear gap (15–25%, or 4 points for accuracy), no colour means about level.</p></div>`}
function coachList(p){const all=coachPersonal(p).concat(coachInsights(p).filter(x=>!/^(Most deaths in the match)$/.test(x.head)),replayInsights(p)).filter(x=>!x.team).sort((a,b)=>b.w-a.w),seen=new Set();return all.filter(x=>{if(seen.has(x.head))return false;seen.add(x.head);return true})}
function coachTeaser(){const p=bySlot[st.sel];if(!p)return '';const u=coachList(p),bad=u.filter(x=>x.tone==='bad').slice(0,3),good=u.filter(x=>x.tone==='good').slice(0,2);
 return `<section class="card sumcard coach" id="coachteaser" style="--c:${C[p.team]}"><h2>Coach notes <small>${esc(pname(p))} · ${hname(p)} · the short version</small></h2>
 <div class="sum-cols"><div class="insight bad"><b>Work on</b><ul>${bad.map(x=>`<li><b>${x.head}.</b></li>`).join('')||'<li class="muted">No clear weak spot.</li>'}</ul></div><div class="insight good"><b>Doing well</b><ul>${good.map(x=>`<li><b>${x.head}.</b></li>`).join('')||'<li class="muted">Nothing stands out yet.</li>'}</ul></div></div>
 <button class="chip" data-gotab="coach">Open the full Coach tab</button></section>`}
function coachPane(){return `<section class="card"><h2>Pick a player</h2>${chipsHtml()}</section>`+coachCard()}
function coachCard(){const p=bySlot[st.sel];if(!p)return '';
 const uniq=coachList(p);
 const bad=uniq.filter(x=>x.tone==='bad').slice(0,8),good=uniq.filter(x=>x.tone==='good').slice(0,6);
 const fixes=[...new Set(bad.map(x=>x.fix||FIXES[x.head]).filter(Boolean))].slice(0,5);
 const fc=fightCoach(p),won=M.result.find(r=>r.win==1),lostGame=won&&won.team!==p.team;
 const moments=[...fc.missedLost.map(x=>({t:x.f.start,txt:`A fight started near you and your team lost it${x.mates>=2?` with ${x.mates} teammates already in it`:''}. You were not there.`})),
  ...M.deaths.filter(e=>e.victim===p.slot&&towers.some(o=>o.team===p.team&&o.dead>=e.t&&o.dead<=e.t+45)).map(e=>({t:e.t,txt:`Death at ${fmtT(e.t)} (${deathRead(p.slot,e.t).toLowerCase()}), then your team lost a tower within 45 s.`})),
  ...riftCoach(p).outnumbered.map(o=>({t:o.t,txt:`Death on a Rift at ${fmtT(o.t)}, your team had ${o.own} on it and the enemy ${o.en}.`}))].sort((a,b)=>a.t-b.t).slice(0,6);
 const you=t=>t.replace(/^(Took|Earned|Spent|Put|Bought|Was) /,(m,v)=>'You '+({Took:'took',Earned:'earned',Spent:'spent',Put:'put',Bought:'bought',Was:'were'})[v]+' ').replace('Enemy ultimates reached them','Enemy ultimates reached you').replace('Took that much crowd control','You took that much crowd control').replace('Spent about','You spent about').replace('Put about','You put about');
 const li=(a,tone)=>a.map(x=>`<li${x.jump!=null?` class="click" data-ot="${Math.max(0,Math.round(x.jump))}"`:''}><b>${x.head}.</b> ${you(x.text)} ${tagHtml(x)}</li>`).join('')||`<li class="muted">${tone==='bad'?'No clear weak spot in this match.':'Nothing stands out yet.'}</li>`;
 return `<section class="card sumcard coach" id="coachcard" style="--c:${C[p.team]}"><h2>Coach notes <small>${esc(pname(p))} · ${hname(p)} · only about you, from this match's data · pick a player on the map to change</small></h2>
 <p class="coach-story">${coachStory(p)}${lostGame?` Your team lost ${M.result.map(r=>r.score).join(' to ')}.`:won?` Your team won ${M.result.map(r=>r.score).join(' to ')}.`:''}</p>
 ${rankCard(p)}
 <div class="sum-cols"><div class="insight bad"><b>What went wrong</b><ul>${li(bad,'bad')}</ul></div><div class="insight good"><b>What went well</b><ul>${li(good,'good')}</ul></div></div>
 ${fixes.length?`<div class="insight"><b>What to do next game</b><ul>${fixes.map(f=>`<li>${f}</li>`).join('')}</ul></div>`:''}
 ${moments.length?`<h3 class="sum-h">What could have changed the game <small>click one to jump the map</small></h3><ul class="sum-l">${moments.map(x=>`<li class="click" data-ot="${Math.max(0,x.t)}"><b>${fmtT(x.t)}</b> ${x.txt}</li>`).join('')}</ul>`:''}
 <p class="muted sum-n">Tags: "seen in the replay" is recorded directly, "inferred" is my reading of positions and results, "vs this match" compares you with the other 11 players here (no outside averages). The data cannot tell whether you were farming, rotating or avoiding a fight, which attack was parried, or whether an ability was interrupted. Team-level points are on the Verdicts tab.</p></section>`}
function summaryCard(){const S=summaryOf(st.sel),p=S.p,tm=S.tm,win=M.result.find(r=>r.win==1),won=win&&win.team===tm;
 const rg=[],rb=[]; // replay and jungle insights live in the Coach notes card above
 const li=a=>a.map(([h,t,tg])=>`<li><b>${h}.</b> ${t}${tg||''}</li>`).join('')||'<li class="muted">Nothing stands out in this category.</li>';
 const sw=S.swings.map(o=>`<li class="click" data-ot="${o.x.start}"><b>${fmtT(o.x.start)}</b> ${isFinite(o.x.cx)?region(o.x.cx,o.x.cy):''}: ${kn(o.x.kills[tm])} for ${TN[tm]}, ${o.x.kills[1-tm]} against. Souls lead moved <b class="${o.sw>=0?'up':'dn'}">${sgn(o.sw)}</b> over that 3-minute stretch.</li>`).join('')||'<li class="muted">No fight sits in a 3-minute stretch where the souls lead moved by 1k or more.</li>';
 const hi=[];if(S.best)hi.push(`<li class="click" data-ot="${S.best.x.start}"><b>Best fight.</b> ${fmtT(S.best.x.start)}: ${kn(S.best.x.kills[tm])} to ${S.best.x.kills[1-tm]} with ${pname(p)} in it.</li>`);
 if(S.swings.length){const b=S.swings.slice().sort((a,c)=>Math.abs(c.sw)-Math.abs(a.sw))[0];hi.push(`<li class="click" data-ot="${b.x.start}"><b>Biggest souls swing.</b> ${sgn(b.sw)} for ${TN[tm]} in the 3 minutes around ${fmtT(b.x.start)}.</li>`)}
 if(S.lostMax&&S.lostMax.v>=1000)hi.push(`<li class="click" data-ot="${S.lostMax.from}"><b>Most souls lost to dying.</b> ${fmtK(S.lostMax.v)} between ${fmtT(S.lostMax.from)} and ${fmtT(S.lostMax.to)}. The game only totals this every 3 minutes, so it can't say which death cost the most.</li>`)
 if(S.costly)hi.push(`<li class="click" data-ot="${S.costly[0]}"><b>Longest wait to respawn.</b> ${fmtT(S.costly[0])}: dead for ${S.costly[2]} s (${deathRead(p.slot,S.costly[0]).toLowerCase()}).</li>`);
 const focus=S.better[0]?`Start with: ${S.better[0][0].toLowerCase()}. ${S.better[0][1]}`:'No clear weak spot in this match. Keep doing what you were doing.';
 return `<section class="card sumcard" style="--c:${C[tm]}"><h2>Match summary <small>${esc(pname(p))} · ${hname(p)}, ${TN[tm]}${won?' won':win?' lost':''} ${M.result.map(r=>r.score).join(' to ')} · pick a player on the map to change this</small></h2>
 <div class="sum-cols"><div class="insight good"><b>What went well</b><ul>${li(S.good.concat(rg.map(x=>[x.head,x.text,' '+tagHtml(x)])))}</ul></div><div class="insight"><b>What could improve</b><ul>${li(S.better.concat(rb.map(x=>[x.head,x.text,' '+tagHtml(x)])))}</ul></div></div>
 <div class="insight"><b>One thing to focus on</b> ${focus}</div>
 <h3 class="sum-h">Turning points <small>click one to jump the map</small></h3><ul class="sum-l">${sw}</ul>
 ${hi.length?`<h3 class="sum-h">Highlights</h3><ul class="sum-l">${hi.join('')}</ul>`:''}
 <p class="muted sum-n">Built from match totals and positions. It describes what was around, not why it happened.</p></section>`}
// ---------- win chance estimate from the soul lead ----------
// Not a prediction model. It only turns "how far ahead in souls" into a number with one fixed curve, so it is tagged inferred.
const wcP=t=>{const a=teamNet(0,t),b=teamNet(1,t),tot=Math.max(1,a+b);return 1/(1+Math.exp(-18*(a-b)/tot))};
function wcSwing(){let best=null;fights.forEach((f,i)=>{const b0=Math.floor(f.start/180)*180,b1=Math.min(DUR,b0+180),sw=wcP(b1)-wcP(b0);if(!best||Math.abs(sw)>Math.abs(best.sw)||(Math.abs(sw)===Math.abs(best.sw)&&f.kills[0]+f.kills[1]>fights[best.i].kills[0]+fights[best.i].kills[1]))best={i,sw,b0,b1}});
 if(best){const same=fights.map((f,i)=>({f,i})).filter(o=>Math.floor(o.f.start/180)*180===best.b0).sort((a,b)=>(b.f.kills[0]+b.f.kills[1])-(a.f.kills[0]+a.f.kills[1]))[0];best.i=same.i}return best}
function winCard(){const W=1040,H=190,pl=40,pr=14,tp=12,bt=24,xs=t=>pl+t/DUR*(W-pl-pr),ys=p=>tp+(1-p)*(H-tp-bt),ts=[];for(let t=0;t<=DUR;t+=10)ts.push(t);if(ts[ts.length-1]!==DUR)ts.push(DUR);
 const pts=ts.map(t=>[xs(t),ys(wcP(t))]),line=pts.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join(''),mid=ys(.5);
 const up=`${line}L${xs(DUR)} ${mid}L${xs(0)} ${mid}Z`;
 const grid=[0,.25,.5,.75,1].map(v=>`<line x1="${pl}" x2="${W-pr}" y1="${ys(v)}" y2="${ys(v)}" stroke="#ffffff${v===.5?'44':'14'}"/><text x="4" y="${ys(v)+4}" fill="#c4bdd8" font-size="11">${Math.round(v*100)}%</text>`).join('')+Array.from({length:Math.floor(DUR/300)+1},(_,i)=>`<text x="${xs(i*300)+2}" y="${H-6}" fill="#c4bdd8" font-size="11">${i*5}:00</text>`).join('');
 const sw=wcSwing(),f=sw&&fights[sw.i],fx=f?xs(f.start):0;
 const end=wcP(DUR);const now=Math.round(wcP(Math.floor(st.t))*100);
 return `<section class="card wc"><h2>Win chance, from the soul lead <span class="inf">estimate</span></h2>
 <p class="muted">${esc(TN[0])} win chance if the only thing that mattered was souls. One fixed curve, no match history behind it. It is not a prediction model. Towers, Mid-Boss and who is alive are not counted.</p>
 <svg viewBox="0 0 ${W} ${H}" width="100%" class="wc-svg" role="img" aria-label="Win chance estimate over the match">
  <clipPath id="wcu"><rect x="${pl}" y="${tp}" width="${W-pl-pr}" height="${mid-tp}"/></clipPath><clipPath id="wcd"><rect x="${pl}" y="${mid}" width="${W-pl-pr}" height="${H-bt-mid}"/></clipPath>
  ${grid}<path d="${up}" fill="${C[0]}55" clip-path="url(#wcu)"/><path d="${up}" fill="${C[1]}55" clip-path="url(#wcd)"/>
  <path d="${line}" fill="none" stroke="#fffc" stroke-width="2"/>
  <text x="${pl+6}" y="${tp+12}" fill="${C[0]}" font-size="11">${TN[0]} ahead</text><text x="${pl+6}" y="${H-bt-6}" fill="${C[1]}" font-size="11">${TN[1]} ahead</text>
  ${f?`<g class="wc-sw" data-ot="${f.start}" data-f="${sw.i}" style="cursor:pointer"><line x1="${fx}" x2="${fx}" y1="${tp}" y2="${H-bt}" stroke="#fff" stroke-width="1.5" stroke-dasharray="4 3"/><circle cx="${fx}" cy="${ys(wcP(f.start))}" r="6" fill="#fff" stroke="#0e0b1a" stroke-width="2"/><title>Biggest swing (inferred): the fight at ${fmtT(f.start)}. Click to jump the map there.</title></g>`:''}
  <line id="wc-cur" x1="${xs(st.t)}" x2="${xs(st.t)}" y1="${tp}" y2="${H-bt}" stroke="#fff" stroke-opacity=".5"/>
 </svg>
 <p class="wc-foot"><span>At the clock now: <b id="wc-now">${now}%</b> ${esc(TN[0])}</span>${f?`<button class="chip" data-ot="${f.start}" data-f="${sw.i}">Biggest swing: ${fkind[sw.i]} at ${fmtT(f.start)} <span class="inf">inferred</span></button>`:''}<span class="muted">Souls are only sampled every 3 minutes, so the swing is the 3-minute stretch the fight sits in.</span></p></section>`}
function wcLive(){const c=document.getElementById('wc-cur');if(!c)return;const W=1040,pl=40,pr=14,x=pl+Math.min(st.t,DUR)/DUR*(W-pl-pr);c.setAttribute('x1',x);c.setAttribute('x2',x);const n=document.getElementById('wc-now');if(n)n.textContent=Math.round(wcP(Math.floor(st.t))*100)+'%'}
function overview(){const win=M.result.find(r=>r.win==1);
 // Player kills: deaths a hero on the other side is credited with. Deaths to creeps, bosses, neutrals or oneself are not kills.
 const pk=M.deaths.filter(e=>bySlot[e.killer]&&bySlot[e.victim]&&e.killer!==e.victim&&bySlot[e.killer].team!==bySlot[e.victim].team).length,other=M.deaths.length-pk;const tbl=t=>`<div class="team-h" style="--c:${C[t]}"><span>${TN[t].toUpperCase()}${win&&win.team===t?' · WINNER':''}</span><small id="ovh${t}"></small></div><table><thead><tr><th>Player</th><th>Kills / deaths</th><th>Souls</th><th class="l">Items at this moment</th></tr></thead><tbody>${P.filter(p=>p.team===t).map(p=>`<tr class="click" data-s="${p.slot}" id="ov${p.slot}"></tr>`).join('')}</tbody></table>`;
 const f0=[0,1].map(t=>fights.filter(f=>f.winner===t).length);
 return coachTeaser()+summaryCard()+winCard()+`<div class="row2"><section class="card">${tbl(0)}</section><section class="card">${tbl(1)}</section></div>
 <section class="card"><h2>The match in numbers</h2><div class="tiles"><div class="tile"><b>${fmtT(DUR)}</b><span>match length</span></div><div class="tile"><b>${pk}</b><span>player kills</span></div><div class="tile"><b>${fmtN(P.reduce((a,p)=>a+(D.players[p.slot].accolades||[]).length,0))}</b><span>accolades earned</span></div><div class="tile"><b>${win?TN[win.team]:'?'}</b><span>won, ${M.result.map(r=>r.score).join(' to ')}</span></div><div class="tile"><b>${fmtK(D.heroDamage)}</b><span>damage between heroes</span></div>${other?`<div class="tile"><b>${M.deaths.length}</b><span>deaths in total, ${other} of them to creeps, bosses or themselves</span></div>`:''}</div></section>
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
 <section class="card"><h2>Souls and damage by source <small>${pname(p)}</small></h2><div class="row2"><div><h3 class="sx-h">Where the souls came from <small>${fmtN(soulsOf(s).total)}</small></h3>${stackBar(SGROUPS,soulsOf(s),soulsOf(s).total||1)}<div class="sx-list">${SGROUPS.map(([k,l,c])=>soulsOf(s)[k]>0?`<span><i style="background:${c}"></i>${l}<b>${fmtN(soulsOf(s)[k])}</b><em>${pct(soulsOf(s)[k],soulsOf(s).total)}%</em></span>`:'').join('')}</div></div>
 <div><h3 class="sx-h">Damage to enemy heroes <small>${fmtN(dmgOf(s).heroes)}</small></h3>${stackBar(DGROUPS,dmgOf(s),dmgOf(s).heroes||1)}<div class="sx-list">${DGROUPS.map(([k,l,c])=>dmgOf(s)[k]>0?`<span><i style="background:${c}"></i>${l}<b>${fmtN(dmgOf(s)[k])}</b><em>${pct(dmgOf(s)[k],dmgOf(s).heroes)}%</em></span>`:'').join('')}<span class="muted">Also: ${fmtK(dmgOf(s).troopers)} to troopers, ${fmtK(dmgOf(s).camps)} to camps, ${fmtK(dmgOf(s).boss)} to bosses and towers</span></div></div></div></section>
 <div class="row2"><section class="card"><h2>Deaths <small>${deaths.length}</small></h2><table><thead><tr><th>Time</th><th>Killed by</th><th>Where</th><th>Around them</th><th>Just before</th><th>Dead for</th></tr></thead><tbody>${deaths.map(e=>{const dd=(dp.deaths||[]).find(x=>Math.abs(x[0]-e.t)<=2);return `<tr class="click" data-kt="${e.t}" data-v="${e.victim}"><td class="num">${fmtT(e.t)}</td><td class="l">${nm(e.killer)}${bySlot[e.killer]?`<small class="muted"> ${hname(bySlot[e.killer])}</small>`:''}</td><td class="l muted">${region(px(s,e.t),py(s,e.t))}</td><td class="l muted">${deathRead(s,e.t)}</td><td class="l muted">${leadUp(s,e.t)}</td><td class="num">${dd?dd[2]+' s':'-'}</td></tr>`}).join('')||'<tr><td colspan=6>No deaths</td></tr>'}</tbody></table></section>
 <section class="card"><h2>Kills <small>${kills.length}</small></h2><table><thead><tr><th>Time</th><th>Killed</th><th>Where</th><th></th></tr></thead><tbody>${kills.map(e=>`<tr class="click" data-kt="${e.t}" data-v="${e.victim}"><td class="num">${fmtT(e.t)}</td><td class="l">${nm(e.victim)}</td><td class="l muted">${region(px(e.victim,e.t),py(e.victim,e.t))}</td><td>${e.headshot?'headshot':''}</td></tr>`).join('')||'<tr><td colspan=4>No kills</td></tr>'}</tbody></table></section></div>
 <section class="card"><h2>Build, in the order bought <small>faded = sold</small></h2><div class="items">${items.map(i=>`<div class="it ${i[3]?'sold':''}" style="--ic:${itemCol(i[1])}" title="${catName(i[1])}">${catImg(i[1])}${fmtT(i[0])}</div>`).join('')||'<span class="muted">No item data</span>'}</div></section>`}
const SRC={1:'Hero kills',2:'Lane creeps',3:'Neutral camps',4:'Bosses',5:'Treasure',6:'Assists',7:'Denies'};const srcName=k=>SRC[k]||('Other source '+k);
const SRCC=['#f5b042','#69e0a2','#6aa5ff','#c58aff','#ffd166','#7fd4ff','#ff9ec4','#9ad1a5','#b0a4d9','#e0a060'];
function buysChart(s){const p=bySlot[s],dp=D.players[s]||{},buys=(dp.items||[]).filter(i=>CAT[i[1]]&&(CAT[i[1]].t==='upgrade'||CAT[i[1]].f)&&i[0]>0).sort((a,b)=>a[0]-b[0]);
 if(!buys.length)return '';const W=1040,h=260,padL=46,padR=20,top=14,bot=26,step=30,ts=[];for(let t=0;t<=DUR;t+=step)ts.push(t);
 const mates=P.filter(q=>q.team===p.team),mean=t=>mates.reduce((a,q)=>a+netAt(q.slot,t),0)/mates.length,own=ts.map(t=>netAt(s,t)),avgT=ts.map(mean);
 const hi=Math.max(1,...own,...avgT),xs=t=>padL+t/DUR*(W-padL-padR),ys=v=>top+(1-v/hi)*(h-top-bot),path=a=>a.map((v,i)=>(i?'L':'M')+xs(ts[i]).toFixed(1)+' '+ys(v).toFixed(1)).join('');
 const grid=Array.from({length:Math.floor(DUR/300)+1},(_,i)=>`<line x1="${xs(i*300)}" x2="${xs(i*300)}" y1="${top}" y2="${h-bot}" class="g"/><text x="${xs(i*300)+3}" y="${h-8}">${i*5}:00</text>`).join('');
 const yl=[0,.5,1].map(f=>`<text x="4" y="${ys(hi*f)+4}">${fmtK(hi*f)}</text>`).join('');
 const marks=buys.map(i=>`<circle cx="${xs(i[0]).toFixed(1)}" cy="${ys(netAt(s,i[0])).toFixed(1)}" r="4.5" fill="${itemCol(i[1])}" stroke="#0e0b1a" stroke-width="1.5"${i[3]?' opacity=".5"':''}><title>${esc(catName(i[1]))} · ${fmtT(i[0])}${i[3]?' · sold later':''}</title></circle>`).join('');
 return `<section class="card"><h2>${esc(pname(p))}: souls and purchases <small>dots are item purchases, hover for the name · dashed line is the team average</small></h2>
 <svg class="ch" viewBox="0 0 ${W} ${h}" role="img" aria-label="Souls over time with item purchases">${grid}${yl}<path d="${path(avgT)}" stroke="var(--mute)" class="ln" stroke-dasharray="6 5"/><path d="${path(own)}" stroke="${C[p.team]}" class="ln"/>${marks}</svg>
 <p class="muted" style="margin:6px 0 0">Colours: <span style="color:${SLOTCOL.weapon}">weapon</span>, <span style="color:${SLOTCOL.vitality}">vitality</span>, <span style="color:${SLOTCOL.spirit}">spirit</span>. Souls are sampled every 3 minutes and filled in between, so the line is smooth, not exact. Buying an item and the souls line moving are shown together, not as cause and effect.</p></section>`}
// ---------- soul race (own code; the notes are made by soulrace.js, which only uses what the match record holds) ----------
// Souls come second by second from the replay's board family when the match has it; otherwise from the 3-minute stat samples
// filled in between (netAt), and the card says which one it is. Souls in the race = net worth, which is what the scoreboard shows.
const ROWH=38,RACE={hl:new Set(),t:0,play:false,spd:60,notes:[],idx:0,raf:0,last:0,key:'',dirty:true,bub:{}};
const RNET=(()=>{if(!(fam.board&&fam.board.length))return null;const a={};P.forEach(p=>a[p.slot]=new Array(DUR+1).fill(null));
 for(const r of fam.board){const p=SLOTS[r.slot];if(!p||!a[p.slot]||r.net==null)continue;a[p.slot][Math.min(DUR,Math.max(0,Math.floor(r.t)))]=r.net}
 for(const s in a){const x=a[s],f=x.find(v=>v!=null);if(f==null)return null;let c=f;for(let i=0;i<x.length;i++){if(x[i]==null)x[i]=c;else c=x[i]}}
 return a})();
const raceNet=(s,t)=>{t=Math.min(DUR,Math.max(0,t));if(!RNET)return netAt(s,t);const i=Math.floor(t),f=t-i,a=RNET[s];return f&&i<DUR?a[i]+(a[i+1]-a[i])*f:a[i]};
const RMAX=Math.max(1,...P.map(p=>raceNet(p.slot,DUR)))*1.08;
const SAMPLES=[...new Set(P.flatMap(p=>lastSamples(p.slot).map(x=>x.time_stamp_s)))];
const raceEst=t=>!RNET&&!SAMPLES.some(x=>Math.abs(x-t)<=5);
const raceTeam=(tm,t)=>P.filter(p=>p.team===tm).reduce((a,p)=>a+raceNet(p.slot,t),0);
function raceExtra(){return [...OBJEV0,...(LD.wev||[])].map(e=>{
 if(e.kind==='obj')return{t:e.t,kind:'obj',tag:'Structure',text:`${TN[e.taker]} destroys ${TN[e.lost]}'s ${e.name}`,team:e.taker,pri:2};
 if(e.kind==='mid')return{t:e.t,kind:'mid',tag:'Mid-Boss',text:e.taker!==e.killer?`${TN[e.taker]} steals the Mid-Boss from ${TN[e.killer]}`:`${TN[e.taker]} takes the Mid-Boss and the Rejuvenator`,team:e.taker,pri:3};
 if(e.kind==='idol')return{t:e.t,kind:'urn',tag:'Urn delivered',text:`${e.p?pname(e.p):TN[e.taker]} delivers the Idol (urn) for ${TN[e.taker]}`,slot:e.p?e.p.slot:null,team:e.taker,pri:3};
 if(e.kind==='rift'&&e.taker!=null)return{t:e.t,kind:'rift',tag:'Rift',text:`${TN[e.taker]} captures Rift ${e.num}`,team:e.taker,pri:2};
 return null}).filter(Boolean)}
function raceNotes(){const key=(LD.wev?LD.wev.length:-1)+':'+(RNET?1:0);if(RACE.key!==key){RACE.key=key;
  RACE.notes=SOULRACE.buildNotes({players:P.map(p=>({slot:p.slot,team:p.team,name:pname(p)})),deaths:M.deaths,net:raceNet,alive:(s,t)=>!dead(s,t),dur:DUR,teamName:TN,extra:raceExtra()})}
 return RACE.notes}
function raceCard(){const spd=[30,60,120,240];
 return `<section class="card race" id="race"><h2>Soul race <small>${RNET?'souls second by second from the replay':'the match record saves souls every 3 minutes until 15:00, then every 5 minutes. Between saves the bars are estimates (straight line)'}</small></h2>
 <div class="race-top"><button class="pl" id="rplay" aria-label="Play the race">▶</button><div class="clock" id="rclock"></div><div class="seg" id="rspd" role="group" aria-label="Race speed">${spd.map(v=>`<button data-v="${v}" aria-pressed="${v===RACE.spd}">${v}x</button>`).join('')}</div></div>
 <div class="race-teams" id="rteams"></div>
 <div class="race-hl"><span class="muted">Click players to highlight them.</span><button id="rclr" hidden>Clear highlights</button></div><div class="race-ban" id="rban" aria-live="polite"></div>
 <div class="race-tr" id="rtrack" style="height:${P.length*ROWH}px">${P.map(p=>`<div class="rr" data-s="${p.slot}" tabindex="0" role="button" aria-pressed="false" title="Click to highlight" style="--c:${C[p.team]}"><span class="rk num"></span><img src="${icon(p)}" alt=""><span class="rn">${esc(pname(p))}<small>${esc(hname(p))}</small></span><div class="rb"><i class="rf"></i><b class="rv num"></b><span class="rg num"></span><em class="rbub"></em></div></div>`).join('')}</div>
 <input type="range" id="rscrub" min="0" max="${DUR}" step="1" value="0" aria-label="Race time">
 <div class="race-strip" id="rstrip" aria-label="Moments in the race"></div>
 <div class="race-log" id="rlog"></div>
 <p class="muted race-src">Notes only appear for things this match's record holds: kills and deaths (double kills and sprees are worked out from them: kills within ${12} s of each other, no death between), who leads in souls, structures, the Mid-Boss${LD.wev&&LD.wev.length?', the Idol (urn) and Rifts':''}. The record does not say which souls came from which kill or pickup${LD.wev&&LD.wev.length?'':', and this match has no urn data, so no urn notes are shown'}.</p></section>`}
function raceLog(){const el=$('rlog');if(!el)return;const n=RACE.notes,out=[];for(let i=Math.min(RACE.idx,n.length)-1;i>=0&&out.length<7;i--)out.push(n[i]);
 el.innerHTML=out.map(x=>`<div class="rl k-${x.kind}" style="--c:${x.team!=null?C[x.team]:'var(--mute)'}" data-t="${x.t}"><b class="num">${fmtT(x.t)}</b><span class="rt">${esc(x.tag)}</span><span>${esc(x.text)}</span></div>`).join('')||'<div class="muted">Press play. Moments from the match show up here as the race reaches them.</div>';
 el.querySelectorAll('.rl[data-t]').forEach(r=>r.onclick=()=>{RACE.t=Math.max(0,+r.dataset.t-3);raceSeek()})}
function raceShow(x){ // one note pops up: on the player's row if it has one, else on the banner
 if(x.slot!=null&&bySlot[x.slot]){const row=document.querySelector(`#race .rr[data-s="${x.slot}"]`);if(row){const b=row.querySelector('.rbub');b.textContent=x.tag;b.className='rbub on k-'+x.kind;row.classList.remove('flash');void row.offsetWidth;row.classList.add('flash');
   clearTimeout(RACE.bub[x.slot]);RACE.bub[x.slot]=setTimeout(()=>{b.classList.remove('on')},3400);return}}
 const ban=$('rban');if(!ban)return;ban.style.setProperty('--c',x.team!=null?C[x.team]:'var(--mute)');ban.className='race-ban on k-'+x.kind;ban.innerHTML=`<b>${esc(x.tag)}</b> ${esc(x.text)}`;
 clearTimeout(RACE.bub.ban);RACE.bub.ban=setTimeout(()=>{ban.classList.remove('on')},4200)}
function raceFrame(){const t=RACE.t,rows={};document.querySelectorAll('#race .rr').forEach(r=>rows[r.dataset.s]=r);if(!$('rtrack'))return;
 const ord=SOULRACE.order(P,raceNet,t),lead=raceNet(ord[0],t);
 ord.forEach((s,i)=>{const r=rows[s],v=raceNet(s,t),d=dead(s,t);r.style.transform=`translateY(${i*ROWH}px)`;r.querySelector('.rk').textContent=i+1;r.querySelector('.rf').style.width=(v/RMAX*100).toFixed(2)+'%';
  r.querySelector('.rv').textContent=fmtN(v);r.querySelector('.rg').textContent=d?'dead':i?'−'+fmtN(lead-v):'leader';r.classList.toggle('dead',d);r.classList.toggle('lead',i===0);r.classList.toggle('me',s===st.sel);const h=RACE.hl.has(s);r.classList.toggle('hl',h);r.setAttribute('aria-pressed',h)});$('race').classList.toggle('hasHl',RACE.hl.size>0);
 const a=raceTeam(0,t),b=raceTeam(1,t),sh=a+b?a/(a+b)*100:50;
 $('rteams').innerHTML=`<span style="color:${C[0]}">${TN[0]} <b class="num">${fmtN(a)}</b></span><div class="tb"><i style="width:${sh.toFixed(1)}%;background:${C[0]}"></i><i style="width:${(100-sh).toFixed(1)}%;background:${C[1]}"></i></div><span style="color:${C[1]}"><b class="num">${fmtN(b)}</b> ${TN[1]}</span><small class="num ${a>=b?'':'r'}">${a===b?'level':(a>b?TN[0]:TN[1])+' ahead by '+fmtN(Math.abs(a-b))}</small>`;
 const est=raceEst(t);$('rtrack').classList.toggle('est',est);$('rclock').innerHTML=`${fmtT(t)} <small>of ${fmtT(DUR)}${est?' · estimated between saved samples':!RNET?' · saved sample':''}</small>`;$('rscrub').value=Math.floor(t);
 if(t<DUR)RACE.fin=false;if(t>=DUR&&!RACE.fin){RACE.fin=true;const w=ord[0];raceShow({tag:'Finish',kind:'finish',text:`${pname(bySlot[w])} finishes first with ${fmtN(lead)} souls`,team:bySlot[w].team})}}
function raceSeek(){const n=RACE.notes;let i=0;while(i<n.length&&n[i].t<=RACE.t)i++;RACE.idx=i;document.querySelectorAll('#race .rbub.on').forEach(b=>b.classList.remove('on'));const ban=$('rban');if(ban)ban.classList.remove('on');raceFrame();raceLog()}
function raceLoop(ts){if(!$('race')){RACE.raf=0;return}
 if(RACE.play){const dt=Math.min(.1,(ts-RACE.last)/1000);RACE.t=Math.min(DUR,RACE.t+dt*RACE.spd);const fired=[];while(RACE.idx<RACE.notes.length&&RACE.notes[RACE.idx].t<=RACE.t)fired.push(RACE.notes[RACE.idx++]);
  // at fast speeds many notes fall in one frame: show the biggest few, the log keeps every one
  fired.sort((x,y)=>y.pri-x.pri).slice(0,3).forEach(raceShow);if(fired.length)raceLog();
  if(RACE.t>=DUR){RACE.play=false;$('rplay').textContent='▶'}raceFrame()}
 else if(RACE.dirty){RACE.dirty=false;raceFrame()}
 RACE.last=ts;RACE.raf=requestAnimationFrame(raceLoop)}
function raceInit(){if(!$('race'))return;cancelAnimationFrame(RACE.raf);raceNotes();
 const play=$('rplay');play.textContent=RACE.play?'❚❚':'▶';
 play.onclick=()=>{if(!RACE.play&&RACE.t>=DUR){RACE.t=0;raceSeek()}RACE.play=!RACE.play;play.textContent=RACE.play?'❚❚':'▶';play.setAttribute('aria-label',RACE.play?'Pause the race':'Play the race')};
 $('rspd').onclick=e=>{const b=e.target.closest('button');if(!b)return;RACE.spd=+b.dataset.v;for(const x of $('rspd').children)x.setAttribute('aria-pressed',x===b)};
 const tgl=r=>{const s=+r.dataset.s;RACE.hl.has(s)?RACE.hl.delete(s):RACE.hl.add(s);$('rclr').hidden=!RACE.hl.size;RACE.dirty=true;raceFrame()};
 $('rtrack').onclick=e=>{const r=e.target.closest('.rr');if(r)tgl(r)};
 $('rtrack').onkeydown=e=>{if(e.key!=='Enter'&&e.key!==' ')return;const r=e.target.closest('.rr');if(r){e.preventDefault();tgl(r)}};
 $('rclr').hidden=!RACE.hl.size;$('rclr').onclick=()=>{RACE.hl.clear();$('rclr').hidden=true;raceFrame()};
 $('rscrub').oninput=e=>{RACE.t=+e.target.value;raceSeek()};
 const strip=$('rstrip');strip.innerHTML=RACE.notes.filter(x=>x.pri>=2).map(x=>`<button class="rd k-${x.kind}" style="left:${x.t/DUR*100}%;--c:${x.team!=null?C[x.team]:'var(--mute)'}" data-t="${x.t}" title="${fmtT(x.t)} ${esc(x.text)}" aria-label="${fmtT(x.t)} ${esc(x.text)}"></button>`).join('')+Array.from({length:Math.floor(DUR/300)+1},(_,i)=>`<span class="ob-tick" style="left:${i*300/DUR*100}%">${i*5}:00</span>`).join('');
 strip.onclick=e=>{const b=e.target.closest('.rd');if(!b)return;RACE.t=Math.max(0,+b.dataset.t-3);raceSeek()};
 RACE.idx=0;while(RACE.idx<RACE.notes.length&&RACE.notes[RACE.idx].t<=RACE.t)RACE.idx++;
 RACE.last=performance.now();raceFrame();raceLog();RACE.raf=requestAnimationFrame(raceLoop)}
function souls(){const s=st.sel,p=bySlot[s],gs=(D.players[s]&&D.players[s].gold_sources||[]).filter(g=>g.gold>0).sort((a,b)=>b.gold-a.gold),tot=gs.reduce((a,g)=>a+g.gold,0)||1,sm=stats(s)||{};
 const all=P.map(q=>{const g=(D.players[q.slot]&&D.players[q.slot].gold_sources)||[],get=k=>(g.find(x=>x.s===k)||{gold:0}).gold;return{q,hero:get(1),lane:get(2),neu:get(3),boss:get(4),oth:g.reduce((a,x)=>a+x.gold,0)-get(1)-get(2)-get(3)-get(4),lost:(stats(q.slot)||{}).gold_death_loss||0,net:q.final.net}});
 const mx=Math.max(...all.map(a=>a.net),1);
 return raceCard()+`<section class="card"><h2>Pick a player</h2>${chipsHtml()}</section>
 <div class="row2"><section class="card"><h2>${pname(p)}: where the souls came from <small>${fmtN(tot)} souls counted</small></h2>${gs.map((g,i)=>`<div style="display:grid;grid-template-columns:150px 1fr 70px 44px;gap:8px;align-items:center;margin:5px 0"><span>${srcName(g.s)}</span><div class="bar"><i style="width:${pct(g.gold,gs[0].gold)}%;background:${SRCC[i%SRCC.length]}"></i></div><span class="num" style="text-align:right">${fmtN(g.gold)}</span><span class="num muted" style="text-align:right">${pct(g.gold,tot)}%</span></div>`).join('')}
 <p class="muted" style="margin:8px 0 0">Net worth at the end is ${fmtN(p.final.net)}. ${fmtN(tot)} (${pct(tot,p.final.net)}%) of it is traced to a named source; the rest comes from source ids the game data does not name, so it is not split here.</p>
 <div class="insight bad"><b>Lost to dying:</b> ${fmtN(sm.gold_death_loss||0)} souls (${pct(sm.gold_death_loss||0,tot)}% of what they earned).</div></section>
 <section class="card"><h2>Everyone: farm and fights</h2><table><thead><tr><th>Player</th><th>Lane creeps</th><th>Neutrals</th><th>Hero kills</th><th>Lost to deaths</th></tr></thead><tbody>${all.map(a=>`<tr class="click ${a.q.slot===s?'me':''}" data-s="${a.q.slot}"><td>${who(a.q)}</td><td class="num">${fmtK(a.lane)}</td><td class="num">${fmtK(a.neu)}</td><td class="num">${fmtK(a.hero)}</td><td class="num neg">-${fmtK(a.lost)}</td></tr>`).join('')}</tbody></table></section></div>
 ${buysChart(s)}<section class="card"><h2>Souls at the end <small>net worth</small></h2>${all.slice().sort((a,b)=>b.net-a.net).map(a=>`<div style="display:grid;grid-template-columns:170px 1fr 70px;gap:8px;align-items:center;margin:4px 0"><span>${who(a.q)}</span><div class="bar"><i style="width:${pct(a.net,mx)}%;background:${C[a.q.team]}"></i></div><span class="num" style="text-align:right">${fmtN(a.net)}</span></div>`).join('')}</section>`}
function distCard(s,p){const b=SRCX.distBuckets(D.cusNames,(stats(s)||{}).custom_user_stats,'Outgoing');
 if(!b.length)return '';const tot=b.reduce((a,x)=>a+x.bullet+x.ability,0);if(!tot)return '';const mx=Math.max(...b.map(x=>x.bullet+x.ability)),near=b.filter(x=>x.max<=20).reduce((a,x)=>a+x.bullet+x.ability,0),far=b.filter(x=>x.max>=50).reduce((a,x)=>a+x.bullet+x.ability,0);
 return `<section class="card" id="distcard"><h2>${pname(p)}: damage by distance <small>${fmtN(tot)} to heroes, bullets and abilities</small></h2>
 <div class="dist">${b.map(x=>{const v=x.bullet+x.ability;return `<div class="dc" title="${fmtN(x.bullet)} from bullets, ${fmtN(x.ability)} from abilities"><span class="dv">${v?fmtK(v):''}</span><div class="db" style="height:${Math.round(v/mx*100)}%"><i class="ab" style="flex:${x.ability}"></i><i class="bu" style="flex:${x.bullet};background:${C[p.team]}"></i></div><span class="dl">${x.max===Infinity?'far':'≤'+x.b}</span></div>`}).join('')}</div>
 <div class="dleg"><span><i style="background:${C[p.team]}"></i>bullets</span><span><i class="ab"></i>abilities</span></div>
 <div class="insight"><b>${pct(near,tot)}%</b> of this player's hero damage was dealt from 20 or closer; <b>${pct(far,tot)}%</b> from 50 or more.</div>
 <p class="muted" style="margin:8px 0 0;font-size:13px">From the game's own post-match stats, no replay needed. Each bar is damage dealt to enemy heroes up to that distance (the game's units, which I read as metres). Item and other damage is not split by distance, so these bars add up to less than total hero damage.</p></section>`}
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
 ${distCard(s,p)}
 ${hitCard()}
 <section class="card"><h2>Who hurt whom <small>damage between heroes over the whole match, rows hit columns</small></h2><div style="overflow:auto"><table class="matrix"><thead><tr><th></th>${P.map(q=>`<th><img src="${icon(q)}" style="width:26px;height:26px;border-radius:50%;border:2px solid ${C[q.team]}" title="${pname(q)}"></th>`).join('')}<th>Total</th></tr></thead><tbody>${P.map((a,i)=>`<tr><td class="l">${who(a)}</td>${mat[i].map((v,j)=>{const same=a.team===P[j].team;return `<td class="num" style="background:${v&&!same?`hsl(${a.team?215:35} 70% ${18+v/mm*34}%)`:'transparent'};color:${same?'#6f6890':'inherit'}">${v?fmtK(v):''}</td>`}).join('')}<td class="num"><b>${fmtK(mat[i].reduce((x,y,j)=>x+(P[j].team!==a.team?y:0),0))}</b></td></tr>`).join('')}</tbody></table></div>
 <p class="muted" style="margin:10px 0 0;font-size:13px">The game records this grid every 3 minutes, so it shows totals and sources but not single fights.</p></section>`}
function locked(t,d){return `<section class="card"><h2>${t}</h2><p style="font-size:16px;line-height:1.5;margin:0 0 8px">${d}.</p><p class="muted" style="margin:0">This view needs the replay file, which the game's match data does not include. It shows up on the replay version of the page when a replay is available for this match.</p></section>`}
function replayAwardsCard(){const R=replayData();if(!R.ok)return `<section class="card"><h2>Replay verdicts</h2><p class="muted" style="margin:0">This match has no replay hits or casts, so the replay-based verdicts are skipped. Read the replay again with the current helper to add them.</p></section>`;
 const best=(f,min)=>{const b=P.slice().sort((x,y)=>f(y)-f(x))[0];return b&&f(b)>=min?b:null};
 const rate=p=>{const u=R.ult[p.slot];return u&&u.n>=3?1-u.hit/u.n:-1};
 const T=[['Ult whiffer','most ultimates that hit nobody',best(rate,.01),p=>`${R.ult[p.slot].n-R.ult[p.slot].hit} of ${R.ult[p.slot].n}`,'inferred'],
  ['Ult magnet','reached by the most enemy ultimates',best(p=>R.ultTaken[p.slot]||0,3),p=>`${R.ultTaken[p.slot]} times`,'seen'],
  ['Parry wall','most successful parries',R.pt?best(p=>R.pt[p.slot].ok,3):null,p=>`${R.pt[p.slot].ok}`,'seen'],
  ['Got parried','stunned by the most enemy parries',R.pb?best(p=>(R.pb[p.slot]||{}).n||0,3):null,p=>`${R.pb[p.slot].n} times`,'seen'],
  ['Locked down','most hard crowd control taken',R.cc?best(p=>R.hard(R.cc.taken,p.slot),30):null,p=>`${Math.round(R.hard(R.cc.taken,p.slot))} s`,'inferred'],
  ['Crowd controller','most hard crowd control given',R.cc?best(p=>R.hard(R.cc.given,p.slot),30):null,p=>`${Math.round(R.hard(R.cc.given,p.slot))} s`,'inferred']].filter(x=>x[2]);
 return `<section class="card" id="rvcard"><h2>Replay verdicts <small>from hits, statuses and parries in the replay</small></h2><div class="tiles" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${T.map(([t,d,b,f,src])=>`<div class="award" style="--c:${C[b.team]}"><img src="${icon(b)}" alt=""><div><b>${t}</b><span>${pname(b)} · ${d}: ${f(b)} ${tagHtml({src})}</span></div></div>`).join('')}</div>
 <h3 class="sum-h">Not possible with this data</h3><ul class="sum-l"><li>Which attack a parry stopped. <em class="rtag no">not possible</em></li><li>Whether an ability was interrupted, cancelled or blocked by Counterspell. The game logs no such event. <em class="rtag no">not possible</em></li><li>Why an ability missed (dodged, out of range, hit a wall). The replay only records hits. <em class="rtag no">not possible</em></li><li>Whether a counter item would have worked against the exact crowd control taken, or whether it was used at the right moment. Item buys are known, item uses are not tied to the crowd control. <em class="rtag no">not possible</em></li><li>Counter-buy lines use community guides for which item answers which hero (not the game's own data), and only check whether an item was bought, not whether it was used. Burst-damage items like Spirit and Weapon Shielding are not checked. The wiki confirms Unstoppable, Dispel Magic and Indomitable; Counterspell, Reactive Barrier, Divine Barrier and Spellbreaker come from community guide sites.</li></ul></section>`}
function verdicts(){const L=p=>{const m=metrics[p.slot],sm=stats(p.slot)||{},out=[];
  if(m.deaths>=3&&m.alone>=Math.ceil(m.deaths/2))out.push(`<li>Died <b>alone ${m.alone} times</b> out of ${m.deaths}, with no living teammate within ${fmtN(ALONE)} units. <span>Worth staying closer to the group.</span></li>`);else if(m.deaths>0)out.push(`<li>${m.alone} of ${m.deaths} deaths came alone.${m.wiped?` ${m.wiped} came after the rest of the team was already down.`:''}</li>`);
  if(m.deadPct>=20)out.push(`<li>Spent <b>${m.deadPct}% of the match dead</b> (${fmtT(m.deadS)}). <span>That is a fifth of the game watching the death screen.</span></li>`);else out.push(`<li>Spent ${m.deadPct}% of the match dead (${fmtT(m.deadS)}).</li>`);
  if(m.topCell>=3)out.push(`<li>Died <b>${m.topCell} times in the same area</b> of the map.</li>`);
  if(fights.length)out.push(`<li>Joined <b>${m.inF} of ${fights.length} fights</b> (${m.fightPct}%), started ${m.firstStrikes}, was the first of their team to go down ${m.firstDeaths} ${m.firstDeaths===1?"time":"times"}.</li>`);
  if(m.acc!=null)out.push(`<li>Aim: <b>${m.acc}%</b> of shots hit.</li>`);
  if(m.lost)out.push(`<li>Lost <b>${fmtK(m.lost)} souls</b> to dying.</li>`);
  coachInsights(p).concat(replayInsights(p)).sort((a,b)=>b.w-a.w).forEach(x=>out.push(`<li class="vi ${x.tone}"><b>${x.head}.</b> ${x.text} ${tagHtml(x)}</li>`));
  return out.join('')};
 const aw=[['Lone wolf','most deaths while alone',p=>metrics[p.slot].alone],['Respawn enjoyer','most time spent dead',p=>metrics[p.slot].deadS],['Sharpshooter','best shot accuracy',p=>metrics[p.slot].acc||0],['Soul donor','lost the most souls to deaths',p=>metrics[p.slot].lost]];
 return replayAwardsCard()+`<section class="card"><h2>Crew awards <small>computed from this match</small></h2><div class="tiles" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${aw.map(([t,d,f])=>{const b=P.slice().sort((x,y)=>f(y)-f(x))[0];if(!f(b))return '';return `<div class="award" style="--c:${C[b.team]}"><img src="${icon(b)}" alt=""><div><b>${t}</b><span>${pname(b)} · ${d}: ${t==='Respawn enjoyer'?fmtT(f(b)):t==='Soul donor'?fmtK(f(b)):t==='Sharpshooter'?f(b)+'%':f(b)}</span></div></div>`}).join('')}</div></section>
 <section class="card"><h2>Everyone's verdict</h2>${P.map(p=>`<div class="verdict" style="--c:${C[p.team]}"><img src="${icon(p)}" alt=""><div><b>${pname(p)}</b> <span class="muted">${hname(p)} · ${TN[p.team]}</span><ul>${L(p)}</ul></div></div>`).join('')}</section>`}
// ---------- map layers ----------
// Replay families are written in a frame shifted from the map's; world = row - shift (the manifest carries the shift).
const SH=(MF&&MF.doc&&MF.doc.shift)||[-1075.394,1075.188],plotX=x=>(x-SH[0]+R)/(2*R),plotY=y=>(R-(y-SH[1]))/(2*R);
const LAYERS=[['towers','Towers',null],['troopers','Troopers','minions'],['camps','Camps','neutrals'],['zips','Ziplines','ziplines'],['fog','Fog of war','fow'],['idol','Idol','idol'],['rifts','Rifts','rifts'],['crates','Crates','crates'],['sinners',"Sinner's Sacrifice",'sinners'],['hits','Hero hits','heroHits'],['heat','Heatmap',null]];
st.layers=new Set((Q.get('layers')||'towers').split(',').filter(Boolean));
const LD={ready:false};
// Structures: the map asset gives the spots (its own frame sits 5% off ours on both axes); the match metadata says when each fell.
const OBJID=k=>{const m=/^(tier1|tier2)_(\d)$/.exec(k);return m?(m[1]==='tier1'?+m[2]:+m[2]+4):k==='titan'?9:k==='core'?0:null};
const towers=Object.entries(ctx.OP).map(([key,pos])=>{const m=/^team(\d)_(.+)$/.exec(key);if(!m)return null;const team=+m[1],id=OBJID(m[2]),o=ctx.OBJ.find(o=>o.team===team&&o.team_objective_id===id);
 return{team,id,tier:m[2].startsWith('tier1')?1:m[2].startsWith('tier2')?2:m[2]==='titan'?3:4,x:pos.left_relative+.05,y:pos.top_relative+.05,dead:o&&o.destroyed_time_s>0?o.destroyed_time_s:Infinity}}).filter(o=>o&&o.tier<4);
function loadLayers(){const want=LAYERS.map(l=>l[2]).filter(f=>f&&HAVE[f]);if(!want.length){LD.ready=true;layerUI();return}
 PSQ.getFamilies(MF,M.mid,want).then(g=>{
  if(g.minions){const by=LD.troop=new Array(DUR+2);for(const r of g.minions){const t=r.t|0;if(t>DUR+1)continue;(by[t]=by[t]||[]).push(plotX(r.x),plotY(r.y),r.team)}}
  if(g.neutrals){const by=LD.camps={};for(const r of g.neutrals){if(r.x==null)continue;(by[r.b]=by[r.b]||[]).push(plotX(r.x),plotY(r.y))}}
  if(g.ziplines){const by={};for(const r of g.ziplines)(by[r.node]=by[r.node]||[]).push(r);LD.zip=Object.values(by).map(a=>a.sort((p,q)=>p.t-q.t))}
  if(g.fow){LD.seen=new Set(g.fow.map(r=>r.hero*100000+r.t))}
  worldLoad(g);
  LD.ready=true;layerUI();draw();if(st.tab==='teams'||st.tab==='objectives'||st.tab==='overview'||st.tab==='souls')pane()}).catch(e=>{console.warn('map layers',e);LD.ready=true;LD.failed=true;layerUI()})}
function layerUI(){const box=$('layers');
 box.innerHTML=LAYERS.map(([k,l,f])=>{const miss=f&&!HAVE[f],wait=f&&!miss&&!LD.ready,why=miss?`Needs the replay's ${f} data, which this match doesn't have`:wait?'Loading…':'';
  return `<button class="chip" data-l="${k}" aria-pressed="${st.layers.has(k)&&!miss}" ${miss||wait?'disabled':''} title="${why}">${l}</button>`}).join('')+
 `<span class="lay-pre"><button class="chip ghost" data-p="clean">Clean</button><button class="chip ghost" data-p="all">Everything</button></span>`+
 (st.layers.has('fog')&&LD.seen?'<p class="lay-note">Faded heroes are hidden from the other team at that moment.</p>':'')}
$('layers').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
 if(b.dataset.p)st.layers=new Set(b.dataset.p==='all'?LAYERS.filter(l=>!l[2]||HAVE[l[2]]).map(l=>l[0]):[]);
 else st.layers.has(b.dataset.l)?st.layers.delete(b.dataset.l):st.layers.add(b.dataset.l);layerUI();draw()};
function zipAt(a,t){let lo=0,hi=a.length-1,f=-1;while(lo<=hi){const m=(lo+hi)>>1;if(a[m].t<=t){f=m;lo=m+1}else hi=m-1}return f<0?null:a[f]}
// Hero-vs-hero hits from the heroHits family: one arrow per hit, attacker to victim, drawn where each stood that second.
// The replay lists some hits twice (a generic and a specific source), so hits are de-duplicated by second, attacker, victim.
let _hh=null;
function hitList(){if(_hh)return _hh;const seen=new Set(),out=[];
 for(const r of fam.heroHits||[]){const a=SLOTS[r.atk],v=SLOTS[r.vic];if(!a||!v||a.team===v.team)continue;const k=r.t+'|'+a.slot+'|'+v.slot;if(seen.has(k))continue;seen.add(k);out.push({t:r.t,a:a.slot,v:v.slot,team:a.team})}
 out.sort((x,y)=>x.t-y.t);return _hh=out}
const HIT_WIN=5;
function drawHits(t,W,k){const L=hitList();if(!L.length)return;let lo=0,hi=L.length;while(lo<hi){const m=(lo+hi)>>1;if(L[m].t<t-HIT_WIN)lo=m+1;else hi=m}
 cx.lineCap='round';for(let i=lo;i<L.length&&L[i].t<=t;i++){const h=L[i],age=t-h.t,al=1-age/(HIT_WIN+1);
  const X0=(px(h.a,h.t)+R)/(2*R)*W,Y0=(R-py(h.a,h.t))/(2*R)*W,X1=(px(h.v,h.t)+R)/(2*R)*W,Y1=(R-py(h.v,h.t))/(2*R)*W;if(!isFinite(X0+Y0+X1+Y1))continue;
  const len=Math.hypot(X1-X0,Y1-Y0),MIN=150*k;let ex=X1,ey=Y1;if(len<MIN){const u=len>0.5?[(X1-X0)/len,(Y1-Y0)/len]:[0,-1];ex=X0+u[0]*MIN;ey=Y0+u[1]*MIN}
  cx.globalAlpha=Math.max(.2,al)*.95;cx.strokeStyle=C[h.team];cx.fillStyle=C[h.team];cx.save();cx.strokeStyle='#000c';cx.lineWidth=6.5*k;cx.beginPath();cx.moveTo(X0,Y0);cx.lineTo(ex,ey);cx.stroke();cx.restore();cx.lineWidth=4*k;cx.beginPath();cx.moveTo(X0,Y0);cx.lineTo(ex,ey);cx.stroke();
  const an=Math.atan2(ey-Y0,ex-X0),r=17*k;cx.beginPath();cx.moveTo(ex,ey);cx.lineTo(ex-r*Math.cos(an-.45),ey-r*Math.sin(an-.45));cx.lineTo(ex-r*Math.cos(an+.45),ey-r*Math.sin(an+.45));cx.closePath();cx.fill()}
 cx.globalAlpha=1}
// Busiest 10-second stretches: the most distinct hero-vs-hero hits, merged when they overlap.
function hitBursts(n){const L=hitList(),W=10,cnt=[];for(const h of L)cnt[h.t]=(cnt[h.t]||0)+1;const sc=[];for(let t=0;t<=DUR;t++){let c=0;for(let q=t;q<t+W;q++)c+=cnt[q]||0;sc.push([t,c])}
 sc.sort((a,b)=>b[1]-a[1]);const out=[];for(const [t,c] of sc){if(c<8||out.length>=n)break;if(out.some(o=>Math.abs(o.t-t)<W*2))continue;out.push({t,c})}
 return out.sort((a,b)=>a.t-b.t).map(o=>{const hs=L.filter(h=>h.t>=o.t&&h.t<o.t+W),by=[0,0],pair={};hs.forEach(h=>{by[h.team]++;const k=h.a+'>'+h.v;pair[k]=(pair[k]||0)+1});const top=Object.entries(pair).sort((a,b)=>b[1]-a[1])[0];
  return{t:o.t,n:o.c,by,top:top&&{a:+top[0].split('>')[0],v:+top[0].split('>')[1],n:top[1]}}})}
function hitCard(){if(!fam.heroHits)return '';const b=hitBursts(8);if(!b.length)return '';
 return `<section class="card" id="hitcard"><h2>Biggest exchanges <small>busiest 10 seconds of hero-vs-hero hits</small></h2>
 <table><thead><tr><th class="l">Clock</th><th>Hits</th><th>Amber / Sapphire</th><th class="l">Most common</th><th></th></tr></thead><tbody>${b.map(o=>`<tr><td class="l num">${fmtT(o.t)}</td><td class="num">${o.n}</td><td class="num"><span style="color:${C[0]}">${o.by[0]}</span> / <span style="color:${C[1]}">${o.by[1]}</span></td><td class="l">${o.top?`${who(bySlot[o.top.a])} <span class="muted">hit</span> ${who(bySlot[o.top.v])} <small class="muted">${o.top.n}x</small>`:''}</td><td><button class="chip" data-hit="${o.t}">Show on map</button></td></tr>`).join('')}</tbody></table>
 <p class="muted" style="margin:10px 0 0;font-size:13px"><b>Seen in the replay:</b> who hit whom, and when. Arrows on the map go from attacker to victim, placed where each stood that second (from the match's position data). Heroes in a fight usually stand close together, so short arrows are stretched to stay visible and show direction only. Counts are hits, not damage. The Hero hits layer on the map shows the last ${HIT_WIN} seconds.</p></section>`}
function drawLayers(t,W,k){const L=st.layers;
 if(L.has('heat')){const G=48,cell=W/G,grid=new Float32Array(G*G),s=st.sel;let mx=0;for(let q=0;q<=t;q+=2){if(dead(s,q))continue;const gx=Math.floor((px(s,q)+R)/(2*R)*G),gy=Math.floor((R-py(s,q))/(2*R)*G);if(gx<0||gy<0||gx>=G||gy>=G)continue;const v=++grid[gy*G+gx];if(v>mx)mx=v}
  if(mx){cx.save();cx.filter=`blur(${Math.round(cell*.9)}px)`;const col=C[bySlot[s].team];for(let i=0;i<G*G;i++){if(!grid[i])continue;cx.globalAlpha=Math.min(.85,.12+.8*Math.sqrt(grid[i]/mx));cx.fillStyle=col;cx.fillRect((i%G)*cell,Math.floor(i/G)*cell,cell,cell)}cx.restore();cx.globalAlpha=1}}
 if(L.has('zips')&&LD.zip){cx.globalAlpha=.5;for(const a of LD.zip){const r=zipAt(a,t);if(!r)continue;cx.fillStyle=C[r.team]||'#aaa';cx.fillRect(plotX(r.x)*W-1.5*k,plotY(r.y)*W-1.5*k,3*k,3*k)}}
 if(L.has('camps')&&LD.camps){const c=LD.camps[Math.floor(t/60)]||[];cx.globalAlpha=.85;cx.fillStyle='#d9c99a';cx.strokeStyle='#0009';cx.lineWidth=1.5*k;
  for(let i=0;i<c.length;i+=2){const X=c[i]*W,Y=c[i+1]*W,r=5*k;cx.beginPath();cx.moveTo(X,Y-r);cx.lineTo(X+r,Y);cx.lineTo(X,Y+r);cx.lineTo(X-r,Y);cx.closePath();cx.fill();cx.stroke()}}
 if(L.has('troopers')&&LD.troop){const a=LD.troop[t]||[];cx.globalAlpha=.8;for(let i=0;i<a.length;i+=3){cx.fillStyle=C[a[i+2]]||'#aaa';cx.beginPath();cx.arc(a[i]*W,a[i+1]*W,2.6*k,0,7);cx.fill()}}
 drawWorld(t,W,k,L);
 if(L.has('hits')&&fam.heroHits)drawHits(t,W,k);
 if(L.has('towers'))for(const o of towers){const X=o.x*W,Y=o.y*W,r=(o.tier===1?6:o.tier===2?8:o.tier===3?10:12)*k,down=t>=o.dead;
  cx.globalAlpha=down?.5:1;cx.lineWidth=2*k;cx.beginPath();if(o.tier>=3){cx.moveTo(X,Y-r);cx.lineTo(X+r,Y);cx.lineTo(X,Y+r);cx.lineTo(X-r,Y);cx.closePath()}else cx.rect(X-r,Y-r,2*r,2*r);
  if(down){cx.strokeStyle='#8a8494';cx.stroke();cx.beginPath();cx.moveTo(X-r*.6,Y-r*.6);cx.lineTo(X+r*.6,Y+r*.6);cx.moveTo(X+r*.6,Y-r*.6);cx.lineTo(X-r*.6,Y+r*.6);cx.stroke()}
  else{cx.fillStyle=C[o.team];cx.strokeStyle='#000c';cx.fill();cx.stroke()}
  if(down&&t-o.dead<20){cx.globalAlpha=1-(t-o.dead)/20;cx.strokeStyle=C[o.team];cx.lineWidth=3*k;cx.beginPath();cx.arc(X,Y,r+6*k+(t-o.dead)*1.5*k,0,7);cx.stroke()}}
 cx.globalAlpha=1}
// ---------- Idol, Rifts, crates, Sinner's Sacrifice (our own helper's families) ----------
const byHero=h=>P.find(p=>p.hero===h);
function worldLoad(g){const W=LD.wev=[];
 if(g.idol){const by=LD.idol=[];for(const r of g.idol){if(r.x==null)continue;by[r.t]=r;if(r.state===2){const p=byHero(r.hero);W.push({t:r.t,kind:'idol',taker:r.team,p})}}}
 if(g.rifts){const by=LD.rift=[],runs={};for(const r of g.rifts){by[r.t]=r;(runs[r.num]=runs[r.num]||[]).push(r)}
  LD.riftOpen={};
  for(const a of Object.values(runs)){a.sort((x,y)=>x.t-y.t);let open=a.find(r=>r.state===1),contested=false,cap=null;if(open)LD.riftOpen[a[0].num]=open.t;
   for(const r of a){if(r.state!==1)continue;if(r.team===2)contested=true;else if(contested&&!cap)cap=r}
   if(cap)W.push({t:cap.t,kind:'rift',taker:cap.team,num:a[0].num,opened:open&&open.t});
   else if(open)W.push({t:a[a.length-1].t,kind:'rift',taker:null,num:a[0].num,opened:open.t})}}
 if(g.crates)LD.crates=g.crates.filter(r=>r.x!=null).map(r=>({x:plotX(r.x),y:plotY(r.y),born:r.born,end:r.broke!=null?r.broke:r.gone!=null?r.gone:Infinity,broke:r.broke}));
 if(g.sinners){const by={};for(const r of g.sinners)(by[r.id]=by[r.id]||[]).push(r);LD.sin=Object.values(by).map(a=>a.sort((p,q)=>p.t-q.t));
  LD.sinEmptied=g.sinners.filter(r=>r.hp<=1&&r.state>=3).length}
 W.sort((a,b)=>a.t-b.t)}
const idolAt=t=>{const a=LD.idol;if(!a)return null;return a[t]||a[t-1]||null};
function drawWorld(t,W,k,L){
 if(L.has('crates')&&LD.crates){cx.lineWidth=1.2*k;for(const c of LD.crates){if(t<c.born)continue;const X=c.x*W,Y=c.y*W;
   if(t<c.end){cx.globalAlpha=.9;cx.fillStyle='#b98a52';cx.strokeStyle='#000b';cx.fillRect(X-2.6*k,Y-2.6*k,5.2*k,5.2*k);cx.strokeRect(X-2.6*k,Y-2.6*k,5.2*k,5.2*k)}
   else if(c.broke!=null&&t-c.broke<8){cx.globalAlpha=1-(t-c.broke)/8;cx.strokeStyle='#e0b47a';cx.lineWidth=1.6*k;const r=3*k+(t-c.broke)*k;cx.beginPath();cx.moveTo(X-r,Y-r);cx.lineTo(X+r,Y+r);cx.moveTo(X+r,Y-r);cx.lineTo(X-r,Y+r);cx.stroke()}}}
 if(L.has('sinners')&&LD.sin){for(const a of LD.sin){const r=zipAt(a,t);if(!r||r.x==null)continue;const X=plotX(r.x)*W,Y=plotY(r.y)*W,R0=7.5*k,f=r.hp_max>0?Math.max(0,Math.min(1,r.hp/r.hp_max)):0,empty=r.hp<=1;
   cx.globalAlpha=empty?.45:1;cx.fillStyle='#2a1838';cx.strokeStyle=empty?'#7d7287':'#c77dff';cx.lineWidth=1.8*k;cx.beginPath();for(let i=0;i<6;i++){const an=Math.PI/3*i-Math.PI/2;cx.lineTo(X+R0*Math.cos(an),Y+R0*Math.sin(an))}cx.closePath();cx.fill();cx.stroke();
   if(!empty){cx.fillStyle='#c77dff';cx.beginPath();cx.moveTo(X,Y);cx.arc(X,Y,R0*.62,-Math.PI/2,-Math.PI/2+f*Math.PI*2);cx.closePath();cx.fill()}}}
 if(L.has('rifts')&&LD.rift){const r=LD.rift[t];if(r&&r.x!=null){const X=plotX(r.x)*W,Y=plotY(r.y)*W,R0=40*k;
   // A Rift is a zone, drawn big and see-through so it still reads under the heroes standing in it.
   if(r.state===0){cx.globalAlpha=.85;cx.setLineDash([5*k,4*k]);cx.strokeStyle='#e8e2f0';cx.lineWidth=2*k;cx.beginPath();cx.arc(X,Y,R0,0,7);cx.stroke();cx.setLineDash([])}
   else{cx.globalAlpha=.35;cx.fillStyle=r.team===2?'#e8e2f0':C[r.team];cx.beginPath();cx.arc(X,Y,R0,0,7);cx.fill();cx.globalAlpha=1;cx.strokeStyle=r.team===2?'#e8e2f0':C[r.team];cx.lineWidth=2*k;cx.stroke();
    [r.p0,r.p1].forEach((p,i)=>{if(!p)return;cx.strokeStyle=C[i];cx.lineWidth=4*k;cx.beginPath();cx.arc(X,Y,R0+(i?9:4)*k,-Math.PI/2,-Math.PI/2+p*Math.PI*2);cx.stroke()})}
   const op=LD.riftOpen&&LD.riftOpen[r.num],lab=r.state===0?(op!=null?'Rift opens in '+fmtT(Math.max(0,op-t)):'Rift soon'):r.team!==2?'Rift: '+TN[r.team]:'Rift';
   cx.globalAlpha=1;cx.font=`700 ${Math.round(13*k)}px system-ui`;cx.textAlign="center";cx.textBaseline="bottom";cx.lineWidth=3*k;cx.strokeStyle='#000d';cx.strokeText(lab,X,Y-R0-12*k);cx.fillStyle='#f3eefa';cx.fillText(lab,X,Y-R0-12*k)}}
 if(L.has('idol')&&LD.idol){const r=idolAt(t);if(r){let X=plotX(r.x)*W,Y=plotY(r.y)*W;
   if(r.state===1){const p=byHero(r.hero);if(p){const[sx,sy]=lerpPos(p.slot,st.t);X=mapX(sx)/100*W;Y=mapY(sy)/100*W}}
   const R0=(r.state===1?13:7)*k;cx.globalAlpha=1;
   if(r.state===2){const age=st.t-r.t;cx.globalAlpha=Math.max(0,1-age/2);cx.strokeStyle='#ffd34d';cx.lineWidth=3*k;cx.beginPath();cx.arc(X,Y,R0+age*10*k,0,7);cx.stroke()}
   else if(r.state===1){if(!byHero(r.hero)){cx.strokeStyle='#ffd34d';cx.lineWidth=2.5*k;cx.beginPath();cx.arc(X,Y,R0,0,7);cx.stroke()}}
   else{cx.fillStyle='#ffd34d';cx.strokeStyle=r.team===2?'#000c':C[r.team];cx.lineWidth=2*k;cx.beginPath();for(let i=0;i<10;i++){const an=Math.PI/5*i-Math.PI/2,rr=i%2?R0*.45:R0;cx.lineTo(X+rr*Math.cos(an),Y+rr*Math.sin(an))}cx.closePath();cx.fill();cx.stroke()}}}
 cx.globalAlpha=1}
const seenBy=(p,t)=>!LD.seen||LD.seen.has(p.hero*100000+t);
// ---------- map + timeline ----------
function fitCanvas(){const dpr=window.devicePixelRatio||1,w=Math.round(mb.clientWidth*dpr);if(w>0&&cv.width!==w){cv.width=w;cv.height=w}}
function draw(){fitCanvas();const t=Math.min(DUR,Math.floor(st.t)),W=cv.width,k=W/900;const ir=st.layers.has('idol')?idolAt(t):null,ic=ir&&ir.state===1?byHero(ir.hero):null,idolSlot=ic?ic.slot:-1;cx.clearRect(0,0,W,W);drawLayers(t,W,k);
 for(const p of P){const s=p.slot,tk=toks[s],[sx0,sy0]=lerpPos(s,st.t);tk.style.left=mapX(sx0)+'%';tk.style.top=mapY(sy0)+'%';tk.classList.toggle('hid',st.layers.has('fog')&&!!LD.seen&&!seenBy(p,t));tk.classList.toggle('dead',dead(s,t));tk.classList.toggle('sel',s===st.sel);tk.classList.toggle('dim',!!st.follow&&s!==st.sel);tk.classList.toggle('idol',idolSlot===s);
  if(st.trail==='off')continue;if((st.trail==='full'||!st.cfg.trailAll||st.follow)&&s!==st.sel)continue;const from=st.trail==='full'?0:Math.max(0,t-st.cfg.trailLen),step=st.trail==='full'?4:1;let prev=null;
  for(let q=from;q<=t;q+=step){const X=(px(s,q)+R)/(2*R)*W,Y=(R-py(s,q))/(2*R)*W;if(prev&&!dead(s,q)&&Math.hypot(X-prev[0],Y-prev[1])<1500/(2*R)*W*Math.max(1,step)){const age=st.trail==='full'?1:(q-from)/(t-from+1);cx.strokeStyle=pcol(p);cx.globalAlpha=(s===st.sel?.95:.55)*(st.trail==='full'?.9:age);cx.lineWidth=(s===st.sel?5:3)*k*st.cfg.trailW;cx.lineCap='round';cx.beginPath();cx.moveTo(prev[0],prev[1]);cx.lineTo(X,Y);cx.stroke()}prev=[X,Y]}}
 cx.globalAlpha=1;const RL=st.cfg.ringLen;if(st.cfg.ring)for(const e of M.deaths){if(e.t>t||(RL&&t-e.t>RL))continue;const v=bySlot[e.victim];if(!v)continue;if(st.follow&&e.victim!==st.sel&&e.killer!==st.sel)continue;const age=t-e.t,fade=RL?1-age/RL:1;cx.strokeStyle=pcol(v);cx.lineWidth=4*k;cx.globalAlpha=Math.max(.25,fade);cx.beginPath();cx.arc((px(e.victim,e.t)+R)/(2*R)*W,(R-py(e.victim,e.t))/(2*R)*W,(24+Math.min(age,40))*k*st.cfg.ringSize,0,7);cx.stroke()}cx.globalAlpha=1;
 $('clock').innerHTML=fmtT(t)+' <small>/ '+fmtT(DUR)+'</small>';live();drawSc()}
const sc=$('sc'),scc=$('scc'),sx=scc.getContext('2d'),lead=[];for(let t=0;t<=DUR;t+=10)lead.push(teamNet(0,t)-teamNet(1,t));
function drawSc(){const r=sc.getBoundingClientRect(),dpr=window.devicePixelRatio||1;if(scc.width!==Math.round(r.width*dpr)){scc.width=Math.round(r.width*dpr);scc.height=Math.round(r.height*dpr)}const W=scc.width,Hh=scc.height,m=Hh/2;sx.clearRect(0,0,W,Hh);
 const mx=Math.max(1,...lead.map(Math.abs))*1.15,X=s=>s/DUR*W,Y=v=>m-v/mx*(m-14*dpr);
 for(const f of fights){sx.fillStyle=C[f.winner]+'22';sx.fillRect(X(f.start),0,Math.max(2,X(f.end)-X(f.start)),Hh)}
 sx.fillStyle='#ffffff14';sx.fillRect(0,m-1,W,2);
 for(const sg of[1,-1]){sx.beginPath();sx.moveTo(0,m);lead.forEach((v,i)=>sx.lineTo(X(i*10),sg>0?Math.min(m,Y(v)):Math.max(m,Y(v))));sx.lineTo(W,m);sx.closePath();sx.fillStyle=(sg>0?C[0]:C[1])+'55';sx.fill()}
 sx.beginPath();lead.forEach((v,i)=>sx[i?'lineTo':'moveTo'](X(i*10),Y(v)));sx.strokeStyle='#fffc';sx.lineWidth=2*dpr;sx.stroke();
 for(const e of M.deaths){const k=bySlot[e.killer];if(!k)continue;sx.fillStyle=C[k.team];const x=X(e.t),up=k.team===0;sx.beginPath();sx.moveTo(x,up?8*dpr:Hh-8*dpr);sx.lineTo(x-3*dpr,up?15*dpr:Hh-15*dpr);sx.lineTo(x+3*dpr,up?15*dpr:Hh-15*dpr);sx.fill()}
 for(const e of [...OBJEV0,...(LD.wev||[])]){const x=X(e.t),c=C[e.taker],r=4*dpr;sx.fillStyle=c;sx.strokeStyle='#000c';sx.lineWidth=1.5*dpr;sx.beginPath();if(e.kind==='mid')sx.arc(x,m,r,0,7);else sx.rect(x-r,m-r,2*r,2*r);sx.fill();sx.stroke()}
 sx.fillStyle='#fff';sx.fillRect(X(st.t)-1*dpr,0,2*dpr,Hh);sx.fillStyle='#c4bdd8';sx.font=`${11*dpr}px sans-serif`;for(let m2=0;m2<=DUR/60;m2+=5)sx.fillText(m2+':00',X(m2*60)+4*dpr,Hh-4*dpr);sx.fillText('Amber ahead in souls',4*dpr,13*dpr);sx.fillText('Sapphire ahead in souls',4*dpr,Hh-18*dpr)}
// ---------- timeline: fight markers, fight jumps, hover time ----------
// The fight label is a guess from who died and how many took part, so it always carries the "inferred" tag.
const TEAMSZ=Math.max(...[0,1].map(t=>P.filter(p=>p.team===t).length));
function fightKind(f){const dt=[0,0],pt=[0,0];f.ev.forEach(e=>{const v=SLOTS[e.victim];if(v)dt[v.team]++});f.part.forEach(s=>{const p=SLOTS[s];if(p)pt[p.team]++});const tot=dt[0]+dt[1];
 if(Math.max(dt[0],dt[1])>=Math.max(3,TEAMSZ-1))return 'Wipe';
 if(Math.min(pt[0],pt[1])>=3&&tot>=3)return 'Teamfight';
 if(tot<=2&&(dt[0]===0||dt[1]===0))return 'Pick-off';
 if(dt[0]>0&&dt[1]>0)return 'Trade';
 return 'Skirmish'}
const fkind=fights.map(fightKind);
const fstrip=$('fstrip'),sctip=$('sctip');
function fightAt(t){let b=-1,bd=1e9;fights.forEach((f,i)=>{const d=t<f.start?f.start-t:t>f.end?t-f.end:0;if(d<bd){bd=d;b=i}});return bd<=Math.max(8,DUR/300)?b:-1}
function fightTip(i){const f=fights[i];return `${fmtT(f.start)} ${fkind[i]} (inferred): ${TN[0]} ${f.kills[0]} kills, ${TN[1]} ${f.kills[1]} kills${f.winner===null?'':', won by '+TN[f.winner]}. Click to jump there.`}
function fightStrip(){$('fhead').innerHTML=fights.length?`<b>Fights</b> <span class="inf" title="The fight labels are guesses from who died and how many took part">inferred</span><span class="fh-btns"><button class="chip" id="pf2">Previous fight</button><button class="chip" id="nf2">Next fight</button></span><span class="muted">Taller marker = bigger fight (teamfight or wipe). Click one to jump there. Hover for details.</span>`:'';
 fstrip.innerHTML=fights.map((f,i)=>{const c=f.winner===null?'#c4bdd8':C[f.winner];
  return `<button class="fm k-${fkind[i].toLowerCase().replace('-','')}${st.fight===i?' on':''}" data-f="${i}" style="left:${f.start/DUR*100}%;width:${Math.max(0,(f.end-f.start))/DUR*100}%;--c:${c}" title="${esc(fightTip(i))}" aria-label="${esc(fightTip(i))}"></button>`}).join('')}
function jumpFight(i){if(i<0||i>=fights.length)return;jumpTo(fights[i].start-3,{f:i})}
function stepFight(d){let i=-1;if(d>0)i=fights.findIndex(f=>f.start-3>st.t+.5);else fights.forEach((f,k)=>{if(f.start-3<st.t-.5)i=k});if(i>=0)jumpFight(i)}
fstrip.onclick=e=>{const b=e.target.closest('.fm');if(b)jumpFight(+b.dataset.f)};
$('fhead').onclick=e=>{if(e.target.id==='pf2')stepFight(-1);if(e.target.id==='nf2')stepFight(1)};
$('pf').onclick=()=>stepFight(-1);$('nf').onclick=()=>stepFight(1);
if(!fights.length){$('pf').hidden=$('nf').hidden=true}
sc.addEventListener('pointermove',e=>{const r=sc.getBoundingClientRect(),t=Math.max(0,Math.min(DUR,(e.clientX-r.left)/r.width*DUR)),i=fightAt(t);sctip.hidden=false;sctip.textContent=fmtT(t)+(i>=0?' · '+fkind[i]+' (inferred)':'');sctip.style.left=Math.max(30,Math.min(r.width-30,e.clientX-r.left))+'px'});
sc.addEventListener('pointerleave',()=>{sctip.hidden=true});
// ---------- click anything with a time: jump the map there and zoom in; share a link to the moment ----------
const mz=document.createElement('div');mz.id='mz';mz.className='mz';mb.insertBefore(mz,mb.firstChild);[$('map'),$('cv'),...Object.values(toks)].forEach(e=>mz.appendChild(e));
function setZoom(pt){st.zoom=pt||null;if(pt){mz.style.transformOrigin=mapX(pt[0])+'% '+mapY(pt[1])+'%';mz.style.transform='scale(2.2)'}else{mz.style.transform='';mz.style.transformOrigin=''}$('zreset').hidden=!pt}
// opt.f = a fight number (zoom on where it happened), opt.slot = zoom on that player at that moment, nothing = just jump
function jumpTo(t,opt){opt=opt||{};st.t=Math.max(0,Math.min(DUR,t));if(opt.f!=null){st.fight=opt.f;fightStrip()}
 let pt=null;if(opt.f!=null&&isFinite(fights[opt.f].cx))pt=[fights[opt.f].cx,fights[opt.f].cy];else if(opt.slot!=null&&bySlot[opt.slot])pt=[px(opt.slot,st.t+3),py(opt.slot,st.t+3)];
 setZoom(pt);draw()}
$('zreset').onclick=()=>{setZoom(null)};
function momentUrl(){const u=new URL(location.href);u.searchParams.set('m',M.mid);u.searchParams.set('t',(st.t/60).toFixed(2));u.searchParams.set('me',st.sel);u.searchParams.set('tab',st.tab);return u.toString()}
$('share').onclick=()=>{const u=momentUrl(),box=$('sharebox');box.hidden=false;box.innerHTML=`<input id="shin" readonly value="${esc(u)}" aria-label="Link to this moment"><button class="fbtn" id="shcp">Copy</button><small class="muted">Opens match ${esc(M.mid)} at ${fmtT(st.t)} with ${esc(pname(bySlot[st.sel]))} picked.</small>`;const i=$('shin');i.focus();i.select();
 $('shcp').onclick=()=>{i.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}if(!ok&&navigator.clipboard)navigator.clipboard.writeText(u).then(()=>{$('shcp').textContent='Copied'}).catch(()=>{});else $('shcp').textContent=ok?'Copied':'Press Ctrl+C'}};
function scrub(e){const r=sc.getBoundingClientRect();st.t=Math.max(0,Math.min(DUR,(e.clientX-r.left)/r.width*DUR));draw()}
let drag=0;sc.onpointerdown=e=>{drag=1;sc.setPointerCapture(e.pointerId);scrub(e)};sc.onpointermove=e=>drag&&scrub(e);sc.onpointerup=()=>drag=0;
let last=0;function loop(ts){if(st.play){const dt=Math.min(.1,(ts-last)/1000);st.t+=dt*st.spd;if(st.t>=DUR){st.t=DUR;st.play=false;$('play').textContent='▶'}draw()}last=ts;requestAnimationFrame(loop)}
function bigMap(on){document.body.classList.toggle('mapbig',on);$('grow').setAttribute('aria-pressed',on);$('grow').setAttribute('aria-label',on?'Close the big map':'Open the map big');$('grow').title=on?'Close (Esc)':'Bigger map (M)';draw()}
$('grow').onclick=()=>bigMap(!document.body.classList.contains('mapbig'));
addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,textarea'))return;if(e.key==='Escape'&&document.body.classList.contains('mapbig'))bigMap(false);else if((e.key==='m'||e.key==='M')&&!e.ctrlKey&&!e.metaKey)bigMap(!document.body.classList.contains('mapbig'));else if(e.key===' '&&document.body.classList.contains('mapbig')){e.preventDefault();$('play').click()}});
$('play').onclick=()=>{if(st.t>=DUR-1)st.t=0;st.play=!st.play;$('play').textContent=st.play?'❚❚':'▶'};
// ---------- map settings ----------
const SO={ringLen:[['10 s',10],['25 s',25],['60 s',60],['Always',0]],trailLen:[['15 s',15],['45 s',45],['90 s',90]],ringSize:[['Small',.7],['Normal',1],['Big',1.5]],trailW:[['Thin',.6],['Normal',1],['Thick',1.6]],tokSize:[['Small',.75],['Normal',1],['Big',1.35]]};
function applyCfg(){const c=st.cfg;for(const p of P){const tk=toks[p.slot];tk.style.setProperty('--c',pcol(p));tk.style.setProperty('--sz',c.tokSize);tk.dataset.names=c.names}}
function setUI(){const c=st.cfg,seg=(key,rows)=>`<div class="seg full" data-k="${key}">${rows.map(([l,v])=>`<button data-v="${v}" aria-pressed="${c[key]===v}">${l}</button>`).join('')}</div>`,
 sw=`<div class="ms-sw">${[0,1].map(t=>`<div>${P.filter(p=>p.team===t).map(p=>`<label title="${esc(pname(p))}" style="--k:${pcol(p)}"><input type="color" data-s="${p.slot}" value="${pcol(p)}"><img src="${icon(p)}" alt=""></label>`).join('')}</div>`).join('')}</div>`;
 $('mset').innerHTML=`<summary>Map settings</summary><div class="ms-body">
 <h4>Death rings</h4><div class="seg full" data-k="ring"><button data-v="1" aria-pressed="${c.ring}">On</button><button data-v="0" aria-pressed="${!c.ring}">Off</button></div>
 ${c.ring?`<small>How long a ring stays</small>${seg('ringLen',SO.ringLen)}<small>Ring size</small>${seg('ringSize',SO.ringSize)}`:''}
 <h4>Colours</h4><div class="seg full" data-k="color"><button data-v="team" aria-pressed="${c.color==='team'}">By team</button><button data-v="player" aria-pressed="${c.color==='player'}">Each player</button></div>
 ${c.color==='player'?`<small>Tap a face to pick that player's colour</small>${sw}<button class="chip" id="msreset">Reset colours</button>`:''}
 <h4>Trails</h4><small>Style is in the row above. Tails only:</small>${seg('trailLen',SO.trailLen)}<small>Line width</small>${seg('trailW',SO.trailW)}
 <div class="seg full" data-k="trailAll"><button data-v="1" aria-pressed="${c.trailAll}">All players</button><button data-v="0" aria-pressed="${!c.trailAll}">Picked player only</button></div>
 <h4>Markers</h4><small>Size</small>${seg('tokSize',SO.tokSize)}<small>Names</small><div class="seg full" data-k="names">${[['Picked','sel'],['Everyone','all'],['None','none']].map(([l,v])=>`<button data-v="${v}" aria-pressed="${c.names===v}">${l}</button>`).join('')}</div>
 </div>`}
$('mset').onclick=e=>{const b=e.target.closest('.seg button'),c=st.cfg;if(b){const k=b.parentNode.dataset.k,v=b.dataset.v;c[k]=['ring','trailAll'].includes(k)?v==='1':['color','names'].includes(k)?v:+v;applyCfg();setUI();draw();return}
 if(e.target.id==='msreset'){c.pc={};applyCfg();setUI();draw()}};
$('mset').oninput=e=>{const i=e.target.closest('input[type=color]');if(!i)return;st.cfg.pc[+i.dataset.s]=i.value;applyCfg();draw()};
setUI();applyCfg();fightStrip();
if(Q.get('t'))st.t=+Q.get('t')*60;if(Q.get('trail'))st.trail=Q.get('trail');for(const b of $('trail').children)b.setAttribute('aria-pressed',b.dataset.v===st.trail);
const win=M.result.find(r=>r.win==1);$('mi').textContent=`Match ${M.mid} · ${fmtT(DUR)} · ${win?TN[win.team]+' won':''} ${M.result.map(r=>r.score).join(' – ')}${MF&&MF.source?' · replay data from '+({companion:'your companion',box:'the shared box',archive:'the public archive'}[MF.source]||MF.source):''}`;
addEventListener('resize',draw);selcard();pane();document.title='2DPS:MATCH '+M.mid;$('map').src=ctx.mapUrl;$('close').onclick=()=>{document.title='2DPS:CLOSE'};layerUI();if(Q.get('map')==='big')bigMap(true);setTimeout(loadLayers,50);requestAnimationFrame(t=>{last=t;draw();requestAnimationFrame(loop)});
})();
