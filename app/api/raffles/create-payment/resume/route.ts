import {createClient} from "@supabase/supabase-js"
import {createHash} from "node:crypto"
import {readPayment,actionFor} from "@/lib/raffles/payku/pending"
import {verifiedStatus} from "@/lib/raffles/payku/transaction"
import {checkRateLimit} from "@/lib/raffles/security/checkRateLimit"
import {z} from "zod"

const input=z.object({raffle:z.string().uuid(),email:z.string().trim().email()})
export async function POST(req:Request){
 const wait=()=>Response.json({action:"wait"},{status:409})
 try{
  const body=input.safeParse(await req.json())
  if(!body.success||req.headers.get("x-raffles-resume")!=="1")return wait()
  const {raffle,email}=body.data
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY!
  const saved=readPayment(req,raffle,secret,process.env.VERCEL_ENV==="production")
  if(!saved)return wait()
  const limit=await checkRateLimit({key:createHash("sha256").update("resume:"+saved.id).digest("hex"),route:"/api/raffles/create-payment/resume",limit:5,windowMinutes:1})
  if(!limit.allowed)return wait()
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,secret).schema("raffles")
  const {data:o}=await db.from("orders").select("status,total_clp,buyer_email").eq("id",saved.id).eq("raffle_id",raffle).maybeSingle()
  if(!o||o.buyer_email.trim().toLowerCase()!==email.toLowerCase()||Number(o.total_clp)!==saved.amount)return wait()
  const check=()=>Response.json({action:"check",redirect_url:"/raffles/payment/check?provider=payku&order="+encodeURIComponent(saved.id)})
  if(o.status==="paid")return check()
  if(o.status!=="pending")return wait()
  const {data:p}=await db.from("payments").select("provider_payment_id,status,amount_clp").eq("order_id",saved.id).eq("provider","payku").eq("raffle_id",raffle).maybeSingle()
  if(!p||Number(p.amount_clp)!==saved.amount)return wait()
  if(["approved","processing"].includes(p.status))return check()
  if(p.status!=="pending")return wait()
  const result=await verifiedStatus(p.provider_payment_id,saved.id,saved.amount)
  const action=actionFor(result.status,saved.until)
  if(action==="check")return check()
  if(action!=="resume")return wait()
  const [stock,draw]=await Promise.all([
    db.from("ticket_inventory").select("id",{count:"exact",head:true}).eq("order_id",saved.id).eq("raffle_id",raffle).eq("status","reserved").gt("reserved_until",new Date(Date.now()+180000).toISOString()),
    db.from("raffles").select("end_date").eq("id",raffle).eq("status","active").maybeSingle()
  ])
  if(stock.error||stock.count!==saved.qty||!draw.data||Date.parse(draw.data.end_date)<=Date.now())return wait()
  return Response.json({action:"resume",redirect_url:saved.url},{headers:{"Cache-Control":"no-store"}})
 }catch{return wait()}
}
