import { useEffect, useState } from 'react'

/** Hash routing (#/play/<id>) works on Vercel and from file:// without any server config. */
export function useHashRoute(): [string[], (path: string) => void] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [parts, setParts] = useState(read)
  useEffect(() => {
    const onChange = () => setParts(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const go = (path: string) => {
    window.location.hash = `#/${path}`
  }
  return [parts, go]
}
