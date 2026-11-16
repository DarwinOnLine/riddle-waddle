import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { play, type Sfx } from '../audio/sfx'
import { backspace, findBlock, insertBlock, laneRef, moveBlock, removeBlock, updateBlock, type Cursor } from '../engine/edit'
import { parseVariant, type Board as BoardData, type TileRegistry } from '../engine/grid'
import { initialState, Runner, runProgram, type Frame, type Outcome, type RunResult } from '../engine/interpreter'
import { countProgram, newId } from '../engine/notation'
import type { Block, Level, Program } from '../engine/types'
import { starsFor, starThresholds } from '../engine/validate'
import { useI18n, type MessageKey } from '../i18n/I18n'
import { useStore } from '../state/store'
import { useTheme } from '../themes/ThemeContext'
import { Board } from './Board'
import { BackIcon, SoundIcon, Star } from './icons'
import { Palette, type PaletteItem } from './Palette'
import { ProgramEditor } from './ProgramEditor'

export interface GameScreenProps {
  level: Level
  /** Title line above the level name (e.g. "Discovery · Level 3"). */
  subtitle: string
  registry?: TileRegistry
  onExit: () => void
  onWin?: (stars: number, blocks: number) => void
  onNext?: () => void
  isLast?: boolean
}

type MsgKind = 'info' | 'ok' | 'ko'

interface Playback {
  seq: { variant: number; result: RunResult }[]
  /** Current variant in the sequence, and frame within it. */
  s: number
  f: number
  auto: boolean
  /** Playback over: the last frame stays on screen. */
  done: boolean
}

const SPEED_MS = { slow: 650, normal: 380, fast: 170 }

const EVENT_SFX: Partial<Record<Frame['event'], Sfx>> = {
  move: 'step',
  turn: 'turn',
  collect: 'collect',
  slide: 'slide',
  teleport: 'teleport',
  fall: 'fall',
  bump: 'bump',
  edge: 'bump',
}

const emptyProgram = (): Program => ({ main: [], fn: [] })

function makeBlock(it: PaletteItem): Block {
  const id = newId()
  switch (it.type) {
    case 'move':
      return { id, type: 'move', dir: it.dir ?? 'up' }
    case 'repeat':
      return { id, type: 'repeat', times: 2, body: [] }
    case 'if':
      return { id, type: 'if', cond: 'free', then: [], else: [] }
    case 'until':
      return { id, type: 'until', cond: 'done', body: [] }
    default:
      return { id, type: it.type } as Block
  }
}

export function GameScreen({ level, subtitle, registry, onExit, onWin, onNext, isLast }: GameScreenProps) {
  const { t, loc } = useI18n()
  const { nouns, vars, registry: themeRegistry } = useTheme()
  const { state, dispatch } = useStore()
  const { muted, speed } = state.settings
  const moveMs = SPEED_MS[speed]

  const boards: BoardData[] = useMemo(() => {
    const reg = registry ?? themeRegistry
    return level.variants.map((v) => parseVariant(v, level.legend, reg))
  }, [level, registry, themeRegistry])

  const eatRule = !!level.rules?.eat
  const [program, setProgram] = useState<Program>(emptyProgram)
  const [cursor, setCursor] = useState<Cursor>({ ...laneRef('main'), index: 0 })
  const [variant, setVariant] = useState(0)
  const [training, setTraining] = useState(false)
  const [trainFrame, setTrainFrame] = useState<Frame | null>(null)
  const runnerRef = useRef<Runner | null>(null)
  const [pb, setPb] = useState<Playback | null>(null)
  const [missed, setMissed] = useState<string[]>([])
  const [win, setWin] = useState<{ stars: number; blocks: number } | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [clearArmed, setClearArmed] = useState(false)

  const count = countProgram(program)
  const full = count >= level.maxBlocks
  /** A run is playing or paused mid-way (a finished run doesn't lock editing). */
  const busy = !!pb && !pb.done
  const finished = !!pb?.done
  const [threeStars] = starThresholds(level)

  const sfx = useCallback((s: Sfx) => !muted && play(s), [muted])

  const goalText = useCallback(() => {
    const b = boards[0]
    const hasItems = b.collectibles.length > 0
    const parts: string[] = []
    if (hasItems && b.hasGoal) parts.push(t('game.goalBoth', vars))
    else if (b.hasGoal) parts.push(t('game.goalReach', vars))
    else parts.push(t('game.goalCollect', vars))
    if (eatRule) parts.push(t('game.eatRule', { ...vars, action: nouns.action ?? t('block.eat') }))
    if (boards.length > 1) parts.push(t('game.variantsInfo', { n: boards.length }))
    const hint = loc(level.hint)
    if (hint) parts.push(hint)
    return parts.join(' ')
  }, [boards, eatRule, level.hint, loc, nouns, vars, t])

  // The parent remounts this screen per level (key={level.id}), so initial state is enough.
  const [message, setMessage] = useState<{ text: string; kind: MsgKind }>(() => ({ text: goalText(), kind: 'info' }))

  const say = (text: string, kind: MsgKind = 'info') => setMessage({ text, kind })

  const outcomeText = (o: Outcome) => {
    if (o === 'fall' && nouns.fall) {
      const txt = nouns.fall.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
      return txt.charAt(0).toUpperCase() + txt.slice(1)
    }
    return t(`outcome.${o}` as MessageKey, vars)
  }

  const stopPlayback = (msg?: string) => {
    setPb(null)
    setCelebrate(false)
    if (msg) say(msg)
  }

  const edit = (next: Program, nextCursor: Cursor) => {
    // Keep the cursor in a list that still exists.
    const valid = !nextCursor.parentId || findBlock(next[nextCursor.lane], nextCursor.parentId)
    setProgram(next)
    setCursor(valid ? nextCursor : { ...laneRef('main'), index: next.main.length })
    setMissed([])
    setClearArmed(false)
    setPb(null)
    setCelebrate(false)
  }

  // ---- training mode -------------------------------------------------------
  const resetTraining = useCallback(
    (v = variant) => {
      runnerRef.current = new Runner(boards[v], emptyProgram(), eatRule)
      setTrainFrame(runnerRef.current.frames[0])
    },
    [boards, eatRule, variant],
  )

  const toggleTraining = () => {
    const on = !training
    setTraining(on)
    setPb(null)
    setMissed([])
    if (on) {
      resetTraining()
      say(t('game.trainingInfo', vars))
    } else {
      setTrainFrame(null)
      say(goalText())
    }
  }

  const trainAction = (block: Block) => {
    const runner = runnerRef.current
    if (!runner) return
    const outcome = runner.tryAction(block)
    const last = runner.frames[runner.frames.length - 1]
    setTrainFrame(last)
    const s = EVENT_SFX[last.event]
    if (s) sfx(s)
    if (outcome === 'win') {
      sfx('win')
      setCelebrate(true)
      say(t('outcome.win'), 'ok')
      setTimeout(() => {
        setCelebrate(false)
        resetTraining()
      }, 1400)
    } else if (outcome) {
      say(outcomeText(outcome), 'ko')
      setTimeout(() => resetTraining(), 900)
    }
  }

  // ---- program editing -----------------------------------------------------
  const pick = (it: PaletteItem) => {
    if (busy) return
    sfx('tap')
    const block = makeBlock(it)
    if (training) return trainAction(block)
    if (full) return say(t('game.full'), 'ko')
    const next = insertBlock(program, cursor, block)
    if (block.type === 'repeat' || block.type === 'until') {
      edit(next, { lane: cursor.lane, parentId: block.id, slot: 'body', index: 0 })
    } else if (block.type === 'if') {
      edit(next, { lane: cursor.lane, parentId: block.id, slot: 'then', index: 0 })
    } else {
      edit(next, { ...cursor, index: cursor.index + 1 })
    }
  }

  const onBackspace = () => {
    if (busy) return
    const r = backspace(program, cursor)
    edit(r.program, r.cursor)
  }

  const onClear = () => {
    if (busy) return
    if (!clearArmed) {
      setClearArmed(true)
      setTimeout(() => setClearArmed(false), 3000)
      return
    }
    edit(emptyProgram(), { ...laneRef('main'), index: 0 })
  }

  // ---- running -------------------------------------------------------------
  const startPlayback = (auto: boolean) => {
    if (!program.main.length) return say(t('game.empty'), 'ko')
    const results = boards.map((b) => runProgram(b, program, eatRule))
    const firstFail = results.findIndex((r) => r.outcome !== 'win')
    const upto = firstFail === -1 ? results.length : firstFail + 1
    const seq = results.slice(0, upto).map((result, variant) => ({ variant, result }))
    setMissed([])
    setWin(null)
    setVariant(seq[0].variant)
    setPb({ seq, s: 0, f: 0, auto, done: false })
    say(t('game.running', vars))
  }

  const finish = (p: Playback) => {
    const { result, variant: v } = p.seq[p.s]
    setPb({ ...p, auto: false, done: true })
    if (result.outcome === 'win') {
      const stars = starsFor(level, count)
      sfx('win')
      setCelebrate(true)
      say(t('outcome.win'), 'ok')
      onWin?.(stars, count)
      setTimeout(() => setWin({ stars, blocks: count }), 900)
    } else {
      sfx('fail')
      if (result.outcome === 'incomplete') setMissed(result.remaining)
      const prefix = boards.length > 1 ? `${t('outcome.variantFail', { n: v + 1 })} ` : ''
      say(prefix + outcomeText(result.outcome), 'ko')
    }
  }

  /** Moves playback one frame forward (side effects live here, never in a state updater). */
  const stepForward = (p: Playback, auto: boolean) => {
    const cur = p.seq[p.s]
    if (p.f < cur.result.frames.length - 1) return setPb({ ...p, f: p.f + 1, auto })
    if (cur.result.outcome === 'win' && p.s < p.seq.length - 1) {
      setVariant(p.seq[p.s + 1].variant)
      return setPb({ ...p, s: p.s + 1, f: 0, auto })
    }
    finish(p)
  }

  const frame: Frame | null = pb ? pb.seq[pb.s].result.frames[pb.f] : null
  const stepRef = useRef(stepForward)
  useEffect(() => {
    stepRef.current = stepForward
  })

  // Auto-play timer: re-armed after every frame.
  useEffect(() => {
    if (!pb || !pb.auto || pb.done || !frame) return
    const dur =
      frame.event === 'sense' || frame.event === 'start'
        ? moveMs * 0.5
        : frame.event === 'collect'
          ? moveMs * 0.6
          : moveMs
    const id = setTimeout(() => stepRef.current(pb, true), dur)
    return () => clearTimeout(id)
  }, [pb, frame, moveMs])

  // Sound for each new frame.
  useEffect(() => {
    if (!frame) return
    const s = EVENT_SFX[frame.event]
    if (s) sfx(s)
  }, [frame, sfx])

  const onRun = () => {
    if (training) toggleTraining()
    if (pb && !finished) {
      if (pb.auto) return stopPlayback(t('game.stopped'))
      return setPb({ ...pb, auto: true })
    }
    startPlayback(true)
  }

  const onStep = () => {
    if (training) toggleTraining()
    if (pb && !finished) return stepForward(pb, false)
    startPlayback(false)
  }

  const onReset = () => {
    stopPlayback()
    setMissed([])
    setWin(null)
    say(goalText())
  }

  // Keyboard shortcuts: arrows add moves, Backspace deletes, Enter runs.
  // Re-subscribed on every render so the handler always sees fresh state.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || win) return
    const arrows: Record<string, PaletteItem> =
      level.mode === 'absolute'
        ? {
            ArrowUp: { type: 'move', dir: 'up' },
            ArrowDown: { type: 'move', dir: 'down' },
            ArrowLeft: { type: 'move', dir: 'left' },
            ArrowRight: { type: 'move', dir: 'right' },
          }
        : {
            ArrowUp: { type: 'forward' },
            ArrowDown: { type: 'backward' },
            ArrowLeft: { type: 'turnLeft' },
            ArrowRight: { type: 'turnRight' },
          }
    const it = arrows[e.key]
    if (it && level.blocks.includes(it.type)) {
      e.preventDefault()
      pick(it)
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault()
      onBackspace()
    } else if (e.key === 'Enter' && tag !== 'BUTTON') {
      e.preventDefault()
      onRun()
    }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const shownBoard = boards[variant] ?? boards[0]
  const hero = frame ?? (training && trainFrame ? trainFrame : initialState(shownBoard))
  const running = !!pb && !finished && pb.auto

  return (
    <div className="screen game">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={onExit} aria-label={t('game.backToMap')}>
          <BackIcon />
        </button>
        <div className="titles">
          <small>{subtitle}</small>
          <h1>{loc(level.title)}</h1>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => dispatch({ type: 'settings', patch: { muted: !muted } })}
          aria-label={t(muted ? 'common.unmute' : 'common.mute')}
          aria-pressed={muted}
        >
          <SoundIcon muted={muted} />
        </button>
      </header>

      <div className="game-main">
        <section className="stage">
          {boards.length > 1 && (
            <div className="variants" role="tablist">
              {boards.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={variant === i}
                  className={variant === i ? 'on' : ''}
                  disabled={busy}
                  onClick={() => {
                    setVariant(i)
                    setMissed([])
                    if (finished) setPb(null)
                    if (training) resetTraining(i)
                  }}
                >
                  {t('game.variant', { n: i + 1 })}
                </button>
              ))}
            </div>
          )}
          <div className="board-wrap">
            <Board board={shownBoard} hero={hero} mode={level.mode} missed={missed} moveMs={moveMs * 0.7} celebrate={celebrate} />
          </div>
          <div className={`bubble ${message.kind}`} role="status" aria-live="polite">
            {message.text}
          </div>
        </section>

        <section className="code">
          <div className="code-bar">
            <label className="toggle">
              <input type="checkbox" checked={training} onChange={toggleTraining} disabled={running} />
              <span>{t('game.training')}</span>
            </label>
            {!training && (
              <span className={`count ${full ? 'full' : ''}`}>
                {t('game.count', { n: count, max: level.maxBlocks })}
              </span>
            )}
          </div>

          {!training && (
            <>
              <ProgramEditor
                program={program}
                cursor={cursor}
                showFn={level.blocks.includes('call')}
                activeId={frame?.blockId ?? null}
                disabled={busy}
                onCursor={(c) => {
                  if (finished) setPb(null)
                  setCursor(c)
                }}
                onUpdate={(id, patch) => edit(updateBlock(program, id, patch), cursor)}
                onRemove={(id) => {
                  const r = removeBlock(program, cursor, id)
                  edit(r.program, r.cursor)
                }}
                onMove={(ref, from, to) => {
                  const r = moveBlock(program, ref, from, to)
                  edit(r.program, r.cursor)
                }}
              />
              <div className="edit-bar">
                <button type="button" onClick={onBackspace} disabled={busy} aria-label={t('game.backspace')}>
                  ⌫
                </button>
                <button type="button" className={`danger ${clearArmed ? 'armed' : ''}`} onClick={onClear} disabled={busy || count === 0}>
                  {t(clearArmed ? 'game.clearConfirm' : 'game.clear')}
                </button>
              </div>
            </>
          )}

          <Palette blocks={level.blocks} actionsOnly={training} disabled={busy} onPick={(it) => {
            if (finished) setPb(null)
            pick(it)
          }} />

          {!training && (
            <div className="run-bar">
              <button type="button" className="btn-run" onClick={onRun}>
                {running ? `■ ${t('game.stop')}` : `▶ ${t('game.run')}`}
              </button>
              <button type="button" className="btn-step" onClick={onStep} disabled={running}>
                ⏭ {t('game.step')}
              </button>
              <button type="button" className="btn-reset" onClick={onReset} disabled={!pb}>
                ⟲ {t('game.reset')}
              </button>
            </div>
          )}
        </section>
      </div>

      {win && (
        <div className="modal-backdrop">
          <div className="modal win-modal" role="dialog" aria-modal="true" aria-labelledby="win-title">
            <h2 id="win-title">{t('win.title')}</h2>
            <div className="stars-big" aria-label={`${win.stars} / 3`}>
              {[1, 2, 3].map((i) => (
                <Star key={i} on={i <= win.stars} />
              ))}
            </div>
            <p>{t('win.blocks', { n: win.blocks })}</p>
            {win.stars < 3 && <p className="muted">{t('win.better', { n: threeStars })}</p>}
            {isLast && <p>{t('win.last')}</p>}
            <div className="modal-actions">
              <button type="button" onClick={() => { setWin(null); onReset() }}>
                {t('win.replay')}
              </button>
              <button type="button" onClick={onExit}>
                {t('win.map')}
              </button>
              {onNext && (
                <button type="button" className="primary" autoFocus onClick={onNext}>
                  {t('win.next')} ▶
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
