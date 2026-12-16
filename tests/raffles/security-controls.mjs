import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"
import { runInNewContext } from "node:vm"

const source = file => readFileSync(new URL("../../"+file, import.meta.url), "utf8")
function counter(result) {
  const rpc = async (name, params) => {
    assert.equal(name, "claim_rate_limit_v1")
    assert.deepEqual({...params}, {p_key:"example",p_route:"example",p_limit:3,p_minutes:1})
    if (result instanceof Error) throw result
    return result
  }
  const exports = {}
  const js = ts.transpileModule(source("lib/raffles/security/checkRateLimit.ts"), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText
  runInNewContext(js,{exports,process:{env:{}},require:()=>({createClient:()=>({schema:()=>({rpc})})})})
  return exports.checkRateLimit({key:"example",route:"example",limit:3})
}

test("The final slot succeeds, the next request is denied",async()=>{
  for (const data of [2,1,0,-1]) {
    assert.deepEqual({...await counter({data,error:null})},{allowed:data>=0,remaining:Math.max(0,data)})
  }
})
test("Counter failures never grant a slot or leak provider errors",async()=>{
  for (const result of [new Error("private"),{error:{message:"private"},data:1},{data:null},{data:3},{data:-2},{data:"0"}]) {
    await assert.rejects(counter(result),{message:"raffles_counter_unavailable"})
  }
})
test("Checkout error logs contain only a static label and generated request ID",()=>{
  const code=source("app/api/raffles/create-payment/route.ts")
  assert.match(code,/const requestId = randomUUID\(\)/)
  const logs=code.match(/console\.\w+\([^)]*\)/g)
  assert.ok(logs.length>0)
  for (const line of logs) assert.match(line,/^console\.error\("raffles_[a-z_]+", requestId\)$/)
})
