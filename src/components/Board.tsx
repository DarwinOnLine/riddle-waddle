import { key, type Board as BoardData } from '../engine/grid'
import type { Frame, HeroState } from '../engine/interpreter'
import type { Dir, MoveMode } from '../engine/types'
import { useI18n } from '../i18n/I18n'
import { useTheme } from '../themes/ThemeContext'
import { FULL_TILE_ROLES } from '../themes/types'

interface Props {
  board: BoardData
  hero: HeroState | Frame
  mode: MoveMode
  /** Cells to circle in red (missed collectibles). */
  missed?: string[]
  /** Duration of hero moves, in ms (0 = instant). */
  moveMs?: number
  celebrate?: boolean
}

const ARROW_ROT: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 }

export function Board({ board, hero, mode, missed = [], moveMs = 250, celebrate = false }: Props) {
  const { t } = useI18n()
  const { sprite, nouns, theme } = useTheme()
  const event = 'event' in hero ? hero.event : 'start'
  const w = 100 / board.cols
  const h = 100 / board.rows
  const missedSet = new Set(missed)
  const left = board.collectibles.filter((k) => !hero.collected.has(k)).length
  // Sprites face right; mirror them when facing left (never rotated upside down).
  const flip = hero.dir === 'left'
  const fullTile = (id: string) =>
    FULL_TILE_ROLES.has(id) || !!theme.tiles?.find((tt) => tt.id === id && (tt.fullTile ?? ['hazard', 'slide'].includes(tt.behavior)))

  const cells = []
  for (let r = 0; r < board.rows; r++)
    for (let c = 0; c < board.cols; c++) {
      const id = board.tiles[r][c]
      const k = key(r, c)
      const collected = board.behaviorAt(r, c) === 'collect' && hero.collected.has(k)
      const isFull = fullTile(id)
      cells.push(
        <div
          key={k}
          className={`cell ${(r + c) % 2 ? 'b' : 'a'} ${missedSet.has(k) ? 'missed' : ''}`}
          style={{ left: `${c * w}%`, top: `${r * h}%`, width: `${w}%`, height: `${h}%` }}
        >
          {id !== 'floor' && !collected && (
            <img className={isFull ? 'full' : 'obj'} src={sprite(id)} alt="" draggable={false} />
          )}
          {board.teleports[r][c] > 0 && <span className="tp-num">{board.teleports[r][c]}</span>}
        </div>,
      )
    }

  const anim = event === 'fall' ? 'fall' : event === 'bump' || event === 'edge' ? `bump-${'toward' in hero ? hero.toward : hero.dir}` : ''
  const teleporting = event === 'teleport'

  return (
    <div
      className={`board ${celebrate ? 'celebrate' : ''}`}
      style={{ aspectRatio: `${board.cols} / ${board.rows}`, '--ratio': board.cols / board.rows } as React.CSSProperties}
      role="img"
      aria-label={t('board.label', {
        rows: board.rows,
        cols: board.cols,
        hero: nouns.hero,
        r: hero.r + 1,
        c: hero.c + 1,
        dir: t(`dir.${hero.dir}`),
        left,
        items: nouns.items,
      })}
    >
      {cells}
      <div
        className={`hero ${anim} ${teleporting ? 'teleporting' : ''}`}
        style={{
          left: `${hero.c * w}%`,
          top: `${hero.r * h}%`,
          width: `${w}%`,
          height: `${h}%`,
          transitionDuration: teleporting ? '0ms' : `${moveMs}ms`,
        }}
      >
        <img src={sprite('hero')} alt="" draggable={false} style={flip ? { transform: 'scaleX(-1)' } : undefined} />
        {mode === 'relative' && (
          <span className="facing" style={{ transform: `rotate(${ARROW_ROT[hero.dir]}deg)` }} aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M12 1 19 9h-4.5v3h-5V9H5z" />
            </svg>
          </span>
        )}
      </div>
    </div>
  )
}
