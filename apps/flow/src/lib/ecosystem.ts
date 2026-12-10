'use client'

import { getEcosystemBus, type TambliEcosystemEvent } from '../../../../packages/core/src/ecosystemBus'
import { createClient } from '@/utils/supabase/client'

let _bus: ReturnType<typeof getEcosystemBus> | null = null

export function getFlowEcosystemBus() {
  if (!_bus) {
    _bus = getEcosystemBus(createClient(), 'flow')
  }
  return _bus
}

export function initFlowEcosystem(): () => void {
  return getFlowEcosystemBus().subscribe((event: TambliEcosystemEvent) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tambli:ecosystem-event', { detail: event }))
    }
  })
}
