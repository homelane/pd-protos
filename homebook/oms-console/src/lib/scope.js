// Persona → scope, route narrowing, breadcrumbs, narrow-layout hook.
import { useState, useEffect } from 'react'
import { enc } from './router.js'
import { cityOf } from './api.js'

const PERSONA_DEF = {
  leadership: {
    label: 'Homevista',
    landing: '#/overview',
    nav: ['overview', 'analysis', 'prediction', 'planning', 'flow', 'learning', 'team', 'homes', 'attention', 'ask'],
    role: null,
    device: 'laptop',
  },
  city_head: {
    label: null,
    landing: '#/overview',
    nav: ['overview', 'analysis', 'prediction', 'homes', 'attention', 'ask'],
    role: null,
    device: 'laptop',
  },
  order_desk: {
    label: 'Order Desk',
    landing: '#/homes',
    nav: ['homes', 'attention', 'queue', 'overview', 'flow', 'learning', 'team', 'ask'],
    role: 'order_desk',
    device: 'laptop',
  },
  control_tower: {
    label: 'Control Tower',
    landing: '#/planning',
    nav: ['planning', 'flow', 'learning', 'homes', 'attention', 'ask'],
    role: 'control_tower',
    device: 'laptop',
  },
  hds: {
    label: 'HDS, site services',
    landing: '#/planning?tab=vendors',
    nav: ['planning', 'flow', 'learning', 'homes', 'attention', 'ask'],
    role: 'hds',
    device: 'laptop',
  },
  designer: { label: null, landing: '#/queue', nav: ['queue', 'homes', 'ask'], role: 'designer_1', device: 'laptop' },
  community_manager: { label: null, landing: '#/queue', nav: ['queue', 'homes', 'ask'], role: 'community_manager', device: 'laptop' },
  planner: { label: null, landing: '#/queue', nav: ['queue', 'homes', 'ask'], role: 'planner', device: 'laptop' },
  project_manager: {
    label: null,
    landing: '#/queue',
    nav: ['queue', 'homes', 'attention', 'ask'],
    role: 'project_manager',
    device: 'phone',
  },
  install_qc: { label: null, landing: '#/queue', nav: ['queue', 'homes', 'ask'], role: 'install_qc', device: 'phone' },
  installation_manager: {
    label: null,
    landing: '#/queue',
    nav: ['queue', 'homes', 'attention', 'ask'],
    role: 'installation_manager',
    device: 'laptop',
  },
  site_inspector: { label: null, landing: '#/queue', nav: ['queue', 'homes', 'ask'], role: 'site_inspector', device: 'phone' },
  measurement_executive: {
    label: null,
    landing: '#/queue',
    nav: ['queue', 'homes', 'ask'],
    role: 'measurement_executive',
    device: 'phone',
  },
  // a partner firm, on the vendor app: the homes where it has a work order (vendor:<firm>)
  vendor: { label: null, landing: '#/', nav: [], role: 'vendor', device: 'phone' },
}
export const NAV_ITEMS = {
  overview: { label: 'Overview', href: '#/overview', icon: 'Ov' },
  analysis: { label: 'Analysis', href: '#/analysis', icon: 'An' },
  prediction: { label: 'Prediction', href: '#/prediction', icon: 'Pr' },
  homes: { label: 'Homes', href: '#/homes', icon: 'Ho' },
  attention: { label: 'Attention', href: '#/attention', icon: 'At' },
  planning: { label: 'Planning', href: '#/planning', icon: 'Pl' },
  flow: { label: 'Flow', href: '#/flow', icon: 'Fl' },
  learning: { label: 'Learning', href: '#/learning', icon: 'Le' },
  team: { label: 'Team', href: '#/team', icon: 'Tm' },
  queue: { label: 'My work', href: '#/queue', icon: 'My' },
  ask: { label: 'Intelligence', href: '#/ask', icon: '✦' },
}

export function scopeFor(persona, brand) {
  const i = persona.indexOf(':')
  const kind = i < 0 ? persona : persona.slice(0, i)
  const arg = i < 0 ? null : persona.slice(i + 1)
  const def = PERSONA_DEF[kind] || PERSONA_DEF[{ designer_1: 'designer' }[kind]] || PERSONA_DEF.leadership
  const scope = {
    persona,
    personaId: { designer_1: 'designer' }[kind] || kind,
    role: def.role,
    landing: def.landing,
    nav: def.nav,
    device: def.device,
    cities: null,
    person: null,
    label: def.label || arg,
    drilled: null,
    brand: brand || null,
  }
  if (kind === 'city_head') scope.cities = [arg]
  if (kind === 'vendor') {
    scope.vendor = arg
    return scope
  }
  if (def.role && def.role !== 'order_desk') {
    scope.person = { role: def.role, name: arg }
    const c = cityOf(arg, def.role, brand)
    if (c) scope.cities = [c]
  }
  return scope
}
export function effectiveScope(scope, route) {
  if (route.city && !scope.cities) return { ...scope, cities: [route.city], drilled: route.city }
  return scope
}
export function crumbsFor(scope, route, orderInfo) {
  const out = [
    { label: scope.brand === 'designcafe' ? 'DesignCafe' : scope.brand === 'homelane' ? 'HomeLane' : scope.label, href: scope.landing },
  ]
  const wide = !scope.cities
  const cityCrumb = (c) => ({ label: c, href: `#/overview/${enc(c)}` })
  switch (route.path) {
    case 'overview':
      if (route.city && wide) out.push(cityCrumb(route.city))
      else if (scope.personaId !== 'leadership' && scope.personaId !== 'city_head') out.push({ label: 'Overview', href: '#/overview' })
      break
    case 'homes':
      if (scope.personaId !== 'order_desk') out.push({ label: 'Homes', href: '#/homes' })
      break
    case 'attention':
      out.push({ label: 'Attention', href: '#/attention' })
      break
    case 'queue':
      if (scope.landing !== '#/queue') out.push({ label: 'My work', href: '#/queue' })
      break
    case 'ask':
      out.push({ label: 'Intelligence', href: '#/ask' })
      break
    case 'today':
      break
    case 'order':
      if (orderInfo) {
        if (wide) out.push(cityCrumb(orderInfo.city))
        if (orderInfo.pm && !scope.person) out.push({ label: orderInfo.pm, href: `#/homes?q=${enc(orderInfo.pm)}` })
        out.push({ label: orderInfo.customer, href: `#/orders/${enc(orderInfo.id)}` })
      } else out.push({ label: route.id, href: `#/orders/${enc(route.id)}` })
      break
    default:
      break
  }
  return out
}
export function useNarrow(device) {
  const [n, setN] = useState(() => window.matchMedia('(max-width: 760px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)')
    const on = () => setN(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return device === 'phone' || n
}
