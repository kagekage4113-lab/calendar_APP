import Dexie, { type EntityTable } from 'dexie'
import { defaults, lineInvite, maxAmount, phoneNumber, validDate, validTime, type Customer, type Settings, type Visit, type VisitPhoto } from './domain.ts'
import { initialSettings, type Industry } from './industries.ts'

export type ProfileDb = Dexie & {
  customers: EntityTable<Customer, 'id'>; visits: EntityTable<Visit, 'id'>; settings: EntityTable<Settings, 'id'>
  photos: EntityTable<VisitPhoto, 'id'>
}
export const mainProfileId = 'main'
const profileDatabases = new Map<string, ProfileDb>()

export function dbFor(profileId: string) {
  const existing = profileDatabases.get(profileId)
  if (existing) return existing
  const name = profileId === mainProfileId ? 'MyClientNote' : 'MyClientNote-' + profileId
  const db = new Dexie(name) as ProfileDb
  db.version(1).stores({ customers: 'id, name', visits: 'id, businessDate, customerId', settings: 'id' })
  db.version(2).stores({ photos: 'id, visitId' })
  profileDatabases.set(profileId, db)
  return db
}

export async function readData(db: ProfileDb) {
  return db.transaction('r', db.customers, db.visits, db.settings, async () => {
    const [customers, visits, settings] = await Promise.all([
      db.customers.toArray(), db.visits.toArray(), db.settings.get('settings'),
    ])
    return { customers, visits, settings: settings ?? defaults, needsSetup: !settings && !customers.length && !visits.length }
  })
}
export type Data = Awaited<ReturnType<typeof readData>>

export async function startUsing(db: ProfileDb, industry: Industry) {
  await db.transaction('rw', db.customers, db.visits, db.settings, async () => {
    const [settings, customers, visits] = await Promise.all([
      db.settings.get('settings'), db.customers.count(), db.visits.count(),
    ])
    if (!settings && !customers && !visits) await db.settings.add(initialSettings(industry))
  })
}

export async function saveVisit(
  db: ProfileDb,
  visit: Visit,
  customer: Customer | undefined,
  addedPhotos: Omit<VisitPhoto, 'visitId'>[],
  removedPhotoIds: string[],
) {
  await db.transaction('rw', db.customers, db.visits, db.settings, db.photos, async () => {
    if (customer) await db.customers.add(customer)
    if (!await db.customers.get(visit.customerId)) throw new Error('顧客が見つかりません。')
    const settings = await db.settings.get('settings') ?? defaults
    if (visit.categoryId && !settings.categories.some(category => category.id === visit.categoryId)) throw new Error('区分が見つかりません。')
    await db.visits.put(visit)
    if (removedPhotoIds.length) {
      const ids = await db.photos.where('visitId').equals(visit.id).primaryKeys()
      const removed = new Set(removedPhotoIds)
      await db.photos.bulkDelete(ids.filter(id => removed.has(id)))
    }
    if (addedPhotos.length) await db.photos.bulkAdd(addedPhotos.map(photo => ({ ...photo, visitId: visit.id })))
  })
}
export async function deleteVisit(db: ProfileDb, id: string) {
  await db.transaction('rw', db.visits, db.photos, async () => {
    await db.photos.where('visitId').equals(id).delete()
    await db.visits.delete(id)
  })
}
export async function deleteCustomer(db: ProfileDb, id: string) {
  await db.transaction('rw', db.customers, db.visits, db.photos, async () => {
    const visits = db.visits.where('customerId').equals(id)
    const visitIds = await visits.primaryKeys()
    if (visitIds.length) await db.photos.where('visitId').anyOf(visitIds).delete()
    await visits.delete()
    await db.customers.delete(id)
  })
}

type Backup = Omit<Data, 'needsSetup'> & ({ version: 1 } | { version: 2; photos: VisitPhoto[] })
type Values = Record<string, unknown>
const object = (value: unknown): value is Values => !!value && typeof value === 'object' && !Array.isArray(value)
const string = (value: unknown): value is string => typeof value === 'string'
const optionalText = (value: unknown) => value === undefined || string(value)
const optional = (value: unknown, valid: (value: string) => unknown) =>
  value === undefined || value === '' || (string(value) && !!valid(value))
const color = (value: unknown) => string(value) && /^#[0-9a-f]{6}$/i.test(value)
const integer = (value: unknown, low: number, high: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high
const records = (value: unknown): value is Values[] =>
  Array.isArray(value) && value.every(item => object(item) && string(item.id) && item.id.length > 0) &&
  new Set(value.map(item => item.id)).size === value.length

function validBackup(data: unknown): data is Backup {
  if (!object(data) || (data.version !== 1 && data.version !== 2) || !records(data.customers) || !records(data.visits)) return false
  const settings = data.settings
  if (!object(settings) || settings.id !== 'settings' || !string(settings.theme) || !['light', 'dark', 'custom', 'cute'].includes(settings.theme) ||
      !integer(settings.cutoff, 0, 11) || !integer(settings.closing, 0, 28) || !records(settings.categories) || !records(settings.rules)) return false
  const palette = settings.palette
  if (palette !== undefined && (!object(palette) || ![palette.background, palette.surface, palette.ink, palette.accent, palette.border].every(color))) return false
  if (settings.birthdayName !== undefined && (!string(settings.birthdayName) || !['name', 'nickname', 'lineName'].includes(settings.birthdayName))) return false
  const customers = new Set(data.customers.map(item => item.id))
  const categories = new Set(settings.categories.map(item => item.id))
  const visits = new Set(data.visits.map(item => item.id))
  if (data.version === 2 && (!records(data.photos) || !data.photos.every(photo => visits.has(photo.visitId) &&
      string(photo.name) && string(photo.image) && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo.image)))) return false
  return data.customers.every(item => string(item.name) && !!item.name.trim() &&
    [item.kana, item.nickname, item.birthday, item.memo].every(string) &&
    optional(item.phone, phoneNumber) && optionalText(item.lineName) && optional(item.lineLink, lineInvite) &&
    (!item.birthday || validDate(item.birthday)) && Array.isArray(item.tags) && item.tags.every(string)) &&
    settings.rules.every(item => integer(item.amount, 1, maxAmount) && color(item.color)) &&
    settings.categories.every(item => string(item.name) && !!item.name.trim() && color(item.color) && typeof item.archived === 'boolean') &&
    data.visits.every(item => customers.has(item.customerId) && (item.categoryId === '' || categories.has(item.categoryId)) &&
      validDate(item.businessDate) && integer(item.amount, 0, maxAmount) && string(item.memo) &&
      optionalText(item.order) && optional(item.startedAt, validTime) && optional(item.endedAt, validTime) &&
      string(item.createdAt) && Number.isFinite(Date.parse(item.createdAt)))
}

export async function exportBackup(db: ProfileDb, profileName: string) {
  const backup = await db.transaction('r', db.customers, db.visits, db.settings, db.photos, async () => {
    const { customers, visits, settings } = await readData(db)
    return { version: 2, customers, visits, settings, photos: await db.photos.toArray() }
  })
  const name = profileName.replace(/[^\p{L}\p{N}_-]+/gu, '-')
  download('myclient-backup-' + name + '.json', JSON.stringify(backup, null, 2), 'application/json')
}

export async function restore(db: ProfileDb, file: File, profileName: string) {
  let data: unknown
  try { data = JSON.parse(await file.text()) } catch { throw new Error('ファイルを読み取れませんでした。MyClient Noteで保存したバックアップを選んでください。') }
  if (!validBackup(data)) throw new Error('MyClient Noteの有効なバックアップを選んでください。')
  if (!window.confirm('「' + profileName + '」のデータが、選んだバックアップの内容に置き換わります。続けますか？')) return false
  await db.transaction('rw', db.customers, db.visits, db.settings, db.photos, async () => {
    await Promise.all([db.customers.clear(), db.visits.clear(), db.settings.clear(), db.photos.clear()])
    await Promise.all([db.customers.bulkAdd(data.customers), db.visits.bulkAdd(data.visits), db.settings.add(data.settings)])
    if (data.version === 2) await db.photos.bulkAdd(data.photos)
  })
  return true
}

export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function csv(rows: (string | number)[][]) {
  return '\ufeff' + rows.map(row => row.map(value => {
    const safe = typeof value === 'string' && /^[\s\u0000-\u0020]*[=+@-]/.test(value) ? "'" + value : String(value)
    return '"' + safe.replaceAll('"', '""') + '"'
  }).join(',')).join('\r\n')
}

