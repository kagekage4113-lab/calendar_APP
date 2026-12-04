import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Pencil, X } from 'lucide-react'
import { addMonth, monthLabel, shortDate, visitTime, yen, type Customer, type Settings, type Visit } from './domain.ts'
import { VisitPhotos } from './VisitPhotos.tsx'

export function MonthPicker({ month, change }: { month: string; change: (month: string) => void }) {
  return <div className="month-picker">
    <button type="button" className="icon-button" aria-label="前の月" onClick={() => change(addMonth(month, -1))}><ChevronLeft /></button>
    <h2>{monthLabel(month)}</h2>
    <button type="button" className="icon-button" aria-label="次の月" onClick={() => change(addMonth(month, 1))}><ChevronRight /></button>
  </div>
}

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={ref} className="sheet" aria-labelledby="sheet-title"
    onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="sheet-content">
      <header className="sheet-header">
        <h2 id="sheet-title">{title}</h2>
        <button type="button" className="icon-button" aria-label="閉じる" onClick={close}><X /></button>
      </header>
      {children}
    </div>
  </dialog>
}
export function colorStyle(color: string | undefined): CSSProperties | undefined {
  return color ? { '--entry-color': color } as CSSProperties : undefined
}
export const errorMessage = (cause: unknown) => cause instanceof Error ? cause.message : '操作を完了できませんでした。'
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}
export function ErrorText({ error }: { error: string }) {
  return error ? <p className="error" role="alert">{error}</p> : null
}

export function VisitList({ visits, people, settings, openCustomer, edit }: {
  visits: Visit[]; people: Map<string, Customer>; settings: Settings
  openCustomer?: (id: string) => void; edit: (visit: Visit) => void
}) {
  if (!visits.length) return <Empty>来店記録がありません</Empty>
  return <ul className="visit-list">{visits.map(visit => {
    const person = people.get(visit.customerId)
    const category = settings.categories.find(item => item.id === visit.categoryId)
    const time = visitTime(visit.startedAt, visit.endedAt)
    return <li className="visit-row" key={visit.id}>
      <div className="visit-label">
        {openCustomer && person
          ? <button className="text-button" onClick={() => openCustomer(person.id)}>{person.name}<ChevronRight size={15}/></button>
          : <strong>{shortDate(visit.businessDate)}</strong>}
        {category && <span className="category-badge" style={colorStyle(category.color)}>{category.name}</span>}
      </div>
      <strong>{yen(visit.amount)}</strong>
      <button className="icon-button" aria-label="来店を編集" onClick={() => edit(visit)}><Pencil size={17}/></button>
      {(time || visit.memo || visit.order) && <dl className="visit-details">
        {time && <div><dt>来店時間</dt><dd>{time}</dd></div>}
        {visit.memo && <div><dt>会話メモ</dt><dd>{visit.memo}</dd></div>}
        {visit.order && <div><dt>注文内容</dt><dd>{visit.order}</dd></div>}
      </dl>}
      <VisitPhotos visitId={visit.id}/>
    </li>
  })}</ul>
}
