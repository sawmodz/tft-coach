import { useEffect, useRef } from 'react'
import { useJob, type JobState } from './jobs'

/** Appelle `cb` une seule fois quand la tâche `key` se termine. */
export function useJobDone(key: string | null, cb: (job: JobState) => void): JobState | null {
  const job = useJob(key)
  const seen = useRef<string | null>(null)
  const cbRef = useRef(cb)
  cbRef.current = cb
  useEffect(() => {
    if (job?.done && seen.current !== job.id) {
      seen.current = job.id
      cbRef.current(job)
    }
  }, [job])
  return job
}
