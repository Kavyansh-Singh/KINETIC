import { runScenario, type ComparisonInput, type ScenarioResult } from "./scenario";
export type ScenarioWorkerResponse = {ok:true;result:ScenarioResult}|{ok:false;message:string};
const worker = self as unknown as {onmessage: ((e:MessageEvent<ComparisonInput>)=>void)|null;postMessage:(data:ScenarioWorkerResponse)=>void};
worker.onmessage = event => {
  try { worker.postMessage({ok:true,result:runScenario(event.data)}); }
  catch(error) { worker.postMessage({ok:false,message:error instanceof Error?error.message:"Scenario failed"}); }
};
