// Link previews for player, goalie, team and What Changed event pages (Vercel Routing Middleware).
//
// The site is a single-page app: every URL serves the same index.html and React fills
// it in. Link-preview bots (X, Bluesky, Discord, Reddit, Slack, iMessage...) don't run
// JavaScript, so they would only ever see the generic title. For those bots this adds
// Open Graph / Twitter tags pointing at the page's share card, which the nightly job
// draws and uploads to the public cards bucket with a small meta JSON per page
// (cards/build.py). People in browsers skip all of this: no extra request, no delay.
//
// Needs the CARDS_PUBLIC_URL environment variable in Vercel (e.g.
// https://cards.hockeygdb.com); without it every request passes straight through.

export const config = {
  matcher: ['/players/:id', '/teams/:id', '/events/:id'],
}

// the user-agent tokens of the common link unfurlers
const BOTS =
  /bot|crawler|spider|facebookexternalhit|embedly|slack|discord|twitter|whatsapp|telegram|skype|linkedin|pinterest|redditbot|bluesky|cardyb|mastodon|iframely|vkshare|preview/i

interface CardMeta {
  title: string
  description: string
  alt: string
  /** relative to CARDS_PUBLIC_URL, e.g. "og/player/8478402.png?v=2026-12-03" */
  image: string
}

/** "carry on as if there were no middleware" (what @vercel/functions' next() returns) */
const next = () => new Response(null, { headers: { 'x-middleware-next': '1' } })

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export default async function middleware(request: Request): Promise<Response> {
  const cards = process.env.CARDS_PUBLIC_URL
  if (!cards || !BOTS.test(request.headers.get('user-agent') ?? '')) return next()

  const url = new URL(request.url)
  const [, section, id] = url.pathname.split('/')
  // player and team ids are numbers; event ids look like p8476931-role-up-20261203
  const valid = section === 'events' ? /^[a-z0-9_-]{1,80}$/ : /^\d+$/
  if (!valid.test(id ?? '')) return next()

  // a /players/ id is a skater or a goalie; only qualifying ones have a card
  const kinds = section === 'teams' ? ['team'] : section === 'events' ? ['event'] : ['player', 'goalie']
  let meta: CardMeta | null = null
  for (const kind of kinds) {
    const res = await fetch(`${cards}/meta/${kind}/${id}.json`)
    if (res.ok) {
      meta = (await res.json()) as CardMeta
      break
    }
  }
  if (!meta) return next()

  const page = await fetch(new URL('/index.html', url))
  if (!page.ok) return next()
  const image = `${cards}/${meta.image}`
  const tags = [
    ['og:type', 'website'],
    ['og:site_name', 'HockeygDB'],
    ['og:url', url.toString()],
    ['og:title', meta.title],
    ['og:description', meta.description],
    ['og:image', image],
    ['og:image:width', '1200'],
    ['og:image:height', '630'],
    ['og:image:alt', meta.alt],
  ]
    .map(([property, content]) => `<meta property="${property}" content="${escape(content)}" />`)
    .concat(
      [
        ['twitter:card', 'summary_large_image'],
        ['twitter:title', meta.title],
        ['twitter:description', meta.description],
        ['twitter:image', image],
        ['twitter:image:alt', meta.alt],
      ].map(([name, content]) => `<meta name="${name}" content="${escape(content)}" />`),
    )
    .join('\n    ')

  const html = (await page.text())
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(meta.title)}</title>`)
    .replace('</head>', `    ${tags}\n  </head>`)
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
  })
}
