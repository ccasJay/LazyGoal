import {randomUUID} from "node:crypto";

export function dependencies(g,d) {
    const visited=new Set();
    function visit(id) {
        if(id===d.id)throw Error("Dependency cycle");
        if(visited.has(id))return;
        visited.add(id);
        const item=g.delegations.find(x=>x.id===id);
        if(!item)throw Error("Unknown dependency");
        for(const dep of Object.keys(item.requires??{}))visit(dep);
    }
    for(const id of Object.keys(d.requires??{}))visit(id);
    return visited;
}

export function versions(g) {
    if(!g.delegations.length || g.requests?.some(r=>!r.owner))throw Error("Open responsibilities");
    const result=[];
    function append(d) {
        if(result.some(item=>item.id===d.id))return;
        if(d.state!=="published" || !d.version)throw Error("Unpublished work");
        dependencies(g,d);
        for(const [id,version] of Object.entries(d.requires??{})){
            const source=g.delegations.find(x=>x.id===id);
            if(source.version!==version)throw Error("Obsolete dependency");
            append(source);
        }
        result.push({id:d.id,base:d.base,version:d.version});
    }
    for(const d of g.delegations)append(d);
    return result;
}

export function invalidate(g,source){
    g.evidence=[];
    delete g.review;
    delete g.integrated;
    for(const d of g.delegations){
        if(d.id!==source && d.waiting!==source && dependencies(g,d).has(source)){
            d.version="";
            if(!["paused","stopping","cancelled","blocked"].includes(d.state))d.state="stale";
        }
    }
}

export function coordinate(g,t,args,notify) {
    const current=g.delegations.find(x=>x.id===t.delegation);
    const peer=g.delegations.find(x=>x.id===args.target);
    g.requests??=[];
    if(args.action==="list")return {requests:g.requests,workers:g.delegations.map(({id,state,version,instruction})=>({id,state,version,instruction})),inbox:current?.inbox??[]};
    if(args.action==="release" && t.role==="supervisor"){
        const req=g.requests.find(r=>r.id===args.target);
        if(!req || req.owner || !req.invited)throw Error("No invitation");
        req.invited=null;
        req.revision++;
        return req;
    }
    if(!current || current.state!=="running")throw Error("Inactive worker");
    if(args.action==="request"){
        if(!args.text || args.target && (!peer || peer===current))throw Error("Invalid request");
        const req={id:randomUUID(),text:args.text,invited:peer?.id??null,owner:null,revision:1};
        g.requests.push(req);
        if(peer)notify(peer,req);
        return req;
    }
    if(args.action==="claim" || args.action==="decline"){
        const req=g.requests.find(r=>r.id===args.target);
        if(!req || req.revision!==args.revision || req.owner || req.invited && req.invited!==current.id)
            throw Error("Request no longer available");
        if(args.action==="claim")req.owner=current.id;
        else if(req.invited===current.id)req.invited=null;
        else throw Error("No invitation");
        req.revision++;
        return req;
    }
    if(args.action==="broadcast"){
        if(!args.text)throw Error("Empty notice");
        for(const d of g.delegations)if(d!==current)(d.inbox??=[]).push(args.text);
        return "Delivered";
    }
    if(args.action==="subscribe" && peer && peer!==current){
        current.requires??={};
        current.requires[peer.id]=peer.version;
        dependencies(g,current);
        if(!peer.version){
            current.state="waiting-version";
            current.waiting=peer.id;
        }
        return {version:peer.version,state:current.state};
    }
    throw Error("Invalid collaboration action");
}
