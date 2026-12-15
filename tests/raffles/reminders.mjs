import test from "node:test"
import assert from "node:assert/strict"
import {deliver,verify,sign} from "../../lib/raffles/recovery/mail.ts"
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
