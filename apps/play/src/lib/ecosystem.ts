import { getEcosystemBus, type TambliEcosystemEvent } from '../../../../packages/core/src/ecosystemBus'
import { supabase } from './supabase'

export const playEcosystemBus = getEcosystemBus(supabase, 'play')

export function initPlayEcosystem(): () => void {
  return playEcosystemBus.subscribe((event: TambliEcosystemEvent) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tambli:ecosystem-event', { detail: event }))
    }
  })
}
