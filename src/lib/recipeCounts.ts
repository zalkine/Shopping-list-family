/** How many recipes in total, per tag (the recipe categories), and with no tag at all. */
export function recipeCounts(rows: { tags: string[] }[]) {
  const byTag = new Map<string, number>()
  let untagged = 0
  for (const r of rows) {
    const tags = [...new Set(r.tags)]
    if (tags.length === 0) untagged++
    for (const g of tags) byTag.set(g, (byTag.get(g) ?? 0) + 1)
  }
  const tags = [...byTag.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return { total: rows.length, tags, untagged }
}
