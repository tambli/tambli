import { getEcosystemBus, type TambliEcosystemEvent } from '../../../../packages/core/src/ecosystemBus'
import { supabase } from './supabase'

export const siteEcosystemBus = getEcosystemBus(supabase, 'site')

export function initSiteEcosystem(): () => void {
  return siteEcosystemBus.subscribe((event: TambliEcosystemEvent) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tambli:ecosystem-event', { detail: event }))
    }
  })
}
