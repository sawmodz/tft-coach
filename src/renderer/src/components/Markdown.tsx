import { History } from 'lucide-react'
import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cx } from './ui'

const ROUND_RE = /\[\[ROUND\s+(\d-\d)\]\]/g

/** Retire les marqueurs [[ROUND x-y]] et renvoie le dernier round cité. */
export function extractRounds(text: string): string[] {
  return [...text.matchAll(ROUND_RE)].map((m) => m[1])
}

function Md({
  text,
  streaming,
  onRound,
  className
}: {
  text: string
  streaming?: boolean
  onRound?: (stage: string) => void
  className?: string
}) {
  // Les marqueurs de round deviennent des liens internes cliquables.
  const source = text.replace(ROUND_RE, (_m, s) => `[${s}](#round-${s})`)
  return (
    <div className={cx('md', streaming && 'caret', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            if (href?.startsWith('#round-')) {
              const stage = href.slice(7)
              if (!onRound)
                return (
                  <span className="inline-flex items-center gap-1 rounded-md bg-gold/10 text-gold ring-1 ring-gold/25 px-1.5 py-px text-[0.8em] font-semibold align-middle">
                    {children}
                  </span>
                )
              return (
                <button
                  onClick={() => onRound?.(stage)}
                  className="inline-flex items-center gap-1 rounded-md bg-gold/10 text-gold ring-1 ring-gold/25 px-1.5 py-px text-[0.8em] font-semibold no-underline align-middle hover:bg-gold/20 cursor-pointer"
                >
                  <History className="size-3" />
                  {children}
                </button>
              )
            }
            return (
              <a
                href={href}
                onClick={(e) => {
                  e.preventDefault()
                  if (href?.startsWith('https://')) window.api.app.openExternal(href)
                }}
              >
                {children}
              </a>
            )
          },
          img: () => null
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  )
}

export const Markdown = memo(Md)
