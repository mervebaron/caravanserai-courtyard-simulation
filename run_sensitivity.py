#!/usr/bin/env python3
import subprocess,concurrent.futures,json,pathlib,statistics,sys,time
P=pathlib.Path(__file__).parent
D=P/'reproduction_outputs'/'sensitivity';D.mkdir(parents=True,exist_ok=True)
seeds=[3121020390,20261026,20261027]
conditions=[('original',{}),('group_4_8',{'groupmin':4,'groupmax':8}),('group_6_10',{'groupmin':6,'groupmax':10}),('arrival_150',{'arrival':150}),('arrival_250',{'arrival':250}),('duration_0_75',{'duration':0.75}),('duration_1_25',{'duration':1.25}),('history_strong',{'history':'0.1,0.25,0.5'}),('history_weak',{'history':'0.4,0.6,0.85'})]
def task(pair):
 label,settings,seed=pair
 out=D/f'{label}_{seed}.json'
 if out.exists(): return label,seed,'exists'
 cmd=['node',str(P/'reproduce.js'),f'--seed={seed}','--frames=1440',f'--out={out}']+[f'--{k}={v}' for k,v in settings.items()]
 result=subprocess.run(cmd,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True,timeout=600)
 if result.returncode: return label,seed,'ERROR '+result.stderr
 return label,seed,'complete'
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  futs={pool.submit(task,(name,param,seed)) for name,param in conditions for seed in seeds}
  for future in concurrent.futures.as_completed(futs):
   print(*future.result(),flush=True)
 tab=[]
 for label,_ in conditions:
  vals=[]
  for seed in seeds:
   fp=D/f'{label}_{seed}.json'
   if fp.exists():
    data=json.loads(fp.read_text()); vals.append(round(statistics.mean(x['pct'] for x in data['observations']),8))
  if vals: tab.append({'condition':label,'mean_pct':round(statistics.mean(vals),3),'range':[round(min(vals),3),round(max(vals),3)],'per_seed':vals})
 (D/'summary.json').write_text(json.dumps(tab,indent=2));print(json.dumps(tab,indent=2))
