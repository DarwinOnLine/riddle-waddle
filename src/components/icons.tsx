import type { Block, BlockType, Dir, LogicOp } from '../engine/types'
import { useI18n } from '../i18n/I18n'
import { useTheme } from '../themes/ThemeContext'

const ROT: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 }

const Svg = ({ children, rotate = 0 }: { children: React.ReactNode; rotate?: number }) => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true" style={rotate ? { transform: `rotate(${rotate}deg)` } : undefined}>
    {children}
  </svg>
)

const stroke = { stroke: 'rgba(0,0,0,.55)', strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

export const ArrowIcon = ({ dir = 'up' as Dir }) => (
  <Svg rotate={ROT[dir]}>
    <path d="M12 2.5 21 12h-5.5v9.5h-7V12H3z" fill="#fff" {...stroke} />
  </Svg>
)

const Forward = () => (
  <Svg>
    <path d="M12 2.5 20 11h-5v5h-6v-5H4z" fill="#fff" {...stroke} />
    <path d="M7 19.5h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </Svg>
)

const Backward = () => (
  <Svg rotate={180}>
    <path d="M12 2.5 20 11h-5v5h-6v-5H4z" fill="#fff" {...stroke} />
    <path d="M7 19.5h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </Svg>
)

const Turn = ({ left }: { left: boolean }) => (
  <Svg>
    <g transform={left ? 'translate(24 0) scale(-1 1)' : undefined}>
      <path d="M5 21v-8a6 6 0 0 1 6-6h4" fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="6.2" strokeLinecap="round" />
      <path d="M5 21v-8a6 6 0 0 1 6-6h4" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M14 1.8 21.5 7 14 12.2z" fill="#fff" {...stroke} />
    </g>
  </Svg>
)

const Eat = () => (
  <Svg>
    <circle cx="12" cy="12" r="9.5" fill="#fff" {...stroke} />
    <path d="M6.5 12.5a5.5 5 0 0 0 11 0z" fill="#c92a2a" {...stroke} />
    <circle cx="8.5" cy="8.5" r="1.3" fill="#333" />
    <circle cx="15.5" cy="8.5" r="1.3" fill="#333" />
  </Svg>
)

const Repeat = () => (
  <Svg>
    <path d="M4 12a7 7 0 0 1 12-5M20 12a7 7 0 0 1-12 5" fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="5.6" strokeLinecap="round" />
    <path d="M4 12a7 7 0 0 1 12-5M20 12a7 7 0 0 1-12 5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    <path d="M14.5 2.5 20 6.5 14 9.5zM9.5 21.5 4 17.5 10 14.5z" fill="#fff" {...stroke} />
  </Svg>
)

const Call = () => (
  <Svg>
    <path d="m12 2 2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 16.9l-5.9 3.3 1.3-6.6L2.5 9l6.6-.8z" fill="#fff" {...stroke} />
  </Svg>
)

const If = () => (
  <Svg>
    <path d="M12 2 22 12 12 22 2 12z" fill="#fff" {...stroke} />
    <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.6v.4" fill="none" stroke="#5f3dc4" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="12" cy="16.6" r="1.3" fill="#5f3dc4" />
  </Svg>
)

const Until = () => (
  <Svg>
    <path d="M5 13a7 7 0 1 0 3-6" fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="5.6" strokeLinecap="round" />
    <path d="M5 13a7 7 0 1 0 3-6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    <path d="M3 3.5 9.8 4.6 6.6 10.4z" fill="#fff" {...stroke} />
    <path d="M12 9v7" stroke="#2b8a3e" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 9h4.5l-1.3 1.7 1.3 1.7H12z" fill="#2b8a3e" />
  </Svg>
)

/** One road splitting into three: "depending on what is in front". */
const Switch = () => (
  <Svg>
    <path d="M12 22v-8M12 14 5 7M12 14V5M12 14l7-7" fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="5.6" strokeLinecap="round" />
    <path d="M12 22v-8M12 14 5 7M12 14V5M12 14l7-7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    <circle cx="5" cy="5.5" r="3" fill="#ffd43b" {...stroke} />
    <circle cx="12" cy="3.5" r="3" fill="#ff6b6b" {...stroke} />
    <circle cx="19" cy="5.5" r="3" fill="#69db7c" {...stroke} />
  </Svg>
)

/** Logic operators are words (NOT / AND / OR), so they follow the language. */
export function LogicIcon({ op }: { op: LogicOp }) {
  const { t } = useI18n()
  return <span className="icon logic-icon">{t(`logic.${op}`)}</span>
}

export function BlockIcon({ type, dir }: { type: BlockType; dir?: Dir }) {
  switch (type) {
    case 'move':
      return <ArrowIcon dir={dir} />
    case 'forward':
      return <Forward />
    case 'backward':
      return <Backward />
    case 'turnLeft':
      return <Turn left />
    case 'turnRight':
      return <Turn left={false} />
    case 'eat':
      return <Eat />
    case 'repeat':
      return <Repeat />
    case 'call':
      return <Call />
    case 'if':
      return <If />
    case 'until':
      return <Until />
    case 'switch':
      return <Switch />
    case 'not':
    case 'and':
    case 'or':
      return <LogicIcon op={type} />
  }
}

/** Block icon, except the action block which shows the theme's collectible. */
export function ThemedBlockIcon({ type, dir }: { type: BlockType; dir?: Dir }) {
  const { sprite } = useTheme()
  if (type === 'eat') return <img className="icon action-icon" src={sprite('collect')} alt="" draggable={false} />
  return <BlockIcon type={type} dir={dir} />
}

export const blockIconFor = (b: Block) => <ThemedBlockIcon type={b.type} dir={b.type === 'move' ? b.dir : undefined} />

/** Category drives the block color. */
export function blockCategory(type: BlockType): string {
  switch (type) {
    case 'move':
    case 'forward':
    case 'backward':
      return 'move'
    case 'turnLeft':
    case 'turnRight':
      return 'turn'
    case 'eat':
      return 'eat'
    case 'repeat':
    case 'until':
      return 'loop'
    case 'call':
      return 'fn'
    case 'if':
    case 'switch':
    case 'not':
    case 'and':
    case 'or':
      return 'cond'
  }
}

export const GearIcon = () => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
    {/* The hand-drawn path sits 0.4 high and 0.35 right of the viewBox center. */}
    <path
      transform="translate(-0.35 0.4)"
      d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 5.1-1.9-.3a6.8 6.8 0 0 1-.6 1.5l1.1 1.6-1.9 1.9-1.6-1.1c-.5.3-1 .5-1.5.6l-.3 1.9h-2.7l-.3-1.9a6.8 6.8 0 0 1-1.5-.6l-1.6 1.1-1.9-1.9 1.1-1.6a6.8 6.8 0 0 1-.6-1.5l-1.9-.3v-2.7l1.9-.3c.1-.5.3-1 .6-1.5L5.6 6.8l1.9-1.9 1.6 1.1c.5-.3 1-.5 1.5-.6l.3-1.9h2.7l.3 1.9c.5.1 1 .3 1.5.6l1.6-1.1 1.9 1.9-1.1 1.6c.3.5.5 1 .6 1.5l1.9.3z"
      fill="currentColor"
    />
  </svg>
)

export const SoundIcon = ({ muted }: { muted: boolean }) => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
    <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
    {muted ? (
      <path d="m16 9 5 6m0-6-5 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    ) : (
      <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    )}
  </svg>
)

/** Drawn rather than typed: the font's "+" glyph sits low in its box. */
export const PlusIcon = () => (
  <svg viewBox="0 0 24 24" className="plus-icon" aria-hidden="true">
    <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
  </svg>
)

/** The iOS Share button (box with an arrow going up), as the player will see it in Safari. */
export const ShareIcon = () => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
    <path d="M8 9H6.5A1.5 1.5 0 0 0 5 10.5v9A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 17.5 9H16M12 15V3M8 6.5 12 3l4 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const BackIcon = () => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
    <path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const PencilIcon = () => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
    <path d="m4 20 1-4.5L15.5 5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z" fill="currentColor" />
  </svg>
)

export const LockIcon = () => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
  </svg>
)

export const Star = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" className={`star ${on ? 'on' : 'off'}`} aria-hidden="true">
    <path d="m12 2 2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 16.9l-5.9 3.3 1.3-6.6L2.5 9l6.6-.8z" />
  </svg>
)

/** Difficulty as 1 to 3 filled pips, colored green / orange / red. */
export function DifficultyPips({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span className={`difficulty d${level}`} aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= level ? 'on' : ''} />
      ))}
    </span>
  )
}
