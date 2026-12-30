<p align="center"><img src="public/logo-512.png" width="112" alt="Forest Fire"></p>
<h1 align="center">Forest Fire</h1>
<p align="center"><b>Know if you'll hit the date while there's still time to do something about it.</b><br>Burnup dashboards for <a href="https://linear.app">Linear</a> that forecast when each goal lands, measured against the days your team really has.</p>
<p align="center"><a href="https://forest-fire.bnjmn.ws"><b>forest-fire.bnjmn.ws</b></a></p>

> **Vibe coded.** All of Forest Fire was written by Claude, with human direction: nobody has read every line. The maths has unit tests and the app is used on real projects, but it is young. It only ever reads from Linear, so the worst it can do is show you a wrong number. Check a forecast that matters before you act on it.

![A Forest Fire dashboard: a burnup chart with two goals, both forecast to land early](docs/dashboard.png)

## Why

Linear will tell you how much of a project is done. It won't tell you when it will be done, and that is the question everyone asks.

A plain burnup doesn't answer it either. It draws a straight line to the deadline as if every day were the same, when half the team is off over Christmas and one person works three days a week.

Forest Fire answers it with three things:

- **A forecast, not just a line.** The team's recent pace is carried forward to a date for every goal, so a miss shows up weeks out, with how many working days it is.
- **Real capacity.** Part-time weeks, holidays and half days all count. The forecast flattens when nobody is in and steepens when everyone is back, and pace is measured per person-day so a short-staffed fortnight doesn't look like a slow one.
- **Several goals on one chart.** Beta, then launch, then the stretch. Each goal has its own scope and date, and gets its own verdict and the pace it needs.

Then one click copies the whole dashboard as an image, for a chat or a weekly update.

## Use it

Open [forest-fire.bnjmn.ws](https://forest-fire.bnjmn.ws), connect Linear, pick a project, milestone, cycle or filter, and add the team. It takes a couple of minutes.

There are two ways to connect. Both only read from Linear.

- **Sign in with Linear.** One click, on a site built with an OAuth app's client ID (below).
- **An API key of your own**, from Linear's Settings → Security & access. Read access is enough. This always works and needs no setup.

## Where your data goes

Nowhere. There is no Forest Fire server and no account. It is a static site: your Linear connection, dashboards and team are kept in your browser's storage, and the only place anything is sent is Linear's API. The site's Content Security Policy (`public/_headers`) stops the page talking to anything else.

That also means dashboards live in one browser. They don't sync between people or devices.

## What it does

- **Goals in order**, each a filter over the tickets (milestone, label, priority, assignee, status, project, cycle or parent) with its own date.
- **Velocity** over however many of the last days the team worked you choose, or the whole project, in points per person-day. Days when nobody is in are skipped, so the pace holds steady through a break.
- **Pace needed** for each goal beside the pace the team has, and a realistic date when the two disagree.
- **A team strip** under the chart showing how many people are in each day.
- **Time off for the whole team on one grid**: click a morning or an afternoon, drag along a row for a stretch, or drag down the rows to take the same days for several people.
- **Share by link**: pick dashboards and people, copy a link, and whoever opens it chooses what to take.
- **Estimates from ticket text**, for teams that write them in the description and not in Linear's estimate field.
- **A scrubber** to see the dashboard as it stood on any past day.
- **Export** as a PNG, to download or copy.

![The People page: a grid of who is off when, a row for each person](docs/people.png)

## Run it yourself

Needs Node 24 (see `.node-version`) and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm test
pnpm build      # static site in dist/
```

**Sign in with Linear** is optional. Without it, people connect with an API key.

1. In a Linear workspace you own, create an OAuth application and mark it public.
2. Add a redirect URL for each address you serve from, ending in `#/oauth/callback`, for example `http://localhost:5173/#/oauth/callback`.
3. Put its client ID in `.env` as `VITE_LINEAR_CLIENT_ID` (see `.env.example`). It is not a secret: the sign-in uses PKCE, so there is no client secret.

**Hosting.** The build is plain static files, so any static host works. The repository is set up for Cloudflare Workers static assets (`wrangler.jsonc`): build with `pnpm build`, deploy with `npx wrangler deploy`, and set `VITE_LINEAR_CLIENT_ID` as a build variable if you want the sign-in.

## How it is put together

React, TypeScript and Vite, styled with Tailwind, with Base UI for dialogs, menus and the like. Routing is hash-based, so no server rewrites are needed.

- `src/components/` — the pages, and `BurnupChart.tsx`, the chart, drawn by hand as SVG.
- `src/lib/dashboard/` — the maths: the snapshot, the chart's series, velocity, goals and forecasts.
- `src/lib/date/` — working days and time-off ranges, half days included.
- `src/lib/people/` — capacity from working weeks and time off.
- `src/lib/linear/` — the GraphQL client, the OAuth sign-in (PKCE), and each ticket's status history.
- `src/lib/storage/` — everything kept in `localStorage`.
- `src/lib/sample/` — the made-up project on the landing page, dated around today.

## Licence

MIT. See [LICENSE](LICENSE).
