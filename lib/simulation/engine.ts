export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export const DT = 0.1, W = 60, H = 40, R = 0.24;
export const obstacles: Rect[] = [{x:22,y:10,w:12,h:12},{x:40,y:25,w:8,h:8},{x:8,y:27,w:8,h:7}];
export const zones = [{name:"Entrance",x:0,y:0,w:15,h:40},{name:"Festival plaza",x:15,y:0,w:30,h:40},{name:"Exit concourse",x:45,y:0,w:15,h:40}];
export const gates = [{x:59.5,y:9.5},{x:59.5,y:30.5}];
const dist = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
export function valid(p: Point) {
  return p.x>=R && p.x<=W-R && p.y>=R && p.y<=H-R &&
    !obstacles.some(o=>Math.hypot(Math.max(o.x-p.x,0,p.x-o.x-o.w),Math.max(o.y-p.y,0,p.y-o.y-o.h))<R);
}
export function segment(a: Point,b: Point) {
  if (!valid(a)||!valid(b)) return false;
  return !obstacles.some(o=>{
    let lo=0,hi=1;
    for (const [s,d,min,max] of [[a.x,b.x-a.x,o.x-R,o.x+o.w+R],[a.y,b.y-a.y,o.y-R,o.y+o.h+R]]) {
      if(d===0){if(s<min||s>max)return false;}
      else {const t=(min-s)/d,u=(max-s)/d;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));if(lo>hi)return false;}
    }
    return true;
  });
}
const cell=(p: Point)=>Math.floor(p.y)*W+Math.floor(p.x);
const point=(i:number):Point=>({x:i%W+.5,y:Math.floor(i/W)+.5});
export function astar(a:Point,b:Point):Point[] {
  const start=cell(a),end=cell(b),open=new Set([start]),g=new Map([[start,0]]),parent=new Map<number,number>();
  while(open.size) {
    let cur=-1,best=Infinity;
    for(const i of open) {const f=g.get(i)!+dist(point(i),point(end));if(f<best){best=f;cur=i;}}
    if(cur===end){const path=[b];while(cur!==start){path.push(point(cur));cur=parent.get(cur)!;}return path.reverse();}
    open.delete(cur);const p=point(cur);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const q={x:p.x+dx,y:p.y+dy};
      if(!segment(p,q)) continue;
      const n=cell(q),cost=g.get(cur)!+1;
      if(cost<(g.get(n)??Infinity)){g.set(n,cost);parent.set(n,cur);open.add(n);}
    }
  }
  throw Error("No route");
}
export type Config={seed:number;arrivalRate:number;maxCrowd:number;gateRates:[number,number];speed:number};
export const defaults:Config={seed:42,arrivalRate:5,maxCrowd:350,gateRates:[1,1],speed:1.4};
export type Agent={id:number;p:Point;path:Point[];gate:number;speed:number;actual:number;queued:boolean};
export class Engine {
  agents:Agent[]=[];
  queues:number[][]=[[],[]];
  arrivals=0;departures=0;gateDepartures=[0,0];tick=0;
  private rng:number;private demand=0;private credit=[0,0];private routes=new Map<string,Point[]>();
  constructor(public config:Config={...defaults,gateRates:[...defaults.gateRates]}){this.rng=config.seed>>>0;}
  random(){this.rng=(Math.imul(1664525,this.rng)+1013904223)>>>0;return this.rng/4294967296;}
  spawn(){
    const p={x:1.5,y:2.5+Math.floor(this.random()*35)};
    if(this.agents.some(a=>dist(a.p,p)<R*2))return false;
    const gate=this.random()<.5?0:1,via={x:18.5,y:this.random()<.5?6.5:25.5};
    const target={x:56.5,y:gates[gate].y};
    const key=String(p.y)+"/"+String(via.y)+"/"+String(gate);
    let path=this.routes.get(key);
    if(!path){path=[...astar(p,via),...astar(via,target)];this.routes.set(key,path);}
    this.agents.push({id:++this.arrivals,p,path:[...path],gate,speed:this.config.speed*(.8+.4*this.random()),actual:0,queued:false});
    return true;
  }
  step(){
    this.tick++;
    this.demand+=Math.max(0,this.config.arrivalRate)*DT;
    while(this.demand>=1){this.demand--;if(this.agents.length<this.config.maxCrowd)this.spawn();}
    const bins=new Map<string,Agent[]>();
    const key=(x:number,y:number)=>String(x)+","+String(y);
    for(const a of this.agents){const k=key(Math.floor(a.p.x),Math.floor(a.p.y));const b=bins.get(k)??[];b.push(a);bins.set(k,b);}
    for(const a of this.agents){
      a.actual=0;if(a.queued)continue;
      while(a.path.length&&dist(a.p,a.path[0])<.12)a.path.shift();
      if(!a.path.length){a.queued=true;this.queues[a.gate].push(a.id);continue;}
      const t=a.path[0],d=dist(a.p,t);
      let vx=(t.x-a.p.x)/d,vy=(t.y-a.p.y)/d;
      for(let x=Math.floor(a.p.x)-1;x<=Math.floor(a.p.x)+1;x++)
        for(let y=Math.floor(a.p.y)-1;y<=Math.floor(a.p.y)+1;y++)
          for(const b of bins.get(key(x,y))??[]){
            if(a===b)continue;const r=dist(a.p,b.p);
            if(r>0&&r<.8){const f=(.8-r)*1.2/r;vx+=(a.p.x-b.p.x)*f;vy+=(a.p.y-b.p.y)*f;}
          }
      const scale=Math.min(a.speed*DT,d)/Math.max(1,Math.hypot(vx,vy));
      let q={x:a.p.x+vx*scale,y:a.p.y+vy*scale};
      if(!segment(a.p,q))q={x:a.p.x+(t.x-a.p.x)/d*Math.min(d,a.speed*DT),y:a.p.y+(t.y-a.p.y)/d*Math.min(d,a.speed*DT)};
      if(segment(a.p,q)){a.actual=dist(a.p,q)/DT;a.p=q;}
    }
    const exited=new Set<number>();
    for(let i=0;i<2;i++){
      const queue=this.queues[i];
      if(!queue.length){this.credit[i]=0;continue;}
      const head=this.agents.find(a=>a.id===queue[0])!;
      const d=dist(head.p,gates[i]);
      if(d>.03){
        const s=Math.min(d,head.speed*DT);
        const q={x:head.p.x+(gates[i].x-head.p.x)*s/d,y:head.p.y+(gates[i].y-head.p.y)*s/d};
        if(segment(head.p,q)){head.p=q;head.actual=s/DT;}
      } else {
        this.credit[i]+=Math.max(0,this.config.gateRates[i])*DT;
        if(this.credit[i]+1e-9>=1){this.credit[i]-=1;exited.add(queue.shift()!);this.departures++;this.gateDepartures[i]++;}
      }
    }
    this.agents=this.agents.filter(a=>!exited.has(a.id));
  }
  metrics(){
    return {time:this.tick*DT,arrivals:this.arrivals,departures:this.departures,
      occupancy:this.agents.length,queues:this.queues.map(q=>q.length),
      gateDepartures:[...this.gateDepartures],
      averageSpeed:this.agents.reduce((s,a)=>s+a.actual,0)/Math.max(1,this.agents.length),
      zones:zones.map(z=>{
        const occupancy=this.agents.filter(a=>a.p.x>=z.x&&a.p.x<z.x+z.w).length;
        const area=z.w*z.h-obstacles.reduce((s,o)=>s+Math.max(0,Math.min(z.x+z.w,o.x+o.w)-Math.max(z.x,o.x))*o.h,0);
        return {name:z.name,occupancy,density:occupancy/area};
      })};
  }
}