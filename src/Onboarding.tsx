import { useContext, useRef, useState, type ReactNode } from 'react'
import { Briefcase, HandHeart, MoonStar, Scissors, SlidersHorizontal, Upload } from 'lucide-react'
import { restore, startUsing } from './db.ts'
import { industries, type Industry } from './industries.ts'
import { ProfileContext, useProfileDb } from './profiles.ts'
import { ErrorText, errorMessage } from './ui.tsx'

const industryIcons = {
  night: MoonStar,
  salon: Scissors,
  wellness: HandHeart,
  field: Briefcase,
  blank: SlidersHorizontal,
}

function IndustryOptions({ selected, select, disabled }: {
  selected: Industry | undefined; select: (industry: Industry) => void; disabled: boolean
}) {
  return <fieldset className="industry-list" disabled={disabled} aria-label="仕事のテンプレート">
    {industries.map(item => {
      const Icon = industryIcons[item.id]
      return <label className="industry-option" key={item.id}>
        <input type="radio" name="industry" value={item.id} checked={selected === item.id} onChange={() => select(item.id)}/>
        <span className="industry-icon"><Icon size={20}/></span>
        <span className="industry-copy">
          <strong>{item.title}</strong>
          <small>{item.names.length ? item.names.join('・') : '来店区分を空欄から始める'}</small>
        </span>
      </label>
    })}
  </fieldset>
}

export function CategoryTemplatePicker({ apply }: { apply: (industry: Industry) => Promise<boolean> }) {
  const [selected, select] = useState<Industry>()
  const [busy, setBusy] = useState(false)

  async function confirmChange() {
    const template = industries.find(item => item.id === selected)
    if (!template || busy || !window.confirm(
      '「' + template.title + '」に切り替えますか？\n変更するのは、今後の来店登録で使う区分だけです。',
    )) return
    setBusy(true)
    try { if (await apply(template.id)) select(undefined) }
    finally { setBusy(false) }
  }

  return <details className="spreadsheet-export industry-preview">
    <summary>来店区分のテンプレートを変更</summary>
    <IndustryOptions selected={selected} select={select} disabled={busy}/>
    <button type="button" className="button subtle" disabled={!selected || busy} onClick={confirmChange}>
      このテンプレートを適用
    </button>
  </details>
}

export function Onboarding({ switcher }: { switcher: ReactNode }) {
  const profile = useContext(ProfileContext)
  const db = useProfileDb()
  const [selected, select] = useState<Industry>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const restoreInput = useRef<HTMLInputElement>(null)

  async function begin() {
    if (!selected || busy) return
    setBusy(true)
    setError('')
    try { await startUsing(db, selected) } catch (cause) { setError(errorMessage(cause)) }
    finally { setBusy(false) }
  }

  async function restoreBackup(file: File) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await restore(db, file, profile.name) } catch (cause) { setError(errorMessage(cause)) }
    finally { setBusy(false) }
  }

  return <main className="onboarding">
    <div className="onboarding-top">
      <div className="brand"><img src={import.meta.env.BASE_URL + 'icon.svg'} width="34" height="34" alt=""/><span>MyClient Note</span></div>
      {switcher}
    </div>
    <section className="panel onboarding-panel">
      <header className="onboarding-heading">
        <h1>仕事に合う設定で始める</h1>
        <p className="muted">最初に使う来店区分を選びます。あとから設定で変更できます。</p>
      </header>
      <IndustryOptions selected={selected} select={select} disabled={busy}/>
      <ErrorText error={error}/>
      <button className="button primary full-width" disabled={!selected || busy} onClick={begin}>この設定で始める</button>
      <button className="text-button onboarding-restore" disabled={busy} onClick={() => restoreInput.current?.click()}>
        <Upload size={16}/>バックアップから戻す
      </button>
      <input type="file" hidden accept=".json,application/json" aria-label="バックアップファイル" ref={restoreInput} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void restoreBackup(file)
      }}/>
    </section>
  </main>
}
