import { Card } from "@/components/ui/card";
import { VenueMap } from "./venue-map";
import { Forecast } from "./forecast";
import type { Venue } from "@/lib/kinetic/venue";

export function CommandCentre({ venue, sample = false }: { venue: Venue; sample?: boolean }) {
  return <section className="space-y-4" aria-label="Command centre">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-semibold">Command centre</h2><p className="text-sm text-slate-400">Crowd monitoring workspace</p></div><span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">Offline · no live telemetry</span></div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{["People on site", "Peak density", "Mean speed", "Active alerts"].map((label) => <Card key={label} className="border-slate-800 bg-[#0c1420] p-4"><p className="text-xs text-slate-400">{label}</p><p className="mt-2 text-2xl font-semibold">—</p><p className="mt-1 text-xs text-slate-500">No live data</p></Card>)}</div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card className="min-w-0 border-slate-800 bg-[#0c1420] p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Simulation canvas</h3><span className="text-xs text-slate-400">{sample ? "Sample festival layout" : "Project layout"} · engine offline</span></div><VenueMap venue={venue} /><p className="mt-3 text-xs text-slate-400">Static preview · dimensions in metres</p></Card>
      <Card className="border-slate-800 bg-[#0c1420] p-5"><h3 className="font-semibold">Zone information</h3><p className="mb-3 mt-1 text-xs text-slate-400">Configured capacity, not measured occupancy</p>{venue.zones.length === 0 ? <p className="text-sm text-slate-400">No zones configured.</p> : <div className="divide-y divide-slate-800">{venue.zones.map(zone => <div key={zone.id} className="flex items-center justify-between gap-2 py-3 text-sm"><div><p>{zone.name}</p><p className="text-xs text-slate-500">{zone.kind}</p></div><span className="text-slate-300">{zone.capacity} capacity</span></div>)}</div>}</Card>
    </div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><Forecast /><Card className="border-slate-800 bg-[#0c1420] p-5"><h3 className="font-semibold">Alert feed</h3><p className="mt-3 rounded-lg border border-dashed border-slate-700 p-4 text-sm text-slate-400">No alert source connected. This does not indicate safe crowd conditions.</p></Card></div>
  </section>;
}
