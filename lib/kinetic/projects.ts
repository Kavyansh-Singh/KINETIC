import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { venueSchema, type Project } from "./venue";
import { z } from "zod";

export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/auth/login");
  return { supabase, user: data.user };
}

const rowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  venue: venueSchema,
  updated_at: z.string(),
  simulations: z.array(z.object({ count: z.number().int().nonnegative() })),
});
const fields = "id,name,venue,updated_at,simulations(count)";
function mapProject(value: unknown): Project {
  const row = rowSchema.parse(value);
  return { id: row.id, name: row.name, venue: row.venue, updatedAt: row.updated_at, simulationCount: row.simulations[0]?.count ?? 0 };
}

export async function listProjects(): Promise<Project[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("projects").select(fields).eq("owner_id", user.id).order("updated_at", { ascending: false });
  if (error) throw new Error("Unable to load projects. Check the database migration and connection.");
  return (data ?? []).map(mapProject);
}

export async function findProject(id: string): Promise<Project | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("projects").select(fields).eq("owner_id", user.id).eq("id", id).maybeSingle();
  if (error) throw new Error("Unable to load project.");
  return data ? mapProject(data) : null;
}
