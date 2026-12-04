import { useState } from 'react'
import { ChevronRight, List } from 'lucide-react'
import { chartDayLabel, dateRange, group, period, salesAxis, shortDate, sum, weekdays, weekdaySales, yen, type Customer, type Settings, type Visit } from './domain.ts'
import { Empty, MonthPicker } from './ui.tsx'

type Props = {
  month: string; changeMonth: (month: string) => void; visits: Visit[]
  people: Map<string, Customer>; settings: Settings
  openDay: (day: string) => void; openCustomer: (id: string) => void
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
        <span className="axis-label" aria-hidden="true">{bar.label}</span>
      </div>)}
    </div>
  </div>
}

export function Sales({ month, changeMonth, visits, people, settings, openDay, openCustomer }: Props) {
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
        {daySales.map(({ day, amount }) => <li key={day}><button onClick={() => openDay(day)}><span>{shortDate(day)}</span><strong>{yen(amount)}</strong><ChevronRight size={16}/></button></li>)}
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
        {ranking.map(item => <li key={item.id}><button onClick={() => openCustomer(item.id)}>
          <span className="ranking-name">{people.get(item.id)?.name}</span>
          <span className="ranking-value"><strong>{yen(item.amount)}</strong><span>{item.count}回</span></span>
          <span className="ranking-track"><span style={{ width: 100 * item[rank] / rankPeak + '%' }}/></span>
        </button></li>)}
      </ul>}
    </section>
  </div>
}

