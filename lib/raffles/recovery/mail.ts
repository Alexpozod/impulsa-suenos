import {packName,offerPrice} from "./offer"
import {button,frame,site,box,esc} from "../emails/brand"
import {createHmac,timingSafeEqual} from "node:crypto"
export function sign(id:string,secret:string){
 return id+"."+createHmac("sha256",secret).update("raffles:resume:v1:"+id).digest("hex")
}
export function verify(token:string,secret:string){
 if(!/^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(token))return null
 const id=token.split(".")[0]
 return timingSafeEqual(Buffer.from(token),Buffer.from(sign(id,secret)))?id:null
}
export async function deliver(cart:{id:string,email:string,sent:number,qty:number,raffle_id:string,title:string,packTotal:number,bonus:number},secret:string,send:(body:{to:string,from:string,subject:string,text:string,html:string},options:{idempotencyKey:string})=>Promise<{error:unknown}>){
 if(cart.sent<0||cart.sent>=3)return false
 const base="https://sorteos.impulsasuenos.com/raffles/retomar#"
 const token=sign(cart.id,secret)
 const resume=base+token,stop=base+"baja/"+token
 const title=["¿Quieres retomar tu selección?","Tu selección en ImpulsaSueños","Último recordatorio de tu selección"][cart.sent]
 const price=offerPrice(cart.raffle_id,cart.packTotal)
 const money=(v:number)=>"$"+v.toLocaleString("es-CL")
 const details=[cart.title,"Pack "+packName(cart.qty)+" · "+cart.qty+(cart.qty===1?" participación":" participaciones"),
 ...(cart.bonus?["Participaciones extra del pack · "+cart.bonus]:[]),
 "Precio del pack · "+money(cart.packTotal),
 ...(price<cart.packTotal?["Descuento por retomar · 10 % (−"+money(cart.packTotal-price)+")"]:[])]
 const total="Total al retomar · "+money(price)
 const note="Usa el mismo correo al volver. Si tienes un código, ingrésalo en el checkout. Se aplica el mayor descuento disponible, sin sumarlos."
 const result=await send({from:"ImpulsaSueños <tickets@impulsasuenos.com>",to:cart.email,subject:title,
 text:[title,...details,total,note,"Sin reserva de tickets. Si ya pagaste, revisa Mis participaciones antes de pagar de nuevo."].join("\n")+"\nRevisar selección "+resume+"\nCancelar recordatorios "+stop,
 html:frame(title,details[1]+" · "+total,
 box(details.map(esc).join("<br>")+`<p style="font-size:19px;font-weight:bold;margin:12px 0 0">${esc(total)}</p>`)+"<p>"+note+"</p>"+
 button(resume,"Revisar selección")+
 '<p>Los tickets no están reservados. Comprobaremos la disponibilidad al regresar.</p><p>Si ya pagaste, consulta <a style="color:#5D36CC" href="'+site+'/my-tickets">Mis participaciones</a> antes de volver a pagar.</p>',
 'Recibes este mensaje porque solicitaste recordatorios de compra.<br><a style="color:#5D36CC" href="'+stop+'">Cancelar recordatorios</a>')},
 {idempotencyKey:"raffles-cart-"+cart.id+"-"+cart.sent})
 return !result.error
}
