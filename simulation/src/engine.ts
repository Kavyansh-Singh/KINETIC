export type Point={x:number,y:number};
export type Rect={x:number,y:number,w:number,h:number};
export const DT=.1, W=60,H=40,R=.24;
export const obstacles:Rect[]=[{x:22,y:10,w:12,h:12},{x:40,y:25,w:8,h:8},{x:8,y:27,w:8,h:7}];
export const zones=[{name:'Entrance',x:0,y:0,w:15,h:40},{name:'Festival plaza',x:15,y:0,w:30,h:40},{name:'Exit concourse',x:45,y:0,w:15,h:40}];
export const gates=[{x:59.5,y:9.5},{x:59.5,y:30.5}];
export const walkable={x:0,y:0,w:W,h:H};
export function valid(p:Point){return p.x>=R&&p.x<=W-R&&p.y>=R&&p.y<=H-R&&!obstacles.some(o=>Math.hypot(Math.max(o.x-p.x,0,p.x-o.x-o.w),Math.max(o.y-p.y,0,p.y-o.y-o.h))<R);}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export function segment(a:Point,b:Point){ // conservative swept disk against expanded rectangles
 if(!valid(a)||!valid(b))return false;
 return !obstacles.some(o=>{let lo=0,hi=1;for(const [s,d,min,max] of [[a.x,b.x-a.x,o.x-R,o.x+o.w+R],[a.y,b.y-a.y,o.y-R,o.y+o.h+R]]){if(d===0){if(s<min||s>max)return false;}else{const t=(min-s)/d,u=(max-s)/d;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));if(lo>hi)return false;}}return true;});
}
const cell=(p:Point)=>Math.floor(p.y)*W+Math.floor(p.x), point=(i:number)=>({x:i%W+.5,y:Math.floor(i/W)+.5});
export function astar(a:Point,b:Point):Point[]{const start=cell(a),end=cell(b),open=new Set([start]),g=new Map([[start,0]]),parent=new Map<number,number>();while(open.size){let cur=-1,best=Infinity;for(const i of open){const f=g.get(i)!+dist(point(i),point(end));if(f<best){best=f;cur=i;}}if(cur===end){const path=[b];while(cur!==start){path.push(point(cur));cur=parent.get(cur)!;}return path.reverse();}open.delete(cur);const p=point(cur);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const q={x:p.x+dx,y:p.y+dy};if(!segment(p,q))continue;const n=cell(q),cost=g.get(cur)!+1;if(cost<(g.get(n)??Infinity)){g.set(n,cost);parent.set(n,cur);open.add(n);}}}throw Error('No route');}

/** Optional saved-venue geometry. The original standalone festival remains the default. */
export type Gate = { id: string; name?: string; point: Point; rate: number; capacity?: number };
export type VenueGeometry = { width: number; height: number; obstacles: Rect[]; entrances: Gate[]; exits: Gate[] };

function inside(p:Point, g:VenueGeometry) {
 return p.x>=R && p.x<=g.width-R && p.y>=R && p.y<=g.height-R &&
  !g.obstacles.some(o=>Math.hypot(Math.max(o.x-p.x,0,p.x-o.x-o.w),Math.max(o.y-p.y,0,p.y-o.y-o.h))<R);
}
function clearSegment(a:Point,b:Point,g:VenueGeometry) {
 if(!inside(a,g)||!inside(b,g))return false;
 return !g.obstacles.some(o=>{
  let lo=0,hi=1;
  for(const [s,d,min,max] of [[a.x,b.x-a.x,o.x-R,o.x+o.w+R],[a.y,b.y-a.y,o.y-R,o.y+o.h+R]]){
   if(d===0){if(s<min||s>max)return false;}
   else{const t=(min-s)/d,u=(max-s)/d;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));if(lo>hi)return false;}
  }return true;
 });
}
/** Bounded, cached four-neighbour grid; exact endpoint segments are checked. */
class VenueRoutes {
 private size:number; private cols:number; private rows:number;
 private points:Point[]; private free:boolean[]; private edges=new Map<number,number[]>();
 constructor(private g:VenueGeometry, fine=false){
  this.size=fine?Math.max(.25,Math.sqrt(g.width*g.height/60000),g.width/350,g.height/350):Math.max(.5,Math.sqrt(g.width*g.height/16000),g.width/200,g.height/200);
  this.cols=Math.ceil(g.width/this.size);this.rows=Math.ceil(g.height/this.size);
  this.points=Array.from({length:this.cols*this.rows},(_,i)=>({x:Math.min(g.width-R,(i%this.cols+.5)*this.size),y:Math.min(g.height-R,(Math.floor(i/this.cols)+.5)*this.size)}));
  this.free=this.points.map(p=>inside(p,g));
 }
 private near(p:Point){
  const x=Math.floor(p.x/this.size),y=Math.floor(p.y/this.size),result:number[]=[];
  for(let j=Math.max(0,y-2);j<=Math.min(this.rows-1,y+2);j++)for(let i=Math.max(0,x-2);i<=Math.min(this.cols-1,x+2);i++){
   const n=j*this.cols+i;if(this.free[n]&&clearSegment(p,this.points[n],this.g))result.push(n);
  }
  return result.sort((a,b)=>dist(p,this.points[a])-dist(p,this.points[b]));
 }
 private neighbors(n:number){
  const cached=this.edges.get(n);if(cached)return cached;
  const x=n%this.cols,y=Math.floor(n/this.cols),result:number[]=[];
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const i=x+dx,j=y+dy;if(i<0||j<0||i>=this.cols||j>=this.rows)continue;
   const k=j*this.cols+i;if(this.free[k]&&clearSegment(this.points[n],this.points[k],this.g))result.push(k);
  }
  this.edges.set(n,result);return result;
 }
 route(a:Point,b:Point):Point[]|null{
  if(clearSegment(a,b,this.g))return [b];
  const starts=this.near(a),ends=new Set(this.near(b));if(!starts.length||!ends.size)return null;
  const queue=[...starts],parent=new Map<number,number>();for(const i of starts)parent.set(i,-1);
  for(let i=0;i<queue.length;i++){
   const n=queue[i];if(ends.has(n)){
    const path=[b];let cur=n;while(cur!==-1){path.push(this.points[cur]);cur=parent.get(cur)!;}
    const raw=path.reverse();const smooth:Point[]=[];let anchor=a;
    for(let j=0;j<raw.length;){let next=j;while(next+1<raw.length&&clearSegment(anchor,raw[next+1],this.g))next++;smooth.push(raw[next]);anchor=raw[next];j=next+1;}
    return smooth;
   }
   for(const k of this.neighbors(n))if(!parent.has(k)){parent.set(k,n);queue.push(k);}
  }return null;
 }
}

export type Config={seed:number,arrivalRate:number,maxCrowd:number,gateRates:[number,number],speed:number};
export const defaults:Config={seed:42,arrivalRate:5,maxCrowd:350,gateRates:[1,1],speed:1.4};
export type Agent={id:number,p:Point,path:Point[],gate:number,speed:number,actual:number,queued:boolean,spawnTick?:number};
export const ROUTE_POLICIES = ["uniform","capacity-weighted","least-delay"] as const;
export type RoutePolicy = typeof ROUTE_POLICIES[number];
export type EngineCheckpoint = {
 version:1; config:Config; geometry:VenueGeometry; policy:RoutePolicy;
 agents:Agent[]; queues:number[][]; arrivals:number; departures:number; gateDepartures:number[];
 tick:number; rng:number; demand:number; credit:number[]; entryDemand:number[]; offered:number;
};
export class Engine{
 agents:Agent[]=[]; queues:number[][]=[[],[]]; arrivals=0; departures=0; gateDepartures=[0,0]; tick=0; private rng:number;private demand=0;private credit=[0,0];private routes=new Map<string,Point[]>();
 policy:RoutePolicy='uniform'; offered=0;
 private entryDemand:number[]=[]; private venueRoutes: {gate:number,path:Point[]}[][]=[];
 constructor(public config:Config={...defaults,gateRates:[...defaults.gateRates]}, public readonly geometry?:VenueGeometry){
  this.rng=config.seed>>>0;
  if(geometry){
   const {width,height,entrances,exits,obstacles}=geometry;
   if(!Number.isFinite(width)||!Number.isFinite(height)||width<=2*R||height<=2*R||width>1000||height>1000)throw Error("Venue dimensions must be between 0.48 and 1000 metres.");
   if(!entrances.length||!exits.length)throw Error("Add at least one entrance and one exit in Venue Studio.");
   if(entrances.length>16||exits.length>16||obstacles.length>200)throw Error("Prototype limit: 16 entrances, 16 exits and 200 obstacles.");
   if(!entrances.some(g=>g.rate>0))throw Error("Set a positive arrival rate on an entrance in Venue Studio.");
   if(![...entrances,...exits].every(g=>Number.isFinite(g.rate)&&g.rate>=0&&inside(g.point,geometry)))throw Error("Gate centres must be clear of obstacles and inside the venue, with nonnegative rates.");
   if(entrances.some(g=>g.rate>100)||exits.some(g=>g.rate>10))throw Error("Prototype rate limit: 6000 arrivals/min and 600 exits/min per gate.");
   this.queues=exits.map(()=>[]);this.credit=exits.map(()=>0);this.gateDepartures=exits.map(()=>0);
   this.entryDemand=entrances.map(()=>0);
   const planner=new VenueRoutes(geometry);
   let fine:VenueRoutes|undefined;
   this.venueRoutes=entrances.map(entry=>{
    if(entry.rate===0)return [];
    const collect=(p:VenueRoutes)=>exits.flatMap((exit,gate)=>{
     const path=p.route(entry.point,exit.point);return path?[{gate,path}]:[];
    });
    let routes=collect(planner);
    if(!routes.length){fine??=new VenueRoutes(geometry,true);routes=collect(fine);}
    if(!routes.length)throw Error(`${entry.name??entry.id} has no navigable route to any exit. Leave a continuous gap between solid obstacles and check gate placement.`);
    return routes;
   });
  }
 }
 private canMove(a:Point,b:Point){return this.geometry?clearSegment(a,b,this.geometry):segment(a,b);}
 /** Clone all mutable simulation state; route caches are deterministic derived data. */
 checkpoint():EngineCheckpoint {
  if(!this.geometry)throw Error("Checkpoints require saved venue geometry.");
  return structuredClone<EngineCheckpoint>({version:1,config:this.config,geometry:this.geometry,policy:this.policy,agents:this.agents,queues:this.queues,arrivals:this.arrivals,departures:this.departures,gateDepartures:this.gateDepartures,tick:this.tick,rng:this.rng,demand:this.demand,credit:this.credit,entryDemand:this.entryDemand,offered:this.offered});
 }
 static fromCheckpoint(source:EngineCheckpoint):Engine {
  const c=structuredClone(source);
  if(c.version!==1)throw Error("Unsupported checkpoint version.");
  const e=new Engine(c.config,c.geometry);
  e.policy=c.policy;e.agents=c.agents;e.queues=c.queues;e.arrivals=c.arrivals;e.departures=c.departures;e.gateDepartures=c.gateDepartures;
  e.tick=c.tick;e.rng=c.rng;e.demand=c.demand;e.credit=c.credit;e.entryDemand=c.entryDemand;e.offered=c.offered;
  return e;
 }
 setPolicy(policy:RoutePolicy){
  if(!ROUTE_POLICIES.includes(policy))throw Error("Unknown route policy.");
  this.policy=policy;
 }
 private chooseRoute(index:number,draw:number){
  const g=this.geometry!,routes=this.venueRoutes[index];
  if(this.policy==="uniform")return routes[Math.floor(draw*routes.length)];
  const open=routes.filter(r=>g.exits[r.gate].rate>0);
  if(!open.length)return routes[Math.floor(draw*routes.length)];
  if(this.policy==="capacity-weighted"){
   const total=open.reduce((n,r)=>n+g.exits[r.gate].rate,0);
   let ticket=draw*total;
   for(const r of open){ticket-=g.exits[r.gate].rate;if(ticket<0)return r;}
   return open[open.length-1];
  }
  const assigned=g.exits.map((_,i)=>this.agents.filter(a=>a.gate===i).length);
  const cost=(r:typeof routes[number])=>{
   let distance=0,prev=g.entrances[index].point;
   for(const p of r.path){distance+=dist(prev,p);prev=p;}
   const exit=g.exits[r.gate],load=assigned[r.gate];
   return distance/Math.max(.1,this.config.speed)+(load+1)/exit.rate+
    (exit.capacity&&exit.capacity>0?Math.max(0,load-exit.capacity)/exit.rate:0);
  };
  const ranked=open.map(r=>({r,c:cost(r)})).sort((a,b)=>a.c-b.c||a.r.gate-b.r.gate);
  const ties=ranked.filter(x=>Math.abs(x.c-ranked[0].c)<1e-9);
  return ties[Math.floor(draw*ties.length)].r;
 }
 private spawnAt(index:number,routeDraw:number,speedDraw:number){
  const g=this.geometry!,p={...g.entrances[index].point},routes=this.venueRoutes[index];
  if(!routes.length||this.agents.some(a=>dist(a.p,p)<R*2))return false;
  const {gate,path}=this.chooseRoute(index,routeDraw);
  this.agents.push({id:++this.arrivals,p,path:[...path],gate,speed:this.config.speed*(.8+.4*speedDraw),actual:0,queued:false,spawnTick:this.tick});return true;
 }
 random(){this.rng=(Math.imul(1664525,this.rng)+1013904223)>>>0;return this.rng/4294967296;}
 spawn(){const p={x:1.5,y:2.5+Math.floor(this.random()*35)};if(this.agents.some(a=>dist(a.p,p)<R*2))return false;const gate=this.random()<.5?0:1;const via={x:18.5,y:this.random()<.5?6.5:25.5};const target={x:56.5,y:gates[gate].y};const key=`${p.y}/${via.y}/${gate}`;let path=this.routes.get(key);if(!path){path=[...astar(p,via),...astar(via,target)];this.routes.set(key,path);}this.agents.push({id:++this.arrivals,p,path:[...path],gate,speed:this.config.speed*(.8+.4*this.random()),actual:0,queued:false});return true;}
 step(allowArrivals=true){this.tick++;if(this.geometry){if(allowArrivals)for(let i=0;i<this.geometry.entrances.length;i++){this.entryDemand[i]+=this.geometry.entrances[i].rate*DT;while(this.entryDemand[i]+1e-9>=1){this.entryDemand[i]=Math.max(0,this.entryDemand[i]-1);// Consume the same two draws for every offered arrival, even when admission fails.
 this.offered++;const routeDraw=this.random(),speedDraw=this.random();if(this.agents.length<this.config.maxCrowd)this.spawnAt(i,routeDraw,speedDraw);}}}else{this.demand+=Math.max(0,this.config.arrivalRate)*DT;while(this.demand>=1){this.demand--;if(this.agents.length<this.config.maxCrowd)this.spawn();}}
 const bins=new Map<string,Agent[]>();const key=(x:number,y:number)=>`${x},${y}`;for(const a of this.agents){const k=key(Math.floor(a.p.x),Math.floor(a.p.y));const b=bins.get(k)??[];b.push(a);bins.set(k,b);}
 for(const a of this.agents){a.actual=0;if(a.queued)continue;while(a.path.length&&dist(a.p,a.path[0])<(this.geometry ? .03 : .12))a.path.shift();if(!a.path.length){a.queued=true;this.queues[a.gate].push(a.id);continue;}const t=a.path[0],d=dist(a.p,t);let vx=(t.x-a.p.x)/d,vy=(t.y-a.p.y)/d;for(let x=Math.floor(a.p.x)-1;x<=Math.floor(a.p.x)+1;x++)for(let y=Math.floor(a.p.y)-1;y<=Math.floor(a.p.y)+1;y++)for(const b of bins.get(key(x,y))??[]){if(a===b)continue;const r=dist(a.p,b.p);if(r>0&&r<.8){const f=(.8-r)*1.2/r;vx+=(a.p.x-b.p.x)*f;vy+=(a.p.y-b.p.y)*f;}}const scale=Math.min(a.speed*DT,d)/Math.max(1,Math.hypot(vx,vy));let q={x:a.p.x+vx*scale,y:a.p.y+vy*scale};if(this.geometry&&d<=a.speed*DT&&this.canMove(a.p,t))q={...t};else if(!this.canMove(a.p,q)||(this.geometry&&(!this.canMove(q,t)||vx*(t.x-a.p.x)+vy*(t.y-a.p.y)<=0)))q={x:a.p.x+(t.x-a.p.x)/d*Math.min(d,a.speed*DT),y:a.p.y+(t.y-a.p.y)/d*Math.min(d,a.speed*DT)};if(this.canMove(a.p,q)){a.actual=dist(a.p,q)/DT;a.p=q;}}
 // FIFO service: only the head can approach the physical gate; no stored idle capacity.
 const exited=new Set<number>();for(let i=0;i<this.queues.length;i++){const gate=this.geometry?.exits[i].point??gates[i];const queue=this.queues[i];if(!queue.length){this.credit[i]=0;continue;}const head=this.agents.find(a=>a.id===queue[0])!;const d=dist(head.p,gate);if(d>.03){const s=Math.min(d,head.speed*DT);const q={x:head.p.x+(gate.x-head.p.x)*s/d,y:head.p.y+(gate.y-head.p.y)*s/d};if(this.canMove(head.p,q)){head.p=q;head.actual=s/DT;}}else{this.credit[i]+=Math.max(0,this.geometry?.exits[i].rate??this.config.gateRates[i])*DT;if(this.credit[i]+1e-9>=1){this.credit[i]-=1;exited.add(queue.shift()!);this.departures++;this.gateDepartures[i]++;}}}this.agents=this.agents.filter(a=>!exited.has(a.id));}
 metrics(){return {time:this.tick*DT,arrivals:this.arrivals,departures:this.departures,occupancy:this.agents.length,queues:this.queues.map(q=>q.length),gateDepartures:[...this.gateDepartures],averageSpeed:this.agents.reduce((s,a)=>s+a.actual,0)/Math.max(1,this.agents.length),zones:this.geometry?[]:zones.map(z=>{const occupancy=this.agents.filter(a=>a.p.x>=z.x&&a.p.x<z.x+z.w).length;const area=z.w*z.h-obstacles.reduce((s,o)=>s+Math.max(0,Math.min(z.x+z.w,o.x+o.w)-Math.max(z.x,o.x))*o.h,0);return {name:z.name,occupancy,density:occupancy/area};})};}
}
