import { createHmac, timingSafeEqual } from "node:crypto"

// Checkout Pro payment notifications: bind the processed payment to the
// signed data.id query parameter, not to an unsigned body field.
export function verifyMercadoPagoPaymentSignature(
  url: URL, headers: Headers, secret: string
): string | null {
  if (!secret) return null
  const ids = url.searchParams.getAll("data.id")
  const paymentId = ids.length === 1 ? ids[0] : ""
  const requestId = headers.get("x-request-id")
  const signature = headers.get("x-signature")
  if (!/^\d+$/.test(paymentId) || !requestId || !signature) return null
  const parts = signature.split(",").map(part => part.trim())
  const timestamps = parts.filter(part => part.startsWith("ts="))
  const hashes = parts.filter(part => part.startsWith("v1="))
  if (timestamps.length !== 1 || hashes.length !== 1) return null
  const ts = timestamps[0].slice(3)
  const hash = hashes[0].slice(3)
  if (!/^\d+$/.test(ts) || !/^[a-fA-F0-9]{64}$/.test(hash)) return null
  const expected = createHmac("sha256", secret)
    .update(`id:${paymentId};request-id:${requestId};ts:${ts};`)
    .digest()
  const actual = Buffer.from(hash, "hex")
  return timingSafeEqual(expected, actual) ? paymentId : null
}
