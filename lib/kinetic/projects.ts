import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Project } from "./venue";
import { mapProject, projectFields } from "./project-mapping";
import { z } from "zod";

export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/auth/login");
  return { supabase, user: data.user };
}

export class VenueQueryError extends Error {}

export async function listProjects(): Promise<Project[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("venues").select(projectFields).eq("created_by", user.id).order("updated_at", { ascending: false });
  if (error) {
    console.error("KINETIC venues query:", error.code, error.message);
    throw new VenueQueryError("Unable to load venues. Check the existing database schema and grants.");
  }
  return (data ?? []).map(mapProject);
}

export async function findProject(id: string): Promise<Project | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("venues").select(projectFields).eq("created_by", user.id).eq("id", id).maybeSingle();
  if (error) {
    console.error("KINETIC venue query:", error.code, error.message);
    throw new Error("Unable to load venue.");
  }
  return data ? mapProject(data) : null;
}
