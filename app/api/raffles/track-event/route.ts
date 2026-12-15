import {NextResponse} from "next/server"
import {createClient} from "@supabase/supabase-js"
import {createHash} from "node:crypto"
import {z} from "zod"
import {cleanTag,tagKeys} from "@/lib/raffles/analytics/attribution"
import {checkRateLimit} from "@/lib/raffles/security/checkRateLimit"

const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!).schema("raffles")
const view=z.object({
  event_type:z.enum(["page_view","checkout_view","site_view"]),
  visitId:z.string().uuid(),
  visitorId:z.string().uuid().optional(),
  raffle_slug:z.string().min(1).max(180).optional()
})
export async function POST(req:Request){
  try {
    const body=await req.json().catch(()=>null)
    const input=view.safeParse(body)
    if(!input.success)return NextResponse.json({ok:false},{status:400})
    const {event_type,visitId,raffle_slug}=input.data
    const ip=(req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"unknown").split(",")[0]
    const limit=await checkRateLimit({route:"/api/raffles/track-event",key:createHash("sha256").update("visit:"+ip).digest("hex"),limit:120,windowMinutes:1})
    if(!limit.allowed)return NextResponse.json({ok:false},{status:429})
    let raffle_id:string|null=null
    if(event_type!=="site_view"){
      if(!raffle_slug)return NextResponse.json({ok:false},{status:400})
      const {data:raffle,error}=await db.from("raffles").select("id").eq("slug",raffle_slug).in("status",["active","paused","ended","completed"]).maybeSingle()
      if(error)throw error
      if(!raffle)return NextResponse.json({ok:false},{status:404})
      raffle_id=raffle.id
    }
    const browser=input.data.visitorId?createHash("sha256").update("raffles:"+input.data.visitorId).digest("hex"):undefined
    const tags=Object.fromEntries(tagKeys.map(k=>[k,cleanTag(body[k])]))
    const saved=await db.from("analytics_events").insert({
      event_type,raffle_id,source:cleanTag(body.source)||"web",metadata:{visitId,browser,...tags}
    })
    if(saved.error&&saved.error.code!=="23505")throw saved.error
    return NextResponse.json({ok:true})
  }catch{return NextResponse.json({ok:false},{status:503})}
}
