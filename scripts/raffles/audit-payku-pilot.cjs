(async()=>{
 const db=require('@supabase/supabase-js').createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY).schema("raffles")
 const {data:p}=await db.from("payments").select("order_id,provider_payment_id,amount_clp").eq("provider","payku").eq("amount_clp",1500).gte("created_at","2026-12-14T19:52:00Z").lt("created_at","2026-12-14T19:52:10Z").single()
 if(!p)throw Error()
 const get=async path=>{const res=await fetch("https://app.payku.cl/api/transaction/"+path,{redirect:"error",signal:AbortSignal.timeout(12000),headers:{Authorization:"Bearer "+process.env.RAFFLES_PAYKU_PRODUCTION_TOKEN.trim().replace(/^Bearer\s+/i,"").trim()}});if(!res.ok){console.log("PAYKU_AUDIT_HTTP",res.status);throw Error()}return res.json()}
 function report(x){
 const known=s=>["success","pending","register","rejected","failed","complete",null,undefined,""].includes(s)?s:"other"
 console.log("PAYKU_AUDIT",JSON.stringify({status:known(x.status),order:x.order===p.order_id,amount:+x.amount===1500,match:x.id===p.provider_payment_id||x.payment?.payment_key===p.provider_payment_id,currency:x.payment?.currency==="CLP",gateway:known(x.gateway_response?.status),nullify:known(x.nullify?.status),media:/^[a-zA-Z ]{2,28}$/.test(x.payment?.media)?x.payment.media:"unknown"}))
 }
 report(await get(encodeURIComponent(p.provider_payment_id)))
 const list=await get("?date_init=2026-12-14&date_end=2026-12-14&page=1&per_page=100")
 const rows=(list.transaction||list.transactions||[]).filter(x=>x.order===p.order_id)
 console.log("PAYKU_AUDIT_MATCHES",rows.length);rows.forEach(report)
})().catch(()=>console.log("PAYKU_AUDIT_INCOMPLETE"))