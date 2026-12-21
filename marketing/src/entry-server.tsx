/** SSR entry used only by the build-time prerenderer (scripts/prerender.mjs).
 *  It renders page components directly rather than <App />, because App reads
 *  window.location during render — there is no window here. */
import { renderToString } from 'react-dom/server'
import type { ComponentType } from 'react'
import Home from './Home'
import Method from './method/Method'
import Privacy from './pages/Privacy'
import Share from './pages/Share'
import Support from './pages/Support'
import Terms from './pages/Terms'
import { VsAkiflow, VsSunsama } from './vs/pages'

const PAGES: Record<string, ComponentType> = {
  '/': Home,
  '/method': Method,
  '/vs/akiflow': VsAkiflow,
  '/vs/sunsama': VsSunsama,
  '/privacy': Privacy,
  '/terms': Terms,
  '/support': Support,
  '/share': Share,
}

export function render(path: string): string {
  const Page = PAGES[path]
  if (!Page) throw new Error(`entry-server: no page registered for "${path}"`)
  return renderToString(<Page />)
}

export { PRERENDER_PATHS, ROUTES } from './routes'
