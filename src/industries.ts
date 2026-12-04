import { defaults, type Settings } from './domain.ts'

export const industries = [
  { id: 'night', title: 'ナイトワーク', names: ['本指名', '同伴', '場内', 'フリー'] },
  { id: 'salon', title: '美容室・サロン', names: ['新規', '再来', '指名'] },
  { id: 'wellness', title: 'マッサージ・整体', names: ['初回', '再来', '回数券'] },
  { id: 'field', title: '訪問・現場作業', names: ['訪問', '作業', '点検'] },
  { id: 'blank', title: '自分で設定', names: [] },
] as const

export type Industry = typeof industries[number]['id']

const categoryColors = ['#94518a', '#426f94', '#547c69']

export function initialSettings(industry: Industry): Settings {
  if (industry === 'night') return defaults
  const template = industries.find(item => item.id === industry)
  return {
    ...defaults,
    cutoff: 0,
    categories: (template?.names ?? []).map((name, index) => ({
      id: industry + '-' + index,
      name,
      color: categoryColors[index],
      archived: false,
    })),
  }
}
