export type Customer = {
  id: string; name: string; kana: string; nickname: string; tags: string[]; birthday: string; memo: string
  phone?: string; lineName?: string; lineLink?: string
}
export type Visit = {
  id: string; customerId: string; businessDate: string; amount: number; categoryId: string; memo: string; createdAt: string
  order?: string; startedAt?: string; endedAt?: string
}
export type VisitPhoto = { id: string; visitId: string; name: string; image: string }
export type Category = { id: string; name: string; color: string; archived: boolean }
export type Rule = { id: string; amount: number; color: string }
export type ThemePalette = { background: string; surface: string; ink: string; accent: string; border: string }
export type BirthdayName = 'name' | 'nickname' | 'lineName'
export const customPalette: ThemePalette = {
  background: '#fff2f7', surface: '#fffcfd', ink: '#49253c', accent: '#a33c70', border: '#f1d8e6',
}
export type Settings = {
  id: 'settings'; theme: 'light' | 'dark' | 'custom' | 'cute'; palette?: ThemePalette
  birthdayName?: BirthdayName
  cutoff: number; closing: number; rules: Rule[]; categories: Category[]
}
export const defaults: Settings = {
  id: 'settings', theme: 'light', cutoff: 6, closing: 0, rules: [],
  categories: [
    { id: 'nomination', name: '本指名', color: '#94518a', archived: false },
    { id: 'accompanied', name: '同伴', color: '#b45779', archived: false },
    { id: 'in-house', name: '場内', color: '#426f94', archived: false },
    { id: 'free', name: 'フリー', color: '#547c69', archived: false },
  ],
}

export const maxAmount = 999_999_999
const format = new Intl.NumberFormat('ja-JP')
export const yen = (value: number) => '¥' + format.format(value)
export function compactYen(value: number) {
  if (value < 100_000) return yen(value)
  const unit = value >= 100_000_000 ? 100_000_000 : 10_000
  return Number((Math.floor(value / unit * 10) / 10).toFixed(1)) + (unit === 10_000 ? '万' : '億')
}

export function contrastText(hex: string) {
  const [r, g, b] = [1, 3, 5].map(index => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff'
}
const pad = (value: number) => String(value).padStart(2, '0')
export const keyOf = (date: Date) => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
export function parse(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}
export function addDay(key: string, offset: number) {
  const date = parse(key)
  date.setDate(date.getDate() + offset)
  return keyOf(date)
}
export function addMonth(month: string, offset: number) {
  const date = parse(month + '-01')
  date.setMonth(date.getMonth() + offset)
  return keyOf(date).slice(0, 7)
}
export function businessDay(cutoff: number, now = new Date()) {
  const day = keyOf(now)
  return now.getHours() < cutoff ? addDay(day, -1) : day
}
export function period(month: string, closing: number) {
  if (!closing) return { start: month + '-01', end: addDay(addMonth(month, 1) + '-01', -1) }
  return { start: addDay(addMonth(month, -1) + '-' + pad(closing), 1), end: month + '-' + pad(closing) }
}
export function currentPeriod(day: string, closing: number) {
  const month = day.slice(0, 7)
  return day > period(month, closing).end ? addMonth(month, 1) : month
}
export function dateRange(start: string, end: string) {
  const days: string[] = []
  for (let day = start; day <= end; day = addDay(day, 1)) days.push(day)
  return days
}
export const sum = (visits: Visit[]) => visits.reduce((result, item) => result + item.amount, 0)
export const weekdays = ['月', '火', '水', '木', '金', '土', '日']
export const weekday = (day: string) => (parse(day).getDay() + 6) % 7
export const shortDate = (key: string) => Number(key.slice(5, 7)) + '/' + Number(key.slice(8))
export const chartDayLabel = (day: string) => String(Number(day.slice(8)))

export function salesAxis(peak: number) {
  if (peak === 0) return { max: 1, ticks: [0] }
  const targetStep = Math.max(1, peak / 4)
  const magnitude = 10 ** Math.floor(Math.log10(targetStep))
  const multiples = magnitude === 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]
  const multiple = multiples.find(value => value * magnitude >= targetStep) ?? 10
  const step = multiple * magnitude
  const intervals = Math.ceil(peak / step)
  return { max: intervals * step, ticks: Array.from({ length: intervals + 1 }, (_, index) => index * step) }
}
export const monthLabel = (month: string) => month.slice(0, 4) + '年 ' + Number(month.slice(5)) + '月'
export function group<K extends keyof Visit>(visits: Visit[], field: K) {
  const groups = new Map<Visit[K], Visit[]>()
  for (const visit of visits) {
    const items = groups.get(visit[field]) ?? []
    items.push(visit)
    groups.set(visit[field], items)
  }
  return groups
}

export function dailyCustomers(visits: Visit[], people: Map<string, Customer>) {
  return [...group(visits, 'customerId')].map(([id, records]) => {
    const representative = records.reduce((largest, entry) => entry.amount > largest.amount ? entry : largest)
    return { id, name: people.get(id)?.name ?? '顧客', amount: sum(records), categoryId: representative.categoryId }
  }).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'ja'))
}
export function colorFor(amount: number, rules: Rule[]) {
  return rules.reduce<Rule | undefined>((best, rule) =>
    rule.amount <= amount && (!best || best.amount <= rule.amount) ? rule : best, undefined)?.color
}
export function weekdaySales(days: string[], groups: Map<string, Visit[]>) {
  const totals = weekdays.map(() => ({ amount: 0, visits: 0 }))
  for (const day of days) {
    const index = weekday(day)
    const visits = groups.get(day) ?? []
    totals[index].amount += sum(visits)
    totals[index].visits += visits.length
  }
  return totals
}
export function daysSince(from: string, to: string) {
  const ordinal = (key: string) => {
    const [year, month, day] = key.split('-').map(Number)
    return Date.UTC(year, month - 1, day) / 86_400_000
  }
  return ordinal(to) - ordinal(from)
}
export function findCustomer(customer: Customer, query: string) {
  const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ja-JP')
    .replace(/[ァ-ヶ]/g, char => String.fromCharCode(char.charCodeAt(0) - 0x60))
  const profile = [customer.name, customer.kana, customer.nickname, customer.lineName, customer.phone, customer.memo, ...customer.tags]
  const term = normalize(query.trim())
  return normalize(profile.join(' ')).includes(term) ||
    (/^\+?\d+$/.test(term) && (phoneNumber(customer.phone) ?? '').includes(term))
}

export function phoneNumber(input?: string) {
  const value = input?.normalize('NFKC').replace(/[\s().‐‑–−ー-]/g, '') ?? ''
  return /^\+?\d{3,15}$/.test(value) ? value : undefined
}

export function lineInvite(input?: string) {
  if (!input) return undefined
  try {
    const url = new URL(input)
    const validPath = url.hostname === 'lin.ee' ? /^\/[\w-]+\/?$/.test(url.pathname) :
      url.hostname === 'line.me' && /^\/(?:R\/)?ti\/p\/[~%\w@.-]+\/?$/.test(url.pathname)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && validPath ? url.href : undefined
  } catch {
    return undefined
  }
}

export const validTime = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)

export function visitTime(start?: string, end?: string) {
  if (start && end) return start + '〜' + (end < start ? '翌 ' : '') + end
  if (start) return start + '〜'
  return end ? '〜' + end : ''
}
export function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}
export const newCustomer = (name: string): Customer => ({
  id: newId(), name, kana: '', nickname: '', tags: [], birthday: '', memo: '',
})
export const validDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && keyOf(parse(value)) === value

