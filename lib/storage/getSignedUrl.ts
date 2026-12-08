import { supabase } from "@/src/lib/supabase"

export async function getSignedUrl(
  bucket: string,
  path: string
): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) return null

    const res = await fetch("/api/storage/signed-url", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ bucket, path }),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error("Signed URL error:", data.error);
      return null;
    }

    return data.url;
  } catch (err) {
    console.error("Signed URL fetch failed", err);
    return null;
  }
}