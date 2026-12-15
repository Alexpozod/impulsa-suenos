// Only carry attribution fields through the two public Sorteos redirects.
export function taggedDestination(path:string,read:(key:string)=>string|undefined|null){
  const params=new URLSearchParams()
  for(const key of ["utm_source","utm_medium","utm_campaign","utm_content","utm_term"]){
    const value=read(key)
    if(value&&value.length<=100)params.set(key,value)
  }
  for(const key of ["gclid","gbraid","wbraid"]){
    if(read(key)?.trim())params.set(key,"present")
  }
  const query=params.toString()
  return query?path+"?"+query:path
}
