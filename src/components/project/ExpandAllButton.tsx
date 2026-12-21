interface ExpandAllButtonProps<K> {
  rows: K[]
  open: ReadonlySet<K>
  openOnly: (rows: K[]) => void
}

export function ExpandAllButton<K>({ rows, open, openOnly }: ExpandAllButtonProps<K>) {
  if (rows.length < 2) return null
  const anyOpen = rows.some(row => open.has(row))
  return (
    <button type="button" className="ds-setting-link ds-expand-all" onClick={() => openOnly(anyOpen ? [] : rows)}>
      {anyOpen ? 'Collapse all' : 'Expand all'}
    </button>
  )
}
