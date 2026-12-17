import { useEffect, useState } from 'react'
import { HashRouter, Link, NavLink, Route, Routes } from 'react-router'
import { AuthButton } from './components/AuthButton'
import { DashboardDetailPage } from './components/DashboardDetailPage'
import { DashboardEditPage } from './components/DashboardEditPage'
import { DashboardListPage } from './components/DashboardListPage'
import { BrandMark, LandingPage, REPO_URL } from './components/LandingPage'
import { OAuthCallbackPage } from './components/OAuthCallbackPage'
import { PeopleEditorPage } from './components/PeopleEditorPage'
import { ImportPage, SharePage } from './components/Share'
import { cx } from './components/ui'
import { AUTH_CHANGED, DATA_CHANGED, loadDashboards, loadLinearAuth } from './lib/storage/local-storage'

/** True once this browser has something to show: a Linear connection, or dashboards made earlier. */
function useSetUp(): boolean {
  const read = () => loadDashboards().length > 0 || !!loadLinearAuth()
  const [setUp, setSetUp] = useState(read)
  useEffect(() => {
    const sync = () => setSetUp(read())
    window.addEventListener(AUTH_CHANGED, sync)
    window.addEventListener(DATA_CHANGED, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(AUTH_CHANGED, sync)
      window.removeEventListener(DATA_CHANGED, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  return setUp
}

const NAV = 'flex flex-1 gap-1 max-[480px]:gap-0'
const NAV_LINK =
  'rounded-full px-3 py-1.5 text-sm font-semibold transition-colors duration-150 hover:bg-sunken hover:text-text max-[620px]:px-2 max-[480px]:px-1.5 max-[480px]:text-xs'

function navLinkClass(active: boolean): string {
  return cx(NAV_LINK, active ? 'bg-sunken text-text' : 'text-muted')
}

export function App() {
  const setUp = useSetUp()
  return (
    <HashRouter>
      <header className="sticky top-0 z-20 border-b border-border bg-surface/86 backdrop-blur-[10px] backdrop-saturate-[1.4]">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-6 px-6 max-[620px]:gap-3 max-[620px]:px-4 max-[480px]:gap-2 max-[480px]:px-3">
          <Link to="/" className="inline-flex items-center gap-2 text-md font-bold tracking-tight text-text">
            <BrandMark />
            <span className="max-[620px]:hidden">Forest Fire</span>
          </Link>
          {/* The app's own navigation appears once there is an app to navigate: until then this is its front page. */}
          {setUp ? (
            <nav className={NAV} aria-label="Main">
              <NavLink
                to="/"
                // Dashboards stays lit on its detail and edit pages too.
                className={({ isActive }) => navLinkClass(isActive || location.hash.startsWith('#/dashboards'))}
                end
              >
                Dashboards
              </NavLink>
              <NavLink to="/people" className={({ isActive }) => navLinkClass(isActive)}>
                People
              </NavLink>
              <NavLink
                to="/share"
                className={({ isActive }) => navLinkClass(isActive || location.hash.startsWith('#/import'))}
              >
                Share
              </NavLink>
              <NavLink to="/about" className={({ isActive }) => navLinkClass(isActive)}>
                About
              </NavLink>
            </nav>
          ) : (
            <nav className={cx(NAV, 'justify-end')} aria-label="Main">
              <a href={REPO_URL} target="_blank" rel="noreferrer" className={navLinkClass(false)}>
                GitHub
              </a>
            </nav>
          )}
          <AuthButton />
        </div>
      </header>
      {setUp ? (
        <Routes>
          <Route path="/" element={<DashboardListPage />} />
          <Route path="/about" element={<LandingPage />} />
          <Route path="/dashboards/new" element={<DashboardEditPage />} />
          <Route path="/dashboards/:id" element={<DashboardDetailPage />} />
          <Route path="/dashboards/:id/edit" element={<DashboardEditPage />} />
          <Route path="/people" element={<PeopleEditorPage />} />
          <Route path="/share" element={<SharePage />} />
          <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
          <Route path="/import/:data" element={<ImportPage />} />
        </Routes>
      ) : (
        <Routes>
          <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
          <Route path="/import/:data" element={<ImportPage />} />
          <Route path="*" element={<LandingPage />} />
        </Routes>
      )}
    </HashRouter>
  )
}
