// Return a complete sentence or omit the preview instead of cutting a word.
export function publicSummary(short?: string | null, description?: string | null) {
  const summary = short?.trim()
  const text = summary || description?.trim() || ""
  if (summary && summary.length <= 240 && !/(?:…|\.{3})$/.test(summary)) return summary
  const first = text.match(/^([\s\S]*?[.!?])(?=\s|$)/u)?.[1]
  if (first && first.length <= 240 && !first.endsWith("...")) return first
  return text.length <= 240 && !/(?:…|\.{3})$/.test(text) ? text : ""
}

export function legalDocument(value?: string | null) {
  if (value) {
    try {
      const url = new URL(value)
      if (url.protocol === "https:" && !url.username && !url.password) return url.href
    } catch { /* Missing or malformed document. */ }
  }
  return null
}
