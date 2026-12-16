import { createClient }
from "@supabase/supabase-js"

const supabase =
  createClient(

    process.env
      .NEXT_PUBLIC_SUPABASE_URL!,

    process.env
      .SUPABASE_SERVICE_ROLE_KEY!

  )

interface CheckRateLimitParams {

  key: string

  route: string

  limit?: number

  windowMinutes?: number

}

export async function
checkRateLimit({

  key,

  route,

  limit = 20,

  windowMinutes = 1

}: CheckRateLimitParams) {

  const { data, error } = await supabase.schema("raffles")
    .rpc("claim_rate_limit_v1", {
      p_key: key, p_route: route, p_limit: limit, p_minutes: windowMinutes
    })
    .then(result => result, () => ({ data: null, error: true }))

  if (error || !Number.isInteger(data) || data < -1 || data >= limit) {
    throw new Error("raffles_counter_unavailable")
  }
  return { allowed: data >= 0, remaining: Math.max(0, data) }
}
