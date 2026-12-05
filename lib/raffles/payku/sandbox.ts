const endpoint = "https://des.payku.cl/api/transaction"
export const validKey = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,30}$/.test(value)

function config() {
  const token = process.env.RAFFLES_PAYKU_SANDBOX_TOKEN
  const origin = new URL(process.env.RAFFLES_PAYKU_SITE_ORIGIN || "")
  const rate = process.env.RAFFLES_PAYKU_TEST_FEE_PERCENT?.trim()
  if (!token || process.env.RAFFLES_REHEARSAL !== "isolated" ||
      process.env.VERCEL_ENV === "production" || origin.protocol !== "https:" ||
      !rate || !Number.isFinite(Number(rate)) || Number(rate) < 0 || Number(rate) > 100) {
    throw new Error("payku_sandbox_configuration")
  }
  return { token, origin: origin.origin, rate: Number(rate) }
}

async function request(url: string, token: string, body?: object) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET", redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  })
  if (!response.ok) throw new Error("payku_request_failed")
  return response.json()
}

export async function createSandboxPayment(input: {
  orderId: string, email: string, amount: number, subject: string
}) {
  const { token, origin, rate } = config()
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("invalid_clp")
  const data = await request(endpoint, token, {
    order: input.orderId, email: input.email, amount: input.amount, subject: input.subject,
    currency: "CLP", payment: 1, urlreturn: origin + "/raffles/my-tickets",
    urlnotify: origin + "/api/raffles/webhook/payku"
  })
  const url = new URL(data.url)
  if (!validKey(data.id) || url.origin !== "https://des.payku.cl" ||
      !["register","pending"].includes(data.status)) throw new Error("payku_invalid_checkout")
  return { token: data.id, url: url.href, rate }
}

export async function verifiedStatus(key: string, orderId: string, amount: number) {
  if (!validKey(key)) throw new Error("invalid_key")
  const result = await request(endpoint + "/" + key, config().token)
  if ((result.id !== key && result.payment?.payment_key !== key) || result.order !== orderId ||
      !Number.isSafeInteger(amount) || amount <= 0 || Number(result.amount) !== amount ||
      (result.payment?.currency && result.payment.currency !== "CLP")) throw new Error("payku_mismatch")
  if (result.status === "success" && (result.payment?.currency !== "CLP" ||
      result.nullify?.status || (result.gateway_response?.status && result.gateway_response.status !== "success"))) {
    throw new Error("payku_review_required")
  }
  if (!["pending","register","success","rejected"].includes(result.status)) throw new Error("payku_unknown_status")
  return result.status as "pending" | "register" | "success" | "rejected"
}
