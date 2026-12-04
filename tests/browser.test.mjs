import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const visitAt = (page, label) => page.getByRole('button', { name: label, exact: true })
const waitText = (locator, text) => locator.filter({ hasText: text }).waitFor()

test('スマホで来店登録し売上集計とオフライン再表示を確認する', async () => {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    browser = await chromium.launch({ channel: 'msedge' })
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tokyo',
    })
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))
    await page.clock.setFixedTime(new Date('2026-12-04T07:00:00+09:00'))
    const address = server.httpServer.address()
    await page.goto('http://127.0.0.1:' + address.port)
    const start = visitAt(page, 'この設定で始める')
    await start.waitFor()
    assert.equal(await start.isEnabled(), false)
    await page.getByText('ナイトワーク', { exact: true }).click()
    await start.click()
    await visitAt(page, '2026-12-04').click()
    await visitAt(page, 'この日に来店登録').click()
    const sheet = page.getByRole('dialog')
    const registerSearch = sheet.getByRole('button', { name: 'この名前で新規顧客として登録' })
    await sheet.getByRole('textbox', { name: '顧客を検索' }).fill('　佐藤さん　')
    await sheet.getByText('該当する顧客がいません', { exact: true }).waitFor()
    await registerSearch.click()
    assert.equal(await sheet.getByRole('textbox', { name: '新しい顧客名' }).inputValue(), '佐藤さん')
    await sheet.getByRole('button', { name: '+100', exact: true }).click()
    await waitText(sheet.getByLabel('入力金額'), '¥100')
    await sheet.getByRole('button', { name: 'クリア' }).click()
    await sheet.getByRole('button', { name: '来店を保存' }).click()
    await waitText(sheet.getByRole('alert'), '利用金額を入力してください')
    await sheet.getByRole('button', { name: '+10,000' }).click()
    await sheet.getByRole('button', { name: '本指名' }).click()
    await sheet.getByLabel('開始', { exact: true }).fill('22:30')
    await sheet.getByLabel('終了', { exact: true }).fill('01:15')
    await sheet.getByLabel('会話メモ').fill('次は旅行の話を聞く')
    await sheet.getByLabel('注文内容').fill('ハイボール2杯')
    await sheet.getByLabel('来店写真').setInputFiles(['public/icon-192.png', 'public/icon-512.png'])
    await sheet.getByRole('img', { name: 'icon-512.png' }).waitFor()
    await sheet.getByRole('button', { name: 'icon-512.pngを外す' }).click()
    await sheet.getByRole('button', { name: '来店を保存' }).click()
    await waitText(sheet.locator('.day-summary strong'), '¥10,000')
    await waitText(sheet.locator('.visit-details'), '22:30〜翌 01:15')
    await waitText(sheet.locator('.visit-details'), '次は旅行の話を聞く')
    await waitText(sheet.locator('.visit-details'), 'ハイボール2杯')
    await sheet.getByText('写真 1枚', { exact: true }).click()
    await sheet.getByRole('img', { name: 'icon-192.png' }).waitFor()
    assert.equal(await sheet.getByRole('img', { name: 'icon-512.png' }).count(), 0)
    await sheet.getByRole('button', { name: 'この日に来店登録' }).click()
    await sheet.getByRole('textbox', { name: '顧客を検索' }).fill('佐藤')
    await sheet.getByRole('button', { name: '佐藤さん', exact: true }).waitFor()
    assert.equal(await registerSearch.count(), 0)
    await sheet.getByRole('button', { name: '新規顧客' }).click()
    await sheet.getByRole('textbox', { name: '新しい顧客名' }).fill('高橋さん')
    await sheet.getByRole('button', { name: '+5,000' }).click()
    await sheet.getByRole('button', { name: '来店を保存' }).click()
    await waitText(sheet.locator('.day-summary strong'), '¥15,000')
    await sheet.getByRole('button', { name: '佐藤さん' }).click()
    await waitText(sheet.getByRole('heading'), '佐藤さん')
    await waitText(sheet.locator('.stat-grid'), '¥10,000')
    await sheet.getByRole('button', { name: '編集', exact: true }).click()
    await sheet.getByLabel('あだ名', { exact: true }).fill('さとちゃん')
    await sheet.getByLabel('電話番号', { exact: true }).fill('090-1234-5678')
    await sheet.getByLabel('LINE名', { exact: true }).fill('さとうLINE')
    await sheet.getByLabel('LINEの友だち追加リンク').fill('https://line.me/ti/p/~sample')
    await sheet.getByRole('button', { name: '顧客を保存' }).click()
    const phone = sheet.getByRole('link', { name: '090-1234-5678' })
    const line = sheet.getByRole('link', { name: 'LINE · さとうLINE' })
    await phone.waitFor()
    assert.equal(await phone.getAttribute('href'), 'tel:09012345678')
    assert.equal(await line.getAttribute('href'), 'https://line.me/ti/p/~sample')
    await waitText(sheet.locator('.visit-details'), 'ハイボール2杯')
    await sheet.getByRole('button', { name: '閉じる' }).click()
    await sheet.getByRole('button', { name: '閉じる' }).click()
    const date = visitAt(page, '2026-12-04 2件 ¥15,000')
    assert.deepEqual(await date.locator('.band-name').allTextContents(), ['佐藤さん', '高橋さん'])
    assert.equal(await date.locator('.day-customer-count').isVisible(), false)

    await visitAt(page, '設定').click()
    const about = page.getByRole('heading', { name: 'このアプリについて', exact: true }).locator('..')
    const mail = about.getByRole('link', { name: 'omebuailab@gmail.com' })
    assert.match(await mail.getAttribute('href'), /^mailto:omebuailab@gmail\.com\?subject=/)
    assert.equal(await about.getByRole('link', { name: 'X · @Miko_Ai_Project' }).getAttribute('href'), 'https://x.com/Miko_Ai_Project')
    const pendingDownload = page.waitForEvent('download')
    await visitAt(page, 'バックアップを保存').click()
    const download = await pendingDownload
    const backup = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.equal(backup.version, 2)
    assert.equal(backup.photos.length, 1)
    assert.match(backup.photos[0].image, /^data:image\/jpeg;base64,/)
    assert.equal(backup.visits.find(visit => visit.id === backup.photos[0].visitId).order, 'ハイボール2杯')
    assert.equal(backup.customers.find(person => person.name === '佐藤さん').lineName, 'さとうLINE')
    const newPhone = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tokyo',
    })
    try {
      const phonePage = await newPhone.newPage()
      await phonePage.clock.setFixedTime(new Date('2026-12-04T07:00:00+09:00'))
      await phonePage.goto('http://127.0.0.1:' + address.port)
      await phonePage.getByText('美容室・サロン', { exact: true }).click()
      if (process.env.MYCLIENT_CAPTURE) await phonePage.screenshot({ path: join(process.env.MYCLIENT_CAPTURE, 'onboarding-check.png'), fullPage: true })
      await visitAt(phonePage, 'この設定で始める').click()
      await visitAt(phonePage, '2026-12-04').waitFor()
      await phonePage.reload()
      await visitAt(phonePage, '来店登録').click()
      const form = phonePage.getByRole('dialog')
      await visitAt(form, '新規').waitFor()
      await visitAt(form, '再来').waitFor()
      assert.equal(await visitAt(form, '本指名').count(), 0)
    } finally { await newPhone.close() }
    const transfer = await browser.newContext({ timezoneId: 'Asia/Tokyo' })
    try {
      const transferPage = await transfer.newPage()
      await transferPage.clock.setFixedTime(new Date('2026-12-04T07:00:00+09:00'))
      await transferPage.goto('http://127.0.0.1:' + address.port)
      const pendingRestore = transferPage.waitForEvent('filechooser')
      await visitAt(transferPage, 'バックアップから戻す').click()
      transferPage.once('dialog', dialog => dialog.accept())
      await (await pendingRestore).setFiles({
        name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
      })
      await visitAt(transferPage, '2026-12-04 2件 ¥15,000').waitFor()
    } finally { await transfer.close() }
    await page.getByText('来店区分のテンプレートを変更', { exact: true }).click()
    await page.getByText('美容室・サロン', { exact: true }).click()
    const applyTemplate = visitAt(page, 'このテンプレートを適用')
    page.once('dialog', dialog => dialog.dismiss())
    await applyTemplate.click()
    await visitAt(page, '本指名').waitFor()
    page.once('dialog', dialog => dialog.accept())
    await applyTemplate.click()
    await waitText(page.getByRole('status'), '来店区分を切り替えました')
    await visitAt(page, '新規').waitFor()
    assert.equal(await visitAt(page, '本指名').count(), 0)
    assert.equal(await page.getByLabel('営業日の切り替え').inputValue(), '6')
    await visitAt(page, 'カレンダー').click()
    await date.click()
    await sheet.getByText('本指名', { exact: true }).waitFor()
    await sheet.getByText('写真 1枚', { exact: true }).click()
    await sheet.getByRole('img', { name: 'icon-192.png' }).waitFor()
    await visitAt(sheet, 'この日に来店登録').click()
    await visitAt(sheet, '新規').waitFor()
    assert.equal(await visitAt(sheet, '本指名').count(), 0)
    await visitAt(sheet, '閉じる').click()
    await visitAt(sheet, '閉じる').click()
    await visitAt(page, '設定').click()
    const exportCustomers = visitAt(page, '顧客一覧を保存')
    assert.equal(await exportCustomers.isVisible(), false)
    await page.getByText('Excel用に書き出す', { exact: true }).click()
    const pendingSpreadsheet = page.waitForEvent('download')
    await exportCustomers.click()
    assert.equal((await pendingSpreadsheet).suggestedFilename(), 'myclient-customers.csv')
    const legacy = {
      version: 1,
      settings: { ...backup.settings, theme: 'cute' },
      customers: backup.customers.map(({ phone, lineName, lineLink, ...person }) => person),
      visits: backup.visits.map(({ order, startedAt, endedAt, ...visit }) => visit),
    }
    for (const data of [legacy, backup]) {
      page.once('dialog', dialog => dialog.accept())
      const pendingChooser = page.waitForEvent('filechooser')
      await visitAt(page, 'バックアップから戻す').click()
      const chooser = await pendingChooser
      await chooser.setFiles({
        name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
      })
      await waitText(page.getByRole('status'), 'バックアップからデータを戻しました')
      await visitAt(page, 'カレンダー').click()
      assert.equal(await page.locator('html').getAttribute('data-theme'), data.version === 1 ? 'custom' : 'light')
      await date.click()
      await waitText(sheet.locator('.visit-details'), '次は旅行の話を聞く')
      if (data.version === 2) {
        await sheet.getByText('写真 1枚', { exact: true }).click()
        await sheet.getByRole('img', { name: 'icon-192.png' }).waitFor()
      } else {
        assert.equal(await sheet.getByText('写真 1枚', { exact: true }).count(), 0)
      }
      await sheet.getByRole('button', { name: '閉じる' }).click()
      await visitAt(page, '設定').click()
    }
    const rules = page.getByRole('heading', { name: 'カレンダーの色分け' }).locator('..')
    const amount = rules.getByRole('spinbutton', { name: '金額（円）' })
    const step = rules.getByRole('combobox', { name: '増減の桁' })
    await step.selectOption('1000000')
    await rules.getByRole('button', { name: '¥1,000,000増やす' }).click()
    assert.equal(await amount.inputValue(), '1000000')
    await step.selectOption('10000')
    await amount.press('ArrowDown')
    assert.equal(await amount.inputValue(), '990000')
    await amount.fill('5000')
    await amount.press('ArrowUp')
    assert.equal(await amount.inputValue(), '15000')
    await rules.locator('input[type=color]').fill('#44aa88')
    await rules.getByRole('button', { name: '追加' }).click()
    await waitText(rules, '¥15,000以上')
    await visitAt(page, 'カレンダー').click()
    await date.locator('xpath=self::*[contains(@class,"has-color")]').waitFor()
    assert.equal(await date.evaluate(element => element.style.getPropertyValue('--entry-color')), '#44aa88')

    await visitAt(page, '2026-12-05').click()
    await sheet.getByRole('button', { name: 'この日に来店登録' }).click()
    await sheet.getByRole('button', { name: '高橋さん', exact: true }).click()
    await sheet.getByRole('button', { name: '+1,000' }).click()
    await sheet.getByRole('button', { name: '来店を保存' }).click()
    await waitText(sheet.locator('.day-summary strong'), '¥1,000')
    await sheet.getByRole('button', { name: '閉じる' }).click()
    await visitAt(page, '売上データ').click()
    await waitText(page.locator('.sales-kpi'), '¥16,000')
    const dailyAxis = page.locator('.daily-chart')
    const weekdayAxis = page.locator('.weekday-chart')
    const tickLabels = chart => chart.locator('.chart-tick').allTextContents()
    assert.deepEqual(await dailyAxis.locator('.axis-label').allTextContents(),
      ['12/1', ...Array.from({ length: 30 }, (_, index) => String(index + 2))])
    assert.deepEqual(await tickLabels(dailyAxis), ['0', '5,000', '10,000', '15,000'])
    assert.deepEqual(await tickLabels(weekdayAxis), ['0', '5,000', '10,000', '15,000'])
    const ranking = page.locator('.ranking button')
    assert.match(await ranking.first().innerText(), /佐藤さん/)
    await visitAt(page, '回数順').click()
    assert.match(await ranking.first().innerText(), /高橋さん[\s\S]*¥6,000[\s\S]*2回/)
    await visitAt(page, '金曜 ¥15,000 2件').click()
    await waitText(page.locator('.chart-note').last(), '金曜')
    await visitAt(page, '一覧').click()
    await waitText(page.locator('.daily-list'), '¥15,000')
    await visitAt(page, '一覧').click()

    await page.setViewportSize({ width: 320, height: 740 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await page.setViewportSize({ width: 1200, height: 880 })
    await visitAt(page, 'カレンダー').click()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1200)

    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)
    await page.reload()
    await visitAt(page, '2026-12-04 2件 ¥15,000').waitFor()

    await visitAt(page, '設定').click()
    const darkTheme = visitAt(page, 'ダーク')
    const customTheme = visitAt(page, 'カスタマイズ')
    await darkTheme.click()
    await page.locator('html[data-theme=dark]').waitFor()
    assert.equal(await darkTheme.getAttribute('aria-pressed'), 'true')
    await customTheme.click()
    assert.equal(await customTheme.getAttribute('aria-pressed'), 'true')
    assert.equal(await darkTheme.getAttribute('aria-pressed'), 'false')
    const custom = page.locator('.theme-editor')
    await custom.getByLabel('背景', { exact: true }).fill('#e8f5f1')
    await custom.getByLabel('アクセント', { exact: true }).fill('#005f53')
    const background = await custom.locator('.theme-preview').evaluate(element => getComputedStyle(element).backgroundColor)
    assert.equal(background, 'rgb(232, 245, 241)')
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
    await custom.getByRole('button', { name: '配色を適用' }).click()
    await page.locator('html[data-theme=custom]').waitFor()
    await page.reload()
    await page.locator('html[data-theme=custom]').waitFor()
    assert.equal(await page.locator('html').evaluate(element => getComputedStyle(element).backgroundColor), background)

    const roster = ['あっくん', 'いっくん', 'うっくん', 'えっくん', 'おっくん', 'かっくん']
    const settings = { ...backup.settings, theme: 'custom', palette: {
      background: '#e8f5f1', surface: '#ffffff', ink: '#20322e', accent: '#005f53', border: '#b8d5ca',
    } }
    const fixtureCustomers = roster.map((name, index) => ({ ...backup.customers[0],
      id: 'test-person-' + index, name, phone: '', lineName: '', lineLink: '',
    }))
    const fixtureVisits = fixtureCustomers.map((person, index) => ({ ...backup.visits[0],
      id: 'test-visit-' + index, businessDate: '2026-12-04', customerId: person.id,
      amount: (index + 1) * 1000, categoryId: index === 5 ? 'nomination' : 'free',
    }))
    fixtureVisits.push({ ...fixtureVisits[0], id: 'test-repeat', amount: 4300 })
    fixtureVisits.push(...fixtureVisits.map(visit => ({
      ...visit, id: visit.id + '-nov', businessDate: '2026-11-03',
    })))
    fixtureVisits.push(...['2026-10-02', '2026-10-09'].map(date => ({
      ...fixtureVisits[0], id: 'test-million-' + date, businessDate: date, amount: 1_000_000,
    })))
    fixtureVisits.push(...[5000, 3000].map((amount, index) => ({
      ...fixtureVisits[0], id: 'december-axis-' + index, businessDate: '2026-12-0' + (index + 1), amount,
    })))
    await visitAt(page, '設定').click()
    page.once('dialog', dialog => dialog.accept())
    await page.getByLabel('バックアップファイル').setInputFiles({
      name: 'calendar.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
        version: 2, customers: fixtureCustomers, visits: fixtureVisits, settings, photos: [],
      })),
    })
    await waitText(page.getByRole('status'), 'バックアップからデータを戻しました')
    if (process.env.MYCLIENT_CAPTURE) await page.screenshot({ path: join(process.env.MYCLIENT_CAPTURE, 'settings-layout-check.png'), fullPage: true })
    await visitAt(page, 'カレンダー').click()
    await page.setViewportSize({ width: 390, height: 844 })
    const busyDay = visitAt(page, '2026-12-04 7件 ¥25,300')
    await waitText(busyDay, '6人')
    assert.deepEqual(await busyDay.locator('.band-name').allTextContents(), ['かっくん', 'あっくん', 'おっくん', 'えっくん', 'うっくん'])
    assert.equal(await busyDay.locator('.band-amount').nth(1).textContent(), '¥5,300')
    assert.equal(await busyDay.locator('.calendar-band').first().evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(148, 81, 138)')
    const assertCalendarFits = async () => {
      const fit = await page.locator('.calendar-grid').evaluate(grid => {
        const navigation = document.querySelector('.navigation')
        const cells = [...grid.children].map(cell => cell.getBoundingClientRect().height)
        return {
          heightSpread: Math.max(...cells) - Math.min(...cells),
          gridBottom: grid.getBoundingClientRect().bottom,
          navigationTop: navigation.getBoundingClientRect().top,
          scrollHeight: document.documentElement.scrollHeight,
          viewHeight: window.innerHeight,
        }
      })
      assert.ok(fit.heightSpread < 1, JSON.stringify(fit))
      assert.ok(fit.gridBottom <= fit.navigationTop, JSON.stringify(fit))
      assert.ok(fit.scrollHeight <= fit.viewHeight, JSON.stringify(fit))
    }
    await assertCalendarFits()
    assert.equal(await busyDay.locator('.calendar-band:visible').count(), 5)
    assert.equal(await busyDay.locator('.band-amount').nth(1).isVisible(), true)
    assert.equal(await busyDay.locator('.date-number').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)')
    if (process.env.MYCLIENT_CAPTURE) await page.screenshot({ path: join(process.env.MYCLIENT_CAPTURE, 'calendar-layout-phone.png'), fullPage: true })
    await busyDay.click()
    await sheet.getByRole('button', { name: 'いっくん', exact: true }).waitFor()
    assert.equal(await sheet.locator('.visit-row').count(), 7)
    await sheet.getByRole('button', { name: '閉じる' }).click()
    await visitAt(page, '前の月').click()
    const sixWeekDay = visitAt(page, '2026-11-03 7件 ¥25,300')
    for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(viewport)
      await assertCalendarFits()
      await waitText(sixWeekDay.locator('.day-customer-count'), '6人')
      const fits = await sixWeekDay.evaluate(day => {
        const total = day.querySelector('.day-total')
        return total.getBoundingClientRect().bottom <= day.getBoundingClientRect().bottom
      })
      assert.ok(fits, JSON.stringify(viewport))
    }
    await sixWeekDay.click()
    await sheet.getByRole('button', { name: 'いっくん', exact: true }).waitFor()
    await sheet.getByRole('button', { name: '閉じる' }).click()
    await visitAt(page, '次の月').click()
    await page.setViewportSize({ width: 1036, height: 893 })
    if (process.env.MYCLIENT_CAPTURE) await page.screenshot({ path: join(process.env.MYCLIENT_CAPTURE, 'calendar-layout-desktop.png'), fullPage: true })
    await visitAt(page, '売上データ').click()
    const firstBar = visitAt(dailyAxis, '12/1 ¥5,000')
    const secondBar = visitAt(dailyAxis, '12/2 ¥3,000')
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 820 })
      const overlaps = await dailyAxis.locator('.axis-label').evaluateAll(labels => {
        const bounds = labels.map(label => label.getBoundingClientRect())
        return bounds.some((a, index) => bounds.slice(index + 1).some(b =>
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top))
      })
      assert.equal(overlaps, false, 'overlapping date labels at ' + width + 'px')
      const first = await firstBar.locator('.bar-fill').boundingBox()
      const second = await secondBar.locator('.bar-fill').boundingBox()
      assert.ok(first.height > second.height && second.height > 0)
      assert.ok(first.x + first.width < second.x)
      await firstBar.click()
      await waitText(page.locator('.chart-note').first(), '12/1　¥5,000')
      await secondBar.click()
      await waitText(page.locator('.chart-note').first(), '12/2　¥3,000')
    }
    if (process.env.MYCLIENT_CAPTURE) await dailyAxis.locator('..').screenshot({ path: join(process.env.MYCLIENT_CAPTURE, 'sales-mobile-clarity.png') })
    await visitAt(page, '前の月').click()
    await visitAt(page, '前の月').click()
    await waitText(page.locator('.sales-kpi'), '¥2,000,000')
    await page.setViewportSize({ width: 390, height: 844 })
    assert.deepEqual(await tickLabels(dailyAxis), ['0', '250,000', '500,000', '750,000', '1,000,000'])
    assert.deepEqual(await tickLabels(weekdayAxis), ['0', '500,000', '1,000,000', '1,500,000', '2,000,000'])
    if (process.env.MYCLIENT_CAPTURE) await page.screenshot({ path: join(process.env.MYCLIENT_CAPTURE, 'sales-axis-check.png'), fullPage: true })
    await visitAt(page, '前の月').click()
    assert.deepEqual(await tickLabels(dailyAxis), ['0'])
    assert.deepEqual(await tickLabels(weekdayAxis), ['0'])

    await visitAt(page, '設定').click()
    await page.getByLabel('使用中のプロフィール名').fill('夜の仕事')
    await visitAt(page, '名前を保存').click()
    await waitText(page.getByRole('status'), 'プロフィール名を変更しました')

    async function addProfile(name, template, quickAdd) {
      await page.getByText('プロフィールを追加', { exact: true }).click()
      await page.getByLabel('新しいプロフィール名').fill(name)
      await visitAt(page, '作成').click()
      await page.getByText(template, { exact: true }).click()
      await start.click()
      const switcher = page.getByRole('combobox', { name: 'プロフィールを切り替える' })
      assert.equal(await switcher.locator('option:checked').textContent(), name)
      await visitAt(page, '2026-12-04').click()
      await visitAt(sheet, 'この日に来店登録').click()
      await sheet.getByRole('textbox', { name: '顧客を検索' }).fill('あっくん')
      await visitAt(sheet, 'この名前で新規顧客として登録').click()
      await visitAt(sheet, quickAdd).click()
      await visitAt(sheet, '来店を保存').click()
      await sheet.getByRole('heading', { name: /12月4日/ }).waitFor()
      await visitAt(sheet, '閉じる').click()
    }
    await addProfile('昼の仕事', '美容室・サロン', '+5,000')
    await visitAt(page, '設定').click()
    assert.equal(await page.getByLabel('営業日の切り替え').inputValue(), '0')
    await visitAt(page, '新規').waitFor()
    assert.equal(await visitAt(page, '本指名').count(), 0)
    await addProfile('訪問の仕事', '訪問・現場作業', '+1,000')

    const switcher = page.getByRole('combobox', { name: 'プロフィールを切り替える' })
    await switcher.selectOption({ label: '夜の仕事' })
    await busyDay.waitFor()
    await visitAt(page, '売上データ').click()
    const kpi = page.locator('.sales-kpi')
    await waitText(kpi, '¥33,300')
    await visitAt(page, '合算する').click()
    await waitText(kpi, '¥39,300')
    await page.getByText('あっくん · 夜の仕事', { exact: true }).waitFor()
    await page.getByText('あっくん · 昼の仕事', { exact: true }).waitFor()
    await page.getByRole('checkbox', { name: '訪問の仕事' }).uncheck()
    await waitText(kpi, '¥38,300')
    await page.getByRole('checkbox', { name: '夜の仕事' }).uncheck()
    await waitText(kpi, '¥5,000')
    await visitAt(page, '個別に戻す').click()
    await waitText(kpi, '¥33,300')
    await switcher.selectOption({ label: '昼の仕事' })
    await waitText(kpi, '¥5,000')
    await visitAt(page, '設定').click()
    const profileBackupPending = page.waitForEvent('download')
    await visitAt(page, 'バックアップを保存').click()
    const profileBackup = await profileBackupPending
    assert.equal(profileBackup.suggestedFilename(), 'myclient-backup-昼の仕事.json')
    const isolated = JSON.parse(await readFile(await profileBackup.path(), 'utf8'))
    assert.equal(isolated.visits.length, 1)
    assert.equal(isolated.visits[0].amount, 5000)
    await page.reload()
    await visitAt(page, '2026-12-04 1件 ¥5,000').waitFor()
    assert.equal(await switcher.locator('option:checked').textContent(), '昼の仕事')

    const legacyContext = await browser.newContext({ timezoneId: 'Asia/Tokyo' })
    try {
      const legacyPage = await legacyContext.newPage()
      const origin = 'http://127.0.0.1:' + address.port
      await legacyPage.clock.setFixedTime(new Date('2026-12-04T07:00:00+09:00'))
      await legacyPage.goto(origin + '/icon.svg')
      await legacyPage.evaluate(async records => {
        const database = await new Promise((resolve, reject) => {
          const request = indexedDB.open('MyClientNote', 20)
          request.onupgradeneeded = () => {
            const local = request.result
            local.createObjectStore('customers', { keyPath: 'id' }).createIndex('name', 'name')
            const visits = local.createObjectStore('visits', { keyPath: 'id' })
            visits.createIndex('businessDate', 'businessDate')
            visits.createIndex('customerId', 'customerId')
            local.createObjectStore('settings', { keyPath: 'id' })
            local.createObjectStore('photos', { keyPath: 'id' }).createIndex('visitId', 'visitId')
          }
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        await new Promise((resolve, reject) => {
          const transaction = database.transaction(['customers', 'visits', 'photos'], 'readwrite')
          transaction.oncomplete = () => resolve()
          transaction.onerror = () => reject(transaction.error)
          for (const name of ['customers', 'visits', 'photos']) {
            for (const record of records[name]) transaction.objectStore(name).add(record)
          }
        })
        database.close()
      }, backup)
      await legacyPage.goto(origin)
      await visitAt(legacyPage, '2026-12-04 2件 ¥15,000').waitFor()
      assert.equal(await visitAt(legacyPage, 'この設定で始める').count(), 0)
      await visitAt(legacyPage, '2026-12-04 2件 ¥15,000').click()
      const legacyDialog = legacyPage.getByRole('dialog')
      await legacyDialog.getByText('写真 1枚', { exact: true }).click()
      await legacyDialog.getByRole('img', { name: 'icon-192.png' }).waitFor()
    } finally { await legacyContext.close() }
    assert.deepEqual(pageErrors, [])
  } finally {
    await browser?.close()
    await new Promise(resolve => server.httpServer.close(resolve))
  }
})

