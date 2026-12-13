import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Maximize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogSurface, DialogTitle } from '@/components/ui/dialog'

export function GuideScreenshot({
  src,
  title,
}: {
  src: string
  title: string
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      <button
        type="button"
        className="mt-2 block w-full cursor-zoom-in overflow-hidden rounded-lg border bg-muted/40 text-left text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-haspopup="dialog"
        onClick={() => setExpanded(true)}
      >
        <img
          src={src}
          alt=""
          className="mx-auto max-h-[min(20rem,45svh)] max-w-full object-contain"
        />
        <span className="flex items-center gap-2 px-3 py-2 text-xs font-medium">
          <Maximize2 aria-hidden="true" className="size-3.5" />
          {t('Enlarge screenshot')} · {title}
        </span>
      </button>
      <DialogSurface
        open={expanded}
        onDismiss={() => setExpanded(false)}
        dismissOnOutsideClick
        className="max-w-[min(80rem,calc(100%-2rem))] p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <DialogTitle className="font-semibold">{title}</DialogTitle>
          <DialogClose render={<Button variant="outline" size="sm" />}>
            {t('Close')}
          </DialogClose>
        </div>
        <img src={src} alt={title} className="mx-auto max-w-full" />
      </DialogSurface>
    </>
  )
}
