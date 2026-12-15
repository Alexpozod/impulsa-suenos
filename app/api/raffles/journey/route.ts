import {z} from "zod"
import {areas} from "@/lib/raffles/analytics/journey"
import {db,allowed} from "@/lib/raffles/recovery/server"
const input=z.object({id:z.string().uuid(),visit:z.string().uuid(),page:z.enum(["Portada","Detalle","Checkout"]),area:z.enum(areas),
 seconds:z.record(z.string(),z.number().int().min(0).max(86400)),depth:z.number().int().min(0).max(100),
 flags:z.array(z.enum(["pack","form","pay"])).max(3),seq:z.number().int().positive().max(100000)})
export async function POST(req:Request){
 const x=input.safeParse(await req.json().catch(()=>null))
 if(!x.success||Object.keys(x.data.seconds).some(k=>!areas.some(a=>a===k)))return new Response(null,{status:400})
 if(!await allowed(req,"journey",120))return new Response(null,{status:429})
 const {error}=await db.rpc("sample_journey",{x:x.data})
 return new Response(null,{status:error?503:204})
}
