'use strict';
/* Souls and damage "by source": plain sums over the match metadata, no drawing here.
   Written for this page from the provider's field names (gold_sources[].source ids, damage_matrix source names). */
(function(root){
var SOULS_GROUPS=[['hero','Hero kills',[1]],['assist','Assists',[6]],['lane','Lane troopers',[2]],['camp','Camp monsters',[3]],['boss','Bosses',[4]],['treasure','Treasure',[5]],['deny','Denies',[7]]];
function soulsBySource(gs){var o={hero:0,assist:0,lane:0,camp:0,boss:0,treasure:0,deny:0,other:0,total:0},byId={};
  (gs||[]).forEach(function(g){byId[g.s]=g.gold||0});
  var used={};SOULS_GROUPS.forEach(function(r){var v=0;r[2].forEach(function(id){v+=byId[id]||0;used[id]=1});o[r[0]]=v});
  Object.keys(byId).forEach(function(id){if(!used[id])o.other+=byId[id]});
  o.total=o.hero+o.assist+o.lane+o.camp+o.boss+o.treasure+o.deny+o.other;return o}
/* cumulative souls by group at each stat sample, for a stacked chart */
function soulsTimeline(stats){return (stats||[]).map(function(x){var o=soulsBySource((x.gold_sources||[]).map(function(g){return{s:g.source,gold:g.gold||0}}));o.t=x.time_stamp_s;return o})}
/* damage: cat = {Weapons,Melee,Abilities,Other} to enemy heroes (items is shown on its own and is NOT added to heroes: the log lists item damage inside the other sources too), stats = last stat sample */
function damageBySource(cat,items,stats){cat=cat||{};stats=stats||{};var o={weapons:cat.Weapons||0,melee:cat.Melee||0,abilities:cat.Abilities||0,items:items||0,other:cat.Other||0,troopers:stats.creep_damage||0,camps:stats.neutral_damage||0,boss:stats.boss_damage||0};
  o.heroes=o.weapons+o.melee+o.abilities+o.other;return o}
/* net worth every `step` seconds from 0 to dur, ramping from 0 at time 0 to the first sample (the first sample is at 180 s), then interpolated; flat after the last sample */
function netSeries(stats,dur,step){var st=[{time_stamp_s:0,net_worth:0}].concat((stats||[]).filter(function(x){return x&&x.time_stamp_s>0})),out=[],k=0;
  for(var t=0;t<=dur;t+=step){while(k<st.length-1&&st[k+1].time_stamp_s<=t)k++;var a=st[k],b=st[k+1],v;if(!b||t<=a.time_stamp_s)v=a.net_worth||0;else v=(a.net_worth||0)+((b.net_worth||0)-(a.net_worth||0))*(t-a.time_stamp_s)/(b.time_stamp_s-a.time_stamp_s);out.push(Math.round(v))}return out}
/* damage by distance: custom stats are named like "Outgoing Bullet Dist##20" (damage dealt at up to that distance); names come from match_info.custom_user_stats.
   Returns [{b:'10',max:10,bullet,ability}] in distance order, or [] when the match has no such stats. */
function distBuckets(names,vals,dir){dir=dir||'Outgoing';var id={},out={};(names||[]).forEach(function(c){var m=/^(Outgoing|Incoming) (Bullet|Ability) Dist##(.+)$/.exec(c.name||'');if(m&&m[1]===dir)id[c.id]=[m[2].toLowerCase(),m[3]]});
  (vals||[]).forEach(function(u){var k=id[u.id];if(!k)return;var o=out[k[1]]=out[k[1]]||{b:k[1],max:k[1]==='Infinite'?Infinity:+k[1],bullet:0,ability:0};o[k[0]]+=u.value||0});
  return Object.keys(out).map(function(k){return out[k]}).sort(function(a,b){return a.max-b.max})}
var api={distBuckets:distBuckets,netSeries:netSeries,soulsBySource:soulsBySource,soulsTimeline:soulsTimeline,damageBySource:damageBySource,SOULS_GROUPS:SOULS_GROUPS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SRCX=api})(typeof self!=='undefined'?self:this);
