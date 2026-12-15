export type Draft = Record<string, string>
export function editDiff(loaded: Draft, draft: Draft, fields: readonly string[]) {
  return fields.filter(field => loaded[field]?.trim() !== draft[field]?.trim())
    .map(field => ({ field, value: draft[field]! }))
}
export type Edits = ReturnType<typeof editDiff>
