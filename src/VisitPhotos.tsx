import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera } from 'lucide-react'
import { useProfileDb } from './profiles.ts'
import { newId, type VisitPhoto } from './domain.ts'

export async function preparePhoto(file: File): Promise<Omit<VisitPhoto, 'visitId'>> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('写真を処理できませんでした。')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/jpeg', 0.85)
    if (!data.startsWith('data:image/jpeg;base64,')) throw new Error('写真を処理できませんでした。')
    return { id: newId(), name: file.name, image: data }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function VisitPhotos({ visitId }: { visitId: string }) {
  const db = useProfileDb()
  const [expanded, setExpanded] = useState(false)
  const count = useLiveQuery(() => db.photos.where('visitId').equals(visitId).count(), [db, visitId], 0)
  const photos = useLiveQuery(() => expanded ? db.photos.where('visitId').equals(visitId).toArray() : [], [db, visitId, expanded], [])
  if (!count) return null
  return <details className="visit-photos" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary><Camera size={15}/>写真 {count}枚</summary>
    <div className="visit-photo-gallery">{photos.map(photo =>
      <img key={photo.id} src={photo.image} alt={photo.name} loading="lazy"/>
    )}</div>
  </details>
}
