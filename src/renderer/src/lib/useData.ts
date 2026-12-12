import { useEffect, useState } from 'react'
import { useUi } from './store'

/** Charge une donnée et la recharge quand les données de l'app changent. */
export function useData<T>(load: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; reload: () => void } {
  const version = useUi((s) => s.dataVersion)
  const [data, setData] = useState<T>()
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    load().then((d) => alive && setData(d))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, tick, ...deps])
  return { data, reload: () => setTick((x) => x + 1) }
}
