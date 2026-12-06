import { test } from 'node:test'
import assert from 'node:assert/strict'
import { businessDay, chartDayLabel, colorFor, currentPeriod, dateRange, daysSince, group, lineInvite, period, phoneNumber, salesAxis, visitTime, weekdaySales } from '../src/domain.ts'
import { initialSettings, resetCategories } from '../src/industries.ts'
import { birthdayDateLabel, birthdayDayCount, birthdayEntries, birthdayEra, birthdayGroups, birthdayName, birthdayParts, birthdayValue, changeBirthdayPart } from '../src/birthdays.ts'

test('未登録・途中入力・閏日・和暦の切り替えを扱う', () => {
  assert.equal(birthdayDateLabel(birthdayParts()), '----/--/--')
  assert.equal(birthdayValue(birthdayParts()), '')
  assert.equal(birthdayValue({ year: '1995', month: '12', day: '' }), undefined)
  const leap = birthdayParts('2000-02-29')
  assert.equal(birthdayDayCount(leap), 29)
  const common = changeBirthdayPart(leap, 'year', '2001')
  assert.equal(common.day, '')
  assert.equal(birthdayDayCount(common), 28)
  assert.equal(birthdayEra('1995-12-04'), '平成7年')
  assert.equal(birthdayEra('1985-01-02'), '昭和60年')
  assert.equal(birthdayEra('2019-04-30'), '平成31年')
  assert.equal(birthdayEra('2019-05-01'), '令和元年')
})

test('誕生日を出生年に関係なく日付別に集計し、年をまたぐ30日を抽出する', () => {
  const a = { name: '佐藤', birthday: '1990-12-24', nickname: 'さとちゃん' }
  const b = { name: '鈴木', birthday: '2000-12-24', lineName: 'すずきLINE' }
  const c = { name: '田中', birthday: '1980-01-02' }
  const d = { name: '閏', birthday: '2000-02-29' }
  const birthdays = birthdayGroups([a, b, c, d, { name: '未登録', birthday: '' }])
  assert.deepEqual(birthdayEntries(birthdays, 'month', '2026-12', '2026-12-20').map(entry => entry.day), ['12-24'])
  assert.deepEqual(birthdays.get('12-24'), [a, b])
  assert.deepEqual(birthdayEntries(birthdays, 'year', '2026-12', '2026-12-20').map(entry => entry.day), ['01-02', '02-29', '12-24'])
  assert.deepEqual(birthdayEntries(birthdays, 'upcoming', '2026-12', '2026-12-20').map(entry => entry.day), ['12-24', '01-02'])
  assert.deepEqual(birthdayEntries(birthdays, 'upcoming', '2027-02', '2027-02-20'), [])
  assert.equal(birthdayName(a, 'nickname'), 'さとちゃん')
  assert.equal(birthdayName(b, 'lineName'), 'すずきLINE')
  assert.equal(birthdayName(c, 'lineName'), '田中')
})

test('初回の来店区分と営業日切り替えを業種別に設定する', () => {
  assert.deepEqual(initialSettings('night').categories.map(category => category.name), ['本指名', '同伴', '場内', 'フリー'])
  assert.equal(initialSettings('night').cutoff, 6)
  assert.deepEqual(initialSettings('salon').categories.map(category => category.name), ['新規', '再来', '指名'])
  assert.equal(initialSettings('salon').cutoff, 0)
  assert.deepEqual(initialSettings('wellness').categories.map(category => category.name), ['初回', '再来', '回数券'])
  assert.deepEqual(initialSettings('field').categories.map(category => category.name), ['訪問', '作業', '点検'])
  assert.deepEqual(initialSettings('blank').categories, [])
})

test('来店区分の再設定で過去の区分IDを保存する', () => {
  const original = initialSettings('night').categories
  const salon = resetCategories(original, 'salon')
  assert.deepEqual(salon.filter(category => !category.archived).map(category => category.name), ['新規', '再来', '指名'])
  assert.deepEqual(salon.find(category => category.id === 'nomination'), { ...original[0], archived: true })

  const night = resetCategories(salon, 'night')
  assert.deepEqual(night.filter(category => !category.archived), original)
  assert.equal(night.length, 7)
  assert.ok(resetCategories(night, 'blank').every(category => category.archived))
})

test('初期区分のIDが既存の別名で使われていても、過去の名称を保つ', () => {
  const existing = { id: 'nomination', name: '予約', color: '#005f53', archived: false }
  const categories = resetCategories([existing], 'night')
  assert.deepEqual(categories.find(category => category.id === 'nomination'), { ...existing, archived: true })
  assert.notEqual(categories.find(category => category.name === '本指名').id, existing.id)
})

test('売上の最大値に合う整数の目盛りを0円から設定する', () => {
  assert.deepEqual(salesAxis(0), { max: 1, ticks: [0] })
  assert.deepEqual(salesAxis(3), { max: 3, ticks: [0, 1, 2, 3] })
  assert.deepEqual(salesAxis(15_000), { max: 15_000, ticks: [0, 5_000, 10_000, 15_000] })
  assert.deepEqual(salesAxis(28_000), { max: 30_000, ticks: [0, 10_000, 20_000, 30_000] })
  assert.deepEqual(salesAxis(1_000_000), { max: 1_000_000, ticks: [0, 250_000, 500_000, 750_000, 1_000_000] })
})

test('日別軸は月をまたぐ期間でも日付の数字だけを表示する', () => {
  assert.equal(chartDayLabel('2026-11-21'), '21')
  assert.equal(chartDayLabel('2026-12-01'), '1')
  assert.equal(chartDayLabel('2026-12-02'), '2')
})

test('朝6時の直前までは前日を営業日とする', () => {
  assert.equal(businessDay(6, new Date(2026, 11, 4, 5, 59)), '2026-12-03')
  assert.equal(businessDay(6, new Date(2026, 11, 4, 6)), '2026-12-04')
  assert.equal(businessDay(6, new Date(2027, 0, 1, 0)), '2026-12-31')
})

test('締め日はその期間に含み翌日から次の期間となる', () => {
  assert.deepEqual(period('2026-01', 20), { start: '2025-12-21', end: '2026-01-20' })
  assert.equal(currentPeriod('2026-01-20', 20), '2026-01')
  assert.equal(currentPeriod('2026-01-21', 20), '2026-02')
  assert.equal(period('2028-02', 0).end, '2028-02-29')
  assert.equal(daysSince('2028-02-28', '2028-03-01'), 2)
})

test('該当する最高額の設定色を適用する', () => {
  const rules = [{ amount: 50000, color: 'pink' }, { amount: 10000, color: 'blue' }]
  assert.equal(colorFor(9999, rules), undefined)
  assert.equal(colorFor(10000, rules), 'blue')
  assert.equal(colorFor(50000, rules), 'pink')
})

test('期間内の曜日別売上と来店件数を集計する', () => {
  const visits = [
    { businessDate: '2026-12-04', amount: 12000 },
    { businessDate: '2026-12-04', amount: 3000 },
    { businessDate: '2026-12-11', amount: 10000 },
    { businessDate: '2026-12-07', amount: 2000 },
  ]
  const result = weekdaySales(dateRange('2026-12-01', '2026-12-31'), group(visits, 'businessDate'))
  assert.deepEqual(result[4], { amount: 25000, visits: 3 })
  assert.deepEqual(result[0], { amount: 2000, visits: 1 })
})

test('電話用に全角数字や区切りを正規化する', () => {
  assert.equal(phoneNumber('０９０－１２３４－５６７８'), '09012345678')
  assert.equal(phoneNumber('+81 (90) 1234-5678'), '+819012345678')
  assert.equal(phoneNumber('090-1234-5678;ext=1'), undefined)
})

test('LINEの友だち追加リンクを許可する', () => {
  assert.equal(lineInvite('https://line.me/ti/p/~sample'), 'https://line.me/ti/p/~sample')
  assert.equal(lineInvite('https://lin.ee/AbC123'), 'https://lin.ee/AbC123')
  assert.equal(lineInvite('https://line.me.evil.test/ti/p/~sample'), undefined)
  assert.equal(lineInvite('javascript:alert(1)'), undefined)
})

test('終了が開始より早い場合は翌日と表示する', () => {
  assert.equal(visitTime('22:30', '01:15'), '22:30〜翌 01:15')
  assert.equal(visitTime('20:00', '21:00'), '20:00〜21:00')
  assert.equal(visitTime(undefined, '02:00'), '〜02:00')
})

