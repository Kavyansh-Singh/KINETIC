"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { venueSchema } from "@/lib/kinetic/venue";
import { revalidatePath } from "next/cache";
import { nextUpdatedAt } from "@/lib/kinetic/project-mapping";

export async function saveVenue(projectId: string, layout: unknown, expectedUpdatedAt: string): Promise<{ ok: true; updatedAt: string } | { ok: false; message: string }> {
  if (!z.string().uuid().safeParse(projectId).success || !z.iso.datetime({ offset: true }).safeParse(expectedUpdatedAt).success) return { ok: false, message: "Invalid project or version." };
  const venue = venueSchema.safeParse(layout);
  if (!venue.success) return { ok: false, message: "Invalid venue geometry or properties." };
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { ok: false, message: "Sign in again before saving." };
  const { data, error } = await supabase.from("venues").update({ layout_json: venue.data, updated_at: nextUpdatedAt(expectedUpdatedAt) })
    .eq("id", projectId).eq("created_by", auth.user.id).eq("updated_at", expectedUpdatedAt)
    .select("updated_at").maybeSingle();
  if (error) {
    console.error("KINETIC venue save:", error.code, error.message);
    return { ok: false, message: "Database save failed. Retry when connected." };
  }
  if (!data) return { ok: false, message: "Project changed in another session or is no longer accessible. Reload before overwriting." };
  revalidatePath("/dashboard");
  revalidatePath("/simulator/" + projectId);
  return { ok: true, updatedAt: data.updated_at as string };
}
