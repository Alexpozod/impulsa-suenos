import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto"

export type SavedPayment={id:string,raffle:string,url:string,until:number,amount:number,qty:number}
export const cookieName=(raffle:string)=>"is_payku_"+raffle
function key(secret:string){
 return createHash("sha256").update("raffles/checkout/v1/"+secret).digest()
}
export function seal(payment:SavedPayment,secret:string){
 const iv=randomBytes(12)
 const cipher=createCipheriv("aes-256-gcm",key(secret),iv)
 const payload=Buffer.concat([cipher.update(JSON.stringify(payment),"utf8"),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),payload]).toString("base64url")
}
export function readPayment(req:Request,raffle:string,secret:string,production:boolean){
 try{
  const name=cookieName(raffle)+"="
  const token=req.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(name))?.slice(name.length)
  if(!token||token.length>3800)return null
  const bytes=Buffer.from(token,"base64url")
  const decipher=createDecipheriv("aes-256-gcm",key(secret),bytes.subarray(0,12))
  decipher.setAuthTag(bytes.subarray(12,28))
  const p:SavedPayment=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString())
  const u=new URL(p.url)
  const origins=production?["https://app.payku.cl","https://app.payku.com"]:["https://des.payku.cl"]
  if(!origins.includes(u.origin)||u.username||u.password||p.raffle!==raffle||!Number.isFinite(p.until)||p.until<=Date.now())return null
  return p
 }catch{return null}
}
export function pendingNotice(order:{id:string,created_at:string}|null,saved:SavedPayment|null){
 const own=order&&saved?.id===order.id?saved:null
 const end=order?Date.parse(order.created_at)+900000:Date.now()+900000
 return {error:"pending_order_exists",seconds:Math.max(1,Math.ceil((end-Date.now())/1000)),
   ...(own?{amount:own.amount,qty:own.qty,canResume:Date.now()<own.until-180000}:{} )}
}
export function actionFor(status:string,until:number){
 if(status==="success")return "check"
 if((status==="pending"||status==="register")&&Date.now()<until-180000)return "resume"
 return "wait"
}
