import test from "node:test"
import assert from "node:assert/strict"
import {visitFor,chooseAnalytics,visitorId} from "../../lib/raffles/analytics/attribution.ts"
const base="https://sorteos.impulsasuenos.com/raffles"
const from=(ref="",qs="")=>visitFor(base+qs,null,10,()=>"one",ref)
test("classifies Google search and ad signals without retaining click ids or search strings",()=>{
  assert.equal(from("https://www.google.cl/search?q=private").source,"Google orgánico")
  assert.equal(from("https://google.com/").source,"Google orgánico")
  assert.equal(from("https://mail.google.com/").source,"Otros sitios")
  assert.equal(from("https://google.com.other.net/").source,"Otros sitios")
  for(const key of ["gclid","gbraid","wbraid"]){
    const v=from("https://google.cl/search?q=private","?"+key+"=private")
    assert.equal(v.source,"Google Ads")
    assert.ok(!JSON.stringify(v).includes("private"))
  }
  assert.equal(from("","?utm_source=google&utm_medium=cpc").source,"Google Ads")
  assert.equal(from("","?utm_source=google").source,"Google sin clasificar")
})
test("tag overrides external site and internal links keep original channel",()=>{
  for(const [domain,channel] of Object.entries({"l.instagram.com":"Instagram","m.facebook.com":"Facebook","wa.me":"WhatsApp","www.tiktok.com":"TikTok","example.org":"Otros sitios"})){
    const first=from("https://"+domain)
    assert.equal(first.source,channel)
    assert.equal(visitFor(base+"/sorteo",first,20,()=>"second",base).source,channel)
  }
  assert.equal(from("https://facebook.com","?utm_source=ig").source,"Instagram")
  assert.equal(from().source,"Directo o sin referencia")
  assert.equal(from(base).source,"Directo o sin referencia")
})
test("visitor key respects consent, expiry and revocation",()=>{
  const data=new Map()
  globalThis.localStorage=globalThis.sessionStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  assert.equal(visitorId(),undefined)
  chooseAnalytics(true)
  const id=visitorId()
  assert.ok(id)
  assert.equal(visitorId(),id)
  data.set("raffles.browser.v1",JSON.stringify({id,expires:1}))
  assert.notEqual(visitorId(),id)
  chooseAnalytics(false)
  assert.equal(visitorId(),undefined)
  assert.equal(data.has("raffles.browser.v1"),false)
})
import {taggedDestination} from "../../lib/raffles/analytics/redirectTags.ts"
test("Sorteos redirects retain campaign and paid signal without forwarding click id or private fields",()=>{
 const a=new URLSearchParams("utm_campaign=Invierno+Chile&gclid=private&email=a&aff=B&pilot=payku")
 const first=taggedDestination("/raffles",k=>a.get(k))
 assert.equal(first,"/raffles?utm_campaign=Invierno+Chile&gclid=present")
 const landing=taggedDestination("/raffles/landing",k=>new URL(first,base).searchParams.get(k))
 assert.equal(visitFor(new URL(landing,base).href,null,10,()=>"a").source,"Google Ads")
 assert.equal(taggedDestination("/raffles",()=>null),"/raffles")
})
