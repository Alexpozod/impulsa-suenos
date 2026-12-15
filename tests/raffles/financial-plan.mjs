import test from "node:test"
import assert from "node:assert/strict"
import {registerHooks} from "node:module"
registerHooks({resolve(name,context,next){
  return next(/\/(calculateCommercialNet|calculateAffiliateCommission)$/.test(name)?name+".ts":name,context)
}})
const {forecast}=await import("../../lib/raffles/admin/profitability.ts")
const plan={prize_cost:100000,fixed_costs:5000,target_profit:25000,ticket_price:5000,marketing_percent:0,marketing_spent:null,influencer_percent:0,flow_percent:2.79,iva_percent:19,reserve_percent:0}
const sales={revenue:0,creatorNet:0,balance:0,ledgerErrors:0,ticketErrors:0,orderErrors:0,feeErrors:0}
test("Payku and platform fee VAT use their own bases",()=>{
  const f=forecast(plan,sales)
  assert.equal(f.unitGateway,167)
  assert.equal(f.platformVat,95)
  assert.equal(f.contribution,4238)
  assert.equal(f.breakEvenTickets,25)
  assert.equal(f.minimumTickets,31)
  assert.equal(f.requiredRevenue,155000)
  assert.equal(f.goalProfit,26378)
  assert.equal(forecast({...plan,flow_percent:1.79},sales).unitGateway,107)
})
test("affiliate on net and marketing on gross, optional reserve on positive result",()=>{
  const f=forecast({...plan,influencer_percent:10,marketing_percent:10,reserve_percent:20},sales)
  assert.equal(f.affiliate,404)
  assert.equal(f.contribution,3334)
  assert.equal(f.minimumTickets,41)
  assert.equal(f.projectedProfit,-105000)
  assert.ok(f.goalProfit>=25000)
})
test("ledger net used once, spent replaces estimate, paid volume independent of bonuses",()=>{
 const f=forecast({...plan,influencer_percent:10,marketing_percent:15,marketing_spent:6000},{...sales,revenue:200000,creatorNet:146000,affiliateFees:20000,issued:60})
 assert.equal(f.projectedProfit,35000)
 assert.equal(f.extraPrizeCapacity,8000)
 assert.equal(f.remainingTickets,0)
 assert.equal(forecast(plan,{...sales,feeErrors:1}).projectedProfit,null)
})
test("invalid price, negative costs and no margin rejected",()=>{
 for(const change of [{ticket_price:0},{fixed_costs:-1},{reserve_percent:100},{marketing_percent:95},{target_profit:NaN}])
   assert.throws(()=>forecast({...plan,...change},sales))
})
