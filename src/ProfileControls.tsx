import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { profileNameLimit, saveProfile, type Profile } from './profiles.ts'
import { ErrorText, errorMessage } from './ui.tsx'

export function ProfileSwitcher({ profiles, active, select }: {
  profiles: Profile[]; active: Profile; select: (id: string) => void
}) {
  if (profiles.length < 2) return null
  return <select className="profile-switcher" aria-label="プロフィールを切り替える"
    value={active.id} onChange={event => select(event.currentTarget.value)}>
    {profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
  </select>
}

export function ProfileManager({ active, created, report }: {
  active: Profile; created: (profile: Profile) => void; report: (message: string) => void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>, existing?: Profile) {
    event.preventDefault()
    if (busy) return
    const name = String(new FormData(event.currentTarget).get('name'))
    setBusy(true)
    setError('')
    try {
      const profile = await saveProfile(name, existing)
      if (existing) report('プロフィール名を変更しました')
      else created(profile)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel settings-section">
    <h2>プロフィール</h2>
    <form className="inline-form" key={active.name} onSubmit={event => void submit(event, active)}>
      <label className="grow">使用中のプロフィール名<input name="name" required maxLength={profileNameLimit} defaultValue={active.name}/></label>
      <button className="button subtle" disabled={busy}>名前を保存</button>
    </form>
    <details className="spreadsheet-export">
      <summary>プロフィールを追加</summary>
      <form className="inline-form" onSubmit={event => void submit(event)}>
        <label className="grow">新しいプロフィール名<input name="name" required maxLength={profileNameLimit} placeholder="例：昼の仕事"/></label>
        <button className="button primary" disabled={busy}><Plus size={16}/>作成</button>
      </form>
    </details>
    <ErrorText error={error}/>
  </section>
}
