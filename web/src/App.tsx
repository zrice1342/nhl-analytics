import { Link, NavLink, Route, Routes } from 'react-router'
import GoaliesPage from './pages/GoaliesPage'
import LeaderboardPage from './pages/LeaderboardPage'
import PlayerPage from './pages/PlayerPage'
import TeamPage from './pages/TeamPage'
import TeamsPage from './pages/TeamsPage'

export default function App() {
  return (
    <>
      <nav className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 sm:px-8">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden />
            NHL Analytics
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
        </div>
      </nav>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Routes>
          <Route path="/" element={<LeaderboardPage />} />
          <Route path="/players/:playerId" element={<PlayerPage />} />
          <Route path="/goalies" element={<GoaliesPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/teams/:teamId" element={<TeamPage />} />
          <Route path="*" element={<p className="text-slate-500">Page not found.</p>} />
        </Routes>
      </main>
    </>
  )
}
