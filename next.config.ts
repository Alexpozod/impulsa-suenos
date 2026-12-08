/** @type {import('next').NextConfig} */
// Only the isolated audit branch may use these synthetic build values.
// Never log actual environment values. Other branches retain their existing behavior.
if (process.env.VERCEL_GIT_COMMIT_REF === "security/crowdfunding-private-documents-20261208") {
  if (process.env.VERCEL_ENV !== "preview") {
    throw new Error("Audit branch requires an isolated Preview deployment.")
  }
  const expectedAuditEnv = {
  "NEXT_PUBLIC_SUPABASE_URL": "http://127.0.0.1:54321",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY": "fixture-anon-not-a-real-key",
  "SUPABASE_SERVICE_ROLE_KEY": "fixture-service-not-a-real-key",
  "MERCADOPAGO_ACCESS_TOKEN": "TEST-placeholder-no-real-credentials",
  "NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY": "TEST-placeholder",
  "RESEND_API_KEY": "re_fixture_not_a_real_key",
  "NEXT_PUBLIC_APP_URL": "https://example.invalid",
  "NEXT_PUBLIC_BASE_URL": "https://example.invalid",
  "WEBHOOK_SECRET": "fixture-webhook-secret",
  "INTERNAL_API_SECRET": "fixture-internal-secret",
  "RAFFLES_INTERNAL_API_KEY": "fixture-raffles-key",
  "FLOW_BASE_URL": "http://127.0.0.1:54322",
  "FLOW_API_KEY": "fixture-flow-key",
  "FLOW_SECRET_KEY": "fixture-flow-secret",
  "NEXT_PUBLIC_FLOW_RETURN_URL": "https://example.invalid",
  "NEXT_PUBLIC_FLOW_CONFIRMATION_URL": "https://example.invalid",
  "ADMIN_EMAIL": "audit@example.invalid",
  "ADMIN_USER": "audit@example.invalid",
  "ADMIN_PASS": "disabled-fixture-not-a-real-password",
  "ADMIN_SECRET": "disabled-fixture-admin",
  "NEXT_PUBLIC_ADMIN_SECRET": "disabled-fixture-public"
}
  const mismatches = Object.entries(expectedAuditEnv)
    .filter(([key, expected]) => process.env[key] !== expected)
    .map(([key]) => key)
  if (mismatches.length) {
    throw new Error("Audit Preview requires synthetic values for: " + mismatches.join(", "))
  }
}
const nextConfig = {
  turbopack: {},
}

export default nextConfig
