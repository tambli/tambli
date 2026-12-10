import { getEcosystemBus, type TambliEcosystemEvent } from '../../../../packages/core/src/ecosystemBus'
import { supabase } from './supabase'

export const hubEcosystemBus = getEcosystemBus(supabase, 'hub')

export function initHubEcosystem(): () => void {
  return hubEcosystemBus.subscribe((event: TambliEcosystemEvent) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tambli:ecosystem-event', { detail: event }))
    }
  })
}
