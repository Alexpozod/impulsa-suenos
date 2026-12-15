import { guardRaffleAdminRequest } from "@/lib/raffles/auth/guardRaffleAdminRequest"
import { readPlan, savePlan } from "@/lib/raffles/admin/financialPlan"
import { NextResponse } from "next/server"

export const runtime="nodejs"
type Params={params:Promise<{raffleId:string}>}

export async function GET(req:Request,context:Params){
  const denied=await guardRaffleAdminRequest(req)
  if(denied) return denied
  try {
    return NextResponse.json({ok:true,...await readPlan((await context.params).raffleId)},{headers:{"Cache-Control":"private, no-store"}})
  } catch {
    return NextResponse.json({error:"No se pudo cargar el plan financiero."},{status:500})
  }
}

export async function POST(req:Request,context:Params){
  const denied=await guardRaffleAdminRequest(req)
  if(denied) return denied
  try {
    return await savePlan((await context.params).raffleId,await req.json())
  } catch {
    return NextResponse.json({error:"No se pudo guardar el plan."},{status:500})
  }
}
