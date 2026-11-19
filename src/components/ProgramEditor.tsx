import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  backspace,
  findBlock,
  isEmptyContainer,
  moveBlock,
  removeBlock,
  sameList,
  updateBlock,
  type Cursor,
  type Edit,
  type ListRef,
} from '../engine/edit'
import { childSlots, SENSORS, type Block, type BlockType, type Condition, type Program, type Sensor } from '../engine/types'
import { MAX_TIMES, MIN_TIMES } from '../engine/validate'
import { useI18n, type MessageKey } from '../i18n/I18n'
import { useTheme } from '../themes/ThemeContext'
import { blockCategory, blockIconFor, PlusIcon } from './icons'

interface Props {
  program: Program
  cursor: Cursor
  showFn: boolean
  /** The level's allowed blocks: enables NOT / AND / OR in condition menus. */
  features: BlockType[]
  activeId: string | null
  disabled: boolean
  /** Cursor moved, program unchanged. */
  onCursor: (c: Cursor) => void
  /** Any change to the program (settings, remove, move, ⌫), with the cursor that goes with it. */
  onChange: (e: Edit) => void
  /** Extra buttons in the edit bar, after ⌫. */
  actions?: ReactNode
}

interface Drag {
  id: string
  ref: ListRef
  from: number
  /** Insertion index in the list, before the move. */
  to: number
  x: number
  y: number
}

/** Pointer travel before a press becomes a drag, so a plain tap still places the cursor. */
const DRAG_THRESHOLD = 8

/** Insertion index in `list` for a pointer position: next to the nearest block, before or after its middle. */
function dropIndex(list: HTMLElement, x: number, y: number): number {
  let best = { d: Infinity, to: 0 }
  for (const el of Array.from(list.children) as HTMLElement[]) {
    if (el.dataset.index === undefined) continue
    const r = el.getBoundingClientRect()
    const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
    if (d >= best.d) continue
    // Containers fill a whole row: compare vertically.
    const before = el.classList.contains('container') ? y < r.top + r.height / 2 : x < r.left + r.width / 2
    best = { d, to: Number(el.dataset.index) + (before ? 0 : 1) }
  }
  return best.to
}

type T = (k: MessageKey, v?: Record<string, string | number>) => string

export function conditionLabel(c: Condition, t: T): string {
  const one = (not: boolean | undefined, s: Sensor) => `${not ? `${t('logic.not')} ` : ''}${t(`sensor.${s}`)}`
  const first = one(c.not, c.cond)
  return c.op && c.cond2 ? `${first} ${t(`logic.${c.op}`)} ${one(c.not2, c.cond2)}` : first
}

export function blockLabel(b: Block, t: T, action?: string): string {
  switch (b.type) {
    case 'move':
      return t(`block.${b.dir}`)
    case 'repeat':
      return `${t('block.repeat')} ${t('block.times', { n: b.times })}`
    case 'if':
      return `${t('block.if')} ${conditionLabel(b, t)}`
    case 'until':
      return `${t('block.until')} ${conditionLabel(b, t)}`
    case 'switch':
      return t('block.switch')
    case 'eat':
      return action ?? t('block.eat')
    default:
      return t(`block.${b.type}`)
  }
}

export function SensorIcon({ sensor }: { sensor: Sensor }) {
  const { sprite } = useTheme()
  const src = { obstacle: sprite('block'), danger: sprite('hazard'), item: sprite('collect'), done: sprite('goal') }[
    sensor as string
  ]
  if (src) return <img className="sensor-img" src={src} alt="" draggable={false} />
  return (
    <svg viewBox="0 0 24 24" className="sensor-img" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#d3f9d8" stroke="#2b8a3e" strokeWidth="2" />
      <path d="M12 5 18 12h-3.5v6h-5v-6H6z" fill="#2b8a3e" />
    </svg>
  )
}

const Caret = () => <span className="caret" aria-hidden="true" />

export function ProgramEditor({ program, cursor, showFn, features, activeId, disabled, onCursor, onChange, actions }: Props) {
  const { t } = useI18n()
  const { nouns } = useTheme()
  /** Open condition menu: "<blockId>:1" (first sensor) or "<blockId>:2" (second one). */
  const [sensorFor, setSensorFor] = useState<string | null>(null)
  const canNot = features.includes('not')
  const ops = (['and', 'or'] as const).filter((o) => features.includes(o))
  const onUpdate = (id: string, patch: Partial<Block>) => onChange({ program: updateBlock(program, id, patch), cursor })
  const onRemove = (id: string) => onChange(removeBlock(program, cursor, id))
  /** Non-empty container waiting for a second tap on its remove button. */
  const [armed, setArmed] = useState<string | null>(null)

  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(null), 3000)
    return () => clearTimeout(id)
  }, [armed])

  // Phones give the program a fixed-height scroll box: keep the running block, or else the cursor, in sight.
  // Scrolls that box only (scrollIntoView would also move the page on desktop).
  // Not on every program change: tuning a block in place (−/+, sensor) keeps the cursor and must not jump to it.
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = boxRef.current
    if (!box || box.scrollHeight <= box.clientHeight) return
    const el = box.querySelector<HTMLElement>(
      activeId ? '.chip.active, .container.active > .container-head' : '.slot.on, .caret',
    )
    if (!el) return
    const b = box.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const margin = 8
    // A sticky lane title covers the top of the box: the CSS declares its height as scroll-padding-top.
    const top = b.top + (parseFloat(getComputedStyle(box).scrollPaddingTop) || 0)
    if (r.top < top) box.scrollTop += r.top - top - margin
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + margin
  }, [activeId, cursor])

  // ---- drag to reorder (Pointer Events: mouse and touch alike, unlike HTML5 drag & drop) ----
  const [drag, setDrag] = useState<Drag | null>(null)
  const press = useRef<{ id: string; ref: ListRef; from: number; x0: number; y0: number; list: HTMLElement } | null>(null)
  /** The click that follows a drop must not also place the cursor. */
  const dropped = useRef(false)
  const consumeDrop = () => {
    const was = dropped.current
    dropped.current = false
    return was
  }

  const endDrag = () => {
    press.current = null
    setDrag(null)
  }

  // Only the press is gated on `disabled`: a drag already under way must still end when the editor locks
  // (a run started with another finger), otherwise its state would stay stuck.
  const dragHandlers = (b: Block, ref: ListRef, index: number) => ({
    onPointerDown: disabled
      ? undefined
      : (e: React.PointerEvent<HTMLElement>) => {
          if (e.button !== 0) return
          const list = e.currentTarget.closest('.blist') as HTMLElement | null
          if (!list) return
          dropped.current = false
          press.current = { id: b.id, ref, from: index, x0: e.clientX, y0: e.clientY, list }
          e.currentTarget.setPointerCapture(e.pointerId)
        },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const p = press.current
      if (!p || disabled) return
      if (!drag && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < DRAG_THRESHOLD) return
      setDrag({ id: p.id, ref: p.ref, from: p.from, to: dropIndex(p.list, e.clientX, e.clientY), x: e.clientX, y: e.clientY })
    },
    onPointerUp: () => {
      press.current = null
      if (!drag) return
      dropped.current = true
      setDrag(null)
      if (!disabled && drag.to !== drag.from && drag.to !== drag.from + 1) onChange(moveBlock(program, drag.ref, drag.from, drag.to))
    },
    onPointerCancel: endDrag,
    // The browser can take the pointer back without a cancel; after a normal release this is a no-op.
    onLostPointerCapture: endDrag,
  })

  const dragged = drag && findBlock(program[drag.ref.lane], drag.id)

  const renderList = (blocks: Block[], ref: ListRef, depth: number) => {
    const here = sameList(cursor, ref)
    const atEnd = here && cursor.index === blocks.length
    const items: React.ReactNode[] = []
    const dropHere = drag && sameList(drag.ref, ref) ? drag.to : -1
    const caretAt = here && !drag ? cursor.index : -1
    blocks.forEach((b, i) => {
      if (dropHere === i) items.push(<span key="drop" className="drop-mark" aria-hidden="true" />)
      else if (caretAt === i) items.push(<Caret key={`caret-${i}`} />)
      items.push(renderBlock(b, ref, i, depth))
    })
    if (dropHere === blocks.length) items.push(<span key="drop" className="drop-mark" aria-hidden="true" />)
    // A big, visible target at the end of every list: the only reliable way to place blocks after a container.
    if (!disabled) {
      items.push(
        <button
          key="slot"
          type="button"
          className={`slot ${atEnd ? 'on' : ''}`}
          aria-label={t('block.addHere')}
          aria-current={atEnd || undefined}
          onClick={() => onCursor({ ...ref, index: blocks.length })}
        >
          <PlusIcon />
        </button>,
      )
    } else if (atEnd) items.push(<Caret key="caret-end" />)
    return (
      <div
        className={`blist ${depth ? 'nested' : ''} ${here && !disabled ? 'here' : ''}`}
        onClick={(e) => {
          if (disabled || e.target !== e.currentTarget) return
          onCursor({ ...ref, index: blocks.length })
        }}
      >
        {items}
      </div>
    )
  }

  /** One sensor of a condition, with its menu: NOT toggle, sensors, then add / remove a second sensor. */
  const sensorPicker = (b: Block & Condition, part: 1 | 2) => {
    const menuId = `${b.id}:${part}`
    const open = sensorFor === menuId
    const sensor = part === 1 ? b.cond : b.cond2!
    const not = part === 1 ? b.not : b.not2
    const set = (patch: Partial<Condition>) => onUpdate(b.id, patch as Partial<Block>)
    const close = () => setSensorFor(null)
    return (
      <span className="sensor-pick">
        <button
          type="button"
          className={`sensor-btn ${not ? 'negated' : ''}`}
          disabled={disabled}
          aria-expanded={open}
          aria-label={conditionLabel({ cond: sensor, not }, t)}
          onClick={() => setSensorFor(open ? null : menuId)}
        >
          {not && <span className="not-badge">{t('logic.not')}</span>}
          <SensorIcon sensor={sensor} />
          <span className="sensor-label">{t(`sensor.${sensor}`)}</span>
        </button>
        {open && !disabled && (
          <span className="sensor-menu" role="menu">
            {canNot && (
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={!!not}
                className={`logic-item ${not ? 'on' : ''}`}
                onClick={() => {
                  set(part === 1 ? { not: !not } : { not2: !not })
                  close()
                }}
              >
                <span className="not-badge">{t('logic.not')}</span>
                <span>{t('logic.notInfo')}</span>
              </button>
            )}
            {SENSORS.map((s) => (
              <button
                key={s}
                type="button"
                role="menuitem"
                className={s === sensor ? 'on' : ''}
                onClick={() => {
                  set(part === 1 ? { cond: s } : { cond2: s })
                  close()
                }}
              >
                <SensorIcon sensor={s} />
                <span>{t(`sensor.${s}`)}</span>
              </button>
            ))}
            {part === 1 &&
              !b.op &&
              ops.map((op) => (
                <button
                  key={op}
                  type="button"
                  role="menuitem"
                  className="logic-item"
                  onClick={() => {
                    set({ op, cond2: 'free', not2: undefined })
                    close()
                  }}
                >
                  <span className="not-badge op">+ {t(`logic.${op}`)}</span>
                  <span>{t('logic.addInfo')}</span>
                </button>
              ))}
            {part === 2 && (
              <button
                type="button"
                role="menuitem"
                className="logic-item"
                onClick={() => {
                  set({ op: undefined, cond2: undefined, not2: undefined })
                  close()
                }}
              >
                ✕ <span>{t('logic.remove')}</span>
              </button>
            )}
          </span>
        )}
      </span>
    )
  }

  const renderBlock = (b: Block, ref: ListRef, index: number, depth: number) => {
    const active = b.id === activeId
    const cls = `chip cat-${blockCategory(b.type)} ${active ? 'active' : ''} ${drag?.id === b.id ? 'dragging' : ''}`
    const placeAfter = () => !consumeDrop() && !disabled && onCursor({ ...ref, index: index + 1 })
    const label = blockLabel(b, t, nouns.action)

    if (b.type === 'repeat' || b.type === 'until' || b.type === 'if' || b.type === 'switch') {
      const slotRef = (slot: ListRef['slot']): ListRef => ({ lane: ref.lane, parentId: b.id, slot })
      return (
        <div key={b.id} className={`container ${cls}`} data-index={index}>
          <div className="container-head">
            <button
              type="button"
              className="head-btn"
              onClick={placeAfter}
              disabled={disabled}
              aria-label={label}
              {...dragHandlers(b, ref, index)}
            >
              {blockIconFor(b)}
            </button>
            {b.type === 'repeat' ? (
              <span className="times">
                <button
                  type="button"
                  className="mini"
                  disabled={disabled || b.times <= MIN_TIMES}
                  onClick={() => onUpdate(b.id, { times: b.times - 1 })}
                  aria-label={t('block.less')}
                >
                  −
                </button>
                <span className="times-n" aria-live="polite">
                  ×{b.times}
                </span>
                <button
                  type="button"
                  className="mini"
                  disabled={disabled || b.times >= MAX_TIMES}
                  onClick={() => onUpdate(b.id, { times: b.times + 1 })}
                  aria-label={t('block.more')}
                >
                  +
                </button>
              </span>
            ) : b.type === 'switch' ? (
              <span className="switch-label">{t('block.switch')}</span>
            ) : (
              <>
                {sensorPicker(b, 1)}
                {b.op && b.cond2 && (
                  <>
                    {ops.length > 1 ? (
                      <button
                        type="button"
                        className="op-btn"
                        disabled={disabled}
                        aria-label={t('logic.switchOp', { op: t(`logic.${b.op}`) })}
                        onClick={() => onUpdate(b.id, { op: b.op === 'and' ? 'or' : 'and' })}
                      >
                        {t(`logic.${b.op}`)}
                      </button>
                    ) : (
                      <span className="op-btn static">{t(`logic.${b.op}`)}</span>
                    )}
                    {sensorPicker(b, 2)}
                  </>
                )}
              </>
            )}
            {!disabled && (
              <button
                type="button"
                className={`remove-btn ${armed === b.id ? 'armed' : ''}`}
                aria-label={t('block.remove', { label })}
                onClick={() => {
                  if (armed === b.id || isEmptyContainer(b)) {
                    setArmed(null)
                    onRemove(b.id)
                  } else setArmed(b.id)
                }}
              >
                ✕{armed === b.id && <span>{t('game.clearConfirm')}</span>}
              </button>
            )}
          </div>
          {b.type === 'if' ? (
            <>
              {renderList(b.then, slotRef('then'), depth + 1)}
              <div className="else-label">{t('block.else')}</div>
              {renderList(b.else, slotRef('else'), depth + 1)}
            </>
          ) : b.type === 'switch' ? (
            childSlots(b).map(([slot, list]) => (
              <div key={slot} className="case">
                <div className="else-label case-label">
                  <SensorIcon sensor={slot as Sensor} />
                  {t(`sensor.${slot as Sensor}`)}
                </div>
                {renderList(list, slotRef(slot), depth + 1)}
              </div>
            ))
          ) : (
            renderList(b.body, slotRef('body'), depth + 1)
          )}
        </div>
      )
    }

    // The block ⌫ would delete (just before the cursor) shows its own ✕: a newly added block always has one.
    const removable = !disabled && !drag && sameList(cursor, ref) && cursor.index === index + 1
    return (
      <span key={b.id} className="chip-wrap" data-index={index}>
        <button
          type="button"
          className={cls}
          onClick={placeAfter}
          disabled={disabled}
          aria-label={label}
          {...dragHandlers(b, ref, index)}
        >
          {blockIconFor(b)}
        </button>
        {removable && (
          <button
            type="button"
            className="chip-remove"
            aria-label={t('block.remove', { label })}
            onClick={() => onRemove(b.id)}
          >
            ✕
          </button>
        )}
      </span>
    )
  }

  const lane = (name: 'main' | 'fn') => (
    <section className={`lane lane-${name}`} aria-label={t(name === 'main' ? 'game.program' : 'game.function')}>
      <h3 className="lane-title">
        {name === 'fn' && <span className="fn-star">★</span>}
        {t(name === 'main' ? 'game.program' : 'game.function')}
      </h3>
      {renderList(program[name], { lane: name, parentId: null, slot: 'body' }, 0)}
    </section>
  )

  return (
    <>
      <div className="program" ref={boxRef}>
        {lane('main')}
        {showFn && lane('fn')}
        {drag && dragged && (
          <div
            className={`drag-ghost chip cat-${blockCategory(dragged.type)}`}
            style={{ left: drag.x, top: drag.y }}
            aria-hidden="true"
          >
            {blockIconFor(dragged)}
          </div>
        )}
      </div>
      <div className="edit-bar">
        <button
          type="button"
          onClick={() => onChange(backspace(program, cursor))}
          disabled={disabled}
          aria-label={t('game.backspace')}
        >
          ⌫
        </button>
        {actions}
      </div>
    </>
  )
}
