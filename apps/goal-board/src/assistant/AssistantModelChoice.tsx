import React, {useEffect,useState} from "react";
import {browserModelCatalogBinding,browserModelSourcesBinding,type BrowserModelCatalog,type BrowserModelSources} from "../../../../packages/web-contracts/src/index";
import {requestJson} from "../api";
import {projectApiPath} from "../api-connection";
import {openRegisteredProject} from "../desktop-projects";
import {Button} from "../components/ui/button";
import {NativeSelect,NativeSelectOption} from "../components/ui/native-select";

/** 只在用户打开选模器后读取连接目录；不猜第一个连接，也不读取凭据或调用模型生成。 */
export function AssistantModelChoice({id,name,modelId,change}:{id:string;name:string;modelId:string;change:(name:string,modelId:string)=>void}) {
  const [open,setOpen]=useState(false);
  const [sources,setSources]=useState<BrowserModelSources["sources"]>();
  const [catalog,setCatalog]=useState<BrowserModelCatalog>();
  const [error,setError]=useState("");
  useEffect(()=>{
    if(!open) return;
    const stop=new AbortController();
    setError("");setSources(undefined);setCatalog(undefined);
    void (async()=>{
      await openRegisteredProject(id,stop.signal);
      const result=await requestJson(projectApiPath(id,"/models?view=sources"),(v):v is BrowserModelSources=>browserModelSourcesBinding.read(v,"strip").ok,stop.signal);
      if(!stop.signal.aborted) setSources(result.sources.filter(item=>item.name));
    })().catch(c=>{if(!stop.signal.aborted)setError(String(c));});
    return ()=>stop.abort();
  },[id,open]);
  useEffect(()=>{
    if(!open || !name || !sources?.some(s=>s.name===name)) return;
    const stop=new AbortController();setError("");setCatalog(undefined);
    void requestJson(projectApiPath(id,"/models?name="+encodeURIComponent(name)),(v):v is BrowserModelCatalog=>browserModelCatalogBinding.read(v,"strip").ok,stop.signal)
      .then(result=>{if(!stop.signal.aborted && result.name===name)setCatalog(result);})
      .catch(c=>{if(!stop.signal.aborted)setError(String(c));});
    return ()=>stop.abort();
  },[id,open,sources,name]);
  return <div className="grid gap-1">
    <Button variant="outline" size="sm" type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{modelId?name+" / "+modelId:"Choose model"}</Button>
    {open && <>
      {error && <p role="alert">{error}</p>}
      {sources?.length===0 && <p role="status">Add a provider in Settings.</p>}
      {!!sources?.length && <label>Connection<NativeSelect aria-label="Model connection" value={name} onChange={e=>change(e.target.value,"")}>
        <NativeSelectOption value="">Choose connection</NativeSelectOption>
        {sources.map(s=><NativeSelectOption key={s.name} value={s.name}>{s.label}</NativeSelectOption>)}
      </NativeSelect></label>}
      {catalog?.name===name && <label>Model<NativeSelect aria-label="Goal model" value={modelId} onChange={e=>{change(name,e.target.value);if(e.target.value)setOpen(false);}}>
        <NativeSelectOption value="">Choose model</NativeSelectOption>
        {catalog.models.filter(m=>m.selectable).map(m=><NativeSelectOption key={m.id} value={m.id}>{m.displayName}</NativeSelectOption>)}
      </NativeSelect></label>}
    </>}
  </div>;
}
