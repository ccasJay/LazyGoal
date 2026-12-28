import {useCallback, useEffect, useRef, useState} from "react";
import {supervisionSnapshotBinding} from "../../../../packages/web-contracts/src/index";
import type {SupervisionCommand, SupervisionSnapshot} from "../../../../packages/web-contracts/src/wire";
import {requestJson} from "../api";
import {goConnectionError} from "./EnvironmentRoleFields";

const path="/api/supervision";
const selectionKey="lazygoal.selectedEnvironment";
const valid=(value:unknown): value is SupervisionSnapshot => supervisionSnapshotBinding.read(value,"reject").ok;

export function useSupervisionFeed(){
    const [data,setData]=useState<SupervisionSnapshot>();
    const [selected,setSelected]=useState(()=>{try{return localStorage.getItem(selectionKey)??"";}catch{return "";}});
    const [error,setError]=useState("");
    const [stale,setStale]=useState(true);
    const [saving,setSaving]=useState(false);
    const mounted=useRef(false);
    const generation=useRef(0);
    const reading=useRef<AbortController|null>(null);
    const writing=useRef<number|null>(null);

    const reload=useCallback(async()=>{
        if(!mounted.current || reading.current || writing.current!==null)return;
        const controller=new AbortController();
        reading.current=controller;
        const current=generation.current;
        const timer=setTimeout(()=>controller.abort(),8000);
        try{
            const next=await requestJson(path,valid,controller.signal);
            if(mounted.current && current===generation.current){
                setData(next);
                setStale(false);
            }
        }catch{
            if(mounted.current && current===generation.current)setStale(true);
        }finally{
            clearTimeout(timer);
            if(reading.current===controller)reading.current=null;
        }
    },[]);

    function invalidate(){
        generation.current++;
        reading.current?.abort();
        reading.current=null;
        writing.current=null;
    }
    function select(id:string){
        invalidate();
        setSelected(id);
        try{localStorage.setItem(selectionKey,id);}catch{ /* Selection stays in this window. */ }
        setSaving(false);
        setError("");
        setStale(true);
        void reload();
    }
    useEffect(()=>{
        mounted.current=true;
        void reload();
        const timer=setInterval(()=>void reload(),1500);
        return ()=>{mounted.current=false;invalidate();clearInterval(timer);};
    },[reload]);

    async function save(command:SupervisionCommand){
        if(!mounted.current || stale || writing.current!==null)return;
        invalidate();
        const current=generation.current;
        writing.current=current;
        setSaving(true);
        setError("");
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),30000);
        try{
            const next=await requestJson(path,valid,controller.signal,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(command)});
            if(!mounted.current || current!==generation.current)return;
            setData(next);
            return next;
        }catch(error){
            if(mounted.current && current===generation.current){
                setStale(true);
                setError(error instanceof Error && error.message==="stale_supervision_decision"?"This decision is no longer current. Review the latest card.":
                    error instanceof Error && error.message==="supervision_decision_unavailable"?"This decision is unavailable until execution is reconciled.":
                    error instanceof Error && error.message==="environment_busy"?"Wait for the Assistant and all goals to finish before switching models.":
                    goConnectionError(error)??"The action could not be confirmed. Check the refreshed conversation before trying again.");
            }
        }finally{
            clearTimeout(timer);
            if(mounted.current && current===generation.current){
                writing.current=null;
                setSaving(false);
            }
        }
    }
    return {data,selected,select,save,busy:saving||stale,error,setError,stale,reload};
}
