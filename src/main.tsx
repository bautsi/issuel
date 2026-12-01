import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import App from './App'
import { Notifications } from './components/ui/notifications'
import './lib/i18n'
import './index.css'

const router = createBrowserRouter([{ path: '*', element: <App /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Notifications>
      <RouterProvider router={router} />
    </Notifications>
  </StrictMode>,
)
