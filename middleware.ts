import { NextResponse, type NextRequest } from "next/server"

export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  const read = request.method === "GET" || request.method === "HEAD"
  if (process.env.RAFFLES_REHEARSAL === "isolated") {
    const db = process.env.NEXT_PUBLIC_SUPABASE_URL
    if (db === "https://raffles-build-only.invalid" && read && !path.startsWith("/api/")) {
      return NextResponse.next()
    }
    if (process.env.VERCEL_ENV === "preview" && process.env.RAFFLES_PAYMENT_PROVIDER === "payku-sandbox" &&
        db === "https://vdwtomdqsqfxkjylbnbp.supabase.co") {
      const checkoutRead = ["/raffles/ensayo-payku/checkout", "/api/raffles/ensayo-payku", "/raffles/my-tickets"].includes(path)
      const checkoutWrite = ["/api/raffles/quote", "/api/raffles/quote/options", "/api/raffles/create-payment", "/api/raffles/webhook/payku"].includes(path)
      if ((read && checkoutRead) || (request.method === "POST" && checkoutWrite)) return NextResponse.next()
    }
  }
  return new NextResponse("Operación deshabilitada en el ensayo.", { status: 503 })
}
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] }
