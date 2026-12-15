// HomeLane's catalogue as SpaceCraft sends it (read in place through SpaceCraft v5's catalogue reader, which v4 for visitors
// uses too): the concierge prices additions from it, and the copilot and society pages colour their plans by its looks.
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from './paths.mjs'

const { loadCatalogue } = await import(pathToFileURL(path.resolve(ROOT, '..', 'SpaceCraft Alterego', 'prototype-5', 'server', 'catalogue.mjs')).href)

export const catalogue = () => loadCatalogue()
/** The looks a customer may be shown first: never a white one (PD, 15 Oct 2026). */
export const looks = () => catalogue().styles.filter((s) => !s.white).map((s) => ({ id: s.id, name: s.name, moods: s.moods || [], palette: s.palette || null }))
