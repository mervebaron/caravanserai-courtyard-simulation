#!/usr/bin/env node
'use strict';
// Execute the published, unmodified sketch in a headless context; isolate the
// rendering code by calling the same tick/update sequence as sketch.draw().
const fs=require('fs');
const vm=require('vm');
const path=require('path');
const base=path.join(__dirname,'sketch.js');
const args=Object.fromEntries(process.argv.slice(2).filter(s=>s.startsWith('--')).map(a=>{let i=a.indexOf('=');return i<0?[a.slice(2),true]:[a.slice(2,i),a.slice(i+1)];}));
const seed=Number(args.seed??3121020390);
const frames=Number(args.frames??4320);
const sampleInterval=Number(args.interval??240);
let code=fs.readFileSync(base,'utf8');
function change(name,value){
  let regex=new RegExp('^(const\\s+'+name+'\\s*=\\s*)([^;]*)(;)','m');
  if (!regex.test(code)) throw new Error('Parameter not found: '+name);
  code=code.replace(regex,(_m,a,_v,b)=>a+JSON.stringify(value)+b);
}
change('RANDOM_BASE',seed);
if(args.groupmin) change('HUMANS_PER_GROUP_MIN',Number(args.groupmin));
if(args.groupmax) change('HUMANS_PER_GROUP_MAX',Number(args.groupmax));
if(args.arrival) change('GROUP_SPAWN_INTERVAL_FRAMES',Number(args.arrival));
if(args.history) change('HISTORY_DECAY',args.history.split(',').map(Number));
if(args.duration){
 let factor=Number(args.duration);
 for(const n of ['DUR_SHORT','DUR_MED','DUR_LONG','DUR_SLEEP']){
  const m=code.match(new RegExp('^const '+n+' = (\\d+);','m'));
  if(!m) throw Error('Unfound duration '+n);
  change(n,Math.round(Number(m[1])*factor));
 }
}
const lines=[];
const stubConsole={log:function(...items){let msg=items.join(' '); if(/Group.*(spawned|fully departed)|watchdog|recovery|halted/i.test(msg))lines.push(msg);},warn:function(...items){let msg=items.join(' '); if(/watchdog|recovery|halted/i.test(msg))lines.push('WARNING '+msg);},error:function(...items){lines.push('ERROR '+items.join(' '));}};
const ctx={console:stubConsole,p5:{disableFriendlyErrors:true},frameCount:0,createCanvas:()=>{},frameRate:()=>{}};
vm.createContext(ctx);
vm.runInContext(code+String.raw`
globalThis.__setup=setup;
globalThis.__advance=function(){tickClock();refreshHumanGrid();trySpawnNextGroup();stepAllGroups();};
globalThis.__initial=function(){
  const cour=[];
  for(let r=0;r<grid.rows;r++)for(let c=0;c<grid.cols;c++){
    const p=cellToMetric(c,r);
    if(p.x>=0&&p.x<COURT_W&&p.y>=0&&p.y<COURT_H&&!grid.blocked[r][c])cour.push([c,r]);
  }
  globalThis.__cour=cour;
  return {courtyardCells:cour.length,gridCols:grid.cols,gridRows:grid.rows,originX:grid.originX,originY:grid.originY,cellM:CELL_M};
};
globalThis.__state=function(){ const v=[]; for(const [c,r] of globalThis.__cour) if(grid.blocked[r][c])v.push(r*grid.cols+c);return v;};
globalThis.__allInitialBlocked=function(){const out=[]; for(let r=0;r<grid.rows;r++)for(let c=0;c<grid.cols;c++) if(grid.blocked[r][c])out.push(r*grid.cols+c);return out;};
globalThis.__composition=function(){
 const cour=new Set(globalThis.__cour.map(([c,r])=>r*grid.cols+c));
 const animals=new Set(),goods=new Set(),stalls=new Set();
 for(const group of groups){
  for(const a of group.animals){if(a.parked&&!a.parked.hallStored)for(const key of footprintCellKeys(a.parked.x,a.parked.y,a.parked.angle)){const [c,r]=key.split(',').map(Number);const idx=r*grid.cols+c;if(cour.has(idx))animals.add(idx);}}
  for(const g of group.goods){if((g.state==='deposited'||g.state==='claimed')&&g.c>=0&&g.r>=0){const idx=g.r*grid.cols+g.c;if(cour.has(idx))goods.add(idx);}}
 }
 for(const stall of globalStalls)for(const key of stall.counterCellKeys){const [c,r]=key.split(',').map(Number);const idx=r*grid.cols+c;if(cour.has(idx))stalls.add(idx);}
 const union=new Set([...animals,...goods,...stalls]);const blocked=new Set(globalThis.__state());
 return {animals:animals.size,goods:goods.size,stalls:stalls.size,distinctIdentified:union.size,blocked:blocked.size,unidentified:[...blocked].filter(x=>!union.has(x)).length};
};
globalThis.__observation=function(){
  let n=0;
  for(const [c,r] of globalThis.__cour)if(grid.blocked[r][c])n++;
  return {frame:frameCount,day:simDay,hour:formatSimTime(),initialWalkable:globalThis.__cour.length,blocked:n,pct:100*n/globalThis.__cour.length, arrivals:nextGroupIdx, recoveries:movementWatchdogRecoveryCount, halts:simulationHalted, unloadWatchdogs:Object.values(unloadWatchdogTripsByGroup).reduce((s,n)=>s+n,0),reloadWatchdogs:Object.values(reloadWatchdogTripsByGroup).reduce((s,n)=>s+n,0)};
};
`,ctx,{filename:'original_sketch_plus_interface.js'});
ctx.__setup();
const initial=ctx.__initial();
const gridInitialBlocked=args.states?ctx.__allInitialBlocked():null;
const stateSamples=[];
const obs=[];
let stopped=false;
for(let f=1;f<=frames;f++){
 ctx.frameCount=f;
 ctx.__advance();
 if(f%sampleInterval===0){obs.push(ctx.__observation());if(args.states)stateSamples.push({frame:f,newBlocked:ctx.__state()});if(args.composition)obs[obs.length-1].composition=ctx.__composition();}
 if(f%240===0 && args.verbose)process.stderr.write(`seed=${seed} frame=${f} blocked=${obs[obs.length-1].blocked}\n`);
 if(ctx.__observation().halts){stopped=true;break;}
}
const totals=ctx.__observation();
const departures=lines.filter(s=>/fully departed/.test(s)).length;
const result={settings:{seed,frames,sampleInterval,groupmin:args.groupmin||5,groupmax:args.groupmax||10,arrival:args.arrival||200,duration:args.duration||1,history:args.history||'0.2,0.4,0.7'},initial,observations:obs,summary:{arrivals:totals.arrivals,departures,recoveries:totals.recoveries,simulationHalted:stopped,unloadWatchdogs:totals.unloadWatchdogs,reloadWatchdogs:totals.reloadWatchdogs},logs:args.include_logs?lines:undefined};
if(args.states)fs.writeFileSync(args.states,JSON.stringify({seed,gridCols:initial.gridCols,gridRows:initial.gridRows,originX:initial.originX,originY:initial.originY,cellM:initial.cellM,gridInitialBlocked,stateSamples}));
if(args.out)fs.writeFileSync(args.out,JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
