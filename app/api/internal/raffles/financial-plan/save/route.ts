import { guardRaffleAdminRequest } from "@/lib/raffles/auth/guardRaffleAdminRequest"
import { savePlan } from "@/lib/raffles/admin/financialPlan"
import { NextResponse } from "next/server"

export async function POST(req:Request){
  const denied=await guardRaffleAdminRequest(req)
  if(denied) return denied
  try {
    const body=await req.json()
    if(!body?.raffle_id) return NextResponse.json({error:"raffle_required"},{status:400})
    return await savePlan(body.raffle_id,body)
  } catch {
    return NextResponse.json({error:"No se pudo guardar el plan."},{status:500})
  }
}
