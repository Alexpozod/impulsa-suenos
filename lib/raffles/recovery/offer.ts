import type {QuoteResult} from "../quote/types"

export const cae="19fa3c1f-0ca9-490a-9fcd-506009c88fec"
export const packName=(qty:number)=>qty===1?"Básico":qty===3?"Popular":qty===5?"Recomendado":"Selección"
export function offerPrice(raffle:string,price:number){
 return raffle===cae ? price-Math.round(price/10) : price
}

type ReturnCart={raffle_id:string,qty:number,sent:number,reopened:string|null,state:string,email:string}
export function eligible(c:ReturnCart|null,raffle:string,qty:number){
 return !!c && c.raffle_id===cae && raffle===cae && c.qty===qty && [1,3,5].includes(qty) &&
 c.sent>0 && !!c.reopened && ["Abandonado","Activo","Secuencia completa","Error"].includes(c.state)
}
export function bestPrice(q:QuoteResult,pack:QuoteResult):QuoteResult{
 if(q.raffleId!==cae||pack.raffleId!==cae||q.requestedQuantity!==pack.requestedQuantity||pack.subtotal!==q.subtotal)return q
 const total=offerPrice(cae,pack.total)
 if(total<=0||total>=q.total)return q
 return {...q,total,discount:q.subtotal-total,metadata:{...q.metadata,recoverySavings:pack.total-total,packTotal:pack.total}}
}
