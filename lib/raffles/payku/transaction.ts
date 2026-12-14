const mediaKeys: Record<string, string> = {
  webpay: "WEBPAY", "webpay plus": "WEBPAY", etpay: "ETPAY", mach: "MACH",
  "mach bank": "MACH", fintoc: "FINTOC", "paga con tu banco": "PAGA_CON_TU_BANCO"
}

export function configuredFees() {
  const rates: Record<string, number> = {}
  for (const key of new Set(Object.values(mediaKeys))) {
    const value = process.env[`RAFFLES_PAYKU_${key}_FEE_PERCENT`]?.trim()
    if (!value || !/^\d+(?:\.\d+)?$/.test(value) || Number(value) > 100) {
      throw new Error("payku_missing_fee_" + key)
    }
    rates[key] = Number(value)
  }
  return rates
}

export function confirmedFee(media: unknown, rates: Record<string, number>) {
  const name = typeof media === "string" ? media.trim().toLowerCase() : ""
  const rate = Object.hasOwn(mediaKeys, name) ? rates[mediaKeys[name]] : undefined
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new Error("payku_unrecognized_medium")
  }
  return rate
}
export const validKey = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,30}$/.test(value)

function config() {
  if (process.env.VERCEL_ENV === "production") {
    const token = process.env.RAFFLES_PAYKU_PRODUCTION_TOKEN?.trim().replace(/^Bearer\s+/i, "").trim()
    if (!token ||
        process.env.RAFFLES_PAYKU_SITE_ORIGIN !== "https://sorteos.impulsasuenos.com" ||
        process.env.RAFFLES_REHEARSAL === "isolated") throw new Error("payku_production_configuration")
    return { token, origin: "https://sorteos.impulsasuenos.com", gateway: "https://app.payku.cl" }
  }
  const token = process.env.RAFFLES_PAYKU_SANDBOX_TOKEN
  const origin = new URL(process.env.RAFFLES_PAYKU_SITE_ORIGIN || "")
  if (!token || process.env.RAFFLES_REHEARSAL !== "isolated" ||
      origin.protocol !== "https:") {
    throw new Error("payku_sandbox_configuration")
  }
  return { token, origin: origin.origin, gateway: "https://des.payku.cl" }
}

async function request(url: string, token: string, body?: object) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET", redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || data?.status === "failed" || !data) {
    // Only return known field names. A gateway response may contain credentials or buyer data.
    const fields = String(data?.message_error ?? "").toLowerCase().split(",")
      .map(part => part.split(":")[0].trim())
      .filter(field => /^(order|email|amount|expired|subject|payment|currency|urlreturn|urlnotify)$/.test(field))
    throw new Error(["payku_http", response.status, ...new Set(fields)].join("_"))
  }
  return data
}

// Leave time for Payku to notify us before the reservation can be released.
export function paykuExpiration(reservedUntil: string) {
  const deadline = Date.parse(reservedUntil) - 3 * 60_000
  if (!Number.isFinite(deadline) || deadline <= Date.now() + 6 * 60_000) {
    throw new Error("payku_reservation_too_short")
  }
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Santiago", dateStyle: "short", timeStyle: "medium", hourCycle: "h23"
  }).format(deadline)
}

export async function createPaykuPayment(input: {
  reservedUntil: string
  orderId: string, email: string, amount: number, subject: string
}) {
  const { token, origin, gateway } = config()
  const rates = configuredFees()
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("invalid_clp")
  const data = await request(gateway + "/api/transaction", token, {
    order: input.orderId, email: input.email, amount: input.amount, subject: input.subject,
    expired: paykuExpiration(input.reservedUntil),
    currency: "CLP", payment: 99, urlreturn: origin + "/raffles/my-tickets",
    urlnotify: origin + "/api/raffles/webhook/payku"
  })
  if (!validKey(data.id)) throw new Error("payku_invalid_id")
  if (!["register","pending"].includes(data.status)) throw new Error("payku_invalid_status")
  if (typeof data.url !== "string" || !URL.canParse(data.url)) throw new Error("payku_invalid_url")
  const url = new URL(data.url)
  // Only accept the URL returned directly by the authenticated Payku POST.
  // The hosted checkout can be served separately from the API. Keep sandbox isolated.
  const pilot = gateway === "https://app.payku.cl" && process.env.RAFFLES_PAYMENT_PROVIDER === "payku-admin"
  const hosted = /^(?:[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.)?payku\.(?:cl|com)$/.test(url.hostname)
  const nonProduction = /^(?:des|dev|test|testing|sandbox|staging|qa|demo)/.test(url.hostname)
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      (url.origin !== gateway && !(pilot && hosted && !nonProduction))) {
    throw new Error("payku_invalid_origin")
  }
  // Record only the vetted host to pin production to the observed checkout.
  if (pilot) console.info("raffles_payku_checkout_host", url.hostname)
  return { token: data.id, url: url.href, rates }
}

export async function verifiedStatus(key: string, orderId: string, amount: number) {
  if (!validKey(key)) throw new Error("invalid_key")
  const { gateway, token } = config()
  const result = await request(gateway + "/api/transaction/" + key, token)
  if ((result.id !== key && result.payment?.payment_key !== key) || result.order !== orderId ||
      !Number.isSafeInteger(amount) || amount <= 0 || Number(result.amount) !== amount ||
      (result.payment?.currency && result.payment.currency !== "CLP")) throw new Error("payku_mismatch")
  if (result.status === "success" && (result.payment?.currency !== "CLP" ||
      result.nullify?.status || (result.gateway_response?.status && result.gateway_response.status !== "success"))) {
    throw new Error("payku_review_required")
  }
  if (!["pending","register","success","rejected"].includes(result.status)) throw new Error("payku_unknown_status")
  return { status: result.status as string, media: result.payment?.media as unknown }
}
