import { HashRouter, Link, NavLink, Route, Routes } from "react-router-dom";
import { DashboardListPage } from "./components/DashboardListPage";
import { DashboardDetailPage } from "./components/DashboardDetailPage";
import { DashboardEditPage } from "./components/DashboardEditPage";
import { PeopleEditorPage } from "./components/PeopleEditorPage";
import { AuthButton } from "./components/AuthButton";
import { OAuthCallbackPage } from "./components/OAuthCallbackPage";
import { LandingPage } from "./components/LandingPage";
import { loadDashboards, loadLinearAuth } from "./lib/storage/local-storage";
import { Icon } from "./components/ui";

/** Someone who hasn't connected Linear or made a dashboard yet is shown what this is; everyone else, their dashboards. */
function Home() {
  return loadDashboards().length === 0 && !loadLinearAuth() ? <LandingPage /> : <DashboardListPage />;
}

export function App() {
  return (
    <HashRouter>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark"><Icon name="flame" size={16} /></span>
            <span className="brand-name">Forest Fire</span>
          </Link>
          <nav className="topnav" aria-label="Main">
            <NavLink
              to="/"
              // Dashboards stays lit on its detail and edit pages too.
              className={({ isActive }) => (isActive || location.hash.startsWith("#/dashboards") ? "active" : "")}
              end
            >
              Dashboards
            </NavLink>
            <NavLink to="/people">People</NavLink>
            <NavLink to="/about">About</NavLink>
          </nav>
          <AuthButton />
        </div>
      </header>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<LandingPage />} />
        <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
        <Route path="/dashboards/new" element={<DashboardEditPage />} />
        <Route path="/dashboards/:id" element={<DashboardDetailPage />} />
        <Route path="/dashboards/:id/edit" element={<DashboardEditPage />} />
        <Route path="/people" element={<PeopleEditorPage />} />
      </Routes>
    </HashRouter>
  );
}
