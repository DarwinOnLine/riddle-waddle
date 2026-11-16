import { useEffect, useMemo, useRef, useState } from 'react'
import { insertBlock, backspace, findBlock, laneRef, moveBlock, removeBlock, updateBlock, type Cursor } from '../engine/edit'
import { DEFAULT_LEGEND, START_CHARS, parseVariant } from '../engine/grid'
import {
  blankLevel,
  exportLevel,
  isStart,
  MAX_SIZE,
  MIN_SIZE,
  newLevelId,
  nextTeleport,
  normalizeLevel,
  resizeGrid,
  rotateStart,
  setCell,
  withMode,
} from '../engine/levelEdit'
import { newId, parseProgram, stringifyBlocks } from '../engine/notation'
import { solve } from '../engine/solver'
import type { Block, BlockType, Dir, Level, Program } from '../engine/types'
import { ABSOLUTE_BLOCKS, RELATIVE_BLOCKS, validateLevel } from '../engine/validate'
import { useI18n, type MessageKey } from '../i18n/I18n'
import { ALL_LEVELS } from '../levels'
import { useCustomLevels } from '../state/customLevels'
import { useTheme } from '../themes/ThemeContext'
import { BackIcon, ThemedBlockIcon } from './icons'
import { Palette, type PaletteItem } from './Palette'
import { ProgramEditor } from './ProgramEditor'

export function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type BaseTool = 'floor' | 'block' | 'hazard' | 'collect' | 'goal' | 'slide' | 'teleport' | 'start'
/** Base tools, or "mod:<tileId>" for tiles declared by installed mods. */
type Tool = BaseTool | `mod:${string}`
const TOOLS: BaseTool[] = ['start', 'floor', 'block', 'hazard', 'collect', 'goal', 'slide', 'teleport']
/** Characters available for mod tiles in a level legend (none of them clash with the default legend). */
const LEGEND_POOL = 'abcdefhijklmnopqrstuwxyzABCDEFHIJKLMNOPQRSTUWXYZ'
const TOOL_CHAR: Record<Exclude<BaseTool, 'teleport' | 'start'>, string> = {
  floor: '.',
  block: '#',
  hazard: '~',
  collect: '*',
  goal: 'G',
  slide: '=',
}
const DIR_ROT: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 }

function tileOf(ch: string, legend?: Record<string, string>): string {
  if (/[1-9]/.test(ch)) return 'teleport'
  return legend?.[ch] ?? DEFAULT_LEGEND[ch] ?? 'floor'
}

// ---------------------------------------------------------------------------
// List of "my levels"
// ---------------------------------------------------------------------------

export function DesignerList({ onBack, onEdit, onPlay }: { onBack: () => void; onEdit: (id: string) => void; onPlay: (id: string) => void }) {
  const { t, loc } = useI18n()
  const { levels, upsert, remove } = useCustomLevels()
  const [armed, setArmed] = useState<string | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const create = (level: Level) => {
    upsert(level)
    onEdit(level.id)
  }

  return (
    <div className="screen designer">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={t('common.back')}>
          <BackIcon />
        </button>
        <div className="titles">
          <h1>{t('designer.title')}</h1>
        </div>
        <span className="icon-btn-spacer" />
      </header>

      <section className="panel">
        <div className="btn-row">
          <button type="button" className="primary" onClick={() => create(blankLevel({ fr: t('designer.untitled'), en: t('designer.untitled') }))}>
            + {t('designer.new')}
          </button>
          <select
            className="select"
            value=""
            onChange={(e) => {
              const src = ALL_LEVELS.find((l) => l.id === e.target.value)
              if (src) create({ ...(JSON.parse(JSON.stringify(src)) as Level), id: newLevelId(), title: { fr: `${src.title.fr} (copie)`, en: `${src.title.en} (copy)` } })
            }}
          >
            <option value="">{t('designer.copyFrom')}</option>
            {ALL_LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.id} — {loc(l.title)}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => fileRef.current?.click()}>
            {t('designer.import')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const level = normalizeLevel(JSON.parse(await f.text()))
                if (!level) throw new Error('invalid')
                if (levels.some((l) => l.id === level.id)) level.id = newLevelId()
                setError('')
                create(level)
              } catch {
                setError(t('designer.importError'))
              }
            }}
          />
        </div>
        {error && <p className="notice danger">{error}</p>}
      </section>

      <section className="panel">
        <h2>{t('designer.myLevels')}</h2>
        {levels.length === 0 && <p className="muted">{t('designer.none')}</p>}
        <ul className="custom-list">
          {levels.map((l) => (
            <li key={l.id}>
              <strong>{loc(l.title)}</strong>
              <small className="muted">{l.id}</small>
              <span className="btn-row">
                <button type="button" onClick={() => onPlay(l.id)}>
                  ▶ {t('designer.play')}
                </button>
                <button type="button" onClick={() => onEdit(l.id)}>
                  ✏️ {t('designer.edit')}
                </button>
                <button type="button" onClick={() => downloadText(`${l.id}.json`, exportLevel(l))}>
                  ⬇ {t('designer.export')}
                </button>
                <button
                  type="button"
                  className={`danger ${armed === l.id ? 'armed' : ''}`}
                  onClick={() => {
                    if (armed !== l.id) return setArmed(l.id)
                    remove(l.id)
                    setArmed(null)
                  }}
                >
                  {t(armed === l.id ? 'designer.deleteConfirm' : 'designer.delete')}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <p className="muted small">{t('designer.howToShare')}</p>
      </section>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Level editor
// ---------------------------------------------------------------------------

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

const safeProgram = (l: Level): Program => {
  try {
    return parseProgram(l.solution.main, l.solution.fn)
  } catch {
    return { main: [], fn: [] }
  }
}

export function DesignerEditor({ levelId, onBack, onPlay }: { levelId: string; onBack: () => void; onPlay: (id: string) => void }) {
  const { t, loc } = useI18n()
  const { sprite, isFullTile, mods } = useTheme()
  const modTiles = mods.flatMap((m) => m.tiles)
  const { levels, upsert } = useCustomLevels()
  const initial = levels.find((l) => l.id === levelId)
  const [level, setLevel] = useState<Level | null>(initial ?? null)
  const [variant, setVariant] = useState(0)
  const [tool, setTool] = useState<Tool>('block')
  const [program, setProgram] = useState<Program>(() => (initial ? safeProgram(initial) : { main: [], fn: [] }))
  const [cursor, setCursor] = useState<Cursor>(() => ({ ...laneRef('main'), index: program.main.length }))
  const [report, setReport] = useState<{ ok: boolean; lines: string[] } | null>(null)
  const painting = useRef(false)

  // Auto-save every change.
  useEffect(() => {
    if (level) upsert(level)
  }, [level, upsert])

  const grid = level?.variants[variant]?.grid ?? []
  const rows = grid.length
  const cols = Math.max(0, ...grid.map((l) => [...l].length))
  const allowedBlocks = useMemo(() => (level?.mode === 'relative' ? RELATIVE_BLOCKS : ABSOLUTE_BLOCKS), [level?.mode])

  if (!level) {
    return (
      <div className="screen">
        <button type="button" onClick={onBack}>
          {t('common.back')}
        </button>
      </div>
    )
  }

  const update = (patch: Partial<Level>) => {
    setLevel({ ...level, ...patch })
    setReport(null)
  }

  const setGrid = (g: string[]) => update({ variants: level.variants.map((v, i) => (i === variant ? { grid: g } : v)) })

  const setSolution = (p: Program, c: Cursor) => {
    const valid = !c.parentId || findBlock(p[c.lane], c.parentId)
    setProgram(p)
    setCursor(valid ? c : { ...laneRef('main'), index: p.main.length })
    update({ solution: { main: stringifyBlocks(p.main), fn: p.fn.length ? stringifyBlocks(p.fn) : undefined } })
  }

  const paint = (r: number, c: number, first: boolean) => {
    const current = [...grid[r]][c]
    let ch: string
    if (tool === 'start') {
      if (!first) return
      ch = isStart(current) ? rotateStart(current) : (Object.keys(START_CHARS).find((k) => grid.join('').includes(k)) ?? '>')
    } else if (tool === 'teleport') {
      if (!first) return
      ch = nextTeleport(grid)
    } else if (tool.startsWith('mod:')) {
      if (isStart(current)) return
      const tileId = tool.slice(4)
      const legend = { ...(level.legend ?? {}) }
      let key = Object.keys(legend).find((k) => legend[k] === tileId)
      if (!key) {
        key = [...LEGEND_POOL].find((k) => !(k in legend))
        if (!key) return
        legend[key] = tileId
      }
      if (key === current) return
      update({ legend, variants: level.variants.map((v, i) => (i === variant ? { grid: setCell(grid, r, c, key!) } : v)) })
      return
    } else {
      if (isStart(current)) return // never erase the start by painting over it
      ch = TOOL_CHAR[tool as keyof typeof TOOL_CHAR]
    }
    if (ch !== current) setGrid(setCell(grid, r, c, ch))
  }

  const cellFromPoint = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const cell = el?.closest<HTMLElement>('[data-cell]')
    if (!cell) return null
    const [r, c] = cell.dataset.cell!.split(',').map(Number)
    return { r, c }
  }

  const toggleBlock = (b: BlockType) => {
    const has = level.blocks.includes(b)
    update({ blocks: has ? level.blocks.filter((x) => x !== b) : allowedBlocks.filter((x) => x === b || level.blocks.includes(x)) })
  }

  const check = () => {
    const issues = validateLevel(level)
    const lines = issues.map((i) =>
      t(`issue.${i.code}` as MessageKey, { v: (i.variant ?? 0) + 1, detail: i.detail ?? '', outcome: i.outcome ? t(`outcome.${i.outcome}` as MessageKey, { hero: '', hazard: '', obstacle: '', items: '', goal: '' }) : '' }),
    )
    if (!program.main.length) lines.unshift(t('issue.empty'))
    setReport({ ok: lines.length === 0, lines: lines.length ? lines : [t('designer.ok')] })
  }

  const autoSolve = () => {
    if (level.variants.length > 1) return setReport({ ok: false, lines: [t('designer.solveMulti')] })
    try {
      const sol = solve(parseVariant(level.variants[0], level.legend), level.mode, !!level.rules?.eat)
      if (!sol) return setReport({ ok: false, lines: [t('designer.solveFail', { n: 1 })] })
      setSolution({ main: sol, fn: [] }, { ...laneRef('main'), index: sol.length })
    } catch (e) {
      setReport({ ok: false, lines: [(e as Error).message] })
    }
  }

  const pick = (it: PaletteItem) => {
    const block = makeBlock(it)
    const next = insertBlock(program, cursor, block)
    if (block.type === 'repeat' || block.type === 'until') setSolution(next, { lane: cursor.lane, parentId: block.id, slot: 'body', index: 0 })
    else if (block.type === 'if') setSolution(next, { lane: cursor.lane, parentId: block.id, slot: 'then', index: 0 })
    else setSolution(next, { ...cursor, index: cursor.index + 1 })
  }

  const field = (key: 'title' | 'hint', lang: 'fr' | 'en', label: MessageKey) => (
    <label className="field small">
      <span>{t(label)}</span>
      <input
        value={level[key]?.[lang] ?? ''}
        maxLength={key === 'title' ? 40 : 200}
        onChange={(e) => update({ [key]: { ...(level[key] ?? {}), [lang]: e.target.value } })}
      />
    </label>
  )

  return (
    <div className="screen designer">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={t('common.back')}>
          <BackIcon />
        </button>
        <div className="titles">
          <small>
            {t('designer.title')} · {t('designer.saved')}
          </small>
          <h1>{loc(level.title)}</h1>
        </div>
        <button type="button" className="primary" onClick={() => onPlay(level.id)}>
          ▶ {t('designer.play')}
        </button>
      </header>

      <div className="designer-main">
        <section className="stage">
          <div className="variants">
            {level.variants.map((_, i) => (
              <button key={i} type="button" className={variant === i ? 'on' : ''} onClick={() => setVariant(i)}>
                {t('game.variant', { n: i + 1 })}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                update({ variants: [...level.variants, { grid: [...grid] }] })
                setVariant(level.variants.length)
              }}
            >
              {t('designer.addVariant')}
            </button>
          </div>

          <div className="tools" role="radiogroup" aria-label={t('designer.tools')}>
            {TOOLS.map((tl) => (
              <button
                key={tl}
                type="button"
                role="radio"
                aria-checked={tool === tl}
                className={`tool ${tool === tl ? 'on' : ''}`}
                onClick={() => setTool(tl)}
                title={t(`designer.tool.${tl}` as MessageKey)}
              >
                <span className="tool-img">
                  {tl === 'floor' ? <span className="floor-swatch" /> : <img src={sprite(tl === 'start' ? 'hero' : tl)} alt="" />}
                </span>
                <small>{t(`designer.tool.${tl}` as MessageKey).split(' (')[0]}</small>
              </button>
            ))}
            {modTiles.map((mt) => (
              <button
                key={mt.id}
                type="button"
                role="radio"
                aria-checked={tool === `mod:${mt.id}`}
                className={`tool ${tool === `mod:${mt.id}` ? 'on' : ''}`}
                onClick={() => setTool(`mod:${mt.id}`)}
                title={loc(mt.name)}
              >
                <span className="tool-img">
                  <img src={sprite(mt.id)} alt="" />
                </span>
                <small>{loc(mt.name)}</small>
              </button>
            ))}
          </div>

          <div className="board-wrap">
            <div
              className="board edit-board"
              style={{ aspectRatio: `${cols} / ${rows}`, '--ratio': cols / rows } as React.CSSProperties}
              onPointerUp={() => (painting.current = false)}
              onPointerLeave={() => (painting.current = false)}
              onPointerMove={(e) => {
                if (!painting.current) return
                const cell = cellFromPoint(e.clientX, e.clientY)
                if (cell) paint(cell.r, cell.c, false)
              }}
            >
              {grid.map((line, r) =>
                [...line.padEnd(cols, '.')].map((ch, c) => {
                  const id = tileOf(ch, level.legend)
                  return (
                    <div
                      key={`${r},${c}`}
                      data-cell={`${r},${c}`}
                      className={`cell ${(r + c) % 2 ? 'b' : 'a'}`}
                      style={{ left: `${(c * 100) / cols}%`, top: `${(r * 100) / rows}%`, width: `${100 / cols}%`, height: `${100 / rows}%` }}
                      onPointerDown={(e) => {
                        e.preventDefault()
                        ;(e.target as HTMLElement).releasePointerCapture?.(e.pointerId)
                        painting.current = true
                        paint(r, c, true)
                      }}
                    >
                      {id !== 'floor' && !isStart(ch) && <img className={isFullTile(id) ? 'full' : 'obj'} src={sprite(id)} alt="" draggable={false} />}
                      {/[1-9]/.test(ch) && <span className="tp-num">{ch}</span>}
                      {isStart(ch) && (
                        <>
                          <img className="obj" src={sprite('hero')} alt="" draggable={false} />
                          <span className="start-dir" style={{ transform: `rotate(${DIR_ROT[START_CHARS[ch]]}deg)` }}>
                            ▲
                          </span>
                        </>
                      )}
                    </div>
                  )
                }),
              )}
            </div>
          </div>

          <div className="size-row">
            <span>{t('designer.rows')}</span>
            <button type="button" className="mini" disabled={rows <= MIN_SIZE} onClick={() => setGrid(resizeGrid(grid, rows - 1, cols))}>
              −
            </button>
            <strong>{rows}</strong>
            <button type="button" className="mini" disabled={rows >= MAX_SIZE} onClick={() => setGrid(resizeGrid(grid, rows + 1, cols))}>
              +
            </button>
            <span>{t('designer.cols')}</span>
            <button type="button" className="mini" disabled={cols <= MIN_SIZE} onClick={() => setGrid(resizeGrid(grid, rows, cols - 1))}>
              −
            </button>
            <strong>{cols}</strong>
            <button type="button" className="mini" disabled={cols >= MAX_SIZE} onClick={() => setGrid(resizeGrid(grid, rows, cols + 1))}>
              +
            </button>
            {level.variants.length > 1 && (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  update({ variants: level.variants.filter((_, i) => i !== variant) })
                  setVariant(Math.max(0, variant - 1))
                }}
              >
                {t('designer.removeVariant')}
              </button>
            )}
          </div>
        </section>

        <section className="code">
          <details className="panel" open>
            <summary>{t('designer.info')}</summary>
            <div className="form-grid">
              {field('title', 'fr', 'designer.titleFr')}
              {field('title', 'en', 'designer.titleEn')}
              {field('hint', 'fr', 'designer.hintFr')}
              {field('hint', 'en', 'designer.hintEn')}
            </div>
          </details>

          <div className="panel">
            <div className="setting">
              <span>{t('designer.mode')}</span>
              <div className="seg">
                {(['absolute', 'relative'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={level.mode === m ? 'on' : ''}
                    onClick={() => {
                      if (level.mode === m) return
                      setLevel(withMode(level, m))
                      setProgram({ main: [], fn: [] })
                      setCursor({ ...laneRef('main'), index: 0 })
                      setReport(null)
                    }}
                  >
                    {t(`designer.${m}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting column">
              <span>{t('designer.blocks')}</span>
              <div className="block-toggles">
                {allowedBlocks.map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={level.blocks.includes(b)}
                    className={`chip-toggle ${level.blocks.includes(b) ? 'on' : ''}`}
                    onClick={() => toggleBlock(b)}
                    title={t(`block.${b === 'move' ? 'up' : b}` as MessageKey)}
                  >
                    <ThemedBlockIcon type={b} dir="up" />
                  </button>
                ))}
              </div>
            </div>
            <div className="setting">
              <span>{t('designer.maxBlocks')}</span>
              <span className="size-row">
                <button type="button" className="mini" disabled={level.maxBlocks <= 1} onClick={() => update({ maxBlocks: level.maxBlocks - 1 })}>
                  −
                </button>
                <strong>{level.maxBlocks}</strong>
                <button type="button" className="mini" disabled={level.maxBlocks >= 60} onClick={() => update({ maxBlocks: level.maxBlocks + 1 })}>
                  +
                </button>
              </span>
            </div>
            <label className="setting check">
              <input
                type="checkbox"
                checked={!!level.rules?.eat}
                onChange={(e) =>
                  update({
                    rules: e.target.checked ? { eat: true } : undefined,
                    blocks: e.target.checked && !level.blocks.includes('eat') ? [...level.blocks, 'eat'] : level.blocks,
                  })
                }
              />
              <span>{t('designer.eatRule')}</span>
            </label>
          </div>

          <div className="panel">
            <h3 className="lane-title">{t('designer.solution')}</h3>
            <p className="muted small">{t('designer.solutionInfo')}</p>
            <ProgramEditor
              program={program}
              cursor={cursor}
              showFn={level.blocks.includes('call')}
              activeId={null}
              disabled={false}
              onCursor={setCursor}
              onUpdate={(id, patch) => setSolution(updateBlock(program, id, patch), cursor)}
              onRemove={(id) => {
                const r = removeBlock(program, cursor, id)
                setSolution(r.program, r.cursor)
              }}
              onMove={(ref, from, to) => {
                const r = moveBlock(program, ref, from, to)
                setSolution(r.program, r.cursor)
              }}
            />
            <div className="edit-bar">
              <button
                type="button"
                onClick={() => {
                  const r = backspace(program, cursor)
                  setSolution(r.program, r.cursor)
                }}
                aria-label={t('game.backspace')}
              >
                ⌫
              </button>
              <button type="button" onClick={autoSolve}>
                🔍 {t('designer.solve')}
              </button>
              <button type="button" className="primary" onClick={check}>
                ✔ {t('designer.check')}
              </button>
            </div>
            <Palette blocks={level.blocks} actionsOnly={false} disabled={false} onPick={pick} />
            {report && (
              <div className={`bubble ${report.ok ? 'ok' : 'ko'}`} role="status">
                {report.lines.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            )}
          </div>

          <div className="btn-row">
            <button type="button" onClick={() => downloadText(`${level.id}.json`, exportLevel(level))}>
              ⬇ {t('designer.export')}
            </button>
          </div>
          <p className="muted small">{t('designer.howToShare')}</p>
        </section>
      </div>
    </div>
  )
}
