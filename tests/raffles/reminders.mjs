import test from "node:test"
import assert from "node:assert/strict"
import {registerHooks} from "node:module"
registerHooks({resolve(name,ctx,next){return next((name==="../emails/brand"||name==="./offer")?name+".ts":name,ctx)}})
const {deliver,verify,sign}=await import("../../lib/raffles/recovery/mail.ts")
const cart={id:"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",email:"test@example.invalid",sent:0,title:"Más allá del CAE",qty:3,packTotal:13000,bonus:0,raffle_id:"19fa3c1f-0ca9-490a-9fcd-506009c88fec"}
test("signed link cannot be modified or reused with a different secret",()=>{
 const t=sign(cart.id,"test")
 assert.equal(verify(t,"test"),cart.id)
 assert.equal(verify(t,"other"),null)
 assert.equal(verify("b"+t.slice(1),"test"),null)
 assert.equal(verify("","test"),null)
})
test("mock transport gets three unique messages with stable retry keys, no personal URL",async()=>{
 const sent=new Map()
 const send=async(body,opt)=>{
  assert.ok(body.html.includes("#baja/"))
  assert.ok(!body.html.includes(cart.email))
  assert.equal(body.to,cart.email)
  sent.set(opt.idempotencyKey,body)
  return {error:null}
 }
 for(let i=0;i<3;i++)await Promise.all([1,2].map(()=>deliver({...cart,sent:i},"test",send)))
 assert.equal(await deliver({...cart,sent:3},"test",send),false)
 assert.equal(sent.size,3)
 assert.equal(await deliver(cart,"test",async()=>({error:"failed"})),false)
})
import {participation,partnerCode} from "../../lib/raffles/emails/brand.ts"
test("receipt preserves tickets and signed downloads, escapes supplied content",()=>{
 const url="https://example.invalid/a?token=123&expires=456"
 const mail=participation("<script>x</script>",[{ticket_code:"000012"},{ticket_code:"MS-34"}],[{downloadUrl:url,expiresInDays:7,title:"Uno & Dos",description:"<img src=x>"}])
 assert.ok(mail.text.includes(url))
 assert.match(mail.html,/token=123&amp;expires=456/)
 assert.match(mail.html,/7 días/)
 assert.doesNotMatch(mail.html,/<script>|<img src=x>/)
 for(const k of ["000012","MS-34","logo-impulsa-email.png","/my-tickets"])assert.ok(mail.html.includes(k))
})
test("complimentary and security emails stay distinct from payment receipts",()=>{
 const gift=participation("Ejemplo",[{ticket_code:"123"}],[],{buyerName:"Ana",campaignName:"Invitación",reason:"Premio"})
 assert.match(gift.html,/Invitación/)
 assert.doesNotMatch(gift.html,/pago está confirmado|Descargar/)
 assert.match(partnerCode("001122"),/001122/)
 assert.throws(()=>partnerCode("<test>"))
})
test("reminder CTA has valid signature and cancel link with same selection",async()=>{
 await deliver(cart,"test",async body=>{
  const token=body.html.match(/retomar#([^"]+)"/)[1]
  assert.equal(verify(token,"test"),cart.id)
  assert.ok(body.html.includes("retomar#baja/"+token))
  assert.ok(body.html.includes("logo-impulsa-email.png"))
  return {error:null}
 })
})
import {bestPrice,eligible,packName,offerPrice,cae} from "../../lib/raffles/recovery/offer.ts"
test("return offer on published pack price, no stacked discounts, manual affiliate retained",()=>{
 for(const [n,total,discounted,label] of [[1,5000,4500,"Básico"],[3,13000,11700,"Popular"],[5,20000,18000,"Recomendado"]]){
  assert.equal(packName(n),label)
  assert.equal(offerPrice(cae,total),discounted)
  const q={raffleId:cae,requestedQuantity:n,subtotal:5000*n,total,affiliate:{code:"SOCIO"},finalQuantity:n+1}
  const r=bestPrice(q,q)
  assert.equal(r.total,discounted)
  assert.equal(r.discount,5000*n-discounted)
  assert.equal(r.affiliate.code,"SOCIO")
  assert.equal(r.finalQuantity,n+1)
  assert.equal(bestPrice({...q,total:q.subtotal*0.7},q).total,q.subtotal*0.7)
 }
})
test("only sent, reopened carts for the exact pack and raffle qualify",()=>{
 const c={...cart,state:"Activo",sent:1,reopened:"today"}
 assert.equal(eligible(c,cae,3),true)
 assert.equal(eligible(c,cae,5),false)
 assert.equal(eligible(c,"other",3),false)
 for(const invalid of [{sent:0},{reopened:null},{state:"Baja"},{state:"Revisar pago"},{state:"Recuperado"},{state:"Cerrado"}])assert.equal(eligible({...c,...invalid},cae,3),false)
})
test("email shows selected middle pack, other raffles get no offer",async()=>{
 for(const raffle_id of [cae,"other"])await deliver({...cart,raffle_id,code:"IMPULSA30"},"test",async body=>{
  for(const part of [body.html,body.text]){
   assert.match(part,/Pack Popular · 3 participaciones/)
   assert.ok(part.includes("$13.000"))
   assert.equal(part.includes("10 %"),raffle_id===cae)
   assert.equal(part.includes("$11.700"),raffle_id===cae)
   assert.doesNotMatch(part,/IMPULSA30|30 %/)
  }
  return {error:null}
 })
})
