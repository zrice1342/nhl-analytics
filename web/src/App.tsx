import { Link, NavLink, Route, Routes } from 'react-router'
import GlobalSearch from './components/GlobalSearch'
import SeasonsProvider from './components/SeasonsProvider'
import ComparePage from './pages/ComparePage'
import GoaliesPage from './pages/GoaliesPage'
import LeaderboardPage from './pages/LeaderboardPage'
import PlayerPage from './pages/PlayerPage'
import TeamPage from './pages/TeamPage'
import TeamsPage from './pages/TeamsPage'

export default function App() {
  return (
    <>
      <nav className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-8">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden />
            <span title="Hockey Geek Database">HockeygDB</span>
          </Link>
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `text-sm ${isActive ? 'text-white' : 'text-slate-400 hover:text-white'}`
            }
          >
            Skaters
          </NavLink>
          <NavLink
            to="/goalies"
            className={({ isActive }) =>
              `text-sm ${isActive ? 'text-white' : 'text-slate-400 hover:text-white'}`
            }
          >
            Goalies
          </NavLink>
          <NavLink
            to="/teams"
            className={({ isActive }) =>
              `text-sm ${isActive ? 'text-white' : 'text-slate-400 hover:text-white'}`
            }
          >
            Teams
          </NavLink>
          <NavLink
            to="/compare"
            className={({ isActive }) =>
              `text-sm ${isActive ? 'text-white' : 'text-slate-400 hover:text-white'}`
            }
          >
            Compare
          </NavLink>
          {/* full-width row on phones, pushed to the right on wider screens */}
          <div className="w-full sm:ml-auto sm:w-auto">
            <GlobalSearch />
          </div>
        </div>
      </nav>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
        <SeasonsProvider>
        <Routes>
          <Route path="/" element={<LeaderboardPage />} />
          <Route path="/players/:playerId" element={<PlayerPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/goalies" element={<GoaliesPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/teams/:teamId" element={<TeamPage />} />
          <Route path="*" element={<p className="text-slate-500">Page not found.</p>} />
        </Routes>
        </SeasonsProvider>
      </main>
    </>
  )
}
