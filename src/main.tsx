import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import App from './App'
import {
  RenderErrorBoundary,
  RenderErrorFallback,
} from './components/render-error-boundary'
import { Notifications } from './components/ui/notifications'
import './lib/i18n'
import './index.css'

const router = createBrowserRouter([
  {
    path: '*',
    element: <App />,
    errorElement: <RenderErrorFallback scope="app" />,
  },
])

createRoot(document.getElementById('root')!, {
  // Let the handling boundary log its scope instead of React logging the raw error.
  onCaughtError: () => {},
  onUncaughtError: () => console.error('[Issuel] Uncaught React error'),
  onRecoverableError: () => console.error('[Issuel] Recoverable React error'),
}).render(
  <StrictMode>
    <RenderErrorBoundary scope="app">
      <Notifications>
        <RouterProvider
          router={router}
          onError={() => console.error('[Issuel] React Router error (app)')}
        />
      </Notifications>
    </RenderErrorBoundary>
  </StrictMode>,
)
