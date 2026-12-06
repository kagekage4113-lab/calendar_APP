import { useState, type FormEvent } from 'react'
import { Cake, ChevronRight, MessageCircle, Pencil, Phone, Plus, Search, Trash2 } from 'lucide-react'
import { deleteCustomer } from './db.ts'
import { useProfileDb } from './profiles.ts'
import { currentPeriod, daysSince, findCustomer, group, lineInvite, newCustomer, period, phoneNumber, shortDate, sum, yen, type Customer, type Settings, type Visit } from './domain.ts'
import { birthdayDateLabel, birthdayEra, birthdayParts, birthdayValue } from './birthdays.ts'
import { BirthdayPicker } from './BirthdayPicker.tsx'
import { Empty, ErrorText, errorMessage, VisitList } from './ui.tsx'

function stats(visits: Visit[], start: string, end: string) {
  return {
    total: sum(visits), month: sum(visits.filter(visit => visit.businessDate >= start && visit.businessDate <= end)),
    count: visits.length, last: visits.reduce((last, visit) => last > visit.businessDate ? last : visit.businessDate, ''),
    average: visits.length ? Math.round(sum(visits) / visits.length) : 0,
  }
}

export function Customers({ customers, visits, today, calendarToday, settings, open, add, openBirthdays }: {
  customers: Customer[]; visits: Visit[]; today: string; calendarToday: string; settings: Settings
  open: (id: string) => void; add: () => void; openBirthdays: () => void
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('total')
  const [filter, setFilter] = useState('')
  const { start, end } = period(currentPeriod(today, settings.closing), settings.closing)
  const byCustomer = group(visits, 'customerId')
  const tags = [...new Set(customers.flatMap(person => person.tags))]
  const items = customers.map(person => ({ ...person, ...stats(byCustomer.get(person.id) ?? [], start, end) }))
    .filter(person => findCustomer(person, query) &&
      (filter === 'away' ? !!person.last && daysSince(person.last, today) >= 30 :
        filter === 'birthday' ? person.birthday.slice(5, 7) === calendarToday.slice(5, 7) :
        filter.startsWith('tag:') ? person.tags.includes(filter.slice(4)) : true))
    .sort((a, b) => {
      if (sort === 'last') return b.last.localeCompare(a.last)
      if (sort === 'kana') return (a.kana || a.name).localeCompare(b.kana || b.name, 'ja')
      const key = sort === 'month' ? 'month' : sort === 'count' ? 'count' : 'total'
      return b[key] - a[key]
    })

  return <section className="panel page-stack">
    <header className="panel-heading"><h2>顧客一覧</h2><button className="button primary" onClick={add}><Plus size={18}/>顧客を追加</button></header>
    <button className="button subtle birthday-list-link" onClick={openBirthdays}><Cake size={17}/>誕生日一覧<ChevronRight size={16}/></button>
    <div className="search"><Search size={18}/><input aria-label="顧客検索" placeholder="名前・タグ・メモで検索" value={query} onChange={event => setQuery(event.currentTarget.value)}/></div>
    <div className="filter-row">
      <select aria-label="並べ替え" value={sort} onChange={event => setSort(event.currentTarget.value)}>
        <option value="total">累計利用額順</option><option value="month">今月利用額順</option><option value="count">来店回数順</option>
        <option value="last">最終来店が新しい順</option><option value="kana">フリガナ順</option>
      </select>
      <select aria-label="絞り込み" value={filter} onChange={event => setFilter(event.currentTarget.value)}>
        <option value="">すべての顧客</option><option value="away">30日以上来店なし</option><option value="birthday">今月誕生日</option>
        {tags.map(tag => <option key={tag} value={'tag:' + tag}>{tag}</option>)}
      </select>
    </div>
    {!items.length ? <Empty>{customers.length ? '該当する顧客がいません' : '顧客はまだ登録されていません'}</Empty> :
      <ul className="customer-list">{items.map(person => <li key={person.id}><button onClick={() => open(person.id)}>
        <span className="customer-name">{person.name}{person.tags.length > 0 && <small>{person.tags.join('・')}</small>}</span>
        <span className="customer-metrics"><strong>{yen(person.total)}</strong><small>今月 {yen(person.month)} · {person.last ? shortDate(person.last) : '来店なし'}</small></span>
        <ChevronRight size={17}/>
      </button></li>)}</ul>}
  </section>
}

export function CustomerDetails({ person, visits, people, today, settings, edit, add, editVisit, removed }: {
  person: Customer; visits: Visit[]; people: Map<string, Customer>; today: string; settings: Settings
  edit: () => void; add: () => void; editVisit: (visit: Visit) => void; removed: () => void
}) {
  const db = useProfileDb()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { start, end } = period(currentPeriod(today, settings.closing), settings.closing)
  const items = visits.filter(item => item.customerId === person.id).sort((a, b) => b.businessDate.localeCompare(a.businessDate) || b.createdAt.localeCompare(a.createdAt))
  const values = stats(items, start, end)
  const phone = phoneNumber(person.phone)
  const line = lineInvite(person.lineLink)

  async function remove() {
    if (busy || !window.confirm(person.name + 'と、この顧客の来店記録をすべて削除しますか？')) return
    setBusy(true)
    try { await deleteCustomer(db, person.id); removed() } catch (cause) { setError(errorMessage(cause)); setBusy(false) }
  }

  return <div className="page-stack">
    <div className="form-actions"><button className="button primary grow" onClick={add}><Plus size={17}/>来店登録</button>
      <button className="button subtle" onClick={edit}><Pencil size={17}/>編集</button></div>
    <div className="profile-meta">
      {person.kana && <span>{person.kana}</span>}{person.nickname && <span>{person.nickname}</span>}
      <span>誕生日 {birthdayDateLabel(birthdayParts(person.birthday))}{person.birthday && '　' + birthdayEra(person.birthday)}</span>
      {person.tags.map(tag => <span className="chip" key={tag}>{tag}</span>)}
      {person.memo && <p>{person.memo}</p>}
    </div>
    {(phone || person.lineName || line) && <div className="contact-links">
      {phone && <a className="button subtle" href={'tel:' + phone}><Phone size={17}/>{person.phone}</a>}
      {line ? <a className="button subtle" href={line} rel="noreferrer">
        <MessageCircle size={17}/>{person.lineName ? 'LINE · ' + person.lineName : 'LINEを開く'}
      </a> : person.lineName && <span className="line-name"><MessageCircle size={17}/>LINE · {person.lineName}</span>}
    </div>}
    <dl className="stat-grid">
      <div><dt>累計利用額</dt><dd>{yen(values.total)}</dd></div><div><dt>今月利用額</dt><dd>{yen(values.month)}</dd></div>
      <div><dt>来店回数</dt><dd>{values.count}回</dd></div><div><dt>平均客単価</dt><dd>{yen(values.average)}</dd></div>
    </dl>
    <h3>来店履歴</h3>
    <VisitList visits={items} people={people} settings={settings} edit={editVisit}/>
    <ErrorText error={error}/>
    <button className="button danger" onClick={remove} disabled={busy}><Trash2 size={17}/>顧客を削除</button>
  </div>
}

export function CustomerForm({ person, saved }: { person?: Customer; saved: (id: string) => void }) {
  const db = useProfileDb()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [birthday, setBirthday] = useState(() => birthdayParts(person?.birthday))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const field = (key: string) => String(data.get(key) ?? '').trim()
    const name = field('name')
    if (!name) { setError('顧客名を入力してください。'); return }
    const birthDate = birthdayValue(birthday)
    if (birthDate === undefined) { setError('誕生日の年・月・日をすべて選んでください。'); return }
    const phone = field('phone')
    const invite = field('lineLink')
    const link = lineInvite(invite)
    if (phone && !phoneNumber(phone)) { setError('有効な電話番号を入力してください。'); return }
    if (invite && !link) { setError('LINEの友だち追加リンクを貼り付けてください。'); return }
    const updated = { ...(person ?? newCustomer(name)), name, kana: field('kana'), nickname: field('nickname'),
      birthday: birthDate, memo: field('memo'), tags: [...new Set(field('tags').split(/[,、]/).map(tag => tag.trim()).filter(Boolean))],
      phone, lineName: field('lineName'), lineLink: link ?? '' }
    setBusy(true)
    try { await db.customers.put(updated); saved(updated.id) } catch (cause) { setError(errorMessage(cause)); setBusy(false) }
  }

  return <form className="form-stack" onSubmit={submit}>
    <label>顧客名<input name="name" required maxLength={80} defaultValue={person?.name}/></label>
    <label>フリガナ<input name="kana" defaultValue={person?.kana}/></label>
    <label>あだ名<input name="nickname" defaultValue={person?.nickname}/></label>
    <label>電話番号<input name="phone" type="tel" autoComplete="off" maxLength={40} defaultValue={person?.phone}/></label>
    <label>LINE名<input name="lineName" maxLength={80} defaultValue={person?.lineName}/></label>
    <label>LINEの友だち追加リンク<input name="lineLink" type="url" autoComplete="off" spellCheck={false}
      maxLength={500} defaultValue={person?.lineLink} placeholder="相手のマイQRコードからコピーしたリンク"/></label>
    <label>タグ<input name="tags" defaultValue={person?.tags.join('、')} placeholder="カンマで区切って入力"/></label>
    <BirthdayPicker parts={birthday} change={setBirthday}/>
    <label>メモ<textarea name="memo" rows={3} defaultValue={person?.memo}/></label>
    <ErrorText error={error}/>
    <button className="button primary full-width" disabled={busy}>顧客を保存</button>
  </form>
}

