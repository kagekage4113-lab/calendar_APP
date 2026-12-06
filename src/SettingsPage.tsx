import { useContext, useRef, useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, Download, ExternalLink, Mail, Plus, Trash2, Upload } from 'lucide-react'
import { csv, download, exportBackup, restore, type Data } from './db.ts'
import { customPalette, defaults, maxAmount, newId, yen, type BirthdayName, type Category, type Rule, type Settings } from './domain.ts'
import { ThemeEditor } from './ThemeEditor.tsx'
import { resetCategories } from './industries.ts'
import { CategoryTemplatePicker } from './Onboarding.tsx'
import { ProfileManager } from './ProfileControls.tsx'
import { ProfileContext, useProfileDb, type Profile } from './profiles.ts'
import { ErrorText, errorMessage } from './ui.tsx'

const increments = [1, 10, 100, 1000, 10_000, 100_000, 1_000_000]

export function SettingsPage({ data, report, created }: { data: Data; report: (message: string) => void; created: (profile: Profile) => void }) {
  const { settings, customers, visits } = data
  const active = useContext(ProfileContext)
  const db = useProfileDb()
  const [error, setError] = useState('')
  const [ruleToEdit, setRuleToEdit] = useState<Rule | null>(null)
  const [categoryToEdit, setCategoryToEdit] = useState<Category | null>(null)
  const [ruleFormKey, setRuleFormKey] = useState(0)
  const [categoryFormKey, setCategoryFormKey] = useState(0)
  const [increment, setIncrement] = useState(10_000)
  const [editingTheme, setEditingTheme] = useState(false)
  const ruleAmount = useRef<HTMLInputElement>(null)
  const restoreInput = useRef<HTMLInputElement>(null)
  const activeTheme = settings.theme === 'cute' ? 'custom' : settings.theme
  const showThemeEditor = editingTheme || activeTheme === 'custom'

  async function update(change: (latest: Settings) => Settings) {
    setError('')
    try {
      await db.transaction('rw', db.settings, async () => {
        const latest = await db.settings.get('settings') ?? defaults
        await db.settings.put(change(latest))
      })
      return true
    } catch (cause) {
      setError(errorMessage(cause))
      return false
    }
  }

  async function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const amount = Number(form.get('amount'))
    const rule = { id: ruleToEdit?.id ?? newId(), amount, color: String(form.get('color')) }
    if (await update(latest => {
      if (latest.rules.some(item => item.amount === amount && item.id !== rule.id)) throw new Error('同じ金額のルールがすでにあります。')
      return { ...latest, rules: [...latest.rules.filter(item => item.id !== rule.id), rule] }
    })) {
      setRuleToEdit(null)
      setRuleFormKey(value => value + 1)
    }
  }

  function adjustAmount(direction: 1 | -1) {
    const input = ruleAmount.current
    if (!input) return
    const current = input.valueAsNumber
    const next = Math.trunc((Number.isFinite(current) ? current : 0) + increment * direction)
    input.value = String(Math.min(maxAmount, Math.max(1, next)))
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    if (!name) { setError('区分名を入力してください。'); return }
    const category = { id: categoryToEdit?.id ?? newId(), name, color: String(form.get('color')), archived: false }
    if (await update(latest => {
      if (latest.categories.some(item => item.name === name && !item.archived && item.id !== category.id)) throw new Error('同じ名前の区分がすでにあります。')
      return { ...latest, categories: categoryToEdit
        ? latest.categories.map(item => item.id === category.id ? category : item)
        : [...latest.categories, category] }
    })) {
      setCategoryToEdit(null)
      setCategoryFormKey(value => value + 1)
    }
  }

  function moveCategory(id: string, offset: number) {
    void update(latest => {
      const categories = [...latest.categories]
      const active = categories.filter(item => !item.archived)
      const from = active.findIndex(item => item.id === id)
      const other = active[from + offset]
      if (from === -1 || !other) return latest
      const first = categories.findIndex(item => item.id === id)
      const second = categories.findIndex(item => item.id === other.id)
      const current = categories[first]
      categories[first] = categories[second]
      categories[second] = current
      return { ...latest, categories }
    })
  }

  function exportCustomers() {
    download('myclient-customers.csv', csv([
      ['顧客ID', '顧客名', 'フリガナ', 'あだ名', 'タグ', '誕生日', 'メモ', '電話番号', 'LINE名', 'LINEリンク'],
      ...customers.map(item => [item.id, item.name, item.kana, item.nickname, item.tags.join('、'), item.birthday, item.memo,
        item.phone ?? '', item.lineName ?? '', item.lineLink ?? '']),
    ]), 'text/csv;charset=utf-8')
  }

  function exportVisits() {
    const names = new Map(customers.map(item => [item.id, item.name]))
    const categories = new Map(settings.categories.map(item => [item.id, item.name]))
    download('myclient-visits.csv', csv([
      ['営業日', '顧客ID', '顧客名', '金額', '区分', '会話メモ', '注文内容', '開始', '終了'],
      ...visits.map(item => [item.businessDate, item.customerId, names.get(item.customerId) ?? '', item.amount, categories.get(item.categoryId) ?? '', item.memo,
        item.order ?? '', item.startedAt ?? '', item.endedAt ?? '']),
    ]), 'text/csv;charset=utf-8')
  }

  const categories = settings.categories.filter(item => !item.archived)

  return <div className="page-stack">
    <ErrorText error={error}/>
    <ProfileManager active={active} created={created} report={report}/>
    <section className="panel settings-section">
      <h2>カレンダーの色分け</h2>
      <p className="muted">日計が設定額以上になると、その日のセルに色がつきます。</p>
      {settings.rules.length > 0 && <ul className="settings-list">{[...settings.rules].sort((a, b) => a.amount - b.amount).map(rule => <li key={rule.id}>
        <span className="color-dot" style={{ backgroundColor: rule.color }}/>
        <button className="text-button grow" onClick={() => { setRuleToEdit(rule); setRuleFormKey(value => value + 1) }}>{yen(rule.amount)}以上</button>
        <button className="icon-button" aria-label={yen(rule.amount) + 'の色分けを削除'} onClick={() => {
          if (ruleToEdit?.id === rule.id) { setRuleToEdit(null); setRuleFormKey(value => value + 1) }
          void update(latest => ({ ...latest, rules: latest.rules.filter(item => item.id !== rule.id) }))
        }}><Trash2 size={17}/></button>
      </li>)}</ul>}
      <form className="rule-form" key={ruleFormKey} onSubmit={saveRule}>
        <div className="rule-amount">
          <label htmlFor="rule-amount">金額（円）</label>
          <div className="amount-stepper">
            <input id="rule-amount" name="amount" ref={ruleAmount} type="number" inputMode="numeric" min={1} max={maxAmount}
              required defaultValue={ruleToEdit?.amount} placeholder="30000" onKeyDown={event => {
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                  event.preventDefault()
                  adjustAmount(event.key === 'ArrowUp' ? 1 : -1)
                }
              }}/>
            <button className="icon-button" type="button" aria-label={yen(increment) + '減らす'} onClick={() => adjustAmount(-1)}><ChevronDown/></button>
            <button className="icon-button" type="button" aria-label={yen(increment) + '増やす'} onClick={() => adjustAmount(1)}><ChevronUp/></button>
          </div>
        </div>
        <label className="increment-control">増減の桁<select value={increment} onChange={event => setIncrement(Number(event.currentTarget.value))}>
          {increments.map(value => <option key={value} value={value}>{yen(value)}</option>)}
        </select></label>
        <label>色<input name="color" type="color" defaultValue={ruleToEdit?.color ?? '#e797af'}/></label>
        <button className="button primary">{ruleToEdit ? '更新' : <><Plus size={17}/>追加</>}</button>
        {ruleToEdit && <button type="button" className="button subtle rule-cancel" onClick={() => { setRuleToEdit(null); setRuleFormKey(value => value + 1) }}>取消</button>}
      </form>
    </section>
    <section className="panel settings-section">
      <h2>表示と集計</h2>
      <div className="segmented" aria-label="テーマ">
        {([['light', 'ライト'], ['dark', 'ダーク']] as const).map(([theme, label]) =>
          <button key={theme} aria-pressed={!showThemeEditor && activeTheme === theme} onClick={() => {
            setEditingTheme(false)
            void update(latest => ({ ...latest, theme }))
          }}>{label}</button>)}
        <button aria-expanded={showThemeEditor} aria-pressed={showThemeEditor}
          onClick={() => setEditingTheme(true)}>カスタマイズ</button>
      </div>
      {showThemeEditor && <ThemeEditor key={JSON.stringify(settings.palette ?? customPalette)} palette={settings.palette ?? customPalette}
        categories={settings.categories} apply={async palette => {
          const saved = await update(latest => ({ ...latest, theme: 'custom', palette }))
          if (saved) report('配色を適用しました')
          return saved
        }}/>}
      <div className="filter-row">
        <label>営業日の切り替え<select value={settings.cutoff} onChange={event => {
          const cutoff = Number(event.currentTarget.value)
          void update(latest => ({ ...latest, cutoff }))
        }}>{Array.from({ length: 12 }, (_, hour) => <option key={hour} value={hour}>{hour}:00</option>)}</select></label>
        <label>集計の締め日<select value={settings.closing} onChange={event => {
          const closing = Number(event.currentTarget.value)
          void update(latest => ({ ...latest, closing }))
        }}><option value={0}>月末</option>{Array.from({ length: 28 }, (_, index) => <option key={index} value={index + 1}>{index + 1}日</option>)}</select></label>
      </div>
      <label>誕生日の表示名<select value={settings.birthdayName ?? 'name'} onChange={event => {
        const birthdayName = event.currentTarget.value as BirthdayName
        void update(latest => ({ ...latest, birthdayName }))
      }}>
        <option value="name">顧客名</option>
        <option value="nickname">あだ名</option>
        <option value="lineName">LINE名</option>
      </select></label>
    </section>
    <section className="panel settings-section">
      <h2>来店区分</h2>
      <CategoryTemplatePicker apply={async industry => {
        const applied = await update(latest => ({ ...latest, categories: resetCategories(latest.categories, industry) }))
        if (applied) {
          setCategoryToEdit(null)
          setCategoryFormKey(value => value + 1)
          report('来店区分を切り替えました')
        }
        return applied
      }}/>
      <ul className="settings-list">{categories.map((item, index) => <li key={item.id}>
        <span className="color-dot" style={{ backgroundColor: item.color }}/>
        <button className="text-button grow" onClick={() => { setCategoryToEdit(item); setCategoryFormKey(value => value + 1) }}>{item.name}</button>
        <button className="icon-button" aria-label={item.name + 'を上へ'} disabled={index === 0} onClick={() => moveCategory(item.id, -1)}><ChevronUp size={18}/></button>
        <button className="icon-button" aria-label={item.name + 'を下へ'} disabled={index === categories.length - 1} onClick={() => moveCategory(item.id, 1)}><ChevronDown size={18}/></button>
        <button className="icon-button" aria-label={item.name + 'を非表示'} onClick={() => {
          if (categoryToEdit?.id === item.id) { setCategoryToEdit(null); setCategoryFormKey(value => value + 1) }
          void update(latest => ({ ...latest, categories: latest.categories.map(entry => entry.id === item.id ? { ...entry, archived: true } : entry) }))
        }}><Trash2 size={17}/></button>
      </li>)}</ul>
      <form className="inline-form" key={categoryFormKey} onSubmit={saveCategory}>
        <label className="grow">区分名<input name="name" required maxLength={32} defaultValue={categoryToEdit?.name}/></label>
        <label>色<input name="color" type="color" defaultValue={categoryToEdit?.color ?? '#94518a'}/></label>
        <button className="button primary">{categoryToEdit ? '更新' : <><Plus size={17}/>追加</>}</button>
        {categoryToEdit && <button type="button" className="button subtle" onClick={() => { setCategoryToEdit(null); setCategoryFormKey(value => value + 1) }}>取消</button>}
      </form>
    </section>
    <section className="panel settings-section">
      <h2>バックアップ・機種変更</h2>
      <p className="muted">「{active.name}」の顧客・来店記録・写真・設定をまとめて保存します。機種変更のときは、前のスマホで保存したファイルを新しいスマホで選びます。</p>
      <div className="backup-actions">
        <button className="button primary" onClick={async () => {
          setError('')
          try { await exportBackup(db, active.name) } catch (cause) { setError(errorMessage(cause)) }
        }}><Download size={17}/>バックアップを保存</button>
        <button className="button subtle" onClick={() => restoreInput.current?.click()}><Upload size={17}/>バックアップから戻す</button>
      </div>
      <details className="spreadsheet-export">
        <summary>Excel用に書き出す</summary>
        <div className="backup-actions">
          <button className="button subtle" onClick={exportCustomers}><Download size={17}/>顧客一覧を保存</button>
          <button className="button subtle" onClick={exportVisits}><Download size={17}/>来店履歴を保存</button>
        </div>
      </details>
      <input type="file" hidden accept=".json,application/json" aria-label="バックアップファイル" ref={restoreInput} onChange={async event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setError('')
        try { if (await restore(db, file, active.name)) report('バックアップからデータを戻しました') }
        catch (cause) { setError(errorMessage(cause)) }
      }}/>
    </section>
    <section className="panel settings-section">
      <h2>このアプリについて</h2>
      <p className="muted">© 2026 Miko_Ai_Project</p>
      <h3>ご意見・不具合の報告</h3>
      <div className="contact-links">
        <a className="button subtle" href={'mailto:omebuailab@gmail.com?subject=' + encodeURIComponent('MyClient Noteへのフィードバック')}>
          <Mail size={17}/>omebuailab@gmail.com
        </a>
        <a className="button subtle" href="https://x.com/Miko_Ai_Project" target="_blank" rel="noreferrer">
          <ExternalLink size={17}/>X · @Miko_Ai_Project
        </a>
      </div>
    </section>
  </div>
}

