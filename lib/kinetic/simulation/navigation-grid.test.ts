import { describe, expect, it } from "vitest";
import { buildNavigationGrid, gridToWorld, worldToGrid, neighbors, isWalkable } from "./navigation-grid";
import type { VenueLayout, VenueObject } from "../layout/types";
const rect=(x:number,y:number,w:number,h:number,r=0)=>({center:{x,y},widthMeters:w,heightMeters:h,rotationRadians:r});
const obstacle=(x:number,y:number,w:number,h:number,r=0): VenueObject=>({id:"wall",label:"Wall",kind:"obstacle",geometry:{kind:"rectangle",rectangle:rect(x,y,w,h,r)}});
const layout=(objects: VenueObject[]=[]): VenueLayout=>({schemaVersion:1,id:"test",name:"Test",widthMeters:10,heightMeters:10,objects});
const entry: VenueObject={id:"in",label:"Entry",kind:"entrance",area:rect(1,5,1,2)};
const exit: VenueObject={id:"out",label:"Exit",kind:"exit",area:rect(9,5,1,2)};
describe("navigation grid",()=>{
 it("dimensions and coordinate conversion",()=>{const g=buildNavigationGrid(layout());expect([g.width,g.height]).toEqual([20,20]);expect(worldToGrid(g,gridToWorld(g,{x:3,y:4}))).toEqual({x:3,y:4});expect(worldToGrid(g,{x:10,y:0})).toBeNull();});
 it("rasterizes and regenerates moved obstacles",()=>{const a=buildNavigationGrid(layout([obstacle(3,3,2,2)])),b=buildNavigationGrid(layout([obstacle(7,7,2,2)]));expect(isWalkable(a,{x:6,y:6})).toBe(false);expect(isWalkable(b,{x:6,y:6})).toBe(true);});
 it("respects rotated rectangles",()=>{const a=buildNavigationGrid(layout([obstacle(5,5,6,1,Math.PI/2)]));expect(isWalkable(a,{x:10,y:5})).toBe(false);expect(isWalkable(a,{x:5,y:10})).toBe(true);});
 it("respects radius and bounds",()=>{const g=buildNavigationGrid(layout(),.5,.4);expect(isWalkable(g,{x:0,y:0})).toBe(false);expect(isWalkable(g,{x:-1,y:0})).toBe(false);});
 it("validates gates and connected regions",()=>{expect(buildNavigationGrid(layout([entry,exit])).canSimulate).toBe(true);expect(buildNavigationGrid(layout([entry,exit,obstacle(5,5,1,10)])).canSimulate).toBe(false);expect(buildNavigationGrid(layout([entry,exit,obstacle(1,5,2,3)])).entries.get("in")).toEqual([]);});
 it("creates accessible interaction cells outside obstacles",()=>{const g=buildNavigationGrid(layout([entry,exit,obstacle(5,5,2,2),{id:"dest",label:"Stage",kind:"destination",area:rect(5,5,2,2)}]));const cells=g.destinations.get("dest")!;expect(cells.length).toBeGreaterThan(0);expect(cells.every(p=>isWalkable(g,p))).toBe(true);expect(g.canSimulate).toBe(true);});
 it("prevents diagonal corner cutting",()=>{const g=buildNavigationGrid(layout());g.blocked[1]=1;expect(neighbors(g,{x:0,y:0})).not.toContainEqual({x:1,y:1});});
});
