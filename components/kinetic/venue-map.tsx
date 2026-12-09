import type { Venue, Zone } from "@/lib/kinetic/venue";

const colors: Record<Zone["kind"], string> = {
  entry: "#22d3ee", exit: "#34d399", stage: "#a78bfa",
  walkway: "#64748b", amenity: "#fbbf24", assembly: "#60a5fa",
  "food-stall": "#fbbf24", wall: "#94a3b8", seating: "#60a5fa", washroom: "#f472b6",
};

export function VenueMap({ venue, compact = false }: { venue: Venue; compact?: boolean }) {
  return <svg role="img" aria-label={venue.zones.length ? "Venue layout showing zones and connections" : "Empty venue layout"} viewBox={`0 0 ${venue.widthMeters} ${venue.heightMeters}`} className={`w-full rounded-lg border border-slate-700 bg-[#101c2b] ${compact ? "h-32" : "min-h-48 max-h-[420px]"}`}>
    <rect x="0.6" y="0.6" width={venue.widthMeters - 1.2} height={venue.heightMeters - 1.2} rx="1" fill="none" stroke="#334155" strokeWidth=".6" strokeDasharray="2 1" />
    {venue.connections.map(edge => {
      const a = venue.zones.find(z => z.id === edge.fromZoneId);
      const b = venue.zones.find(z => z.id === edge.toZoneId);
      if (!a || !b) return null;
      return <line key={edge.id} x1={a.position.x + a.widthMeters / 2} y1={a.position.y + a.heightMeters / 2} x2={b.position.x + b.widthMeters / 2} y2={b.position.y + b.heightMeters / 2} stroke="#94a3b8" strokeWidth=".7" strokeDasharray="2 1" />;
    })}
    {venue.zones.map(zone => <g key={zone.id}><rect x={zone.position.x} y={zone.position.y} width={zone.widthMeters} height={zone.heightMeters} rx="1" fill={colors[zone.kind]} fillOpacity=".18" stroke={colors[zone.kind]} strokeWidth=".6" />{!compact && <text x={zone.position.x + zone.widthMeters / 2} y={zone.position.y + zone.heightMeters / 2} fill="#e2e8f0" fontSize="2.3" textAnchor="middle" dominantBaseline="middle">{zone.name}</text>}</g>)}
    {!venue.zones.length && <text x={venue.widthMeters / 2} y={venue.heightMeters / 2} textAnchor="middle" fill="#94a3b8" fontSize="3">Blank venue</text>}
  </svg>;
}
