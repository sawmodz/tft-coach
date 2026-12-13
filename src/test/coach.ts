import type { CoachFile } from '@shared/types'

/** Un dossier élève vide (copie fraîche à chaque appel). */
export const EMPTY = (): CoachFile => ({
  summary: '',
  playstyle: '',
  strengths: [],
  weaknesses: [],
  focus: [],
  nextLesson: 'economy',
  assessmentDone: true,
  updatedAt: 0,
  bilans: []
})
