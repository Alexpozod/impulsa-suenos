import {calculateCommercialNet} from "../commercial/calculateCommercialNet"
import {calculateAffiliateCommission} from "../affiliate/calculateAffiliateCommission"

export type Inputs = {
  prize_cost:number, fixed_costs:number, target_profit:number, ticket_price:number,
  marketing_percent:number, marketing_spent:number|null, influencer_percent:number,
  flow_percent:number, iva_percent:number, reserve_percent:number
}
export type Sales = {
  revenue:number, creatorNet:number, tickets:number, issued:number, payments:number,
  affiliateFees:number, platformFees:number, providerFees:number, ivaFees:number,
  balance:number, ledgerErrors:number, ticketErrors:number, orderErrors:number, feeErrors:number
}

export function forecast(p:Inputs,s:Sales) {
  const money = [p.prize_cost,p.fixed_costs,p.target_profit,p.ticket_price,p.marketing_spent ?? 0]
  const rates = [p.marketing_percent,p.influencer_percent,p.flow_percent,p.iva_percent,p.reserve_percent]
  if (money.some(x=>!Number.isSafeInteger(x)||x<0||x>=1e12) || p.ticket_price===0 ||
      rates.some(x=>!Number.isFinite(x)||x<0||x>100||Number(x.toFixed(2))!==x) || p.reserve_percent>=100)
    throw Error("Revisa los montos en pesos y los porcentajes.")
  // flow_percent is the legacy database column for the selected Payku rate.
  const price=p.ticket_price
  const net=calculateCommercialNet({grossAmount:price,vatPercent:p.iva_percent,gatewayPercent:p.flow_percent})
  const affiliate=calculateAffiliateCommission({amount:net.netCommercialAmount,commissionPercent:p.influencer_percent}).commissionAmount
  // Match processRafflePayment: 10% plus 19% on the platform fee.
  const platform=price*0.10
  const platformVat=platform*0.19
  const marketing=price*p.marketing_percent/100
  const contribution=Number((price-net.gatewayTotalFee-platform-platformVat-affiliate-marketing).toFixed(4))
  if (contribution<=0) throw Error("Los costos variables consumen todo el precio. No hay punto de equilibrio.")
  const fixed=p.prize_cost+p.fixed_costs
  const goal=fixed+p.target_profit/(1-p.reserve_percent/100)
  const count=(amount:number)=>Math.max(0,Math.ceil(amount/contribution-1e-9))
  const breakEvenTickets=count(fixed), minimumTickets=count(goal)
  const requiredRevenue=minimumTickets*price
  const afterReserve=(amount:number)=>amount-Math.max(amount,0)*p.reserve_percent/100
  const actualMarketing=p.marketing_spent ?? s.revenue*p.marketing_percent/100
  // creatorNet already includes actual gateway, platform, VAT on platform and affiliate deductions.
  const earned=s.creatorNet-actualMarketing
  const remainingTickets=count(goal-earned)
  if (Math.max(minimumTickets,remainingTickets)>2147483647 || requiredRevenue>=1e12)
    throw Error("La meta supera los límites del plan.")
  const consistent=[s.balance,s.ledgerErrors,s.ticketErrors,s.orderErrors,s.feeErrors].every(x=>x===0)
  const projectedProfit=afterReserve(earned-fixed)
  const extraPrizeCapacity=consistent ? Math.floor(Math.max(0,earned-goal)*0.8) : 0
  return {consistent, contribution,breakEvenTickets,minimumTickets,requiredRevenue,
    unitGateway:net.gatewayTotalFee,platform,platformVat,affiliate,marketing,
    goalProfit:afterReserve(minimumTickets*contribution-fixed),
    actualMarketing,projectedProfit:consistent ? projectedProfit:null,
    remainingTickets:consistent ? remainingTickets:null,
    remainingRevenue:consistent ? remainingTickets*price:null,
    extraPrizeCapacity,progress:requiredRevenue>0?s.revenue/requiredRevenue*100:null}
}
