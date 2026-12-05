import { test } from "node:test"
import assert from "node:assert/strict"
import { createSandboxPayment, verifiedStatus } from "../../lib/raffles/payku/sandbox.ts"

test("Payku sandbox checkout and authenticated transaction verification", async t => {
  Object.assign(process.env, {
    RAFFLES_PAYKU_SANDBOX_TOKEN: "test", RAFFLES_REHEARSAL: "isolated",
    RAFFLES_PAYKU_SITE_ORIGIN: "https://preview.example", RAFFLES_PAYKU_TEST_FEE_PERCENT: "0",
    VERCEL_ENV: "preview"
  })
  let response = { id: "trx1", status: "pending", url: "https://des.payku.cl/pay" }
  const calls = []
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options })
    return Response.json(response)
  })
  const input = { orderId: "order1", email: "test@example.org", subject: "Ensayo", amount: 7000 }
  const session = await createSandboxPayment(input)
  assert.equal(session.token, "trx1")
  const payload = JSON.parse(calls[0].options.body)
  assert.equal(payload.amount, 7000)
  assert.equal(payload.order, "order1")
  assert.equal(payload.urlnotify, "https://preview.example/api/raffles/webhook/payku")
  response = { id: "trx1", status: "success", order: "order1", amount: "7000", payment: { currency: "CLP" } }
  assert.equal(await verifiedStatus("trx1","order1",7000), "success")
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
    assert.equal(await verifiedStatus("trx1","order1",7000), status)
  }
  process.env.VERCEL_ENV = "production"
  await assert.rejects(createSandboxPayment(input))
})
