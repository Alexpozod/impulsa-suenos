import {createClient} from "@supabase/supabase-js"
import {createHash,randomUUID} from "node:crypto"
import {Resend} from "resend"
import {processQuote} from "@/lib/raffles/business/processQuote"
import {checkRateLimit} from "@/lib/raffles/security/checkRateLimit"
import {deliver} from "./mail"

export const secret=process.env.SUPABASE_SERVICE_ROLE_KEY!
export const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,secret).schema("raffles")
export const hash=(s:string)=>createHash("sha256").update(s).digest("hex")
export async function allowed(req:Request,route:string,limit:number){
 const ip=(req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"unknown").split(",")[0]
 return (await checkRateLimit({route:"/api/raffles/"+route,key:hash(route+":"+ip),limit,windowMinutes:1})).allowed
}
export async function quoteCart(raffleId:string,quantity:number,code:string){
 const q=await processQuote({raffleId,quantity,tracking:{commercialCode:code}})
 if(!q.total||q.requestedQuantity!==quantity||code&&!(q.coupon||q.affiliate||q.referral))return null
 const {data,error}=await db.from("raffles").select("unlimited_tickets,start_date,end_date").eq("status","active").eq("id",raffleId).maybeSingle()
 if(error||!data||Date.parse(data.start_date)>Date.now()||Date.parse(data.end_date)<=Date.now())return null
 if(!data.unlimited_tickets){
  const available=await db.from("ticket_inventory").select("status").eq("raffle_id",raffleId).eq("status","available").limit(q.finalQuantity)
  if(available.error||!available.data||available.data.length<q.finalQuantity)return null
 }
 return q
}
export async function dispatch(id:string){
 const now=new Date().toISOString()
 const {data:c}=await db.from("reminder_state").select("*").eq("id",id).eq("state","Abandonado").lte("due",now).maybeSingle()
 if(!c||!process.env.RESEND_API_KEY)return false
 const lease=randomUUID()
 const lock=await db.from("reminder_carts").update({lease,retry_at:new Date(Date.now()+900000).toISOString()}).eq("id",id).eq("sent",c.sent).eq("activity",c.activity).is("stopped",null).or("retry_at.is.null,retry_at.lte."+now).select("id").maybeSingle()
 if(!lock.data)return false
 let ok=false
 try{
   const q=await quoteCart(c.raffle_id,c.qty,"")
   if(q){
    const current=await db.from("reminder_state").select("id").eq("id",id).eq("lease",lease).eq("state","Abandonado").eq("activity",c.activity).maybeSingle()
    if(current.data){
      const client=new Resend(process.env.RESEND_API_KEY)
      ok=await deliver({...c,packTotal:q.total,bonus:q.bonusQuantity},secret,(body,opts)=>client.emails.send(body,opts))
    }else return false
   }
 }catch{}
 const once=c.consent_version==="checkout-test-v1"
 const saved=await db.from("reminder_carts").update(ok?{sent:c.sent+1,last_sent:new Date().toISOString(),retry_at:once?"infinity":null,failures:0}:{failures:once?3:c.failures+1}).eq("id",id).eq("lease",lease)
 return ok&&!saved.error
}
