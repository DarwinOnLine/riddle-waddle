import type { BlockType, Dir } from '../engine/types'
import { useI18n } from '../i18n/I18n'
import { useTheme } from '../themes/ThemeContext'
import { blockCategory, ThemedBlockIcon } from './icons'

export type PaletteItem = { type: BlockType; dir?: Dir }

const ORDER: BlockType[] = ['move', 'forward', 'backward', 'turnLeft', 'turnRight', 'eat', 'repeat', 'until', 'if', 'switch', 'call']
const ACTION_TYPES = new Set<BlockType>(['move', 'forward', 'backward', 'turnLeft', 'turnRight', 'eat'])

interface Props {
  blocks: BlockType[]
  /** Training mode only allows action blocks. */
  actionsOnly: boolean
  disabled: boolean
  onPick: (item: PaletteItem) => void
}

export function Palette({ blocks, actionsOnly, disabled, onPick }: Props) {
  const { t } = useI18n()
  const { nouns } = useTheme()
  const items: PaletteItem[] = []
  for (const type of ORDER) {
    if (!blocks.includes(type)) continue
    if (type === 'move') (['up', 'left', 'down', 'right'] as Dir[]).forEach((dir) => items.push({ type, dir }))
    else items.push({ type })
  }

  return (
    <div className="palette" role="toolbar">
      {items.map((it) => {
        const label =
          it.type === 'move'
            ? t(`block.${it.dir!}`)
            : it.type === 'eat'
              ? (nouns.action ?? t('block.eat'))
              : t(`block.${it.type}` as 'block.forward')
        const off = disabled || (actionsOnly && !ACTION_TYPES.has(it.type))
        return (
          <button
            key={it.type + (it.dir ?? '')}
            type="button"
            className={`pal-btn cat-${blockCategory(it.type)} ${it.dir ? `dir-${it.dir}` : ''}`}
            disabled={off}
            onClick={() => onPick(it)}
          >
            <ThemedBlockIcon type={it.type} dir={it.dir} />
            <small>{label}</small>
          </button>
        )
      })}
    </div>
  )
}
