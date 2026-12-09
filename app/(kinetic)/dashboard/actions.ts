"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/kinetic/projects";
import { createVenue, venueSchema } from "@/lib/kinetic/venue";

const nameSchema = z.string().trim().min(1).max(80);
const idSchema = z.string().uuid();
function fail() { redirect("/dashboard?error=project"); }
function checkedId(form: FormData) {
  const parsed = idSchema.safeParse(form.get("id"));
  if (!parsed.success) fail();
  return parsed.data!;
}
function checkedName(form: FormData) {
  const parsed = nameSchema.safeParse(form.get("name"));
  if (!parsed.success) fail();
  return parsed.data!;
}

export async function createProject(form: FormData) {
  const { supabase, user } = await requireUser();
  const name = checkedName(form);
  const template = z.enum(["blank", "festival"]).safeParse(form.get("template"));
  if (!template.success) fail();
  const { data, error } = await supabase.from("venues").insert({
    created_by: user.id, name, layout_json: createVenue(template.data!),
  }).select("id").single();
  if (error || !data) fail();
  revalidatePath("/dashboard");
  redirect("/studio/" + data!.id);
}

export async function renameProject(form: FormData) {
  const { supabase, user } = await requireUser();
  const id = checkedId(form);
  const { data, error } = await supabase.from("venues").update({ name: checkedName(form), updated_at: new Date().toISOString() }).eq("created_by", user.id).eq("id", id).select("id").maybeSingle();
  if (error || !data) fail();
  revalidatePath("/dashboard");
  revalidatePath("/studio/" + id);
  redirect("/dashboard");
}

export async function duplicateProject(form: FormData) {
  const { supabase, user } = await requireUser();
  const id = checkedId(form);
  const { data, error } = await supabase.from("venues").select("name,layout_json,venue_type,description").eq("created_by", user.id).eq("id", id).maybeSingle();
  if (error || !data) fail();
  const venue = venueSchema.safeParse(data!.layout_json);
  if (!venue.success) fail();
  const copy = await supabase.from("venues").insert({
    created_by: user.id, name: String(data!.name).slice(0, 73) + " (copy)", layout_json: venue.data!, venue_type: data!.venue_type, description: data!.description,
  }).select("id").single();
  if (copy.error || !copy.data) fail();
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function deleteProject(form: FormData) {
  const { supabase, user } = await requireUser();
  if (form.get("confirm") !== "yes") fail();
  const id = checkedId(form);
  const { data, error } = await supabase.from("venues").delete().eq("created_by", user.id).eq("id", id).select("id").maybeSingle();
  if (error || !data) fail();
  revalidatePath("/dashboard");
  revalidatePath("/studio/" + id);
  redirect("/dashboard");
}
