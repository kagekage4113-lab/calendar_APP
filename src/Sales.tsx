import { useState } from 'react'
import { ChevronRight, List } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { dbFor, readData } from './db.ts'
import { chartDayLabel, dateRange, group, period, salesAxis, shortDate, sum, weekdays, weekdaySales, yen, type Customer, type Settings, type Visit } from './domain.ts'
import type { Profile } from './profiles.ts'
import { Empty, ErrorText, errorMessage, MonthPicker } from './ui.tsx'

type Props = {
  month: string; changeMonth: (month: string) => void; visits: Visit[]
  people: Map<string, Customer>; settings: Settings
  openDay?: (day: string) => void; openCustomer?: (id: string) => void
}

export function ProfileSales({ active, profiles, ...sales }: Props & { active: Profile; profiles: Profile[] }) {
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null)
  const selected = profiles.filter(profile => selectedIds?.includes(profile.id))

  return <div className="page-stack">
    {profiles.length > 1 && <section className="panel profile-sales">
      <div className="panel-heading">
        <h2>集計するプロフィール</h2>
        <button className="button subtle" type="button" aria-pressed={selectedIds !== null}
          onClick={() => setSelectedIds(selectedIds === null ? profiles.map(profile => profile.id) : null)}>
          {selectedIds === null ? '合算する' : '個別に戻す'}
        </button>
      </div>
      {selectedIds !== null && <>
        <div className="profile-sales-filters">{profiles.map(profile => {
          const checked = selectedIds.includes(profile.id)
          return <label className="chip" key={profile.id}>
            <input type="checkbox" checked={checked} disabled={checked && selected.length === 1}
              onChange={event => setSelectedIds(event.currentTarget.checked
                ? [...selectedIds, profile.id] : selectedIds.filter(id => id !== profile.id))}/>
            {profile.name}
          </label>
        })}</div>
        <p className="muted">合算期間は「{active.name}」の締め日を使います。</p>
      </>}
    </section>}
    {selectedIds === null ? <Sales key={sales.month} {...sales}/> :
      <CombinedSales key={selected.map(profile => profile.id).join(',')} active={active} selected={selected} sales={sales}/>}
  </div>
}

function CombinedSales({ active, selected, sales }: { active: Profile; selected: Profile[]; sales: Props }) {
  const otherProfiles = selected.filter(profile => profile.id !== active.id)
  const result = useLiveQuery(async () => {
    try {
      const data = await Promise.all(otherProfiles.map(async profile => ({
        id: profile.id, ...await readData(dbFor(profile.id)),
      })))
      return { data }
    } catch (cause) { return { error: errorMessage(cause) } }
  }, [active.id, ...otherProfiles.map(profile => profile.id)])
  if (result?.error) return <section className="panel"><ErrorText error={result.error}/></section>
  if (!result?.data) return <section className="panel"><Empty>売上を読み込み中…</Empty></section>

  const people = new Map<string, Customer>()
  const visits: Visit[] = []
  for (const profile of selected) {
    const other = result.data.find(item => item.id === profile.id)
    const records = profile.id === active.id ? sales.visits : other?.visits ?? []
    const customers = profile.id === active.id ? sales.people.values() : other?.customers ?? []
    const scoped = (id: string) => profile.id + ':' + id
    for (const person of customers) {
      people.set(scoped(person.id), { ...person, name: person.name + ' · ' + profile.name })
    }
    for (const visit of records) {
      visits.push({ ...visit, id: scoped(visit.id), customerId: scoped(visit.customerId) })
    }
  }

  return <Sales key={sales.month} month={sales.month} changeMonth={sales.changeMonth} settings={sales.settings} visits={visits} people={people}/>
}

type SalesBar = { key: string; label: string; description: string; amount: number }

function SalesChart({ bars, selected, select, variant, label }: {
  bars: SalesBar[]; selected?: string; select: (key: string) => void; variant: 'daily' | 'weekday'; label: string
}) {
  const { max, ticks } = salesAxis(Math.max(0, ...bars.map(bar => bar.amount)))
  const position = (amount: number) => 100 * amount / max + '%'

  return <div className={'sales-chart ' + variant + '-chart'} role="group" aria-label={label}>
    <div className="chart-y-axis" aria-hidden="true">
      <span className="chart-axis-measure">{ticks[ticks.length - 1].toLocaleString('ja-JP')}</span>
      {ticks.map(amount => <span className="chart-tick" key={amount} style={{ bottom: position(amount) }}>
        {amount.toLocaleString('ja-JP')}
      </span>)}
    </div>
    <div className="chart-columns">
      <div className="chart-gridlines" aria-hidden="true">
        {ticks.map(amount => <span key={amount} style={{ bottom: position(amount) }}/>)}
      </div>
      {bars.map(bar => <div className="daily-column" key={bar.key}>
        <button type="button" className="bar-track" aria-label={bar.description}
          aria-pressed={bar.key === selected} onClick={() => select(bar.key)}>
          <span className="bar-fill" style={{ height: position(bar.amount), minHeight: bar.amount > 0 ? 1 : 0 }}/>
        </button>
        <span className={'axis-label' + (bar.label.includes('/') ? ' axis-month-date' : '')} aria-hidden="true">{bar.label}</span>
      </div>)}
    </div>
  </div>
}

function Sales({ month, changeMonth, visits, people, settings, openDay, openCustomer }: Props) {
  const [selectedDay, setSelectedDay] = useState('')
  const [selectedWeekday, setSelectedWeekday] = useState<string>()
  const [showList, setShowList] = useState(false)
  const [rank, setRank] = useState<'amount' | 'count'>('amount')
  const { start, end } = period(month, settings.closing)
  const days = dateRange(start, end)
  const records = visits.filter(visit => visit.businessDate >= start && visit.businessDate <= end)
  const byDay = group(records, 'businessDate')
  const daySales = days.map(day => ({ day, amount: sum(byDay.get(day) ?? []) }))
  const dayPeak = Math.max(0, ...daySales.map(entry => entry.amount))
  const weekly = weekdaySales(days, byDay)
  const weekdayIndex = selectedWeekday === undefined ? -1 : weekdays.indexOf(selectedWeekday)
  const currentDay = daySales.find(entry => entry.day === selectedDay)
  const ranking = [...group(records, 'customerId')].map(([id, items]) => ({ id, amount: sum(items), count: items.length }))
    .sort((a, b) => b[rank] - a[rank] || b.amount - a.amount || b.count - a.count ||
      (people.get(a.id)?.name ?? '').localeCompare(people.get(b.id)?.name ?? '', 'ja'))
  const rankPeak = Math.max(1, ranking[0]?.[rank] ?? 0)

  return <div className="page-stack">
    <section className="panel sales-overview">
      <MonthPicker month={month} change={changeMonth}/>
      <p className="period-label">{shortDate(start)}〜{shortDate(end)}</p>
      <div className="sales-kpi"><span>期間売上</span><strong>{yen(sum(records))}</strong><span>{records.length}件の来店</span></div>
    </section>
    <section className="panel">
      <header className="panel-heading"><h2>日別売上</h2>
        <button className={'button subtle' + (showList ? ' toggled' : '')} aria-expanded={showList} onClick={() => setShowList(!showList)}><List size={17}/>一覧</button>
      </header>
      <div className="chart-note" aria-live="polite">
        {currentDay ? shortDate(currentDay.day) + '　' + yen(currentDay.amount) : '最高日 ' + yen(dayPeak)}
      </div>
      <SalesChart variant="daily" label="日別の売上グラフ（円）" selected={selectedDay} select={setSelectedDay}
        bars={daySales.map(({ day, amount }, index) => ({
          key: day, label: chartDayLabel(day, index), description: shortDate(day) + ' ' + yen(amount), amount,
        }))}/>
      {showList && <ul className="daily-list">
        {daySales.map(({ day, amount }) => <li key={day}>{openDay
          ? <button onClick={() => openDay(day)}><span>{shortDate(day)}</span><strong>{yen(amount)}</strong><ChevronRight size={16}/></button>
          : <div><span>{shortDate(day)}</span><strong>{yen(amount)}</strong></div>}</li>)}
      </ul>}
    </section>
    <section className="panel">
      <header className="panel-heading"><h2>曜日別売上</h2></header>
      <div className="chart-note" aria-live="polite">{weekdayIndex < 0 ? '曜日ごとの合計' :
        selectedWeekday + '曜　' + yen(weekly[weekdayIndex].amount) + '・' + weekly[weekdayIndex].visits + '件'}</div>
      <SalesChart variant="weekday" label="曜日別の売上グラフ（円）" selected={selectedWeekday} select={setSelectedWeekday}
        bars={weekly.map(({ amount, visits }, index) => ({
          key: weekdays[index], label: weekdays[index], description: weekdays[index] + '曜 ' + yen(amount) + ' ' + visits + '件', amount,
        }))}/>
    </section>
    <section className="panel">
      <header className="panel-heading"><h2>顧客別</h2><div className="segmented" aria-label="顧客ランキングの並び順">
        <button aria-pressed={rank === 'amount'} onClick={() => setRank('amount')}>金額順</button>
        <button aria-pressed={rank === 'count'} onClick={() => setRank('count')}>回数順</button>
      </div></header>
      {!ranking.length ? <Empty>この期間の来店記録がありません</Empty> : <ul className="ranking">
        {ranking.map(item => {
          const entry = <>
            <span className="ranking-name">{people.get(item.id)?.name}</span>
            <span className="ranking-value"><strong>{yen(item.amount)}</strong><span>{item.count}回</span></span>
            <span className="ranking-track"><span style={{ width: 100 * item[rank] / rankPeak + '%' }}/></span>
          </>
          return <li key={item.id}>{openCustomer
            ? <button className="ranking-entry" onClick={() => openCustomer(item.id)}>{entry}</button>
            : <div className="ranking-entry">{entry}</div>}</li>
        })}
      </ul>}
    </section>
  </div>
}

