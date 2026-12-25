import {timingSafeEqual} from "node:crypto";
import {homedir} from "node:os";
import {isAbsolute,join} from "node:path";
import {createHttpService, type HttpServiceMiddleware} from "../../../packages/http/src/index";
import {createDesktopCorsMiddleware,readAllowedOrigins} from "./desktop-cors";
import {createSupervisionManagement} from "./supervision/desktop";

export function hasValidBearerToken(header:string|null,expectedToken:string){
    if(!header?.startsWith("Bearer "))return false;
    const provided=Buffer.from(header.slice(7));
    const expected=Buffer.from(expectedToken);
    return provided.length===expected.length && timingSafeEqual(provided,expected);
}

/** 仅提供经桌面令牌认证的监督和登录入口。关闭先停止接单，再等待持有执行租约的回调。 */
export function createDesktopHttpServer(options:{token:string;env?:NodeJS.ProcessEnv;supervisionBinary?:string}){
    if(!options.token)throw Error("Desktop HTTP server requires a non-empty bearer token");
    const env=options.env??process.env;
    const home=env.LAZYGOAL_HOME?.trim() || join(env.HOME?.trim() || homedir(),".lazygoal");
    if(!isAbsolute(home))throw Error("LAZYGOAL_HOME must be absolute");
    const guard:HttpServiceMiddleware=async(ctx,next)=>{
        ctx.header("cache-control","no-store");
        ctx.header("x-content-type-options","nosniff");
        if(!hasValidBearerToken(ctx.req.header("authorization")??null,options.token))return ctx.json({error:"unauthorized"},401);
        await next();
    };
    const supervision=createSupervisionManagement(home,options.supervisionBinary);
    const service=createHttpService({middleware:[createDesktopCorsMiddleware(readAllowedOrigins(env)),guard,supervision.middleware,
        async ctx=>ctx.json({error:"unsupported_desktop_route"},404)]});
    let opening:ReturnType<typeof service.start>|undefined;
    let closing:Promise<void>|undefined;
    async function close(){
        await opening?.catch(()=>{});
        try{await service.close();}finally{await supervision.close();}
    }
    return {
        supervision:supervision.runtime,
        start(port=0){
            if(closing)throw Error("Desktop service closed");
            return opening??=service.start(port);
        },
        close:()=>closing??=close()
    };
}
