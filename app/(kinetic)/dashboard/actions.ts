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
  const { data, error } = await supabase.from("projects").insert({
    owner_id: user.id, name, venue: createVenue(template.data!),
  }).select("id").single();
  if (error || !data) fail();
  revalidatePath("/dashboard");
  redirect("/studio/" + data!.id);
}

export async function renameProject(form: FormData) {
  const { supabase, user } = await requireUser();
  const id = checkedId(form);
  const { data, error } = await supabase.from("projects").update({ name: checkedName(form) }).eq("owner_id", user.id).eq("id", id).select("id").maybeSingle();
  if (error || !data) fail();
  revalidatePath("/dashboard");
  revalidatePath("/studio/" + id);
  redirect("/dashboard");
}

export async function duplicateProject(form: FormData) {
  const { supabase, user } = await requireUser();
  const id = checkedId(form);
  const { data, error } = await supabase.from("projects").select("name,venue").eq("owner_id", user.id).eq("id", id).maybeSingle();
  if (error || !data) fail();
  const venue = venueSchema.safeParse(data!.venue);
  if (!venue.success) fail();
  const copy = await supabase.from("projects").insert({
    owner_id: user.id, name: String(data!.name).slice(0, 73) + " (copy)", venue: venue.data!,
  }).select("id").single();
  if (copy.error || !copy.data) fail();
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function deleteProject(form: FormData) {
  const { supabase, user } = await requireUser();
  if (form.get("confirm") !== "yes") fail();
  const id = checkedId(form);
  const { data, error } = await supabase.from("projects").delete().eq("owner_id", user.id).eq("id", id).select("id").maybeSingle();
  if (error || !data) fail();
  revalidatePath("/dashboard");
  revalidatePath("/studio/" + id);
  redirect("/dashboard");
}
