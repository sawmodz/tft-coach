import { describe, expect, it } from 'vitest'
import { LAW_IDS } from '@shared/laws'
import { DEBRIEF_TOOL, SYSTEM } from './prompts'

describe('prompts', () => {
  it('donne au coach les lois du jeu dans tous les modes', () => {
    for (const mode of Object.values(SYSTEM)) for (const id of LAW_IDS) expect(mode).toContain(`- ${id}: `)
  })

  it('demande une loi pour chaque note de round', () => {
    const item = DEBRIEF_TOOL.input_schema.properties.rounds.items
    expect(item.required).toContain('law')
    expect(item.properties.law.enum).toEqual([...LAW_IDS, ''])
  })

  it('ajoute la section Toi et le 1er au débrief', () => {
    expect(SYSTEM.debrief).toContain('## Toi et le 1er / You vs the winner')
  })
})
