import {db,secret} from "./server"
import {verify} from "./mail"
import {eligible,bestPrice,cae} from "./offer"
import {calculateQuote} from "../quote/calculateQuote"
import type {QuoteResult} from "../quote/types"

export async function recoveryPrice(req:Request,q:QuoteResult,buyer?:string){
 const normal={quote:q,cartId:null as string|null,mismatch:false}
 const token=req.headers.get("x-raffles-recovery")
 if(!token||q.raffleId!==cae)return normal
 const id=verify(token,secret)
 if(!id)return normal
 const {data:c}=await db.from("reminder_state").select("raffle_id,qty,email,sent,reopened,state").eq("id",id).maybeSingle()
 if(!c||!eligible(c,q.raffleId,q.requestedQuantity))return normal
 const pack=q.coupon||q.affiliate||q.referral?await calculateQuote({raffleId:q.raffleId,quantity:q.requestedQuantity}):q
 const quote=bestPrice(q,pack)
 if(quote===q)return normal
 if(buyer!==undefined&&buyer.trim().toLowerCase()!==c.email)return {...normal,mismatch:true}
 return {quote,cartId:id,mismatch:false}
}
