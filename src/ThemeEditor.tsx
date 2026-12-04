import { useState, type CSSProperties } from 'react'
import { BarChart3, CalendarDays, Plus } from 'lucide-react'
import { contrastText, customPalette, type Settings, type ThemePalette } from './domain.ts'

const fields = [
  ['background', '背景'], ['surface', 'カード'], ['ink', '文字'], ['accent', 'アクセント'], ['border', '枠線'],
] as const

export function paletteVariables(palette: ThemePalette) {
  return {
    '--custom-background': palette.background,
    '--custom-surface': palette.surface,
    '--custom-ink': palette.ink,
    '--custom-accent': palette.accent,
    '--custom-on-accent': contrastText(palette.accent),
    '--custom-border': palette.border,
  }
}

export function ThemeEditor({ palette, categories, apply }: {
  palette: ThemePalette; categories: Settings['categories']; apply: (palette: ThemePalette) => Promise<boolean>
}) {
  const [draft, setDraft] = useState(palette)
  const [saving, setSaving] = useState(false)
  const sampleCategory = categories.find(category => category.id === 'nomination' && !category.archived) ??
    categories.find(category => !category.archived)

  return <div className="theme-editor" id="theme-editor">
    <div className="palette-fields">{fields.map(([key, label]) => <label key={key}>
      {label}<input type="color" value={draft[key]} onChange={event => {
        const color = event.currentTarget.value
        setDraft(current => ({ ...current, [key]: color }))
      }}/>
    </label>)}</div>
    <div className="theme-preview" data-theme="custom" style={paletteVariables(draft) as CSSProperties}>
      <h3>プレビュー</h3>
      <div className="preview-card">
        <div className="preview-heading"><CalendarDays size={17}/>カレンダー <strong>¥28,000</strong></div>
        <span className="calendar-band" style={sampleCategory ? {
          '--band-bg': sampleCategory.color, '--band-ink': contrastText(sampleCategory.color),
        } as CSSProperties : undefined}>
          <span className="band-name">あっくん</span><span className="band-amount">¥18,000</span>
        </span>
        <div className="preview-footer">
          <div className="preview-bars" aria-hidden="true"><BarChart3 size={19}/><span/><span/><span/></div>
          <span className="button primary"><Plus size={16}/>来店登録</span>
        </div>
      </div>
    </div>
    <div className="form-actions">
      <button type="button" className="button subtle" disabled={saving} onClick={() => setDraft(customPalette)}>初期色に戻す</button>
      <button type="button" className="button primary" disabled={saving} onClick={async () => {
        setSaving(true)
        try { await apply(draft) } finally { setSaving(false) }
      }}>配色を適用</button>
    </div>
  </div>
}
