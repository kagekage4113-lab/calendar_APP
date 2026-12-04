import { useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Check, Delete, Plus, Search, Trash2, X } from 'lucide-react'
import { deleteVisit, saveVisit } from './db.ts'
import { useProfileDb } from './profiles.ts'
import { addDay, findCustomer, group, maxAmount, newCustomer, newId, validDate, validTime, yen, type Customer, type Settings, type Visit, type VisitPhoto } from './domain.ts'
import { ErrorText, errorMessage } from './ui.tsx'
import { preparePhoto } from './VisitPhotos.tsx'

const customerNameLimit = 80

export function VisitForm({ date, visit, today, customers, visits, settings, initialCustomer, saved }: {
  date: string; visit?: Visit; today: string; customers: Customer[]; visits: Visit[]
  settings: Settings; initialCustomer?: string; saved: (date: string, deleted?: boolean) => void
}) {
  const db = useProfileDb()
  const [selectedDate, setDate] = useState(visit?.businessDate ?? date)
  const [customerId, setCustomerId] = useState(visit?.customerId ?? initialCustomer ?? '')
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState<number | null>(visit?.amount ?? null)
  const [categoryId, setCategoryId] = useState(visit?.categoryId ?? '')
  const [memo, setMemo] = useState(visit?.memo ?? '')
  const [order, setOrder] = useState(visit?.order ?? '')
  const [start, setStart] = useState(visit?.startedAt ?? '')
  const [end, setEnd] = useState(visit?.endedAt ?? '')
  const [addedPhotos, setAddedPhotos] = useState<Omit<VisitPhoto, 'visitId'>[]>([])
  const [removedPhotoIds, setRemovedPhotoIds] = useState<string[]>([])
  const [pickingPhotos, setPickingPhotos] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const storedPhotos = useLiveQuery(() => visit ? db.photos.where('visitId').equals(visit.id).toArray() : [], [db, visit?.id], [])
  const photos = [...storedPhotos.filter(photo => !removedPhotoIds.includes(photo.id)), ...addedPhotos]

  const recentIds = [...new Set([...visits].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(item => item.customerId))]
  const counts = group(visits, 'customerId')
  const frequent = [...customers].sort((a, b) => (counts.get(b.id)?.length ?? 0) - (counts.get(a.id)?.length ?? 0))
  const suggested = [...new Set([...recentIds.slice(0, 3), ...frequent.slice(0, 3).map(person => person.id)])]
  const selected = customers.find(person => person.id === customerId)
  const searchTerm = query.trim()
  const matches = searchTerm ? customers.filter(person => findCustomer(person, searchTerm)) :
    suggested.flatMap(id => customers.find(person => person.id === id) ?? [])
  const availableCategories = settings.categories.filter(category => !category.archived || category.id === categoryId)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || pickingPhotos) return
    if (!validDate(selectedDate)) { setError('有効な営業日を入力してください。'); return }
    if (adding ? !name.trim() : !selected) { setError('顧客を選ぶか、新しい顧客名を入力してください。'); return }
    if (adding && name.trim().length > customerNameLimit) { setError('顧客名は80文字以内で入力してください。'); return }
    if (amount === null) { setError('利用金額を入力してください。'); return }
    if ((start && !validTime(start)) || (end && !validTime(end))) { setError('有効な来店時間を入力してください。'); return }
    setBusy(true)
    setError('')
    try {
      const person = adding ? newCustomer(name.trim()) : undefined
      await saveVisit(db, {
        id: visit?.id ?? newId(), customerId: person?.id ?? customerId,
        businessDate: selectedDate, amount, categoryId, memo: memo.trim(),
        order: order.trim(), startedAt: start, endedAt: end,
        createdAt: visit?.createdAt ?? new Date().toISOString(),
      }, person, addedPhotos, removedPhotoIds)
      saved(selectedDate)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  async function remove() {
    if (!visit || busy || pickingPhotos || !window.confirm('この来店記録を削除しますか？')) return
    setBusy(true)
    try {
      await deleteVisit(db, visit.id)
      saved(visit.businessDate, true)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  async function addPhotos(files: File[]) {
    if (!files.length) return
    setPickingPhotos(true)
    setPhotoError('')
    const failed: string[] = []
    try {
      for (const file of files) {
        try {
          const photo = await preparePhoto(file)
          setAddedPhotos(items => [...items, photo])
        } catch {
          failed.push(file.name)
        }
      }
      if (failed.length) setPhotoError('開けなかった写真があります。別の画像を選んでください。 ' + failed.join('、'))
    } finally {
      setPickingPhotos(false)
    }
  }

  return <form className="form-stack visit-form" onSubmit={submit}>
    <div className="date-controls">
      <label>営業日<input aria-label="営業日" type="date" required value={selectedDate} onChange={event => setDate(event.currentTarget.value)}/></label>
      <button type="button" className="button subtle" onClick={() => setDate(today)}>今日</button>
      <button type="button" className="button subtle" onClick={() => setDate(addDay(today, -1))}>昨日</button>
    </div>
    <div className="form-group">
      <div className="form-heading"><span>顧客</span>
        <button type="button" className="text-button" onClick={() => setAdding(!adding)}>
          {adding ? '既存の顧客を選ぶ' : <><Plus size={16}/>新規顧客</>}
        </button>
      </div>
      {adding
        ? <input aria-label="新しい顧客名" placeholder="顧客名" value={name} maxLength={customerNameLimit} required onChange={event => setName(event.currentTarget.value)}/>
        : <>
          {selected && <div className="selected-customer"><Check size={17}/>{selected.name}</div>}
          <div className="search"><Search size={18}/><input aria-label="顧客を検索" placeholder="顧客を検索" value={query} onChange={event => setQuery(event.currentTarget.value)}/></div>
          {matches.length > 0 && <div className="chips">{matches.map(person =>
            <button type="button" className={'chip' + (person.id === customerId ? ' active' : '')} key={person.id}
              onClick={() => { setCustomerId(person.id); setQuery('') }}>{person.name}</button>
          )}</div>}
          {searchTerm && !matches.length && <div className="search-empty">
            <p className="muted">該当する顧客がいません</p>
            <button type="button" className="text-button" onClick={() => {
              setName(searchTerm)
              setAdding(true)
              setError('')
            }}><Plus size={16}/>この名前で新規顧客として登録</button>
          </div>}
        </>}
    </div>
    <div className="form-group amount-group">
      <div className="form-heading">
        <span>利用金額</span><output aria-label="入力金額">{amount === null ? '¥—' : yen(amount)}</output>
        <button type="button" className="chip clear-amount" onClick={() => setAmount(null)}>クリア</button>
      </div>
      <div className="quick-grid">
        {[100, 1000, 5000, 10000].map(value => <button type="button" className="chip" key={value}
          onClick={() => setAmount(current => Math.min(maxAmount, (current ?? 0) + value))}>+{value.toLocaleString('ja-JP')}</button>)}
      </div>
      <div className="keypad" aria-label="金額テンキー">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, '00', 0, 'back'].map(key => <button type="button" key={key}
          aria-label={key === 'back' ? '一桁削除' : undefined} onClick={() => setAmount(current => key === 'back'
            ? current === null || current < 10 ? null : Math.floor(current / 10)
            : Math.min(maxAmount, Number(String(current ?? 0) + String(key))))}>
          {key === 'back' ? <Delete size={19}/> : key}
        </button>)}
      </div>
    </div>
    {availableCategories.length > 0 && <div className="form-group">
      <span className="form-heading">区分</span>
      <div className="chips">
        {availableCategories.map(category =>
          <button type="button" className={'chip' + (category.id === categoryId ? ' active' : '')} key={category.id}
            aria-pressed={category.id === categoryId} onClick={() => setCategoryId(category.id === categoryId ? '' : category.id)}>
            <span className="color-dot" style={{ backgroundColor: category.color }}/>{category.name}
          </button>
        )}
      </div>
    </div>}
    <fieldset className="form-stack visit-extras">
      <legend>来店の詳細 <span className="muted">任意</span></legend>
      <div className="filter-row">
        <label>開始<input type="time" value={start} onChange={event => setStart(event.currentTarget.value)}/></label>
        <label>終了<input type="time" value={end} onChange={event => setEnd(event.currentTarget.value)}/></label>
      </div>
      {start && end && end < start && <p className="muted">終了は翌日 {end}</p>}
      <label>会話メモ<textarea rows={2} value={memo} onChange={event => setMemo(event.currentTarget.value)}/></label>
      <label>注文内容<textarea rows={2} value={order} onChange={event => setOrder(event.currentTarget.value)}/></label>
      <div className="form-group">
        <span className="form-heading">写真</span>
        {photos.length > 0 && <ul className="photo-picks">{photos.map(photo => <li key={photo.id}>
          <img src={photo.image} alt={photo.name}/>
          <button type="button" className="icon-button" aria-label={photo.name + 'を外す'} disabled={busy} onClick={() => {
            if ('visitId' in photo) setRemovedPhotoIds(ids => [...ids, photo.id])
            else setAddedPhotos(items => items.filter(item => item.id !== photo.id))
          }}><X size={17}/></button>
        </li>)}</ul>}
        <button className="button subtle photo-picker" type="button" disabled={busy || pickingPhotos}
          onClick={() => photoInput.current?.click()}>
          <Camera size={18}/>{pickingPhotos ? '写真を読み込み中…' : '写真を選ぶ'}
        </button>
        <input type="file" accept="image/*" multiple hidden aria-label="来店写真" ref={photoInput} onChange={event => {
          const files = Array.from(event.currentTarget.files ?? [])
          event.currentTarget.value = ''
          void addPhotos(files)
        }}/>
        <ErrorText error={photoError}/>
      </div>
    </fieldset>
    <ErrorText error={error}/>
    <div className="form-actions">
      {visit && <button type="button" className="button danger" onClick={remove} disabled={busy || pickingPhotos}><Trash2 size={17}/>削除</button>}
      <button type="submit" className="button primary grow" disabled={busy || pickingPhotos}><Check size={18}/>{visit ? '変更を保存' : '来店を保存'}</button>
    </div>
  </form>
}
