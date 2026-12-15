const KEY = "raffles.visit.v2"
const visitorKey="raffles.browser.v1"
export const consentKey = "raffles.analytics.v1"
export const tagKeys = ["utm_source","utm_medium","utm_campaign","utm_content","utm_term"] as const
type Tags = Partial<Record<typeof tagKeys[number],string>>
type Visit = Tags & {source:string,visitId:string,seen:number}

export function cleanTag(value:unknown) {
  if(typeof value!=="string") return undefined
  const s=value.trim().replace(/\s+/g," ")
  return /^[\p{L}\p{N} _.,+~-]{1,100}$/u.test(s) ? s : undefined
}
export function channelFor(url:string,referrer:string,tags:Tags){
  const page=new URL(url)
  const source=tags.utm_source?.trim().toLowerCase()
  const paid=/^(cpc|ppc|paid|paid[ _-]?search|sem|display|cpm|ads|paid[ _-]?social)$/i.test(tags.utm_medium||"")
  if(["gclid","gbraid","wbraid"].some(k=>page.searchParams.get(k)?.trim())) return "Google Ads"
  if(source){
    if(/^(google[ _-]?ads|adwords|googleadsense)$/.test(source))return "Google Ads"
    if(/^(google|google\.com|google\.cl)$/.test(source))return paid?"Google Ads":tags.utm_medium?.toLowerCase()==="organic"?"Google orgánico":"Google sin clasificar"
    if(["ig","instagram","instagram.com"].includes(source))return "Instagram"
    if(["fb","facebook","facebook.com"].includes(source))return "Facebook"
    if(["wa","whatsapp","whatsapp.com"].includes(source))return "WhatsApp"
    if(["tt","tiktok","tiktok.com"].includes(source))return "TikTok"
    return source
  }
  let host=""
  try{
    const ref=new URL(referrer)
    if(["http:","https:"].includes(ref.protocol)&&ref.hostname!==page.hostname)host=ref.hostname
  }catch{}
  const matches=(d:string)=>host===d||host.endsWith("."+d)
  if(/^(www\.|m\.)?google\.(com|cl|es|com\.(ar|br|co|mx|pe|uy|ve|ec|bo|py|au)|co\.(uk|nz|in)|de|fr|ca|it|pt)$/.test(host))
    return paid?"Google Ads":"Google orgánico"
  if(matches("googleadservices.com")||matches("googleads.g.doubleclick.net"))return "Google Ads"
  if(matches("instagram.com"))return "Instagram"
  if(matches("facebook.com")||matches("fb.com"))return "Facebook"
  if(matches("whatsapp.com")||matches("wa.me"))return "WhatsApp"
  if(matches("tiktok.com"))return "TikTok"
  if(host)return "Otros sitios"
  return Object.keys(tags).length?"Sin fuente":"Directo o sin referencia"
}

export function visitFor(url:string,previous:Visit|null,now:number,newId:()=>string,referrer=""):Visit {
  const query=new URL(url).searchParams
  const tags:Tags={}
  for(const k of tagKeys){
    const value=cleanTag(query.get(k))
    if(value)tags[k]=value
  }
  const source=channelFor(url,referrer,tags)
  const tagged=Object.keys(tags).length>0 || source==="Google Ads"
  if(previous && now>=previous.seen && now-previous.seen<1800000 &&
      (!tagged || (source===previous.source && tagKeys.every(k=>previous[k]===tags[k]))))
    return {...previous,seen:now}
  return {...tags,source,visitId:newId(),seen:now}
}

let firstDocument=true
export function currentVisit(){
  try {
    if(localStorage.getItem(consentKey)!=="yes")return null
    let old=JSON.parse(sessionStorage.getItem(KEY)||"null")
    let ref=""
    if(firstDocument && typeof document!=="undefined"){
      firstDocument=false
      ref=document.referrer
      const nav=performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined
      if(nav?.type==="navigate" && (!ref||new URL(ref).hostname!==location.hostname))old=null
    }
    const v=visitFor(location.href,old,Date.now(),()=>crypto.randomUUID(),ref)
    sessionStorage.setItem(KEY,JSON.stringify(v))
    return v
  }catch{return null}
}
export function visitorId(){
  try{
    if(localStorage.getItem(consentKey)!=="yes")return undefined
    const saved=JSON.parse(localStorage.getItem(visitorKey)||"null")
    if(saved?.expires>Date.now() && typeof saved.id==="string")return saved.id
    const id=crypto.randomUUID()
    localStorage.setItem(visitorKey,JSON.stringify({id,expires:Date.now()+30*86400000}))
    return id
  }catch{return undefined}
}
export function chooseAnalytics(yes:boolean){
  try {
    localStorage.setItem(consentKey,yes?"yes":"no")
    if(!yes){
      sessionStorage.removeItem(KEY)
      sessionStorage.removeItem("raffles.visit.v1")
      localStorage.removeItem(visitorKey)
    }
    return true
  }catch{return false}
}
export function checkoutAttribution(){
  const v=currentVisit()
  if(!v)return {source:"web"}
  const tags:Tags={}
  for(const k of tagKeys)tags[k]=cleanTag(v[k])
  return {...tags,source:cleanTag(v.source)||"web",visitId:v.visitId}
}
