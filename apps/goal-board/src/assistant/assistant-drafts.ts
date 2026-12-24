type CheckDraft = {criterion:string; executable:string; argumentsText:string};
export type AssistantDraft = {objective: string; criteria: string; budget: string; name:string; modelId:string; requestId: string;
  authorizeChecks:boolean; checks:readonly CheckDraft[]};

/** 当前窗口保存各环境尚未提交的输入。重连后复用幂等键，提交期间开始的新草稿不被迟到的结果清除。 */
export function createAssistantDrafts() {
  const drafts = new Map<string, AssistantDraft>();
  const observations = new Map<string,string>();
  const get = (environmentId: string) => {
    let value = drafts.get(environmentId);
    if (!value) {
      value = {objective:"",criteria:"",budget:"",name:"",modelId:"",authorizeChecks:false,checks:[],requestId:crypto.randomUUID()};
      drafts.set(environmentId,value);
    }
    return value;
  };
  return {
    get,
    observation(environmentId:string,goalId:string,runId:string,generation:string,operationId:string) {
      const key=JSON.stringify([environmentId,goalId,runId,generation,operationId]);
      return {read:()=>observations.get(key)??"",edit:(value:string)=>{if(value) observations.set(key,value);else observations.delete(key);},
        submitted:(value:string)=>{if(observations.get(key)===value) observations.delete(key);}};
    },
    edit(environmentId: string, patch: Partial<Pick<AssistantDraft,"objective"|"criteria"|"budget"|"name"|"modelId"|"authorizeChecks"|"checks">>) {
      drafts.set(environmentId,{...get(environmentId), ...patch, requestId:crypto.randomUUID()});
    },
    submitted(environmentId: string, requestId: string) {
      if (drafts.get(environmentId)?.requestId === requestId) drafts.delete(environmentId);
    },
  };
}
