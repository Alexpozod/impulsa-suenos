const KEY = "raffles.visit.v1"
export const consentKey = "raffles.analytics.v1"
export const tagKeys = ["utm_source","utm_medium","utm_campaign","utm_content","utm_term"] as const
type Tags = Partial<Record<typeof tagKeys[number],string>>
type Visit = Tags & {source:string,visitId:string,seen:number}

export function cleanTag(value:unknown) {
  if(typeof value!=="string") return undefined
  const s=value.trim().replace(/\s+/g," ")
  return /^[\p{L}\p{N} _.,+~-]{1,100}$/u.test(s) ? s : undefined
}
export function visitFor(url:string,previous:Visit|null,now:number,newId:()=>string):Visit {
  const query=new URL(url).searchParams
  const tags:Tags={}
  for(const k of tagKeys){
    const value=cleanTag(query.get(k))
    if(value)tags[k]=value
  }
  const tagged=Object.keys(tags).length>0
  const source=tags.utm_source || (tagged?"Sin fuente":"Directo o sin etiquetas")
  if(previous && now>=previous.seen && now-previous.seen<1800000 &&
      (!tagged || tagKeys.every(k=>previous[k]===tags[k])))return {...previous,seen:now}
  return {...tags,source,visitId:newId(),seen:now}
}
export function currentVisit(){
  try {
    if(localStorage.getItem(consentKey)!=="yes")return null
    const old=JSON.parse(sessionStorage.getItem(KEY)||"null")
    const v=visitFor(location.href,old,Date.now(),()=>crypto.randomUUID())
    sessionStorage.setItem(KEY,JSON.stringify(v))
    return v
  }catch{return null}
}
export function chooseAnalytics(yes:boolean){
  try {
    localStorage.setItem(consentKey,yes?"yes":"no")
    if(!yes)sessionStorage.removeItem(KEY)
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
