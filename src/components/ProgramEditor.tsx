import { useEffect, useState } from 'react'
import { isEmptyContainer, sameList, type Cursor, type ListRef } from '../engine/edit'
import { SENSORS, type Block, type Program, type Sensor } from '../engine/types'
import { useI18n, type MessageKey } from '../i18n/I18n'
import { useTheme } from '../themes/ThemeContext'
import { blockCategory, blockIconFor } from './icons'

interface Props {
  program: Program
  cursor: Cursor
  showFn: boolean
  activeId: string | null
  disabled: boolean
  onCursor: (c: Cursor) => void
  onUpdate: (id: string, patch: Partial<Block>) => void
  onRemove: (id: string) => void
}

export function blockLabel(
  b: Block,
  t: (k: MessageKey, v?: Record<string, string | number>) => string,
  action?: string,
): string {
  switch (b.type) {
    case 'move':
      return t(`block.${b.dir}`)
    case 'repeat':
      return `${t('block.repeat')} ${t('block.times', { n: b.times })}`
    case 'if':
      return `${t('block.if')} ${t(`sensor.${b.cond}`)}`
    case 'until':
      return `${t('block.until')} ${t(`sensor.${b.cond}`)}`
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

export function ProgramEditor({ program, cursor, showFn, activeId, disabled, onCursor, onUpdate, onRemove }: Props) {
  const { t } = useI18n()
  const { nouns } = useTheme()
  const [sensorFor, setSensorFor] = useState<string | null>(null)
  /** Non-empty container waiting for a second tap on its remove button. */
  const [armed, setArmed] = useState<string | null>(null)

  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(null), 3000)
    return () => clearTimeout(id)
  }, [armed])

  const renderList = (blocks: Block[], ref: ListRef, depth: number) => {
    const here = sameList(cursor, ref)
    const atEnd = here && cursor.index === blocks.length
    const items: React.ReactNode[] = []
    blocks.forEach((b, i) => {
      if (here && cursor.index === i) items.push(<Caret key={`caret-${i}`} />)
      items.push(renderBlock(b, ref, i, depth))
    })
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
          +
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

  const renderBlock = (b: Block, ref: ListRef, index: number, depth: number) => {
    const active = b.id === activeId
    const cls = `chip cat-${blockCategory(b.type)} ${active ? 'active' : ''}`
    const placeAfter = () => !disabled && onCursor({ ...ref, index: index + 1 })
    const label = blockLabel(b, t, nouns.action)

    if (b.type === 'repeat' || b.type === 'until' || b.type === 'if') {
      const slotRef = (slot: ListRef['slot']): ListRef => ({ lane: ref.lane, parentId: b.id, slot })
      return (
        <div key={b.id} className={`container ${cls}`}>
          <div className="container-head">
            <button type="button" className="head-btn" onClick={placeAfter} disabled={disabled} aria-label={label}>
              {blockIconFor(b)}
            </button>
            {b.type === 'repeat' ? (
              <span className="times">
                <button
                  type="button"
                  className="mini"
                  disabled={disabled || b.times <= 2}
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
                  disabled={disabled || b.times >= 9}
                  onClick={() => onUpdate(b.id, { times: b.times + 1 })}
                  aria-label={t('block.more')}
                >
                  +
                </button>
              </span>
            ) : (
              <span className="sensor-pick">
                <button
                  type="button"
                  className="sensor-btn"
                  disabled={disabled}
                  aria-expanded={sensorFor === b.id}
                  aria-label={t(`sensor.${b.cond}`)}
                  onClick={() => setSensorFor(sensorFor === b.id ? null : b.id)}
                >
                  <SensorIcon sensor={b.cond} />
                  <span className="sensor-label">{t(`sensor.${b.cond}`)}</span>
                </button>
                {sensorFor === b.id && (
                  <span className="sensor-menu" role="menu">
                    {SENSORS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="menuitem"
                        className={s === b.cond ? 'on' : ''}
                        onClick={() => {
                          onUpdate(b.id, { cond: s })
                          setSensorFor(null)
                        }}
                      >
                        <SensorIcon sensor={s} />
                        <span>{t(`sensor.${s}`)}</span>
                      </button>
                    ))}
                  </span>
                )}
              </span>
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
          ) : (
            renderList(b.body, slotRef('body'), depth + 1)
          )}
        </div>
      )
    }

    return (
      <button key={b.id} type="button" className={cls} onClick={placeAfter} disabled={disabled} aria-label={label}>
        {blockIconFor(b)}
      </button>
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
    <div className="program">
      {lane('main')}
      {showFn && lane('fn')}
    </div>
  )
}
