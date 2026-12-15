import test from "node:test"
import assert from "node:assert/strict"
import {visitFor,cleanTag,chooseAnalytics,checkoutAttribution,consentKey} from "../../lib/raffles/analytics/attribution.ts"
const base="https://sorteos.impulsasuenos.com/raffles"
const entry=base+"?utm_source=instagram&utm_medium=paid_social&utm_campaign=sorteo_01&utm_content=video_01&aff=abc&ref=X&code=DEF&fbclid=value"
test("UTM survives navigation without promoting query parameters into commission or PII",()=>{
  const v=visitFor(entry,null,1,()=>"a")
  const checkout=visitFor(base+"/example/checkout?qty=3",v,10,()=>"b")
  assert.deepEqual(checkout,{seen:10,source:"Instagram",visitId:"a",utm_source:"instagram",utm_medium:"paid_social",utm_campaign:"sorteo_01",utm_content:"video_01"})
  assert.equal(cleanTag("person@example.com"),undefined)
  assert.equal(cleanTag("https://example.com"),undefined)
})
test("reload is stable and new ad or inactivity starts a new visit",()=>{
 const v=visitFor(entry,null,1,()=>"a")
 assert.equal(visitFor(entry,v,9,()=>"b").visitId,"a")
 assert.equal(visitFor(entry.replace("video_01","video_02"),v,9,()=>"b").visitId,"b")
 assert.equal(visitFor(base,v,1800001,()=>"c").visitId,"c")
})
test("optional analysis and blocked storage cannot prevent payment",()=>{
 const store=new Map()
 globalThis.location={href:entry}
 globalThis.localStorage=globalThis.sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
 assert.deepEqual(checkoutAttribution(),{source:"web"})
 chooseAnalytics(true)
 assert.equal(checkoutAttribution().source,"Instagram")
 chooseAnalytics(false)
 assert.deepEqual([...store.keys()],[consentKey])
 assert.deepEqual(checkoutAttribution(),{source:"web"})
 globalThis.localStorage.getItem=()=>{throw Error("denied")}
 assert.deepEqual(checkoutAttribution(),{source:"web"})
})
