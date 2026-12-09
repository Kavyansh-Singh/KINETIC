"use client";

import { useEffect, useRef, useState } from "react";
import { Stage, Layer, Group, Rect, Text, Line, Transformer, Shape } from "react-konva";
import type Konva from "konva";
import { useStore } from "zustand";
import type { EditorStore } from "@/lib/kinetic/editor/store";
import { GRID_METERS, MIN_SIZE_METERS, moveZone } from "@/lib/kinetic/editor/geometry";
import type { Zone, ZoneKind } from "@/lib/kinetic/venue";

import type { NavigationGrid } from "@/lib/kinetic/simulation/navigation-grid";

const colors: Record<ZoneKind, string> = {
  stage: "#a78bfa", "food-stall": "#fbbf24", entry: "#22d3ee", exit: "#34d399",
  wall: "#94a3b8", seating: "#60a5fa", washroom: "#f472b6",
  walkway: "#64748b", amenity: "#fbbf24", assembly: "#60a5fa",
};

export default function VenueCanvas({ store, navigationGrid }: { store: EditorStore; navigationGrid: NavigationGrid | null }) {
  const host = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, Konva.Group>());
  const transformer = useRef<Konva.Transformer>(null);
  const [available, setAvailable] = useState(0);
  const venue = useStore(store, s => s.venue);
  const selectedId = useStore(store, s => s.selectedId);
  const selected = venue.zones.find(z => z.id === selectedId);
  const scale = Math.min(Math.max(available, 440) / venue.widthMeters, 620 / venue.heightMeters);
  const width = venue.widthMeters * scale;
  const height = venue.heightMeters * scale;
  // Grid is visually coarsened at low zoom; snapping always remains 0.5 metres.
  const step = GRID_METERS * Math.max(1, Math.ceil(8 / (scale * GRID_METERS)), Math.ceil(Math.max(venue.widthMeters, venue.heightMeters) / (GRID_METERS * 300)));
  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver(entries => setAvailable(entries[0].contentRect.width));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const node = selectedId ? nodes.current.get(selectedId) : undefined;
    transformer.current?.nodes(node ? [node] : []);
    transformer.current?.forceUpdate();
    transformer.current?.getLayer()?.batchDraw();
  }, [selectedId, venue, scale]);
  const select = (id: string | null) => store.getState().select(id);
  const direction = (zone: Zone): number[] => {
    const x = zone.widthMeters / 2;
    const y = zone.heightMeters / 2;
    const length = Math.min(x, y) * 0.75;
    const r = zone.rotationDegrees * Math.PI / 180;
    return [x, y, x + Math.cos(r) * length, y + Math.sin(r) * length];
  };
  return <div ref={host} className="min-w-0 overflow-x-auto rounded-lg border border-slate-700 bg-[#080d16]">
    <div className="mx-auto w-fit" style={{ minWidth: width }}>
      <Stage width={width} height={height} scaleX={scale} scaleY={scale}
        onMouseDown={e => { if (e.target === e.target.getStage()) select(null); }}
        onTouchStart={e => { if (e.target === e.target.getStage()) select(null); }}>
        <Layer listening={false}>
          <Rect width={venue.widthMeters} height={venue.heightMeters} fill="#101c2b" />
          {Array.from({ length: Math.floor(venue.widthMeters / step) + 1 }, (_, i) => <Line key={"x" + i} points={[i * step, 0, i * step, venue.heightMeters]} stroke="#24354a" strokeWidth={0.7 / scale} />)}
          {Array.from({ length: Math.floor(venue.heightMeters / step) + 1 }, (_, i) => <Line key={"y" + i} points={[0, i * step, venue.widthMeters, i * step]} stroke="#24354a" strokeWidth={0.7 / scale} />)}
          {venue.connections.map(edge => {
            const a = venue.zones.find(z => z.id === edge.fromZoneId);
            const b = venue.zones.find(z => z.id === edge.toZoneId);
            if (!a || !b) return null;
            return <Line key={edge.id} points={[a.position.x + a.widthMeters / 2, a.position.y + a.heightMeters / 2, b.position.x + b.widthMeters / 2, b.position.y + b.heightMeters / 2]} stroke="#94a3b8" strokeWidth={1.5 / scale} dash={[5 / scale, 4 / scale]} />;
          })}
        </Layer>
        <Layer>
          {venue.zones.map(zone => {
            const color = colors[zone.kind];
            return <Group key={zone.id} ref={node => { if (node) nodes.current.set(zone.id, node); else nodes.current.delete(zone.id); }}
              x={zone.position.x} y={zone.position.y} draggable
              onMouseDown={() => select(zone.id)} onTouchStart={() => select(zone.id)}
              onDragStart={() => select(zone.id)}
              dragBoundFunc={pos => {
                const next = moveZone(zone, pos.x / scale, pos.y / scale, venue);
                return { x: next.position.x * scale, y: next.position.y * scale };
              }}
              onDragEnd={e => {
                const next = moveZone(zone, e.target.x(), e.target.y(), venue);
                e.target.position(next.position);
                store.getState().move(zone.id, next.position.x, next.position.y);
              }}
              onTransformEnd={e => {
                const node = e.target as Konva.Group;
                const w = zone.widthMeters * node.scaleX();
                const h = zone.heightMeters * node.scaleY();
                node.scale({ x: 1, y: 1 });
                node.position(zone.position);
                store.getState().resize(zone.id, w, h);
                transformer.current?.forceUpdate();
              }}>
              <Rect width={zone.widthMeters} height={zone.heightMeters} fill={color} opacity={zone.kind === "wall" ? 0.7 : 0.22} />
              <Rect width={zone.widthMeters} height={zone.heightMeters} stroke={selectedId === zone.id ? "#f8fafc" : color} strokeWidth={1.3 / scale} listening={false} />
              {Math.min(zone.widthMeters, zone.heightMeters) * scale >= 20 && <Text text={zone.name} width={zone.widthMeters} height={zone.heightMeters} fontSize={Math.min(1.5, zone.heightMeters / 2)} fill="#f1f5f9" align="center" verticalAlign="middle" ellipsis wrap="none" listening={false} />}
              {zone.rotationDegrees !== 0 && <Line points={direction(zone)} stroke="#f8fafc" strokeWidth={1.2 / scale} listening={false} />}
            </Group>;
          })}
          {navigationGrid && <Shape listening={false} sceneFunc={ctx => {
            const g = navigationGrid;
            const paint = (x: number, y: number, color: string) => {
              ctx.fillStyle = color;
              ctx.fillRect(x*g.cellSize,y*g.cellSize,Math.min(g.cellSize,g.widthMeters-x*g.cellSize),Math.min(g.cellSize,g.heightMeters-y*g.cellSize));
            };
            for(let y=0;y<g.height;y++) for(let x=0;x<g.width;x++) paint(x,y,g.blocked[y*g.width+x]?"rgba(239,68,68,0.38)":"rgba(20,184,166,0.16)");
            for(const [map,color] of [[g.entries,"rgba(34,197,94,0.65)"],[g.exits,"rgba(59,130,246,0.65)"],[g.destinations,"rgba(250,204,21,0.65)"]] as const)
              for(const cells of map.values()) for(const p of cells) paint(p.x,p.y,color);
          }} />}
          <Transformer ref={transformer} rotateEnabled={false} flipEnabled={false} keepRatio={false}
            enabledAnchors={["bottom-right"]} anchorSize={12 / scale} borderStroke="#22d3ee" anchorFill="#22d3ee" anchorStroke="#e2e8f0" ignoreStroke
            boundBoxFunc={(oldBox, newBox) => {
              if (!selected) return oldBox;
              const maxW = (venue.widthMeters - selected.position.x) * scale;
              const maxH = (venue.heightMeters - selected.position.y) * scale;
              return { ...oldBox, width: Math.max(Math.min(MIN_SIZE_METERS * scale, maxW), Math.min(maxW, newBox.width)), height: Math.max(Math.min(MIN_SIZE_METERS * scale, maxH), Math.min(maxH, newBox.height)) };
            }} />
        </Layer>
      </Stage>
    </div>
  </div>;
}
