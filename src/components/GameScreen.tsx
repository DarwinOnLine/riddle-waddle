import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { track } from '../analytics'
import { play, type Sfx } from '../audio/sfx'
import { addBlock, backspace, ensureCursor, laneRef, makeBlock, type Cursor, type Edit } from '../engine/edit'
import { parseVariant, type Board as BoardData, type TileRegistry } from '../engine/grid'
import { initialState, nextShownFrame, Runner, runProgram, type Frame, type Outcome, type RunResult } from '../engine/interpreter'
import { helpSteps, type HelpStep } from '../engine/help'
import { countProgram } from '../engine/notation'
import { LOGIC_OPS, type Block, type BlockType, type Level, type Program } from '../engine/types'
import { missingConcepts, starsFor, starThresholds } from '../engine/validate'
import { useI18n, type MessageKey } from '../i18n/I18n'
import { findLevel } from '../levels'
import { useStore } from '../state/store'
import { useTheme } from '../themes/ThemeContext'
import { Board } from './Board'
import { Clock, formatTime, useStopwatch } from './Clock'
import { BackIcon, blockCategory, DifficultyPips, SoundIcon, Star, ThemedBlockIcon } from './icons'
import { Palette, type PaletteItem } from './Palette'
import { blockLabel, ProgramEditor } from './ProgramEditor'

export interface GameScreenProps {
  level: Level
  /** Title line above the level name (e.g. "Discovery · Level 3"). */
  subtitle: string
  registry?: TileRegistry
  onExit: () => void
  /** Time is in ms, from opening the level to launching the winning run. */
  onWin?: (stars: number, blocks: number, time: number) => void
  /** Best time saved for this level (campaign only). */
  bestTime?: number
  onNext?: () => void
  isLast?: boolean
  /** A world this win opens before the current one is finished: announced, with a shortcut to it. */
  newWorld?: { title: string; color?: string; onGo: () => void }
  /** Blocks this level offers for the first time: explained in a card before playing. */
  introBlocks?: BlockType[]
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
  /** Step-by-step run on the selected terrain only: a win there is not a level win. */
  partial: boolean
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

const HELP_AFTER_FAILS = 2
const HELP_AFTER_MS = 90_000
/** Narrower boards are readable as they are: no zoom offered. */
const ZOOM_MIN_COLS = 6

export function GameScreen({ level, subtitle, registry, onExit, onWin, bestTime, onNext, isLast, newWorld, introBlocks }: GameScreenProps) {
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
  const [win, setWin] = useState<{
    stars: number
    blocks: number
    time: number
    record: boolean
    /** Concepts the level is about that the winning program skipped (capped at 2 stars). */
    missing: BlockType[]
  } | null>(null)
  /** New blocks still to explain: the card covers the level, and the clock waits, until dismissed. */
  const [intro, setIntro] = useState<BlockType[]>(() => introBlocks ?? [])
  // Clock: stops when a winning run is launched (playback speed must not count), and for good once won.
  const watch = useStopwatch(intro.length === 0)
  const [launchMs, setLaunchMs] = useState<number | null>(null)
  // Automatic help: offered after a few failed runs or a while without success, one step more precise per tap.
  const help = useMemo(() => helpSteps(level), [level])
  const [helpReady, setHelpReady] = useState(false)
  const [helpShown, setHelpShown] = useState(0)
  const failsRef = useRef(0)
  useEffect(() => {
    // Measured on the clock, so time spent with the page hidden does not count either.
    const id = setInterval(() => {
      if (watch.elapsed() < HELP_AFTER_MS) return
      setHelpReady(true)
      clearInterval(id)
    }, 1000)
    return () => clearInterval(id)
  }, [watch])
  const [wonMs, setWonMs] = useState<number | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [clearArmed, setClearArmed] = useState(false)
  /** Phones: the board shown full width over the screen (the button that opens it only exists there, see CSS). */
  const [zoom, setZoom] = useState(false)

  // Analytics: custom levels are user content, only campaign ids are sent.
  const levelKey = findLevel(level.id) ? level.id : 'custom'
  const attemptsRef = useRef(0)
  const wonRef = useRef(false)
  useEffect(() => {
    track('level_started', { level: levelKey })
    return () => {
      if (!wonRef.current) track('level_exited', { level: levelKey, attempts: attemptsRef.current })
    }
  }, [levelKey])

  const count = countProgram(program)
  const full = count >= level.maxBlocks
  const finished = !!pb?.done
  /** Only a playing run locks editing: touching the program while paused or finished drops the run. */
  const running = !!pb && !finished && pb.auto
  const paused = !!pb && !finished && !pb.auto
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
    const ops = LOGIC_OPS.filter((o) => level.blocks.includes(o))
    if (ops.length) parts.push(t('game.logicInfo', { ops: ops.map((o) => t(`logic.${o}`).toUpperCase()).join(' / ') }))
    const hint = loc(level.hint)
    if (hint) parts.push(hint)
    return parts.join(' ')
  }, [boards, eatRule, level.blocks, level.hint, loc, nouns, vars, t])

  // The parent remounts this screen per level (key={level.id}), so initial state is enough.
  const [message, setMessage] = useState<{ text: string; kind: MsgKind }>(() => ({ text: goalText(), kind: 'info' }))

  // Phones clamp the bubble to two lines (CSS): offer to unfold it only when text is actually cut.
  const bubbleTextRef = useRef<HTMLSpanElement>(null)
  const [bubbleOpen, setBubbleOpen] = useState(false)
  const [bubbleClamped, setBubbleClamped] = useState(false)
  useLayoutEffect(() => {
    const measure = () => {
      const el = bubbleTextRef.current
      if (el && !bubbleOpen) setBubbleClamped(el.scrollHeight > el.clientHeight + 1)
    }
    measure()
    // The web font changes line breaks once loaded (direct link to a level: first paint uses the fallback).
    void document.fonts?.ready.then(measure)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [message.text, bubbleOpen])

  const say = (text: string, kind: MsgKind = 'info') => {
    setMessage({ text, kind })
    setBubbleOpen(false)
  }

  const outcomeText = (o: Outcome) => {
    if (o === 'fall' && nouns.fall) {
      const txt = nouns.fall.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
      return txt.charAt(0).toUpperCase() + txt.slice(1)
    }
    return t(`outcome.${o}` as MessageKey, vars)
  }

  const typesText = (types: BlockType[]) =>
    types
      .map((b) => (b === 'not' || b === 'and' || b === 'or' ? t(`logic.${b}`).toUpperCase() : b === 'eat' ? (nouns.action ?? t('block.eat')) : t(`block.${b}` as MessageKey)))
      .join(', ')

  const helpText = (h: HelpStep) => {
    switch (h.kind) {
      case 'blocks':
        return t('help.blocks', { blocks: typesText(h.types) })
      case 'count':
        return t('help.count', { n: h.n })
      case 'first':
        return t('help.first', { block: blockLabel(h.block, t, nouns.action) })
    }
  }

  const onHelp = () => {
    const i = Math.min(helpShown, help.length - 1)
    say(helpText(help[i]))
    setHelpShown(i + 1)
  }

  const stopPlayback = (msg?: string) => {
    setPb(null)
    setLaunchMs(null)
    setCelebrate(false)
    if (msg) say(msg)
  }

  const edit = (e: Edit) => {
    setProgram(e.program)
    setCursor(ensureCursor(e.program, e.cursor))
    setMissed([])
    setClearArmed(false)
    setPb(null)
    setLaunchMs(null)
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
    stopPlayback()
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
    if (running) return
    sfx('tap')
    const block = makeBlock(it.type, it.dir)
    if (training) return trainAction(block)
    if (full) return say(t('game.full'), 'ko')
    edit(addBlock(program, cursor, block))
  }

  const onBackspace = () => {
    if (running) return
    edit(backspace(program, cursor))
  }

  const onClear = () => {
    if (running) return
    if (!clearArmed) {
      setClearArmed(true)
      setTimeout(() => setClearArmed(false), 3000)
      return
    }
    edit({ program: emptyProgram(), cursor: { ...laneRef('main'), index: 0 } })
  }

  // ---- running -------------------------------------------------------------
  const startPlayback = (auto: boolean) => {
    if (!program.main.length) return say(t('game.empty'), 'ko')
    // Step by step debugs the terrain on screen; only a full run checks them all (and can win the level).
    const partial = !auto && boards.length > 1
    const shown = partial ? [variant] : boards.map((_, i) => i)
    const results = shown.map((v) => ({ variant: v, result: runProgram(boards[v], program, eatRule) }))
    const firstFail = results.findIndex((r) => r.result.outcome !== 'win')
    attemptsRef.current += 1
    // Counted at launch: a child who stops a failing run early has still failed.
    if (firstFail !== -1 && ++failsRef.current >= HELP_AFTER_FAILS) setHelpReady(true)
    const seq = firstFail === -1 ? results : results.slice(0, firstFail + 1)
    setMissed([])
    setWin(null)
    setLaunchMs(firstFail === -1 && !partial ? watch.elapsed() : null)
    setVariant(seq[0].variant)
    setPb({ seq, s: 0, f: 0, auto, done: false, partial })
    say(partial ? t('game.stepVariant', { ...vars, n: variant + 1 }) : t('game.running', vars))
  }

  const finish = (p: Playback) => {
    const { result, variant: v } = p.seq[p.s]
    setPb({ ...p, auto: false, done: true })
    if (result.outcome === 'win' && p.partial) {
      say(t('game.variantWin', { n: v + 1 }), 'ok')
    } else if (result.outcome === 'win') {
      const stars = starsFor(level, program)
      const missing = missingConcepts(level, program)
      // Later wins in the same visit keep the first time: the clock never restarts, so it could only be worse.
      const time = wonMs ?? launchMs ?? watch.elapsed()
      const record = !!onWin && !!bestTime && time < bestTime
      setWonMs(time)
      sfx('win')
      setCelebrate(true)
      say(t('outcome.win'), 'ok')
      onWin?.(stars, count, time)
      wonRef.current = true
      track('level_completed', {
        level: levelKey,
        stars,
        blocks: count,
        attempts: attemptsRef.current,
        seconds: Math.round(time / 1000),
      })
      setTimeout(() => setWin({ stars, blocks: count, time, record, missing }), 900)
    } else {
      sfx('fail')
      if (result.outcome === 'incomplete') setMissed(result.remaining)
      track('run_failed', { level: levelKey, outcome: result.outcome, attempt: attemptsRef.current })
      const prefix = boards.length > 1 ? `${t('outcome.variantFail', { n: v + 1 })} ` : ''
      say(prefix + outcomeText(result.outcome), 'ko')
    }
  }

  /** Moves playback one frame forward (side effects live here, never in a state updater). */
  const stepForward = (p: Playback, auto: boolean) => {
    const cur = p.seq[p.s]
    if (p.f < cur.result.frames.length - 1) return setPb({ ...p, f: nextShownFrame(cur.result.frames, p.f), auto })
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
    if (zoom && e.key === 'Escape') return setZoom(false)
    if (intro.length) {
      if (e.key === 'Escape') setIntro([])
      return
    }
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
  const zoomable = shownBoard.cols >= ZOOM_MIN_COLS

  return (
    <div className="screen game">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={onExit} aria-label={t('game.backToMap')}>
          <BackIcon />
        </button>
        <div className="titles">
          <small>
            {subtitle}
            {level.difficulty && (
              <span className="difficulty-tag">
                {' · '}
                <DifficultyPips level={level.difficulty} />
                {t(`difficulty.${level.difficulty}`)}
              </span>
            )}
          </small>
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
                  aria-label={t('game.variant', { n: i + 1 })}
                  className={variant === i ? 'on' : ''}
                  disabled={running}
                  onClick={() => {
                    setVariant(i)
                    setMissed([])
                    if (pb) stopPlayback()
                    if (training) resetTraining(i)
                  }}
                >
                  <span className="lbl">{t('game.variant', { n: i + 1 })}</span>
                  <span className="lbl-short" aria-hidden="true">
                    {i + 1}
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="board-wrap">
            <Board board={shownBoard} hero={hero} mode={level.mode} missed={missed} moveMs={moveMs * 0.7} celebrate={celebrate} />
            {zoomable && (
              <button type="button" className="board-zoom-btn" aria-label={t('game.zoomIn')} onClick={() => setZoom(true)} />
            )}
          </div>
          <div className="bubble-slot">
            <div className={`bubble ${message.kind} ${bubbleOpen ? 'open' : ''}`}>
              <span ref={bubbleTextRef} className="bubble-text" role="status" aria-live="polite">
                {message.text}
              </span>
              {(bubbleClamped || bubbleOpen) && (
                <button
                  type="button"
                  className="bubble-more"
                  aria-expanded={bubbleOpen}
                  aria-label={t(bubbleOpen ? 'game.readLess' : 'game.readMore')}
                  onClick={() => setBubbleOpen(!bubbleOpen)}
                >
                  <span aria-hidden="true">{bubbleOpen ? '▴' : '▾'}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="code">
          <div className="code-bar">
            <label className="toggle">
              <input type="checkbox" checked={training} onChange={toggleTraining} disabled={running} />
              <span>{t('game.training')}</span>
            </label>
            <span className="code-bar-right">
              {helpReady && help.length > 0 && !wonMs && (
                <button
                  type="button"
                  className={`help-btn ${helpShown === 0 ? 'fresh' : ''}`}
                  onClick={onHelp}
                  aria-label={t('help.button')}
                >
                  💡 <span className="lbl">{t('help.button')}</span>
                </button>
              )}
              <Clock watch={watch} frozen={wonMs ?? launchMs} label={t('game.timer')} />
              {!training && (
                <span className={`count ${full ? 'full' : ''}`}>
                  <span className="lbl">{t('game.count', { n: count, max: level.maxBlocks })}</span>
                  <span className="lbl-short" aria-hidden="true">
                    {count}/{level.maxBlocks}
                  </span>
                </span>
              )}
            </span>
          </div>

          {!training && (
            <>
              <ProgramEditor
                program={program}
                cursor={cursor}
                showFn={level.blocks.includes('call')}
                features={level.blocks}
                activeId={frame?.blockId ?? null}
                disabled={running}
                onCursor={(c) => {
                  if (pb) stopPlayback()
                  setCursor(c)
                }}
                onChange={edit}
                actions={
                  <button
                    type="button"
                    className={`danger clear-btn ${clearArmed ? 'armed' : ''}`}
                    onClick={onClear}
                    disabled={running || count === 0}
                    aria-label={t(clearArmed ? 'game.clearConfirm' : 'game.clear')}
                  >
                    <span className="lbl">{t(clearArmed ? 'game.clearConfirm' : 'game.clear')}</span>
                    <span className="lbl-short" aria-hidden="true">
                      {clearArmed ? t('game.clearConfirmShort') : '🗑️'}
                    </span>
                  </button>
                }
              />
            </>
          )}

          <Palette blocks={level.blocks} actionsOnly={training} disabled={running} onPick={(it) => {
            if (pb) stopPlayback()
            pick(it)
          }} />

          {!training && (
            <div className="run-bar">
              <button type="button" className="btn-run" onClick={onRun}>
                {running ? `■ ${t('game.stop')}` : `▶ ${t(paused ? 'game.resume' : 'game.run')}`}
              </button>
              <button type="button" className="btn-step" onClick={onStep} disabled={running}>
                ⏭ {t('game.step')}
              </button>
              <button type="button" className="btn-reset" onClick={onReset} disabled={!pb} aria-label={t('game.reset')}>
                ⟲ <span className="lbl">{t('game.reset')}</span>
              </button>
            </div>
          )}
        </section>
      </div>

      {zoom && zoomable && (
        <div className="board-zoom" role="dialog" aria-modal="true" aria-label={t('game.zoomIn')} onClick={() => setZoom(false)}>
          <Board board={shownBoard} hero={hero} mode={level.mode} missed={missed} moveMs={moveMs * 0.7} celebrate={celebrate} />
          <button type="button" className="icon-btn board-zoom-close" autoFocus aria-label={t('game.zoomOut')}>
            ✕
          </button>
        </div>
      )}

      {intro.length > 0 && (
        <div className="modal-backdrop">
          <div className="modal intro-modal" role="dialog" aria-modal="true" aria-labelledby="intro-title">
            <h2 id="intro-title">{t(intro.length > 1 ? 'intro.titleMany' : 'intro.title')}</h2>
            <ul className="intro-list">
              {intro.map((b) => {
                const v = { ...vars, action: nouns.action ?? t('block.eat') }
                return (
                  <li key={b}>
                    <span className={`intro-block cat-${blockCategory(b)}`} aria-hidden="true">
                      <ThemedBlockIcon type={b} dir={b === 'move' ? 'right' : undefined} />
                    </span>
                    <div>
                      <strong>{typesText([b])}</strong>
                      <p>{t(`intro.${b}.what` as MessageKey, v)}</p>
                      <p className="muted">{t(`intro.${b}.how` as MessageKey, v)}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="modal-actions">
              <button type="button" className="primary" autoFocus onClick={() => setIntro([])}>
                {t('intro.ok')}
              </button>
            </div>
          </div>
        </div>
      )}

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
            <p>
              {t('win.time', { time: formatTime(win.time) })}
              {win.record && <strong className="record"> · {t('win.record')}</strong>}
            </p>
            {bestTime !== undefined && bestTime < win.time && (
              <p className="muted">{t('win.bestTime', { time: formatTime(bestTime) })}</p>
            )}
            {win.blocks > threeStars && <p className="muted">{t('win.better', { n: threeStars })}</p>}
            {win.missing.length > 0 && <p className="muted">{t('win.concept', { blocks: typesText(win.missing) })}</p>}
            {isLast && <p>{t('win.last')}</p>}
            {newWorld && (
              <p className="new-world" style={{ '--world': newWorld.color ?? 'var(--t-accent)' } as React.CSSProperties}>
                {t('win.newWorld', { world: newWorld.title })}
              </p>
            )}
            <div className="modal-actions">
              <button type="button" onClick={() => { setWin(null); onReset() }}>
                {t('win.replay')}
              </button>
              <button type="button" onClick={onExit}>
                {t('win.map')}
              </button>
              {newWorld && (
                <button type="button" onClick={newWorld.onGo}>
                  {t('win.goWorld')} ⏭
                </button>
              )}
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
