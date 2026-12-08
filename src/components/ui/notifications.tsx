// Adapted from ReUI v1 Base Toast (MIT).
import { Toast } from '@base-ui/react/toast'
import { CheckCircle2, CircleAlert, Info, TriangleAlert, X } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { notificationManager } from '@/lib/notify'

const icons = {
  success: CheckCircle2,
  error: CircleAlert,
  warning: TriangleAlert,
  info: Info,
}

function NotificationViewport() {
  const { t } = useTranslation()
  const { toasts } = Toast.useToastManager()
  const [host] = useState(() => {
    const element = document.createElement('div')
    // Protect the portal's own live region during modal focus management.
    element.setAttribute('aria-live', 'off')
    return element
  })

  useLayoutEffect(() => {
    function placeViewport() {
      // Place the shared live region inside the active focus trap.
      const modal = Array.from(
        document.querySelectorAll('[data-slot="dialog-popup"][data-open]'),
      ).at(-1)
      const target = modal ?? document.body
      if (host.parentElement !== target) target.append(host)
    }
    placeViewport()
    const observer = new MutationObserver(placeViewport)
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-open'],
    })
    return () => {
      observer.disconnect()
      host.remove()
    }
  }, [host])

  return (
    <Toast.Portal container={host}>
      <Toast.Viewport
        aria-label={t('Notifications')}
        data-notifications
        className="pointer-events-none fixed inset-x-3 top-3 z-[100] ml-auto flex max-w-sm flex-col gap-2 outline-none sm:inset-x-5 sm:top-5"
      >
        {toasts.map((toast) => {
          const tone =
            toast.type === 'error' ||
            toast.type === 'warning' ||
            toast.type === 'success'
              ? toast.type
              : 'info'
          const Icon = icons[tone]
          return (
            <Toast.Root
              key={toast.id}
              toast={toast}
              data-slot="toast"
              data-feedback-tone={tone}
              swipeDirection="right"
              className="menu-surface feedback-surface pointer-events-auto flex translate-x-(--toast-swipe-movement-x) items-start gap-3 px-3 py-2.5 text-sm motion-safe:transition-[opacity,translate] data-limited:hidden data-swiping:transition-none data-ending-style:pointer-events-none data-ending-style:opacity-0 data-starting-style:opacity-0"
            >
              <Icon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-(--feedback-color)"
              />
              <Toast.Content className="min-w-0 flex-1 wrap-anywhere">
                <Toast.Title className="font-semibold text-(--feedback-color)" />
                {toast.description && (
                  <Toast.Description className="mt-0.5 text-xs leading-5 text-muted-foreground" />
                )}
              </Toast.Content>
              <Toast.Close
                aria-label={t('Dismiss notification')}
                onMouseDown={(event) => event.preventDefault()}
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="-my-0.5 -mr-1 size-7"
                  />
                }
              >
                <X aria-hidden="true" className="size-4" />
              </Toast.Close>
            </Toast.Root>
          )
        })}
      </Toast.Viewport>
    </Toast.Portal>
  )
}

export function Notifications({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider toastManager={notificationManager} limit={3}>
      {children}
      <NotificationViewport />
    </Toast.Provider>
  )
}
