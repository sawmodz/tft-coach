import { Swords } from 'lucide-react'
import { GameList, ImportButton, LinkInput } from '../components/blocks'
import { Shell } from '../components/Shell'
import { Card, Empty } from '../components/ui'
import { useI18n } from '../i18n'
import { useData } from '../lib/useData'

export function Games() {
  const { t } = useI18n()
  const { data: games } = useData(() => window.api.games.list())
  return (
    <Shell title={t('games.title')} actions={<span className="text-xs text-ink-3">{games ? t('common.games', { n: games.length }) : ''}</span>}>
      <div className="flex flex-col gap-6 animate-fade-in">
        <div className="flex items-center gap-4 flex-wrap">
          <ImportButton />
          <LinkInput />
        </div>
        <Card className="p-2">
          {games?.length ? (
            <GameList games={games} />
          ) : (
            games && <Empty icon={<Swords className="size-6" />} title={t('home.noGames')} text={t('home.noGamesText')} />
          )}
        </Card>
      </div>
    </Shell>
  )
}
