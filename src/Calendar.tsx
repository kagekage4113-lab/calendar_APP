import { Plus } from 'lucide-react'
import type { CSSProperties } from 'react'
import { birthdayName, type BirthdayGroups } from './birthdays.ts'
import { addDay, colorFor, compactYen, contrastText, dailyCustomers, dateRange, monthLabel, period, sum, weekday, weekdays, yen, type Customer, type Settings, type Visit } from './domain.ts'
import { colorStyle, MonthPicker } from './ui.tsx'

type Props = {
  month: string; changeMonth: (month: string) => void; today: string
  openDay: (day: string) => void; add: () => void
  byDay: Map<string, Visit[]>; people: Map<string, Customer>; birthdays: BirthdayGroups; settings: Settings
}

function DayAmount({ amount }: { amount: number }) {
  if (amount < 100_000) return <span>{yen(amount)}</span>
  return <><span className="calendar-amount-full">{yen(amount)}</span><span className="calendar-amount-short">{compactYen(amount)}</span></>
}

function narrowAmount(amount: number) {
  if (amount < 1000) return yen(amount)
  if (amount < 100_000) return Math.floor(amount / 100) / 10 + '千'
  return compactYen(amount)
}

export function Calendar({ month, changeMonth, today, openDay, add, byDay, people, birthdays, settings }: Props) {
  const { start, end } = period(month, 0)
  const days = dateRange(start, end)
  const offset = weekday(start)
  const rows = Math.ceil((offset + days.length) / 7)
  const grid = Array.from({ length: rows * 7 }, (_, index) => addDay(start, index - offset))
  const monthlySales = days.reduce((amount, key) => amount + sum(byDay.get(key) ?? []), 0)
  const categories = new Map(settings.categories.map(category => [category.id, category]))
  return <section className="calendar-panel">
    <div className="calendar-header">
      <MonthPicker month={month} change={changeMonth}/>
      <div className="calendar-actions">
        <button className="button subtle" onClick={() => changeMonth(today.slice(0, 7))}>今日</button>
        <button className="button primary calendar-add" aria-label="来店登録" onClick={add}>
          <Plus size={19}/><span>来店登録</span>
        </button>
      </div>
    </div>
    <div className="calendar-summary"><span>月間売上</span><strong>{yen(monthlySales)}</strong></div>
    <div className="calendar-weekdays" aria-hidden="true">
      {weekdays.map((name, index) => <span key={name} className={index >= 5 ? 'weekend' : ''}>{name}</span>)}
    </div>
    <div className="calendar-grid" aria-label={monthLabel(month) + 'のカレンダー'}>
      {grid.map((key, index) => {
        if (!key.startsWith(month)) return <div className="calendar-blank" key={key}/>
        const visits = byDay.get(key) ?? []
        const amount = sum(visits)
        const customers = dailyCustomers(visits, people)
        const birthdayPeople = birthdays.get(key.slice(5)) ?? []
        const names = birthdayPeople.map(person => birthdayName(person, settings.birthdayName)).join('、')
        const description = [
          customers.length ? customers.length + '人。' + customers.slice(0, 5).map(customer => customer.name + ' ' + yen(customer.amount)).join('、') : '',
          names ? '誕生日：' + names : '',
        ].filter(Boolean).join('。')
        const tone = visits.length ? colorFor(amount, settings.rules) : undefined
        return <button key={key} type="button" className={'calendar-day' + (tone ? ' has-color' : '')}
          style={colorStyle(tone)} aria-current={key === today ? 'date' : undefined}
          data-bands={Math.min(customers.length, 5)}
          aria-label={key + (visits.length ? ' ' + visits.length + '件 ' + yen(amount) : '')}
          aria-description={description || undefined}
          onClick={() => openDay(key)}>
          <span className="cell-date">
            <span className={'date-number' + (index % 7 >= 5 ? ' weekend' : '')}>{Number(key.slice(8))}</span>
            {birthdayPeople.length > 0 && <span className="birthday-marker" title={'誕生日：' + names}>
              <span aria-hidden="true">🎂</span>{birthdayPeople.length > 1 && <small>{birthdayPeople.length}</small>}
            </span>}
            {customers.length > 0 && <span className={'day-customer-count' + (customers.length > 5 ? ' count-overflow' : '')}>
              {customers.length}人
            </span>}
          </span>
          {customers.length > 0 && <span className="cell-customers">
            {customers.slice(0, 5).map(customer => {
              const category = categories.get(customer.categoryId)
              const style = category ? { '--band-bg': category.color, '--band-ink': contrastText(category.color) } as CSSProperties : undefined
              return <span className="calendar-band" key={customer.id} style={style}
                title={[customer.name, yen(customer.amount), category?.name].filter(Boolean).join(' · ')}>
                <span className="band-name">{customer.name}</span>
                <span className="band-amount"><DayAmount amount={customer.amount}/></span>
                <span className="band-amount-tight" aria-hidden="true">{narrowAmount(customer.amount)}</span>
              </span>
            })}
          </span>}
          {visits.length > 0 && <strong className="day-total"><DayAmount amount={amount}/></strong>}
        </button>
      })}
    </div>
  </section>
}
