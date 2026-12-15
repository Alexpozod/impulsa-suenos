import {test} from "node:test"
import assert from "node:assert/strict"
import {drawList} from "../../lib/raffles/admin/drawList.ts"
test("one line per entry, no contact or financial data",()=>{
 const entries=Array.from({length:10001},(_,i)=>({ticket_code:"MAC/"+String(i).padStart(5,"0"),buyer_email:"x@example.org",student_debt_amount_clp:2020202020}))
 const {body,hash}=drawList(entries)
 assert.equal(body.split("\n").length,10001)
 assert.equal(body,entries.map(x=>x.ticket_code).join("\n"))
 assert.equal(hash.length,64)
 assert.equal(drawList(entries).hash,hash)
})
test("rejects empty, injected or duplicate lists",()=>{
 for(const codes of [[],["A","A"],["A\nB"],["=123"]]) assert.throws(()=>drawList(codes.map(ticket_code=>({ticket_code}))))
})
