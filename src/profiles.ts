import Dexie, { type EntityTable } from 'dexie'
import { createContext, useContext } from 'react'
import { dbFor, mainProfileId } from './db.ts'
import { newId } from './domain.ts'

export type Profile = { id: string; name: string }
export const mainProfile: Profile = { id: mainProfileId, name: 'メイン' }
export const profileNameLimit = 24

const directory = new Dexie('MyClientNoteProfiles') as Dexie & { profiles: EntityTable<Profile, 'id'> }
directory.version(1).stores({ profiles: 'id' })

export async function readProfiles() {
  const profiles = await directory.profiles.toArray()
  const main = profiles.find(profile => profile.id === mainProfileId) ?? mainProfile
  return [main, ...profiles.filter(profile => profile.id !== mainProfileId)]
}

export async function saveProfile(name: string, existing?: Profile) {
  return directory.transaction('rw', directory.profiles, async () => {
    const normalized = name.trim().normalize('NFKC')
    if (!normalized || name.trim().length > profileNameLimit) throw new Error('プロフィール名は1〜24文字で入力してください。')
    const other = (await readProfiles()).some(profile => profile.id !== existing?.id && profile.name.normalize('NFKC') === normalized)
    if (other) throw new Error('同じ名前のプロフィールがすでにあります。')
    const profile = { id: existing?.id ?? newId(), name: name.trim() }
    await directory.profiles.put(profile)
    return profile
  })
}

export const ProfileContext = createContext(mainProfile)
export function useProfileDb() {
  return dbFor(useContext(ProfileContext).id)
}
