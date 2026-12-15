import {requireAdminAccess} from "@/lib/raffles/admin/requireAdminAccess"
import {db,dispatch} from "@/lib/raffles/recovery/server"
import {z} from "zod"
export async function GET(req:Request){
 if(!(await requireAdminAccess(req)).authorized)return new Response(null,{status:401})
 const {data:report,error}=await db.rpc("journey_report")
 if(error)return new Response(null,{status:503})
 const rows=[]
 const since=new Date(Date.now()-30*86400000).toISOString()
 for(let start=0;;start+=500){
  const result=await db.from("reminder_state").select("id,title,qty,total,activity,sent,state,amount,due,reopened").neq("consent_version","checkout-test-v1").gte("consent_at",since).order("activity",{ascending:false}).order("id").range(start,start+499)
  if(result.error)return new Response(null,{status:503})
  rows.push(...result.data)
  if(result.data.length<500)break
 }
 return Response.json({report,rows},{headers:{"Cache-Control":"private, no-store"}})
}
export async function POST(req:Request){
 if(!(await requireAdminAccess(req)).authorized)return new Response(null,{status:401})
 const x=z.object({id:z.string().uuid()}).safeParse(await req.json().catch(()=>null))
 if(!x.success)return new Response(null,{status:400})
 const ok=await dispatch(x.data.id)
 return Response.json({ok},{status:ok?200:409})
}
