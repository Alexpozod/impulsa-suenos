import { test } from "node:test"
import assert from "node:assert/strict"
import { confirmedFee, createPaykuPayment, verifiedStatus } from "../../lib/raffles/payku/transaction.ts"

test("Payku sandbox checkout and authenticated transaction verification", async t => {
  Object.assign(process.env, {
    RAFFLES_PAYKU_SANDBOX_TOKEN: "test", RAFFLES_REHEARSAL: "isolated",
    RAFFLES_PAYKU_SITE_ORIGIN: "https://preview.example", RAFFLES_PAYKU_TEST_FEE_PERCENT: "0",
    VERCEL_ENV: "preview"
  })
  for (const key of ["ETPAY", "MACH", "FINTOC", "PAGA_CON_TU_BANCO", "WEBPAY"]) {
    process.env[`RAFFLES_PAYKU_${key}_FEE_PERCENT`] = key === "WEBPAY" ? "2.79" : "1.79"
  }
  let response = { id: "trx1", status: "pending", url: "https://des.payku.cl/pay" }
  const calls = []
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options })
    return Response.json(response)
  })
  const input = { reservedUntil: new Date(Date.now() + 900000).toISOString(), orderId: "order1", email: "test@example.org", subject: "Ensayo", amount: 7000 }
  const session = await createPaykuPayment(input)
  assert.equal(session.token, "trx1")
  const payload = JSON.parse(calls[0].options.body)
  assert.match(payload.expired, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  await assert.rejects(createPaykuPayment({ ...input, reservedUntil: new Date().toISOString() }))
  assert.equal(payload.payment, 99)
  assert.equal(confirmedFee("Webpay", session.rates), 2.79)
  for (const name of ["Fintoc", "Etpay", "MACH", "Paga con tu banco"]) {
    assert.equal(confirmedFee(name, session.rates), 1.79)
  }
  assert.throws(() => confirmedFee("Otro", session.rates))
  assert.equal(payload.amount, 7000)
  assert.equal(payload.order, "order1")
  assert.equal(payload.urlnotify, "https://preview.example/api/raffles/webhook/payku")
  response = { id: "trx1", status: "success", order: "order1", amount: "7000", payment: { currency: "CLP" } }
  assert.equal((await verifiedStatus("trx1","order1",7000)).status, "success")
  assert.equal(calls.at(-1).options.headers.Authorization, "Bearer test")
  assert.equal(calls.at(-1).url, "https://des.payku.cl/api/transaction/trx1")
  await assert.rejects(verifiedStatus("trx2","order1",7000))
  await assert.rejects(verifiedStatus("trx1","order2",7000))
  await assert.rejects(verifiedStatus("trx1","order1",10000))
  response.payment.currency = "USD"
  await assert.rejects(verifiedStatus("trx1","order1",7000))
  response.payment.currency = "CLP"
  response.nullify = { status: "complete" }
  await assert.rejects(verifiedStatus("trx1","order1",7000))
  delete response.nullify
  for (const status of ["pending","rejected","register"]) {
    response.status = status
    assert.equal((await verifiedStatus("trx1","order1",7000)).status, status)
  }
  process.env.VERCEL_ENV = "production"
  await assert.rejects(createPaykuPayment(input))
})

test("Payku pilot normalizes the auth header, rejects foreign redirects and redacts errors", async t => {
  const env = { ...process.env }
  t.after(() => { process.env = env })
  Object.assign(process.env, { VERCEL_ENV: "production", RAFFLES_REHEARSAL: "",
    RAFFLES_PAYKU_PRODUCTION_TOKEN: " Bearer test-only  ", RAFFLES_PAYKU_SITE_ORIGIN: "https://sorteos.impulsasuenos.com" })
  for (const key of ["ETPAY", "MACH", "FINTOC", "PAGA_CON_TU_BANCO", "WEBPAY"]) {
    process.env[`RAFFLES_PAYKU_${key}_FEE_PERCENT`] = "1.79"
  }
  const input = { reservedUntil: new Date(Date.now()+900000).toISOString(), orderId:"test", email:"test@example.org", subject:"test", amount:1500 }
  let response = Response.json({status:"failed", message_error:"email:invalid,test-only:invalid,expired:invalid"},{status:422})
  t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.equal(options.headers.Authorization,"Bearer test-only")
    return response
  })
  await assert.rejects(createPaykuPayment(input), {message:"payku_http_422_email_expired"})
  response = Response.json({id:"trx1",status:"pending",url:"https://example.org/"})
  await assert.rejects(createPaykuPayment(input), {message:"payku_invalid_origin"})
  response = Response.json({id:"trx1",status:"pending",url:"https://app.payku.cl/pay"})
  assert.equal((await createPaykuPayment(input)).token,"trx1")
})
