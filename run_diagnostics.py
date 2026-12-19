#!/usr/bin/env python3
"""Regenerate the 54 courtyard diagnostics, reference paths and run totals.

Requires Node.js for the unchanged sketch and Python 3 standard library.
"""
import concurrent.futures,csv,json,pathlib,statistics,subprocess,sys
HERE=pathlib.Path(__file__).resolve().parent
OUT=HERE/'reproduction_outputs'/'diagnostics'
OUT.mkdir(parents=True,exist_ok=True)
SEEDS=[3121020390,20261026,20261027]

def run_seed(seed):
 out=OUT/f'run_{seed}.json';states=OUT/f'states_{seed}.json'
 cmd=['node',str(HERE/'reproduce.js'),f'--seed={seed}','--frames=4320',f'--out={out}',f'--states={states}','--composition']
 result=subprocess.run(cmd,capture_output=True,text=True)
 if result.returncode:raise RuntimeError(f'run failed seed={seed}: {result.stderr[-2000:]}')
 return json.loads(out.read_text())

def main():
 print('Running 3 x 4320-frame simulations directly from the unmodified sketch.js...',flush=True)
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  results={x['settings']['seed']:x for x in pool.map(run_seed,SEEDS)}
 records=[]
 for s in SEEDS:
  for a in results[s]['observations']:
   comp=a['composition']
   records.append({'seed':s,'frame':a['frame'],'day':a['day'],'hour':a['hour'],'initial_walkable':a['initialWalkable'],'newly_blocked':a['blocked'],'blocked_pct':f"{a['pct']:.6f}",'cumulative_recoveries':a['recoveries'],'animal_blocked_cells':comp['animals'],'stall_blocked_cells':comp['stalls'],'goods_blocked_cells_in_open_court':comp['goods'],'unidentified_blocked_cells':comp['unidentified']})
 with (OUT/'obstruction_observations.csv').open('w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=records[0]);w.writeheader();w.writerows(records)
 route_cmd=[sys.executable,str(HERE/'route_analysis.py')]+[str(OUT/f'states_{s}.json') for s in SEEDS]+['--routes',str(HERE/'route_pairs.json'),'--output',str(OUT/'route_observations.csv')]
 subprocess.run(route_cmd,check=True)
 reference={(int(x['seed']),int(x['frame'])):x for x in csv.DictReader((HERE/'reference_table_A.csv').open())}
 calculated_routes={(int(x['seed']),int(x['frame'])):x for x in csv.DictReader((OUT/'route_observations.csv').open()) if x['route']=='western edge'}
 checks=[]
 for a in records:
  key=(int(a['seed']),int(a['frame']))
  b=reference[key];c=calculated_routes[key]
  passed=(int(a['newly_blocked'])==int(b['newly_blocked']) and int(a['initial_walkable'])==int(b['initial_walkable']) and a['day']==int(b['day']) and a['hour']==b['hour'] and abs(float(a['blocked_pct'])-float(b['blocked_pct']))<0.005 and abs(float(c['difference_m'])-float(b['west_path_difference_m']))<0.011 and int(a['cumulative_recoveries'])==int(b['cumulative_recoveries']))
  checks.append(passed)
  if not passed:print('DIFFERENCE',key,a,b,c,flush=True)
 summary={'seeds':SEEDS,'n_observations':len(records),'reference_table_A_matching_observations':sum(checks),'reference_table_A_total_observations':len(checks),'mean_obstruction_pct':round(statistics.mean(float(r['blocked_pct']) for r in records),6),'max_obstruction_pct':round(max(float(r['blocked_pct']) for r in records),6),'max_blocked_cells':max(int(r['newly_blocked']) for r in records),'arrivals':sum(x['summary']['arrivals'] for x in results.values()),'completed_departures':sum(x['summary']['departures'] for x in results.values()),'movement_recoveries':sum(x['summary']['recoveries'] for x in results.values()),'unload_watchdog_trips':sum(x['summary']['unloadWatchdogs'] for x in results.values()),'reload_watchdog_trips':sum(x['summary']['reloadWatchdogs'] for x in results.values()),'simulation_halts':sum(bool(x['summary']['simulationHalted']) for x in results.values()),'total_goods_blocked_cells_in_open_court_at_snapshots':sum(x['goods_blocked_cells_in_open_court'] for x in records),'max_unidentified_blocked_cells_at_snapshots':max(x['unidentified_blocked_cells'] for x in records)}
 (OUT/'audit_summary.json').write_text(json.dumps(summary,indent=2))
 print(json.dumps(summary,indent=2),flush=True)
 if not all(checks):raise SystemExit('Failed comparison with diagnostic reference Table A')
 if (summary['arrivals'],summary['completed_departures'],summary['movement_recoveries'])!=(40,11,5):raise SystemExit('Unexpected execution counters')
if __name__=='__main__': main()
