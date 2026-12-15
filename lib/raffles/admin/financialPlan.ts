import {createClient} from "@supabase/supabase-js"
import {NextResponse} from "next/server"
import {configuredFees} from "../payku/transaction"
import {getFinancialSettings} from "../commercial/getFinancialSettings"
import {forecast, type Inputs} from "./profitability"

const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!).schema("raffles")

async function basis(id:string){
  const [raffle,settings,stats,stock]=await Promise.all([
    db.from("raffles").select("ticket_price_clp,status").eq("id",id).single(),
    getFinancialSettings(),
    db.rpc("admin_metrics_v1",{p_raffle:id,p_scope:"sales"}),
    db.from("ticket_inventory").select("id",{head:true,count:"exact"}).eq("raffle_id",id).eq("status","available")
  ])
  if(raffle.error||stats.error||!stats.data||stock.error) throw Error("plan_basis_failed")
  return {price:Number(raffle.data.ticket_price_clp),status:raffle.data.status,available:stock.count,
    rates:configuredFees(),vat:settings.vatPercent,sales:stats.data}
}
export async function readPlan(id:string){
  const [base,plan,extras]=await Promise.all([
    basis(id),
    db.from("raffle_financial_plans").select("*").eq("raffle_id",id).maybeSingle(),
    db.from("financial_extra_prizes").select("id,name,cost").eq("raffle_id",id).eq("active",true).order("created_at")
  ])
  if(plan.error||extras.error) throw Error("plan_read_failed")
  const f=plan.data ? forecast(plan.data as Inputs,base.sales):null
  return {...base,plan:plan.data,exists:!!plan.data,...f,revenue:base.sales.revenue,soldTickets:base.sales.tickets,
    scenarios:extras.data.map(e=>({...e,possible:!!f && f.extraPrizeCapacity>=Number(e.cost)}))}
}

export async function savePlan(id:string,body:any){
  const base=await basis(id)
  const p:Inputs={
    prize_cost:body.prize_cost,fixed_costs:body.fixed_costs,target_profit:body.target_profit,
    ticket_price:body.ticket_price,marketing_percent:body.marketing_percent,
    marketing_spent:body.marketing_spent ?? null,influencer_percent:body.influencer_percent,
    flow_percent:body.flow_percent,iva_percent:base.vat,reserve_percent:body.reserve_percent ?? 0
  }
  if(!Object.values(base.rates).includes(p.flow_percent)||p.ticket_price>base.price)
    return NextResponse.json({error:"Revisa el precio y la tarifa de Payku."},{status:400})
  let f
  try { f=forecast(p,base.sales) }
  catch { return NextResponse.json({error:"Revisa los costos y la meta del plan."},{status:400}) }
  const {error}=await db.from("raffle_financial_plans").upsert({
    raffle_id:id,...p,required_revenue:f.requiredRevenue,minimum_tickets:f.minimumTickets,
    break_even_tickets:f.breakEvenTickets,updated_at:new Date().toISOString()
  },{onConflict:"raffle_id"})
  if(error) throw Error("plan_save_failed")
  return NextResponse.json({ok:true,success:true,plan:p})
}
