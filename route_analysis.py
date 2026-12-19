#!/usr/bin/env python3
"""Shortest paths on saved simulation walkability states, with diagonal corner exclusion.

The five original endpoint pairs were not present in the submitted archive.
Coordinates must therefore be provided explicitly in route_pairs.json and their
provenance documented. Do not identify newly selected pairs as original ones.
"""
import argparse,json,math,heapq,statistics,pathlib,csv
SQRT2=math.sqrt(2)
DELTAS=[(-1,0,1),(1,0,1),(0,-1,1),(0,1,1),(-1,-1,SQRT2),(-1,1,SQRT2),(1,-1,SQRT2),(1,1,SQRT2)]

def cell_from_metric(xy, data):
 x,y=xy
 c=math.floor((x-data['originX'])/data['cellM'])
 r=math.floor((y-data['originY'])/data['cellM'])
 if not(0<=c<data['gridCols'] and 0<=r<data['gridRows']):raise ValueError('point outside simulation grid: '+str(xy))
 return c,r

def shortest(start,goal,block,cols,rows,cell):
 sc,sr=start;gc,gr=goal
 if sr*cols+sc in block or gr*cols+gc in block:return None
 h=lambda c,r:(abs(gc-c)+abs(gr-r)+(SQRT2-2)*min(abs(gc-c),abs(gr-r)))
 todo=[(h(sc,sr),0,sc,sr)];gscore={sr*cols+sc:0.0}
 while todo:
  f,g,c,r=heapq.heappop(todo)
  k=r*cols+c
  if g>gscore.get(k,float('inf'))+1e-9:continue
  if(c,r)==(gc,gr):return g*cell
  for dc,dr,dist in DELTAS:
   nc,nr=c+dc,r+dr
   if not(0<=nc<cols and 0<=nr<rows):continue
   nk=nr*cols+nc
   if nk in block:continue
   if dc and dr and (r*cols+c+dc in block or (r+dr)*cols+c in block):continue
   new=g+dist
   if new<gscore.get(nk,float('inf'))-1e-9:
    gscore[nk]=new;heapq.heappush(todo,(new+h(nc,nr),new,nc,nr))
 return None

def calculate(states,route_data):
 allrows=[]
 for sp in states:
  data=json.loads(pathlib.Path(sp).read_text());
  cols,rows,cell=data['gridCols'],data['gridRows'],data['cellM']; initial=set(data['gridInitialBlocked'])
  for route in route_data['routes']:
   start=cell_from_metric(route['start_m'],data);goal=cell_from_metric(route['end_m'],data)
   origin=shortest(start,goal,initial,cols,rows,cell)
   for shot in data['stateSamples']:
    block=initial.union(shot['newBlocked'])
    actual=shortest(start,goal,block,cols,rows,cell)
    allrows.append({'seed':data['seed'],'frame':shot['frame'],'route':route['name'],'start_cell':str(start),'end_cell':str(goal),'baseline_length_m':origin,'current_length_m':actual,'difference_m':(actual-origin if origin is not None and actual is not None else None)})
 return allrows

def main():
 parser=argparse.ArgumentParser();parser.add_argument('statefiles',nargs='+');parser.add_argument('--routes',required=True);parser.add_argument('--output');args=parser.parse_args()
 routes=json.loads(pathlib.Path(args.routes).read_text());records=calculate(args.statefiles,routes)
 if args.output:
  with open(args.output,'w',newline='') as f:
   w=csv.DictWriter(f,fieldnames=records[0].keys());w.writeheader();w.writerows(records)
 for r in routes['routes']:
  values=[o for o in records if o['route']==r['name']]
  diff=[x['difference_m'] for x in values if x['difference_m'] is not None]
  print(r['name'], 'baseline',round(values[0]['baseline_length_m'],3) if values[0]['baseline_length_m'] is not None else 'unreachable','samples',len(values),'unreachable',len(values)-len(diff),'max_diff',round(max(diff),3) if diff else 'NA', 'changed_snapshots',sum(abs(d)>1e-6 for d in diff))
if __name__=='__main__':main()
