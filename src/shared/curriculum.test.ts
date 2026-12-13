import { describe, expect, it } from 'vitest'
import { lessonChecklist } from './curriculum'

describe('lessonChecklist', () => {
  it('prend les puces de la section checklist, sans la mise en forme', () => {
    const md = [
      '## Comment ça marche',
      '- pas ça',
      '## Ta checklist en partie',
      '- **Au 2-1** : monte niveau 4',
      '* Reste au-dessus de 50 or',
      '1. Vérifie [[ROUND 3-2]]',
      '- [ ] Scout avant de roll',
      '',
      '## Ensuite',
      '- pas ça non plus'
    ].join('\n')
    expect(lessonChecklist(md)).toEqual(['Au 2-1 : monte niveau 4', 'Reste au-dessus de 50 or', 'Vérifie 3-2', 'Scout avant de roll'])
  })

  it('renvoie une liste vide sans checklist', () => {
    expect(lessonChecklist('## Rien\n- x')).toEqual([])
    expect(lessonChecklist(undefined)).toEqual([])
  })
})
