import {button,frame,site} from "../emails/brand"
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
 html:frame(title,"Retoma tu selección y revisa el total antes de pagar.",
 "<p>Puedes volver a tu selección para revisar las participaciones, el precio y el cupón.</p>"+
 button(resume,"Revisar selección")+
 '<p>Los tickets no están reservados. Comprobaremos la disponibilidad al regresar.</p><p>Si ya pagaste, consulta <a style="color:#5D36CC" href="'+site+'/my-tickets">Mis participaciones</a> antes de volver a pagar.</p>',
 'Recibes este mensaje porque solicitaste recordatorios de compra.<br><a style="color:#5D36CC" href="'+stop+'">Cancelar recordatorios</a>')},
 {idempotencyKey:"raffles-cart-"+cart.id+"-"+cart.sent})
 return !result.error
}
