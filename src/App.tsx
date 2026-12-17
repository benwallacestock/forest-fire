import { useEffect, useState } from 'react'
import { HashRouter, Link, NavLink, Route, Routes } from 'react-router'
import { AuthButton } from './components/AuthButton'
import { DashboardDetailPage } from './components/DashboardDetailPage'
import { DashboardEditPage } from './components/DashboardEditPage'
import { DashboardListPage } from './components/DashboardListPage'
import { LandingPage, REPO_URL } from './components/LandingPage'
import { OAuthCallbackPage } from './components/OAuthCallbackPage'
import { PeopleEditorPage } from './components/PeopleEditorPage'
import { Icon } from './components/ui'
import { AUTH_CHANGED, loadDashboards, loadLinearAuth } from './lib/storage/local-storage'

/** True once this browser has something to show: a Linear connection, or dashboards made earlier. */
function useSetUp(): boolean {
  const read = () => loadDashboards().length > 0 || !!loadLinearAuth()
  const [setUp, setSetUp] = useState(read)
  useEffect(() => {
    const sync = () => setSetUp(read())
    window.addEventListener(AUTH_CHANGED, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(AUTH_CHANGED, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  return setUp
}

export function App() {
  const setUp = useSetUp()
  return (
    <HashRouter>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">
              <Icon name="flame" size={16} />
            </span>
            <span className="brand-name">Forest Fire</span>
          </Link>
          {/* The app's own navigation appears once there is an app to navigate: until then this is its front page. */}
          {setUp ? (
            <nav className="topnav" aria-label="Main">
              <NavLink
                to="/"
                // Dashboards stays lit on its detail and edit pages too.
                className={({ isActive }) => (isActive || location.hash.startsWith('#/dashboards') ? 'active' : '')}
                end
              >
                Dashboards
              </NavLink>
              <NavLink to="/people">People</NavLink>
            </nav>
          ) : (
            <nav className="topnav topnav-end" aria-label="Main">
              <a href={REPO_URL} target="_blank" rel="noreferrer">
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
          <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
        </Routes>
      ) : (
        <Routes>
          <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
          <Route path="*" element={<LandingPage />} />
        </Routes>
      )}
    </HashRouter>
  )
}
