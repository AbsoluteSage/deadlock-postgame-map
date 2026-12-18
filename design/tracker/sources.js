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
var api={soulsBySource:soulsBySource,soulsTimeline:soulsTimeline,damageBySource:damageBySource,SOULS_GROUPS:SOULS_GROUPS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SRCX=api})(typeof self!=='undefined'?self:this);
