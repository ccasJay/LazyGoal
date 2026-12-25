import {randomUUID} from "node:crypto";
import {isAbsolute} from "node:path";
import type {SupervisionBrief, SupervisionCommand} from "../../../../packages/web-contracts/src/wire";
import type {SupervisionRuntime} from "./runtime";

export function writableFile(path:string){
    return path.length<=512 && path.split("/").every(part=>
        /^[a-zA-Z0-9_@+-][a-zA-Z0-9_.@+-]*$/.test(part) && !/\.(pem|key|p12|pfx|env)$/i.test(part));
}
const text=(value:string)=>value.trim().length>0 && value.length<=4096 && !value.includes("\0");
function validate(brief:SupervisionBrief){
    if(!text(brief.objective) || !Number.isSafeInteger(brief.maxTurns) || brief.maxTurns<1 ||
        !brief.files.length || brief.files.length>64 || !brief.files.every(writableFile) ||
        !brief.checks.length || brief.checks.length>32 || JSON.stringify(brief).length>16000 ||
        !brief.checks.every(c=>text(c.criterion) && text(c.executable) && isAbsolute(c.executable) &&
            c.args.length<=128 && c.args.every(a=>!a.includes("\0"))))throw Error("Invalid goal or check authorization");
}

export function assistant(runtime:SupervisionRuntime){
    runtime.registerOperations("assistant",[{
        name:"suggest_goal",description:"Summarize the objective and acceptance criteria for the user. Do not authorize execution.",
        inputSchema:{type:"object",properties:{text:{type:"string"}},required:["text"],additionalProperties:false},
        async perform({args,identity,threadId,turnId}){
            if(!args || typeof args!=="object" || Object.keys(args).length!==1 || !("text" in args) ||
                typeof args.text!=="string" || !text(args.text))throw Error("Invalid suggestion");
            await runtime.db.request("writer","assistantReply",{identity,threadId,turnId,text:args.text,revision:Number(identity.generation)});
            return "Suggestion saved";
        }
    }]);
    return async (command:Exclude<Extract<SupervisionCommand,{environmentId:string}>,{kind:"control"}>)=>{
        if(!Number.isSafeInteger(command.revision) || command.revision<0)throw Error("Invalid revision");
        if(command.kind==="ask"){
            if(!text(command.message))throw Error("Invalid message");
            const context=await runtime.db.request<{revision:number}>("writer","deskCommand",command);
            const attemptId=randomUUID();
            await runtime.submit({key:attemptId,identity:{attemptId,environmentId:command.environmentId,role:"assistant",
                goalId:null,delegationId:null,generation:String(context.revision)},
                prompt:"Call suggest_goal once with a concise proposed objective and criteria. The user must confirm. "+JSON.stringify(context)});
            return;
        }
        if(command.kind==="answer")return runtime.db.request("writer","answer",command);
        validate(command.brief);
        if(command.kind==="confirm" && !/^[a-zA-Z0-9_-]{1,128}$/.test(command.requestId))throw Error("Invalid confirmation");
        await runtime.db.request("writer","deskCommand",command);
    };
}
