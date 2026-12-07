import { Link, NavLink, Route, Routes } from 'react-router'
import GlobalSearch from './components/GlobalSearch'
import SeasonsProvider from './components/SeasonsProvider'
import ComparePage from './pages/ComparePage'
import EventPage from './pages/EventPage'
import FeedPage from './pages/FeedPage'
import GoaliesPage from './pages/GoaliesPage'
import LeaderboardPage from './pages/LeaderboardPage'
import PlayerPage from './pages/PlayerPage'
import TeamPage from './pages/TeamPage'
import TeamsPage from './pages/TeamsPage'

const NAV = [
  { to: '/', label: 'This Week', end: true },
  { to: '/skaters', label: 'Skaters' },
  { to: '/goalies', label: 'Goalies' },
  { to: '/teams', label: 'Teams' },
  { to: '/compare', label: 'Compare' },
]

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* same navy as the PageHero band below it, so the two read as one arena header */}
      <nav className="border-b border-white/10 bg-[#0b1730] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-8">
          <Link to="/" className="flex items-center gap-2" title="Hockey Geek Database">
            {/* a puck */}
            <span className="inline-block h-3 w-5 rounded-[50%] bg-slate-200 shadow-[0_2px_0_#475569]" aria-hidden />
            <span className="font-display text-2xl font-bold uppercase leading-none tracking-wide">
              Hockey<span className="text-sky-400">g</span>DB
            </span>
          </Link>
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `border-b-2 py-1 text-sm font-medium transition-colors ${
                  isActive ? 'border-sky-400 text-white' : 'border-transparent text-slate-400 hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          {/* full-width row on phones, pushed to the right on wider screens */}
          <div className="w-full sm:ml-auto sm:w-auto">
            <GlobalSearch />
          </div>
        </div>
      </nav>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8">
        <SeasonsProvider>
          <Routes>
            <Route path="/" element={<FeedPage />} />
            <Route path="/skaters" element={<LeaderboardPage />} />
            <Route path="/events/:eventId" element={<EventPage />} />
            <Route path="/players/:playerId" element={<PlayerPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/goalies" element={<GoaliesPage />} />
            <Route path="/teams" element={<TeamsPage />} />
            <Route path="/teams/:teamId" element={<TeamPage />} />
            <Route path="*" element={<p className="text-slate-500">Page not found.</p>} />
          </Routes>
        </SeasonsProvider>
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:px-8">
          <span>
            <span className="font-display text-sm font-bold uppercase tracking-wide text-slate-700">HockeygDB</span> · the
            Hockey Geek Database, a fan project. Updated nightly from the NHL&rsquo;s public stats.
          </span>
          <span>
            Not affiliated with the NHL. Team logos and player photos are property of the NHL and its teams.
          </span>
        </div>
      </footer>
    </div>
  )
}
