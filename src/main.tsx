import { useContext, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, Cake, CalendarDays, Plus, Settings2, UsersRound } from 'lucide-react'
import { mainProfileId, readData } from './db.ts'
import { businessDay, currentPeriod, customPalette, group, keyOf, parse, sum, yen, type Visit } from './domain.ts'
import { birthdayGroups, type BirthdayMode } from './birthdays.ts'
import { BirthdayList, BirthdayPeople } from './Birthdays.tsx'
import { Calendar } from './Calendar.tsx'
import { CustomerDetails, CustomerForm, Customers } from './Customers.tsx'
import { ProfileSales } from './Sales.tsx'
import { ProfileSwitcher } from './ProfileControls.tsx'
import { ProfileContext, readProfiles, useProfileDb, type Profile } from './profiles.ts'
import { SettingsPage } from './SettingsPage.tsx'
import { Onboarding } from './Onboarding.tsx'
import { paletteVariables } from './ThemeEditor.tsx'
import { ErrorText, errorMessage, Sheet, VisitList } from './ui.tsx'
import { VisitForm } from './VisitForm.tsx'
import './style.css'
import type { Data } from './db.ts'

const tabs = [
  { key: 'calendar', label: 'カレンダー', icon: CalendarDays },
  { key: 'customers', label: '顧客', icon: UsersRound },
  { key: 'sales', label: '売上データ', icon: BarChart3 },
  { key: 'settings', label: '設定', icon: Settings2 },
] as const

type Tab = typeof tabs[number]['key']
const activeProfileKey = 'myclient-active-profile'
type Overlay = { type: 'day'; date: string } | { type: 'visit'; date: string; visit?: Visit; customerId?: string } |
  { type: 'customer'; id: string } | { type: 'customerForm'; id?: string } | { type: 'birthdays' }

function App() {
  const [activeId, setActiveId] = useState(() => {
    try { return localStorage.getItem(activeProfileKey) ?? mainProfileId } catch { return mainProfileId }
  })
  const [tab, setTab] = useState<Tab>('calendar')
  const result = useLiveQuery(async () => {
    try { return { profiles: await readProfiles() } } catch (cause) { return { error: errorMessage(cause) } }
  }, [])
  if (result?.error) return <main className="loading"><ErrorText error={result.error}/></main>
  if (!result?.profiles) return <main className="loading" aria-live="polite">読み込み中…</main>
  const profiles = result.profiles
  const active = profiles.find(profile => profile.id === activeId) ?? profiles[0]

  function select(id: string) {
    setActiveId(id)
    try { localStorage.setItem(activeProfileKey, id) } catch { /* The selection still works for this session. */ }
  }

  return <ProfileContext.Provider value={active}>
    <ProfileApp key={active.id} profiles={profiles} tab={tab} setTab={setTab}
      switcher={<ProfileSwitcher profiles={profiles} active={active} select={select}/>}
      created={profile => { setTab('calendar'); select(profile.id) }}/>
  </ProfileContext.Provider>
}

type ProfileAppProps = {
  profiles: Profile[]; tab: Tab; setTab: (tab: Tab) => void; switcher: ReactNode; created: (profile: Profile) => void
}

function ProfileApp(props: ProfileAppProps) {
  const db = useProfileDb()
  const result = useLiveQuery(async () => {
    try { return { data: await readData(db) } } catch (cause) { return { error: errorMessage(cause) } }
  }, [db])
  if (result?.error) return <main className="loading"><ErrorText error={result.error}/></main>
  if (!result?.data) return <main className="loading" aria-live="polite">読み込み中…</main>
  if (result.data.needsSetup) return <Onboarding switcher={props.switcher}/>
  return <Main data={result.data} {...props}/>
}

function Main({ data, profiles, tab, setTab, switcher, created }: { data: Data } & ProfileAppProps) {
  const activeProfile = useContext(ProfileContext)
  const { customers, visits, settings } = data
  const [now, setNow] = useState(() => new Date())
  const today = businessDay(settings.cutoff, now)
  const calendarToday = keyOf(now)
  const [monthOverride, setMonth] = useState<string>()
  const [salesOverride, setSalesMonth] = useState<string>()
  const [birthdayMode, setBirthdayMode] = useState<BirthdayMode>('month')
  const [birthdayMonthOverride, setBirthdayMonth] = useState<string>()
  const [overlays, setOverlays] = useState<Overlay[]>([])
  const [notice, report] = useState('')
  const month = monthOverride ?? today.slice(0, 7)
  const salesMonth = salesOverride ?? currentPeriod(today, settings.closing)
  const overlay = overlays.at(-1)
  const people = new Map(customers.map(person => [person.id, person]))
  const birthdays = birthdayGroups(customers)
  const dayBirthdays = overlay?.type === 'day' ? birthdays.get(overlay.date.slice(5)) ?? [] : []
  const byDay = group([...visits].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), 'businessDate')
  const activeTab = tabs.find(item => item.key === tab)
  const open = (item: Overlay) => setOverlays(items => [...items, item])
  const close = () => setOverlays(items => items.slice(0, -1))
  const openDay = (date: string) => open({ type: 'day', date })
  const openCustomer = (id: string) => open({ type: 'customer', id })
  const addVisit = (date: string, customerId?: string) => open({ type: 'visit', date, customerId })
  const editVisit = (visit: Visit) => open({ type: 'visit', date: visit.businessDate, visit })

  useEffect(() => {
    const root = document.documentElement
    const theme = settings.theme === 'cute' ? 'custom' : settings.theme
    const palette = settings.palette ?? customPalette
    root.dataset.theme = theme
    for (const [name, value] of Object.entries(paletteVariables(palette))) root.style.setProperty(name, value)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#19141d' : theme === 'custom' ? palette.background : '#f7f4f7')
  }, [settings.theme, settings.palette])

  useEffect(() => {
    const updateClock = () => setNow(new Date())
    const timer = window.setInterval(updateClock, 30_000)
    document.addEventListener('visibilitychange', updateClock)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', updateClock) }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => report(''), 2800)
    return () => window.clearTimeout(timer)
  }, [notice])

  function visitSaved(date: string, deleted = false) {
    if (tab === 'calendar') setMonth(date.slice(0, 7))
    setOverlays(items => {
      const parent = items.at(-2)
      return parent?.type === 'day' ? [...items.slice(0, -2), { ...parent, date }] : items.slice(0, -1)
    })
    report(deleted ? '来店を削除しました' : '来店を保存しました')
  }

  const person = overlay && 'id' in overlay && overlay.id ? people.get(overlay.id) : undefined

  return <div className="app">
    <header className="app-header"><div className="app-header-inner">
      <div className="brand"><img src={import.meta.env.BASE_URL + 'icon.svg'} width="34" height="34" alt=""/><span>MyClient Note</span></div>
      <h1>{activeTab?.label}</h1>
      {switcher}
    </div></header>
    <main className="main">
      {tab === 'calendar' && <Calendar month={month} changeMonth={setMonth} today={today} openDay={openDay}
        add={() => addVisit(businessDay(settings.cutoff))} byDay={byDay} people={people} birthdays={birthdays} settings={settings}/>}
      {tab === 'customers' && <Customers customers={customers} visits={visits} today={today} calendarToday={calendarToday} settings={settings}
        open={openCustomer} add={() => open({ type: 'customerForm' })} openBirthdays={() => open({ type: 'birthdays' })}/>}
      {tab === 'sales' && <ProfileSales month={salesMonth} changeMonth={setSalesMonth} active={activeProfile} profiles={profiles}
        visits={visits} people={people} settings={settings} openDay={openDay} openCustomer={openCustomer}/>}
      {tab === 'settings' && <SettingsPage data={data} report={report} created={created}/>}
    </main>
    <nav className="navigation" aria-label="メインメニュー"><div className="navigation-inner">
      {tabs.map(item => <button key={item.key} aria-current={item.key === tab ? 'page' : undefined} onClick={() => { setTab(item.key); setOverlays([]) }}>
        <item.icon size={21}/><span>{item.label}</span>
      </button>)}
    </div></nav>
    {notice && <div className="toast" role="status">{notice}</div>}
    {overlay?.type === 'day' && <Sheet key="day" title={new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' }).format(parse(overlay.date))} close={close}>
      <div className="page-stack">
        {dayBirthdays.length > 0 && <section className="day-birthdays">
          <h3><Cake size={17}/>この日の誕生日</h3>
          <BirthdayPeople people={dayBirthdays} nameField={settings.birthdayName} open={openCustomer}/>
        </section>}
        <div className="day-summary"><span>日計売上</span><strong>{yen(sum(byDay.get(overlay.date) ?? []))}</strong></div>
        <VisitList visits={byDay.get(overlay.date) ?? []} people={people} settings={settings} openCustomer={openCustomer} edit={editVisit}/>
        <button className="button primary full-width" onClick={() => addVisit(overlay.date)}><Plus size={20}/>この日に来店登録</button>
      </div>
    </Sheet>}
    {overlay?.type === 'birthdays' && <Sheet key="birthdays" title="誕生日一覧" close={close}>
      <BirthdayList groups={birthdays} mode={birthdayMode} month={birthdayMonthOverride ?? calendarToday.slice(0, 7)}
        today={calendarToday} nameField={settings.birthdayName} open={openCustomer}
        selectMode={setBirthdayMode} changeMonth={setBirthdayMonth}/>
    </Sheet>}
    {overlay?.type === 'visit' && <Sheet key="visit" title={overlay.visit ? '来店を編集' : '来店登録'} close={close}>
      <VisitForm date={overlay.date} visit={overlay.visit} today={businessDay(settings.cutoff)} customers={customers} visits={visits}
        settings={settings} initialCustomer={overlay.customerId} saved={visitSaved}/>
    </Sheet>}
    {overlay?.type === 'customer' && person && <Sheet key="customer" title={person.name} close={close}>
      <CustomerDetails person={person} people={people} visits={visits} today={today} settings={settings}
        edit={() => open({ type: 'customerForm', id: person.id })} add={() => addVisit(businessDay(settings.cutoff), person.id)}
        editVisit={editVisit} removed={() => { close(); report('顧客を削除しました') }}/>
    </Sheet>}
    {overlay?.type === 'customerForm' && <Sheet key="customerForm" title={person ? '顧客を編集' : '顧客を追加'} close={close}>
      <CustomerForm person={person} saved={id => {
        setOverlays(items => items.at(-2)?.type === 'customer' ? items.slice(0, -1) : [...items.slice(0, -1), { type: 'customer', id }])
        report('顧客を保存しました')
      }}/>
    </Sheet>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App/>)

