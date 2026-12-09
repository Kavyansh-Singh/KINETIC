"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div role="alert" className="rounded-xl border border-slate-700 p-6"><h2 className="font-semibold">Projects unavailable</h2><p className="my-3 text-sm text-slate-400">Check the Supabase connection and apply the project migration before trying again.</p><Button onClick={reset}>Retry</Button></div>;
}
