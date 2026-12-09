"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, LayoutDashboard, Map, FlaskConical, Camera, ChartNoAxesCombined, PanelLeftClose, Menu, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Simulator", href: "/simulator", icon: Activity },
  { label: "Venue Builder", href: "/venue-builder", icon: Map },
  { label: "Scenario Lab", href: "/scenario-lab", icon: FlaskConical },
  { label: "Camera Intelligence", href: "/camera-intelligence", icon: Camera },
  { label: "Historical Analytics", href: "/historical-analytics", icon: ChartNoAxesCombined },
];

export function KineticShell({ children, account }: { children: ReactNode; account: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  return <div className="dark min-h-screen bg-[#080d16] text-slate-100">
    <div className="flex min-h-screen">
      {mobileOpen && <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-30 bg-black/60 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-800 bg-[#0c1420] transition-[width,transform] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${collapsed ? "lg:w-20" : "lg:w-64"} ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className={`flex items-center gap-3 px-4 ${collapsed ? "h-28 lg:flex-col lg:justify-center lg:gap-1" : "h-20"}`}>
          <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-cyan-400 text-slate-950"><Activity /></div>
          <div className={collapsed ? "lg:hidden" : ""}><p className="font-bold tracking-[.16em]">KINETIC</p><p className="text-xs text-slate-400">Crowd intelligence</p></div>
          <Button variant="ghost" size="icon" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)} className={collapsed ? "hidden lg:inline-flex" : "ml-auto hidden lg:inline-flex"}><PanelLeftClose /></Button>
        </div>
        <nav aria-label="Main navigation" className="space-y-1 px-3">
          {navigation.map(({ label, href, icon: Icon }) => {
            const active = pathname === href || (href === "/simulator" && (pathname.startsWith("/studio/") || pathname.startsWith("/simulator/")));
            return <Link key={href} href={href} onClick={() => setMobileOpen(false)} title={label} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm ${active ? "bg-cyan-400/10 text-cyan-300" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}><Icon className="size-5 shrink-0" /><span className={collapsed ? "lg:sr-only" : ""}>{label}</span></Link>;
          })}
        </nav>
        <div className="mt-auto border-t border-slate-800 p-4 text-xs text-slate-400"><Radio className="mb-2 size-4 text-cyan-400" /><span className={collapsed ? "lg:sr-only" : ""}>No live feed connected</span></div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex min-h-16 items-center justify-between gap-3 border-b border-slate-800 bg-[#0c1420] px-4 sm:px-6">
          <div className="flex items-center gap-3"><Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu /></Button><span className="text-xs font-semibold uppercase tracking-widest text-slate-400">Operations workspace</span></div>
          <div className="flex min-w-0 items-center gap-2">{account}</div>
        </header>
        <div className="mx-auto max-w-[1680px] space-y-6 p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  </div>;
}
