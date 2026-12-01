import { Toast } from '@base-ui/react/toast'
import { CheckCircle2, CircleAlert, Info, TriangleAlert, X } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { notificationManager } from '@/lib/notify'

const icons = {
  success: { Icon: CheckCircle2, className: 'text-success' },
  error: { Icon: CircleAlert, className: 'text-destructive' },
  warning: { Icon: TriangleAlert, className: 'text-warning' },
  info: { Icon: Info, className: 'text-info' },
}

function NotificationViewport() {
  const { t } = useTranslation()
  const { toasts } = Toast.useToastManager()
  const [host] = useState(() => document.createElement('div'))

  useLayoutEffect(() => {
    // Keep one live region inside the active native dialog so its close button
    // and announcements are available in the browser's modal top layer.
    const observer = new MutationObserver(() => {
      if (!host.isConnected) placeViewport()
    })
    function placeViewport() {
      const modal =
        document.activeElement?.closest('dialog:modal') ??
        Array.from(document.querySelectorAll('dialog:modal')).at(-1)
      const target = modal ?? document.body
      if (host.parentElement === target) return
      target.append(host)
      if (modal)
        observer.observe(document.body, { childList: true, subtree: true })
      else observer.disconnect()
    }
    placeViewport()
    document.addEventListener('toggle', placeViewport, true)
    document.addEventListener('focusin', placeViewport)
    return () => {
      observer.disconnect()
      document.removeEventListener('toggle', placeViewport, true)
      document.removeEventListener('focusin', placeViewport)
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
          const { Icon, className } =
            icons[toast.type as keyof typeof icons] ?? icons.info
          return (
            <Toast.Root
              key={toast.id}
              toast={toast}
              className="pointer-events-auto flex items-start gap-3 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-xl data-limited:hidden data-[ending-style]:pointer-events-none data-[ending-style]:opacity-0 motion-safe:transition-opacity"
            >
              <Icon
                aria-hidden="true"
                className={`mt-0.5 size-4 shrink-0 ${className}`}
              />
              <Toast.Content className="min-w-0 flex-1 wrap-anywhere">
                <Toast.Title className="font-semibold" />
                {toast.description && (
                  <Toast.Description className="mt-1 text-xs leading-5 text-muted-foreground" />
                )}
              </Toast.Content>
              <Toast.Close
                aria-label={t('Dismiss notification')}
                onMouseDown={(event) => event.preventDefault()}
                className="-m-1 grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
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
