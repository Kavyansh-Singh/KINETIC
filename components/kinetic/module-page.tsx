import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
export function ModulePage({ title, description }: { title: string; description: string }) {
  return <><div><p className="text-xs uppercase tracking-widest text-cyan-400">KINETIC module</p><h1 className="mt-2 text-3xl font-bold">{title}</h1></div><Card className="space-y-4 border-slate-800 bg-[#0c1420] p-6"><p className="text-slate-300">{description}</p><p className="text-sm text-slate-400">Module scaffold · functionality not connected yet.</p><Button asChild variant="outline"><Link href="/dashboard">Open project workspace</Link></Button></Card></>;
}
