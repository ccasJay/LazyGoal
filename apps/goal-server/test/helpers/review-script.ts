import type {Script} from "./supervision-responses";

export const reviewScript:Script=({tools,prompt,outputs})=>{
    const i=outputs.length;
    if(tools.includes("suggest_goal"))return i?undefined:{name:"suggest_goal",args:{text:"Write a greeting and verify it."}};
    if(tools.includes("delegate")){
        if(prompt.includes("Goal confirmed")){
            if(i<2)return {name:"delegate",args:{instruction:i?"Write companion":"Write greeting",files:[i?"other":"target"]}};
        }else if(prompt.includes("Review ready. Read the review")){
            if(!i)return {name:"read_review",args:{}};
            if(i===1)return {name:"decide_review",args:{accept:outputs[0]!.includes("exit 0")}};
        }else if((prompt.match(/"state":"published"/g)??[]).length===2){
            if(!i)return {name:"integrate",args:{}};
            if(i===1)return {name:"begin_review",args:{}};
        }
    }
    if(tools.includes("edit_files")){
        if(!i){
            const patch=prompt.includes("rework")?"*** Update File: target\n@@\n-wrong\n+hello":
                prompt.includes("companion")?"*** Add File: other\n+ok":"*** Add File: target\n+wrong";
            return {name:"edit_files",args:{patch:"*** Begin Patch\n"+patch+"\n*** End Patch"}};
        }
        if(i===1)return {name:"publish",args:{}};
    }
    if(tools.includes("run_checks") && !i)return {name:"run_checks",args:{}};
    return undefined;
};
