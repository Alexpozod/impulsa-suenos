export function ticketLookupEmail(pin: string) {
  if (!/^[0-9]{6}$/.test(pin)) throw new Error("invalid_lookup_code")
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Código de verificación · ImpulsaSueños Sorteos</title></head>
<body style="margin:0;background-color:#FAF9F5;color:#002314;font-family:Roboto,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Usa este código en Mis participaciones. Vence en 5 minutos.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#FAF9F5">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#FFFFFF" style="max-width:500px;border:1px solid #DDDCD5;border-radius:22px">
<tr><td align="center" style="padding:26px 20px 20px">
<img src="https://sorteos.impulsasuenos.com/raffles/brand/logo-impulsa-email.png" alt="ImpulsaSueños" width="180" height="60" style="display:block;border:0;color:#002314;font-weight:bold">
<div style="font-size:11px;font-weight:bold;color:#7048E8;letter-spacing:3px;margin-top:4px">SORTEOS</div>
</td></tr>
<tr><td align="center" style="padding:22px 22px 26px;border-top:1px solid #EDE8FD">
<h1 style="font-family:Urbanist,Arial,sans-serif;font-size:25px;line-height:32px;margin:0 0 10px;color:#002314">Tu código de verificación</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#002314">Ingresa este código en <strong>Mis participaciones</strong> para ver tus tickets.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#EDE8FD" style="border-radius:16px">
<tr><td align="center" style="padding:20px 4px 17px">
<div dir="ltr" style="color:#5D36CC;font-family:Arial,sans-serif;font-size:34px;line-height:42px;font-weight:700;letter-spacing:5px;padding-left:5px;white-space:nowrap">${pin}</div>
<div style="font-size:14px;line-height:21px;margin-top:6px;color:#002314">Válido por <strong>5 minutos</strong> · Un solo uso</div>
</td></tr></table>
<p style="font-size:14px;line-height:21px;margin:20px 0 0;color:#56665C">No compartas este código con nadie.<br>Si no lo solicitaste, ignora este correo.</p>
</td></tr></table>
</td></tr></table></body></html>`
}
