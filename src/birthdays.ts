import { addDay, dateRange, validDate, type BirthdayName, type Customer } from './domain.ts'

export type BirthdayMode = 'month' | 'year' | 'upcoming'
export type BirthdayGroups = Map<string, Customer[]>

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
