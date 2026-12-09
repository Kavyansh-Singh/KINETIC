"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const policy = z.enum(["uniform","capacity-weighted","least-delay"]);
const weight = z.number().finite().min(0).max(10);
const nonnegative = z.number().finite().min(0).max(1e8);
const metrics = z.object({
  peakOccupancy:nonnegative,queuePersonMinutes:nonnegative,clearanceSeconds:nonnegative.nullable(),
  clearanceRemaining:nonnegative,throughputPerMinute:nonnegative,offered:nonnegative,
  admitted:nonnegative,rejected:nonnegative,transfer:nonnegative
});
const schema = z.object({
  decisionId:z.string().uuid(),projectId:z.string().uuid(),layoutVersion:z.iso.datetime({offset:true}),
  runId:z.string().uuid(),checkpointId:z.string().uuid(),tick:z.number().int().nonnegative(),
  seed:z.number().int(),policy,baselinePolicy:policy,horizonSeconds:z.number().int().min(10).max(300),
  weights:z.object({peakOccupancy:weight,queuePersonMinutes:weight,clearance:weight,throughput:weight,transfer:weight,rejected:weight}),
  score:z.number().min(0).max(1.000001),baselineScore:z.number().min(0).max(1.000001),metrics,baselineMetrics:metrics,
  confirmed:z.literal(true)
}).refine(d=>d.policy!==d.baselinePolicy && Object.values(d.weights).some(w=>w>0));

/** Records a simulation-only operator decision. Existing RLS permits proposed
 * interventions only; we do not bypass the separate operational approval flow. */
export async function recordScenarioDecision(input:unknown):Promise<{ok:true;id:string}|{ok:false;message:string}> {
  const parsed=schema.safeParse(input);
  if(!parsed.success)return {ok:false,message:"Invalid or unconfirmed scenario decision."};
  const d=parsed.data;
  const supabase=await createClient();
  const {data:auth,error:authError}=await supabase.auth.getUser();
  if(authError||!auth.user)return {ok:false,message:"Sign in again before confirming a scenario."};
  const {data:venue,error:venueError}=await supabase.from("venues").select("id")
    .eq("id",d.projectId).eq("created_by",auth.user.id).eq("updated_at",d.layoutVersion).maybeSingle();
  if(venueError||!venue)return {ok:false,message:"Venue changed or is inaccessible. Reload the saved venue and compare again."};
  const parameters={
    schema_version:1,scope:"local_simulation_only",operator_decision:"confirmed",application:"requested",
    run_id:d.runId,checkpoint_id:d.checkpointId,checkpoint_tick:d.tick,seed:d.seed,layout_version:d.layoutVersion,
    policy:d.policy,baseline_policy:d.baselinePolicy,horizon_seconds:d.horizonSeconds,
    weights:d.weights,score:d.score,baseline_score:d.baselineScore,metrics:d.metrics,baseline_metrics:d.baselineMetrics,
    metrics_source:"client_simulation_unverified"
  };
  const {data,error}=await supabase.from("interventions").insert({
    id:d.decisionId,venue_id:d.projectId,created_by:auth.user.id,
    action_type:"scenario_route_allocation",action_parameters:parameters,approval_status:"proposed"
  }).select("id").single();
  if(error||!data){
    // A response may have been lost after an insert. Verify the original decision
    // instead of creating a second record on a retry.
    const {data:prior}=await supabase.from("interventions").select("id,action_parameters,created_by,venue_id")
      .eq("id",d.decisionId).eq("created_by",auth.user.id).eq("venue_id",d.projectId).maybeSingle();
    if(prior?.action_parameters?.checkpoint_id===d.checkpointId&&prior.action_parameters.policy===d.policy&&prior.action_parameters.operator_decision==="confirmed")return {ok:true,id:prior.id};
    console.error("Scenario decision insert:",error?.code,error?.message);
    return {ok:false,message:"Decision could not be recorded in Supabase. Main simulation was not changed. Check intervention grants and RLS."};
  }
  return {ok:true,id:data.id};
}
