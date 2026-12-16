export const site="https://sorteos.impulsasuenos.com/raffles"
export function esc(value:unknown){
 return String(value??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")
}
export function button(url:string,label:string){
 if(!/^https:\/\//i.test(url))return ""
 return `<p style="margin:18px 0;text-align:center"><a href="${esc(url)}" style="display:inline-block;background-color:#7048E8;color:#FFFFFF;border-radius:12px;padding:14px 22px;font-weight:bold;text-decoration:none;line-height:22px">${esc(label)}</a></p>`
}
export function box(content:string){
 return `<div style="background-color:#EDE8FD;color:#002314;text-align:center;margin:18px 0;padding:16px 12px;border-radius:16px;overflow-wrap:anywhere">${content}</div>`
}
export function frame(title:string,preview:string,content:string,footer:string){
 return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ImpulsaSueños Sorteos</title></head>
<body style="margin:0;background-color:#FAF9F5;color:#002314;font-family:Roboto,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${esc(preview)}</div>
<div style="background-color:#FAF9F5;padding:24px 12px">
<div style="background-color:#FFFFFF;margin:0 auto;max-width:500px;border:1px solid #DDDCD5;border-radius:22px">
<div style="text-align:center;padding:26px 20px 20px">
<img src="${site}/brand/logo-impulsa-email.png" alt="ImpulsaSueños" width="180" height="60" style="display:inline-block;width:180px;height:60px;border:0;color:#002314;font-weight:bold">
<div style="font-size:11px;font-weight:bold;color:#7048E8;letter-spacing:3px;margin-top:4px">SORTEOS</div></div>
<div style="text-align:center;padding:22px 20px 26px;border-top:1px solid #EDE8FD;font-size:16px;line-height:24px;overflow-wrap:anywhere">
<h1 style="font-family:Urbanist,Arial,sans-serif;font-size:24px;line-height:32px;margin:0 0 10px;color:#002314">${esc(title)}</h1>
${content}
<div style="font-size:14px;line-height:21px;margin:20px 0 0;color:#56665C">${footer}</div>
</div></div></div></body></html>`
}
type Ticket={ticket_code:string}
type Resource={title:string,description:string,downloadUrl:string,expiresInDays:number}
export function participation(title:string,tickets:Ticket[],resources:Resource[],gift?:{buyerName:string,campaignName?:string|null,reason?:string|null},provider?:"payku"){
 const heading=gift?"Participaciones de cortesía":provider==="payku"?"¡Tu pago con Payku está confirmado!":"¡Tu pago está confirmado!"
 const subtitle=gift?"Estas participaciones son gratuitas. No necesitas realizar ningún pago.":"Guarda este correo como comprobante de compra y asignación de participaciones."
 const lines=gift?[gift.buyerName&&"Hola, "+gift.buyerName,gift.campaignName&&"Promoción · "+gift.campaignName,gift.reason].filter(Boolean):[]
 const codes=tickets.map(t=>t.ticket_code)
 const downloads=resources.filter(r=>/^https:\/\//i.test(r.downloadUrl))
 const text=[heading,title,...lines,subtitle,"Tus participaciones",codes.join(", "),...downloads.map(r=>[r.title,r.description,"Descarga disponible durante "+r.expiresInDays+" días",r.downloadUrl].join("\n")),"Mis participaciones",site+"/my-tickets","Ver sorteos",site].join("\n\n")
 const html=frame(heading,"Ya puedes consultar tus números en Mis participaciones.",
 `<strong>${esc(title)}</strong>${lines.map(l=>"<p>"+esc(l)+"</p>").join("")}<p>${subtitle}</p>`+
 box('<b>Tus participaciones</b><br>'+codes.map(c=>'<span style="display:inline-block;color:#5D36CC;font-size:19px;font-weight:bold;margin:6px">'+esc(c)+'</span>').join(" "))+
 button(site+"/my-tickets","Ver mis participaciones")+
 (downloads.length?'<h2 style="font-size:20px">Tus recursos digitales</h2>'+downloads.map(r=>
 `<div style="border-top:1px solid #EDE8FD;padding-top:16px"><b>${esc(r.title)}</b><p>${esc(r.description)}</p>Descarga disponible durante <strong>${esc(r.expiresInDays)} días</strong>.${button(r.downloadUrl,"Descargar")}</div>`).join(""):""),
 `Conserva este correo. Los resultados se publicarán en <a style="color:#5D36CC" href="${site}">ImpulsaSueños Sorteos</a>.`)
 return {html,text}
}
export function partnerCode(code:string){
 if(!/^\d{6}$/.test(code))throw Error("invalid_code")
 return frame("Tu código de seguridad","Código de verificación para afiliados.",
 "Usa este código para confirmar tu solicitud en el panel de afiliados."+
 box('<strong style="font-size:32px;line-height:42px;letter-spacing:5px;color:#5D36CC">'+code+'</strong><br>Válido por 5 minutos · Un solo uso'),
 "No compartas este código. Si no lo solicitaste, ignora este mensaje.")
}
