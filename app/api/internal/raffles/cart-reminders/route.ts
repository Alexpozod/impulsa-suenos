import {db,dispatch} from "@/lib/raffles/recovery/server"
import {z} from "zod"
export const maxDuration=45
export async function POST(req:Request){
 const input=z.object({nonce:z.string().uuid()}).safeParse(await req.json().catch(()=>null))
 const now=new Date().toISOString()
 if(!input.success||!(await db.from("reminder_jobs").delete().eq("id",input.data.nonce).gt("expires",now).select("id").maybeSingle()).data)return new Response(null,{status:401})
 const {data,error}=await db.from("reminder_state").select("id").eq("state","Abandonado").lte("due",now).order("due").limit(10)
 if(error)return new Response(null,{status:503})
 const sent=await Promise.allSettled(data.map(c=>dispatch(c.id)))
 return Response.json({processed:data.length,sent:sent.filter(x=>x.status==="fulfilled"&&x.value).length})
}
