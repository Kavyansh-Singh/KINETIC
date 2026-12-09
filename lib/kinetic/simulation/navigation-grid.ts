import type { VenueLayout, Rectangle, Vector2, VenueObject } from "../layout/types";
import type { Venue } from "../venue";

export interface Cell { x: number; y: number }
export interface NavigationGrid {
  width: number; height: number; cellSize: number; widthMeters: number; heightMeters: number;
  blocked: Uint8Array; regions: Int32Array; regionCount: number;
  entries: Map<string, Cell[]>; exits: Map<string, Cell[]>; destinations: Map<string, Cell[]>;
  errors: string[]; warnings: string[]; canSimulate: boolean;
}
const positive = (n: number) => Number.isFinite(n) && n > 0;
const distance = (a: Vector2, b: Vector2) => Math.hypot(a.x-b.x,a.y-b.y);
function rectangleDistance(p: Vector2, r: Rectangle) {
  const dx=p.x-r.center.x, dy=p.y-r.center.y, c=Math.cos(r.rotationRadians), s=Math.sin(r.rotationRadians);
  return Math.hypot(Math.max(0,Math.abs(dx*c+dy*s)-r.widthMeters/2),Math.max(0,Math.abs(-dx*s+dy*c)-r.heightMeters/2));
}
function segmentDistance(p: Vector2, a: Vector2, b: Vector2) {
  const x=b.x-a.x,y=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y || 1)));
  return distance(p,{x:a.x+t*x,y:a.y+t*y});
}
export function worldToGrid(g: NavigationGrid,p: Vector2): Cell | null {
  if (!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>=g.widthMeters||p.y>=g.heightMeters) return null;
  return {x:Math.floor(p.x/g.cellSize),y:Math.floor(p.y/g.cellSize)};
}
export function gridToWorld(g: NavigationGrid,p: Cell): Vector2 {
  return {x:(p.x*g.cellSize+Math.min((p.x+1)*g.cellSize,g.widthMeters))/2,y:(p.y*g.cellSize+Math.min((p.y+1)*g.cellSize,g.heightMeters))/2};
}
export function isWalkable(g: NavigationGrid,p: Cell) {
  return Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<g.width&&p.y<g.height&&!g.blocked[p.y*g.width+p.x];
}
export function neighbors(g: NavigationGrid,p: Cell): Cell[] {
  if (!isWalkable(g,p)) return [];
  const result: Cell[]=[];
  for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
    if (!dx&&!dy) continue;
    const q={x:p.x+dx,y:p.y+dy};
    if(isWalkable(g,q)&&(!dx||!dy||(isWalkable(g,{x:q.x,y:p.y})&&isWalkable(g,{x:p.x,y:q.y})))) result.push(q);
  }
  return result;
}
/** Studio dimensions already reflect quarter turns. Never rotate them twice. */
export function venueToLayout(venue: Venue): VenueLayout {
  const objects: VenueObject[]=[];
  for(const z of venue.zones) {
    const area: Rectangle={center:{x:z.position.x+z.widthMeters/2,y:z.position.y+z.heightMeters/2},widthMeters:z.widthMeters,heightMeters:z.heightMeters,rotationRadians:0};
    const base={id:z.id,label:z.name};
    if(z.kind==="entry"||z.kind==="exit") objects.push({...base,kind:z.kind==="entry"?"entrance":"exit",area});
    else if(["wall","stage","food-stall","amenity","washroom","seating"].includes(z.kind)) {
      objects.push({...base,kind:"obstacle",geometry:{kind:"rectangle",rectangle:area}});
      if(z.kind!=="wall") objects.push({...base,id:z.id+":interaction",kind:"destination",area});
    } else if(z.kind==="assembly") objects.push({...base,kind:"destination",area});
  }
  return {schemaVersion:1,id:"studio",name:"Studio venue",widthMeters:venue.widthMeters,heightMeters:venue.heightMeters,objects};
}
export function buildNavigationGrid(layout: VenueLayout, cellSize=0.5, radius=0.25): NavigationGrid {
  const width=Math.ceil(layout.widthMeters/cellSize),height=Math.ceil(layout.heightMeters/cellSize);
  if(!positive(layout.widthMeters)||!positive(layout.heightMeters)||!positive(cellSize)||!Number.isFinite(radius)||radius<0||width*height>500000) throw new RangeError("Invalid navigation dimensions or grid exceeds 500,000 cells");
  const g: NavigationGrid={width,height,cellSize,widthMeters:layout.widthMeters,heightMeters:layout.heightMeters,blocked:new Uint8Array(width*height),regions:new Int32Array(width*height),regionCount:0,entries:new Map(),exits:new Map(),destinations:new Map(),errors:[],warnings:[],canSimulate:false};
  const validPoint=(p: Vector2)=>Number.isFinite(p.x)&&Number.isFinite(p.y);
  const validRect=(r: Rectangle)=>validPoint(r.center)&&positive(r.widthMeters)&&positive(r.heightMeters)&&Number.isFinite(r.rotationRadians);
  const inside=(p: Vector2)=>p.x>=0&&p.y>=0&&p.x<=g.widthMeters&&p.y<=g.heightMeters;
  const rectInside=(r: Rectangle)=>{
    const c=Math.abs(Math.cos(r.rotationRadians)),s=Math.abs(Math.sin(r.rotationRadians));
    const x=(c*r.widthMeters+s*r.heightMeters)/2,y=(s*r.widthMeters+c*r.heightMeters)/2;
    return inside({x:r.center.x-x,y:r.center.y-y})&&inside({x:r.center.x+x,y:r.center.y+y});
  };
  const ids=new Set<string>();
  const valid=layout.objects.filter(o=>{
    let ok=false;
    if(o.kind==="wall") ok=validPoint(o.start)&&validPoint(o.end)&&inside(o.start)&&inside(o.end)&&positive(o.thicknessMeters);
    else if(o.kind==="obstacle") {
      const a=o.geometry;
      ok=a.kind==="rectangle"?validRect(a.rectangle)&&rectInside(a.rectangle):validPoint(a.center)&&positive(a.radiusMeters)&&inside({x:a.center.x-a.radiusMeters,y:a.center.y-a.radiusMeters})&&inside({x:a.center.x+a.radiusMeters,y:a.center.y+a.radiusMeters});
    } else ok=validRect(o.area)&&rectInside(o.area);
    if(!ok||ids.has(o.id)){g.errors.push("Invalid or duplicate object: "+o.label);return false;}
    ids.add(o.id);return true;
  });
  const obstacles=valid.filter(o=>o.kind==="wall"||o.kind==="obstacle");
  // Conservative clearance: the half-cell diagonal covers the whole cell and adjacent segments.
  const margin=radius+cellSize/Math.SQRT2;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const p=gridToWorld(g,{x,y});
    const blocked=p.x<radius||p.y<radius||p.x>g.widthMeters-radius||p.y>g.heightMeters-radius||obstacles.some(o=>{
      if(o.kind==="wall") return segmentDistance(p,o.start,o.end)<=o.thicknessMeters/2+margin;
      if(o.kind!=="obstacle") return false;
      const a=o.geometry;
      return a.kind==="rectangle"?rectangleDistance(p,a.rectangle)<=margin:distance(p,a.center)<=a.radiusMeters+margin;
    });
    g.blocked[y*width+x]=Number(blocked);
  }
  for(let i=0;i<g.blocked.length;i++) {
    if(g.blocked[i]||g.regions[i]) continue;
    const region=++g.regionCount, queue=[i];g.regions[i]=region;
    for(let k=0;k<queue.length;k++) for(const q of neighbors(g,{x:queue[k]%width,y:Math.floor(queue[k]/width)})){
      const j=q.y*width+q.x;if(!g.regions[j]){g.regions[j]=region;queue.push(j);}
    }
  }
  for(const o of valid) {
    if(o.kind==="wall"||o.kind==="obstacle") continue;
    const map=o.kind==="entrance"||o.kind==="spawn-zone"?g.entries:o.kind==="exit"?g.exits:g.destinations;
    const cells: Cell[]=[];
    for(let i=0;i<g.blocked.length;i++) {
      if(g.blocked[i]) continue;
      const q={x:i%width,y:Math.floor(i/width)},d=rectangleDistance(gridToWorld(g,q),o.area);
      if(d<=1e-9||(o.kind==="destination"&&d<=margin+cellSize)) cells.push(q);
    }
    map.set(o.id,cells);
    if(!cells.length) g.errors.push("Blocked or inaccessible: "+o.label);
  }
  const regions=(cells: Cell[])=>new Set(cells.map(p=>g.regions[p.y*width+p.x]));
  const entryRegions=regions([...g.entries.values()].flat()),exitRegions=regions([...g.exits.values()].flat());
  if(!g.entries.size) g.errors.push("Add an entrance or spawn zone.");
  if(!g.exits.size) g.errors.push("Add an exit.");
  for(const [id,cells] of g.entries) if(cells.length&&!cells.some(p=>exitRegions.has(g.regions[p.y*width+p.x]))) g.errors.push("Entrance has no reachable exit: "+id);
  for(const [id,cells] of g.exits) if(cells.length&&!cells.some(p=>entryRegions.has(g.regions[p.y*width+p.x]))) g.errors.push("Exit is unreachable: "+id);
  for(const [id,cells] of g.destinations) if(cells.length&&!cells.some(p=>{const r=g.regions[p.y*width+p.x];return entryRegions.has(r)&&exitRegions.has(r);})) g.errors.push("Destination has no connected entry and exit: "+id);
  if(g.regionCount>1) g.warnings.push(g.regionCount+" disconnected walkable regions.");
  g.canSimulate=g.errors.length===0;
  return g;
}
