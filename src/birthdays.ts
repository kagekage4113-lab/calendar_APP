import { addDay, dateRange, validDate, type BirthdayName, type Customer } from './domain.ts'

export type BirthdayMode = 'month' | 'year' | 'upcoming'
export type BirthdayGroups = Map<string, Customer[]>
export type BirthdayParts = { year: string; month: string; day: string }

export function birthdayParts(value = ''): BirthdayParts {
  const [year = '', month = '', day = ''] = value.split('-')
  return { year, month, day }
}

export function birthdayDateLabel(parts: BirthdayParts) {
  return (parts.year || '----') + '/' + (parts.month || '--') + '/' + (parts.day || '--')
}

export function birthdayValue(parts: BirthdayParts) {
  if (!parts.year && !parts.month && !parts.day) return ''
  const date = [parts.year, parts.month, parts.day].join('-')
  return validDate(date) ? date : undefined
}

export function birthdayDayCount(parts: BirthdayParts) {
  if (!parts.month) return 31
  return new Date(Number(parts.year || '2000'), Number(parts.month), 0).getDate()
}

export function changeBirthdayPart(parts: BirthdayParts, field: keyof BirthdayParts, value: string): BirthdayParts {
  const next = { ...parts, [field]: value }
  if (Number(next.day) > birthdayDayCount(next)) next.day = ''
  return next
}

const eraFormat = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { era: 'long', year: 'numeric' })

export function birthdayEra(value: string) {
  if (!validDate(value)) return ''
  const [year, month, day] = value.split('-').map(Number)
  return eraFormat.format(new Date(year, month - 1, day, 12))
}

export function birthdayGroups(customers: Iterable<Customer>): BirthdayGroups {
  const groups: BirthdayGroups = new Map()
  for (const person of customers) {
    if (!validDate(person.birthday)) continue
    const key = person.birthday.slice(5)
    const people = groups.get(key) ?? []
    people.push(person)
    groups.set(key, people)
  }
  return groups
}

export function birthdayName(person: Customer, field: BirthdayName = 'name') {
  return person[field]?.trim() || person.name
}

export function birthdayEntries(groups: BirthdayGroups, mode: BirthdayMode, month: string, today: string) {
  if (mode === 'upcoming') {
    return dateRange(today, addDay(today, 29)).flatMap(day => {
      const people = groups.get(day.slice(5))
      return people ? [{ day: day.slice(5), people }] : []
    })
  }
  return [...groups.entries()]
    .filter(([day]) => mode === 'year' || day.slice(0, 2) === month.slice(5, 7))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, people]) => ({ day, people }))
}
