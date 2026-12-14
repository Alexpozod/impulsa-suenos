// Read-only reconciliation. Never log credentials, tokens, payment links or buyer data.
const { createHmac } = require("node:crypto")
async function main() {
 const env = process.env
 const endpoint = new URL(env.FLOW_BASE_URL.replace(/\/$/, "") + "/payment/getStatus")
 if (env.VERCEL_ENV !== "production" || endpoint.protocol !== "https:" || !["www.flow.cl","flow.cl"].includes(endpoint.hostname)) throw Error()
 const db = require("@supabase/supabase-js").createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY).schema("raffles")
 const {data,error} = await db.from("payments").select("provider_payment_id,order_id,amount_clp").eq("provider","flow").eq("status","pending").limit(50)
 if(error)throw Error()
 const results = {}
 for (const p of data) {
  let code = "unverified"
  try {
   const token=p.provider_payment_id, apiKey=env.FLOW_API_KEY
   const s=createHmac("sha256",env.FLOW_SECRET_KEY).update("apiKey"+apiKey+"token"+token).digest("hex")
   const res=await fetch(endpoint.href+"?"+new URLSearchParams({apiKey,token,s}),{redirect:"error",signal:AbortSignal.timeout(6500)})
   if(res.ok){
    const x=await res.json()
    if(x.commerceOrder===p.order_id && x.currency==="CLP" && Number(x.amount)===Number(p.amount_clp) && [1,2,3,4].includes(Number(x.status))) code="status_"+x.status
   } else code="http_"+res.status
  }catch{}
  results[code]=(results[code]||0)+1
 }
 console.log("RAFFLES_FLOW_CHECK",JSON.stringify(results))
}
main().catch(()=>console.log("RAFFLES_FLOW_CHECK unavailable"))
