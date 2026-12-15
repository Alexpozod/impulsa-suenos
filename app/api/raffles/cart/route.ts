import {z} from "zod"
import {db,hash,allowed,quoteCart,secret} from "@/lib/raffles/recovery/server"
import {verify} from "@/lib/raffles/recovery/mail"
const uuid=z.string().uuid()
const input=z.union([
 z.object({action:z.literal("save"),consent:z.literal(true),key:uuid,email:z.string().trim().toLowerCase().email().max(254),raffle:uuid,qty:z.union([z.literal(1),z.literal(3),z.literal(5)]),revision:z.number().int().positive().max(1000000).optional()}),
 z.object({action:z.literal("cancel"),key:uuid}),
 z.object({action:z.enum(["resume","stop"]),token:z.string().max(120)})
])
export async function POST(req:Request){
 const fail=(status=400)=>Response.json({ok:false},{status})
 try{
 const parsed=input.safeParse(await req.json())
 if(!parsed.success)return fail()
 const x=parsed.data
 if(!await allowed(req,"cart",30))return fail(429)
 const now=new Date().toISOString()
 if(x.action==="cancel"){
  const {error}=await db.rpc("cancel_reminder",{k:hash(x.key)})
  return error?fail(503):Response.json({ok:true})
 }
 if(x.action==="save"){
  const quote=await quoteCart(x.raffle,x.qty,"")
  if(!quote)return fail(422)
  const {error}=await db.rpc("save_reminder_pack",{k:hash(x.key),r:x.raffle,e:x.email,q:x.qty,a:quote.total,rev:x.revision??0})
  return error?fail(503):Response.json({ok:true})
 }
 const id=verify(x.token,secret)
 if(!id)return fail()
 const {data:c}=await db.from("reminder_state").select("*").eq("id",id).maybeSingle()
 if(!c)return fail(410)
 if(x.action==="stop"){
   const {error}=await db.from("reminder_blocks").upsert({email_hash:hash(c.email)})
   return error?fail(503):Response.json({ok:true})
 }
 if(!["Abandonado","Activo","Secuencia completa","Error"].includes(c.state)||!c.sent)return fail(409)
 const q=await quoteCart(c.raffle_id,c.qty,"")
 if(!q)return fail(409)
 const {error}=await db.from("reminder_carts").update({activity:now,reopened:c.reopened||now}).eq("id",id).is("stopped",null)
 return error?fail(503):Response.json({slug:c.slug,qty:c.qty})
 }catch{return fail(422)}
}
