import test from "node:test"
import assert from "node:assert/strict"
import {registerHooks} from "node:module"
registerHooks({resolve(name,ctx,next){return next(name==="../emails/brand"?name+".ts":name,ctx)}})
const {deliver,verify,sign}=await import("../../lib/raffles/recovery/mail.ts")
const cart={id:"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",email:"test@example.invalid",sent:0}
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
