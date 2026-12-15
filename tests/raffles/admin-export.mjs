import test from "node:test"
import assert from "node:assert/strict"
import { readExport } from "../../lib/raffles/admin/readExport.ts"

test("reads beyond 5000 even when the server caps each page", async () => {
  const all = Array.from({length:10015},(_,id)=>({id}))
  const {data}=await readExport(async(start,end)=>({data:all.slice(start,Math.min(start+173,end+1)),error:null}))
  assert.deepEqual(data,all)
})
test("fails on an interrupted export", async () => {
  await assert.rejects(readExport(async start=>start?{data:null,error:new Error("failed")}:{data:[1],error:null}),/failed/)
})
