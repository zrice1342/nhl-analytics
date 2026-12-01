import { Link, Route, Routes } from 'react-router'
import LeaderboardPage from './pages/LeaderboardPage'
import PlayerPage from './pages/PlayerPage'

export default function App() {
  return (
    <>
      <nav className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-8 py-3">
          <Link to="/" className="font-bold">NHL Analytics</Link>
          <Link to="/" className="text-sm text-gray-600 hover:text-black">Skaters</Link>
        </div>
      </nav>
      <main className="mx-auto max-w-6xl p-8">
        <Routes>
          <Route path="/" element={<LeaderboardPage />} />
          <Route path="/players/:playerId" element={<PlayerPage />} />
          <Route path="*" element={<p className="text-gray-500">Page not found.</p>} />
        </Routes>
      </main>
    </>
  )
}
