import { ColorPicker, parseColor } from '@ark-ui/react/color-picker'
import { Portal } from '@ark-ui/react/portal'
import { PipetteIcon } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

const canSampleColor =
  typeof window !== 'undefined' && typeof window.EyeDropper === 'function'
const thumbClass =
  'size-4 rounded-full border-2 border-white shadow ring-1 ring-black/50 outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Present the existing Ark controls inside the label dialog. */
export function LabelColorPicker({
  children,
  container,
  disabled,
  onChange,
  value,
}: {
  children: ReactNode
  container: RefObject<HTMLDivElement | null>
  disabled: boolean
  onChange: (hex: string, pickerValue: string) => void
  value: string
}) {
  const { t } = useTranslation()
  return (
    <ColorPicker.Root
      disabled={disabled}
      value={parseColor(value)}
      format="hsla"
      positioning={{ placement: 'bottom-start', strategy: 'fixed' }}
      onValueChange={({ value, valueAsString }) =>
        onChange(value.toString('hex').toLowerCase(), valueAsString)
      }
      lazyMount
      unmountOnExit
    >
      <ColorPicker.Control className="mt-1.5 flex min-h-8 items-center rounded-md border border-input bg-background px-1 focus-within:ring-2 focus-within:ring-ring/50">
        <ColorPicker.Trigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('Pick a color')}
          >
            <ColorPicker.ValueSwatch
              aria-hidden="true"
              className="size-4 rounded-sm border border-foreground/25"
            />
          </Button>
        </ColorPicker.Trigger>
        {children}
      </ColorPicker.Control>
      <Portal container={container}>
        <ColorPicker.Positioner className="z-50">
          <ColorPicker.Content
            aria-label={t('Pick a color')}
            className="menu-surface w-56 max-w-[calc(100vw-2rem)] space-y-3 p-3"
          >
            <ColorPicker.Area className="relative h-28 w-full touch-none rounded-md">
              <ColorPicker.AreaBackground className="size-full rounded-[inherit]" />
              <ColorPicker.AreaThumb className={thumbClass} />
            </ColorPicker.Area>
            <div className="flex min-h-7 items-center gap-2">
              {canSampleColor && (
                <ColorPicker.EyeDropperTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-7"
                    aria-label={t('Sample color')}
                  >
                    <PipetteIcon aria-hidden="true" />
                  </Button>
                </ColorPicker.EyeDropperTrigger>
              )}
              <ColorPicker.ChannelSlider
                channel="hue"
                className="relative min-w-0 flex-1 touch-none"
              >
                <ColorPicker.ChannelSliderTrack className="h-3 rounded-full" />
                <ColorPicker.ChannelSliderThumb
                  aria-label={t('Hue')}
                  className={`-translate-1/2 ${thumbClass}`}
                />
              </ColorPicker.ChannelSlider>
            </div>
          </ColorPicker.Content>
        </ColorPicker.Positioner>
      </Portal>
    </ColorPicker.Root>
  )
}
