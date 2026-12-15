import {createHmac,timingSafeEqual} from "node:crypto"
export function sign(id:string,secret:string){
 return id+"."+createHmac("sha256",secret).update("raffles:resume:v1:"+id).digest("hex")
}
export function verify(token:string,secret:string){
 if(!/^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(token))return null
 const id=token.split(".")[0]
 return timingSafeEqual(Buffer.from(token),Buffer.from(sign(id,secret)))?id:null
}
export async function deliver(cart:{id:string,email:string,sent:number},secret:string,send:(body:{to:string,from:string,subject:string,text:string,html:string},options:{idempotencyKey:string})=>Promise<{error:unknown}>){
 if(cart.sent<0||cart.sent>=3)return false
 const base="https://sorteos.impulsasuenos.com/raffles/retomar#"
 const token=sign(cart.id,secret)
 const resume=base+token,stop=base+"baja/"+token
 const title=["¿Quieres retomar tu selección?","Tu selección en ImpulsaSueños","Último recordatorio de tu selección"][cart.sent]
 const note="Puedes volver para revisar tus participaciones. El precio, el cupón y la disponibilidad se verifican al regresar. No hay tickets reservados. Si ya pagaste, consulta tus participaciones antes de volver a pagar."
 const result=await send({from:"ImpulsaSueños <tickets@impulsasuenos.com>",to:cart.email,subject:title,
 text:title+"\n"+note+"\nRevisar selección "+resume+"\nCancelar recordatorios "+stop,
 html:'<div style="background:#faf9f5;padding:28px;color:#002314;font:16px/1.6 Arial"><b>ImpulsaSueños · Sorteos</b><h2>'+title+'</h2><p>'+note+'</p><p><a style="background:#7048e8;color:white;padding:12px 18px;border-radius:12px;display:inline-block" href="'+resume+'">Revisar selección</a></p><a style="color:#002314" href="'+stop+'">Cancelar recordatorios</a></div>'},
 {idempotencyKey:"raffles-cart-"+cart.id+"-"+cart.sent})
 return !result.error
}
