import { Cake, ChevronRight } from 'lucide-react'
import { birthdayEntries, birthdayName, type BirthdayGroups, type BirthdayMode } from './birthdays.ts'
import { addDay, shortDate, type BirthdayName, type Customer } from './domain.ts'
import { Empty, MonthPicker } from './ui.tsx'

export function BirthdayPeople({ people, nameField, open }: {
  people: Customer[]; nameField?: BirthdayName; open: (id: string) => void
}) {
  return <ul className="birthday-people">
    {[...people].sort((a, b) => birthdayName(a, nameField).localeCompare(birthdayName(b, nameField), 'ja')).map(person => {
      const name = birthdayName(person, nameField)
      return <li key={person.id}>
        <button type="button" className="text-button" aria-label={name + 'の顧客カルテ'} onClick={() => open(person.id)}>
          <span>{name}</span><ChevronRight size={16}/>
        </button>
      </li>
    })}
  </ul>
}

export function BirthdayList({ groups, mode, month, today, nameField, selectMode, changeMonth, open }: {
  groups: BirthdayGroups; mode: BirthdayMode; month: string; today: string; nameField?: BirthdayName
  selectMode: (mode: BirthdayMode) => void; changeMonth: (month: string) => void; open: (id: string) => void
}) {
  const entries = birthdayEntries(groups, mode, month, today)
  const count = entries.reduce((total, entry) => total + entry.people.length, 0)

  return <div className="page-stack">
    <div className="segmented birthday-modes" aria-label="誕生日の表示期間">
      {([['month', '月間'], ['year', '年間'], ['upcoming', '30日以内']] as const).map(([value, label]) =>
        <button type="button" key={value} aria-pressed={mode === value} onClick={() => selectMode(value)}>{label}</button>)}
    </div>
    {mode === 'month' && <MonthPicker month={month} change={changeMonth}/>}
    {mode === 'upcoming' && <p className="muted">{shortDate(today)}〜{shortDate(addDay(today, 29))}</p>}
    {count > 0 ? <>
      <p className="birthday-summary"><Cake size={17}/>{count}人の誕生日</p>
      <div className="birthday-groups">
        {entries.map(({ day, people }) => <section key={day} className="birthday-date-group">
          <h3>{Number(day.slice(0, 2))}月{Number(day.slice(3))}日</h3>
          <BirthdayPeople people={people} nameField={nameField} open={open}/>
        </section>)}
      </div>
    </> : <Empty>この期間に誕生日が登録されている顧客はいません</Empty>}
  </div>
}
