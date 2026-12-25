type Item={type?:unknown;name?:unknown;namespace?:unknown;id?:unknown};
type Event={type?:unknown;item?:Item;item_id?:unknown;output_index?:unknown;response?:{model?:unknown;output?:unknown}};
/** 每个 SSE 事件先解析再转发；未登记的工具名或未知的执行事件不能进入 Codex 的分发器。 */
export async function* verifiedResponseStream(body:ReadableStream<Uint8Array>,allowed:ReadonlySet<string>,model:string,onModelOutput?:()=>Promise<void>) {
    const reader=body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
    const calls=new Map<number,{id:string;type:string}>();
    let buffer="",completed=false,outputConfirmed=false;
    function verifyItem(item:Item|undefined){
        if(!item)throw Error("Missing Responses item");
        if(item.type==="message" || item.type==="reasoning")return;
        if((item.type!=="function_call" && item.type!=="custom_tool_call") ||
            item.namespace!=null && item.namespace!=="" || typeof item.name!=="string" || !allowed.has(item.name))throw Error("Unauthorized Responses tool");
    }
    async function inspect(block:string){
        const data=block.split(/\r?\n/).filter(x=>x.startsWith("data:")).map(x=>x.slice(5).trimStart()).join("\n");
        if(!data)return ""; // No unvalidated event or control text is forwarded.
        if(data==="[DONE]" && completed)return "";
        if(completed)throw Error("Event after completion");
        const event=JSON.parse(data) as Event;
        const type=event.type;
        if(typeof type!=="string")throw Error("Invalid Responses event");
        if(type==="response.metadata")return "";
        if(type==="response.created" || type==="response.in_progress" || type==="response.completed"){
            if(!event.response || (event.response.model!=null && event.response.model!==model) || !Array.isArray(event.response.output))throw Error("Responses model or output mismatch");
            event.response.output.forEach(verifyItem);
            completed=type==="response.completed";
        }else if(type==="response.output_item.added" || type==="response.output_item.done"){
            verifyItem(event.item);
            if(typeof event.output_index!=="number" || typeof event.item?.id!=="string")throw Error("Missing item identity");
            if(type==="response.output_item.added")calls.set(event.output_index,{id:event.item.id,type:String(event.item.type)});
            else if(calls.get(event.output_index)?.id!==event.item.id)throw Error("Item identity changed");
        }else if(/^response\.(function_call_arguments|custom_tool_call_input)\.(delta|done)$/.test(type)){
            const known=typeof event.output_index==="number" && calls.get(event.output_index);
            if(!known || known.id!==event.item_id || known.type!==(type.includes("function_call")?"function_call":"custom_tool_call"))throw Error("Unbound tool arguments");
        }else if(!/^response\.(output_text|content_part|reasoning_text|reasoning_summary_text|reasoning_summary_part|refusal)\.(added|delta|done)$/.test(type))throw Error("Unsupported Responses event");
        // 创建流或 HTTP 成功并不代表模型已接收输入。仅在经校验的实际输出到达后确认，
        // 且先记回执再让 Codex 消费输出（避免工具完成 Goal 时将已收到的指导误记为未采用）。
        if(onModelOutput && !outputConfirmed && (type==="response.output_item.done" ||
            type==="response.completed" && Array.isArray(event.response?.output) && event.response.output.length>0)){
            await onModelOutput();
            outputConfirmed=true;
        }
        return "event: "+type+"\ndata: "+JSON.stringify(event)+"\n\n";
    }
    try {
        for(;;){
            const part=await reader.read();buffer+=part.done?decoder.decode():decoder.decode(part.value,{stream:true});
            let match;while((match=/\r?\n\r?\n/.exec(buffer))){
                const raw=buffer.slice(0,match.index);buffer=buffer.slice(match.index+match[0].length);
                if(raw.length>4*1024*1024)throw Error("Responses event too large");
                const checked=await inspect(raw);if(checked)yield checked;
            }
            if(buffer.length>4*1024*1024)throw Error("Responses event too large");
            if(part.done)break;
        }
        if(!completed || buffer.trim())throw Error("Unconfirmed Responses completion");
    } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
}
