import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { birthdayDateLabel, birthdayDayCount, birthdayEra, birthdayParts, birthdayValue, changeBirthdayPart, type BirthdayParts } from './birthdays.ts'

export function BirthdayPicker({ parts, change }: { parts: BirthdayParts; change: (parts: BirthdayParts) => void }) {
  const [expanded, setExpanded] = useState(false)
  const description = useId()
  const value = birthdayValue(parts)
  const year = new Date().getFullYear()
  const recordedYear = Number(parts.year) || year
  const newest = Math.max(year, recordedYear)
  const oldest = Math.min(year - 120, recordedYear)

  return <div className="birthday-picker">
    <span className="form-heading">誕生日</span>
    <button type="button" className="birthday-input" aria-label="誕生日" aria-describedby={description}
      aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>
      <span id={description} className="birthday-input-value">
        <span className={!value && !expanded ? 'muted' : ''}>{birthdayDateLabel(parts)}</span>
        {value && <small>{birthdayEra(value)}</small>}
      </span>
      <ChevronDown size={17}/>
    </button>
    {expanded && <div className="birthday-input-panel">
      <div className="birthday-parts">
        <label>西暦<select aria-label="誕生日の西暦" value={parts.year} onChange={event => change(changeBirthdayPart(parts, 'year', event.currentTarget.value))}>
          <option value="">----</option>
          {Array.from({ length: newest - oldest + 1 }, (_, index) => {
            const number = String(newest - index)
            return <option key={number} value={number}>{number}年</option>
          })}
        </select></label>
        <label>月<select aria-label="誕生日の月" value={parts.month} onChange={event => change(changeBirthdayPart(parts, 'month', event.currentTarget.value))}>
          <option value="">--</option>
          {Array.from({ length: 12 }, (_, index) => {
            const number = String(index + 1).padStart(2, '0')
            return <option key={number} value={number}>{index + 1}月</option>
          })}
        </select></label>
        <label>日<select aria-label="誕生日の日" value={parts.day} onChange={event => change(changeBirthdayPart(parts, 'day', event.currentTarget.value))}>
          <option value="">--</option>
          {Array.from({ length: birthdayDayCount(parts) }, (_, index) => {
            const number = String(index + 1).padStart(2, '0')
            return <option key={number} value={number}>{index + 1}日</option>
          })}
        </select></label>
      </div>
      <div className="form-actions">
        <button type="button" className="button subtle" onClick={() => { change(birthdayParts()); setExpanded(false) }}>未登録に戻す</button>
        <button type="button" className="button primary grow" disabled={value === undefined} onClick={() => setExpanded(false)}>確定</button>
      </div>
    </div>}
  </div>
}
