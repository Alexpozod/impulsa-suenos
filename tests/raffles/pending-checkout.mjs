import {test} from "node:test"
import assert from "node:assert/strict"
import {actionFor,cookieName,seal,readPayment,pendingNotice} from "../../lib/raffles/payku/pending.ts"

const p={id:"order",raffle:"r",amount:11700,qty:3,until:Date.now()+900000,url:"https://app.payku.com/test"}
const read=(token,raffle="r",prod=true)=>readPayment(new Request("https://example.invalid",{headers:{cookie:cookieName(raffle)+"="+token}}),raffle,"test",prod)
test("only original browser and raffle can resume the saved checkout",()=>{
 const token=seal(p,"test")
 assert.deepEqual(read(token),p)
 assert.equal(read(token,"other"),null)
 assert.equal(read(token,"r",false),null)
 assert.equal(read(""),null)
 assert.equal(read(seal(p,"other")),null)
 assert.equal(read(seal({...p,until:Date.now()-1},"test")),null)
 assert.equal(read(seal({...p,url:"https://example.invalid/pay"},"test")),null)
})
test("pending notice has no order details for unrelated sessions",()=>{
 const order={id:p.id,created_at:new Date().toISOString()}
 const own=pendingNotice(order,p)
 assert.equal(own.amount,11700)
 assert.equal(own.qty,3)
 assert.equal(own.canResume,true)
 assert.ok(own.seconds<=900&&own.seconds>=899)
 for(const info of [pendingNotice(order,null),pendingNotice({...order,id:"other"},p)]){
   assert.equal(info.amount,undefined)
   assert.equal(info.canResume,undefined)
   assert.equal(info.qty,undefined)
 }
})
test("approved goes to confirmation and unverified or expired checkouts stay closed",()=>{
 assert.equal(actionFor("success",Date.now()),"check")
 assert.equal(actionFor("pending",p.until),"resume")
 assert.equal(actionFor("register",p.until),"resume")
 assert.equal(actionFor("pending",Date.now()+179000),"wait")
 for(const v of ["rejected","unknown","failed"])assert.equal(actionFor(v,p.until),"wait")
})
