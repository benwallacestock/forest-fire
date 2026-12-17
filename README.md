<p align="center"><img src="public/logo-512.png" width="96" alt="Forest Fire" /></p>

# Forest Fire

Burnup dashboards for [Linear](https://linear.app) that forecast when each goal lands, measured against the days your team really has.

- **A forecast, not just a line.** The team's recent pace is carried forward to a date for every goal.
- **Knows who's in.** Part-time weeks, holidays and half days all count towards capacity.
- **Several goals on one chart.** Each goal has its own scope, date, verdict and the pace it needs.
- **Made to be shared.** Copy the whole dashboard as an image for Slack or a weekly update.

There is no server and no account. It is a static site: your Linear connection, dashboards and team are kept in your browser, and the only place anything is sent is Linear's API.

## Using it

Open the site, connect Linear, pick a project, milestone, cycle or filter, and add the team.

There are two ways to connect, and both only read from Linear:

- **Sign in with Linear**, when the site was built with an OAuth app's client ID (see below).
- **An API key of your own**, from Linear's Settings → Security & access. Read access is enough. This always works and needs no setup.

## Running it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # static site in dist/
```

Needs Node 24 (see `.node-version`).

### Sign in with Linear (optional)

1. In a Linear workspace you own, create an OAuth application and mark it public.
2. Add a redirect URL for each address you serve from, ending in `#/oauth/callback`, for example `http://localhost:5173/#/oauth/callback`.
3. Put its client ID in `.env` as `VITE_LINEAR_CLIENT_ID` (see `.env.example`). It is not a secret: the sign-in uses PKCE, so there is no client secret.

Without a client ID the sign-in button is left out and people connect with an API key.

## Hosting

The build is plain static files, so any static host works. The repository is set up for Cloudflare Workers static assets (`wrangler.jsonc`, `public/_headers`):

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Build variable (optional): `VITE_LINEAR_CLIENT_ID`

`public/_headers` sets a Content Security Policy that lets the page talk only to itself and `api.linear.app`.

## How it's built

React, TypeScript and Vite. Routing is hash-based, so no server rewrites are needed.

```
src/
├── components/        pages and the hand-drawn SVG burnup chart
├── lib/
│   ├── dashboard/     snapshot, chart series, velocity, goals and forecasts
│   ├── date/          working days and time-off ranges
│   ├── linear/        GraphQL client, OAuth (PKCE), ticket status history
│   ├── people/        capacity from working weeks and time off
│   ├── sample/        the made-up project shown on the landing page
│   └── storage/       everything kept in localStorage
└── index.css
```

## Licence

MIT. See [LICENSE](LICENSE).
