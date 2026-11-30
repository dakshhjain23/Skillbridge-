# SkillBridge

A freelance marketplace where **clients post projects** and **freelancers apply**, with a
**match score** that ranks who fits each project best.

Built with **Next.js 16** (App Router, TypeScript, Tailwind CSS 4) and **Supabase**
(database, logins and security rules).

---

## What it does

| For clients | For freelancers |
|---|---|
| Post projects (budget, skills, deadline, experience level) | Build a public profile (skills, rate, experience, portfolio) |
| See the best-matching freelancers for each project | See open projects matched to them |
| Read proposals, then **Accept & hire** or decline | Browse and filter all open projects, send proposals |
| Contract page: messages, approve work or ask for changes | Contract page: messages, mark work delivered |
| Leave a 1–5 star review | Get reviews and a star rating on their profile |

**Matching** scores every freelancer 0–100 for a project, with the reasons shown:
skills 45% (skills proven on completed projects count more), track record 20%,
rate vs. budget 15%, experience 10%, category 10% (`src/lib/matching/score.ts`).

**Anti-ghosting:** every project shows how often its client replies to proposals within
7 days. Proposals nobody answers for 14 days close automatically, and a project whose client
answers nobody closes too, so freelancers are never left waiting (`src/lib/antiGhosting.ts`).

**Milestones:** a fixed-price contract can be split into 2–10 parts. The client writes
the plan, the freelancer accepts it, and each part is delivered and approved in order. The
last approval completes the contract (`src/lib/milestones.ts`). No money moves yet.
Every milestone has clear **"done when" points** (e.g. "Done when the contact form sends an
email"), locked with the plan. Asking for changes requires saying which points aren't met
or what's wrong, so there's a clear record if the two sides disagree.

**Trust & numbers (public, `/trust`):** live marketplace numbers (fill rate, reply rate,
completion, on-time delivery, time to first proposal) and SkillBridge's promises. Each rate
only appears once it's based on at least 20 cases. Edit the promises in `src/app/trust/page.tsx`.

**Insights (admins only):** marketplace KPIs such as fill rate, response rate, on-time
delivery and whether higher match scores really lead to more hires (`/dashboard/insights`).

**Optional AI summaries:** if a Claude API key is added, clients get an
"Explain with AI" button on each match (`src/lib/ai/explainMatch.ts`). Without a key
the button is hidden and everything else works.

---

## Running it on your computer

1. Install [Node.js](https://nodejs.org) (version 20 or newer).
2. In this folder, install the packages:
   ```bash
   npm install
   ```
3. Create a file called `.env.local` in this folder with:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   # Optional, for AI match summaries (keep this secret):
   ANTHROPIC_API_KEY=
   ```
   Both Supabase values are in your Supabase dashboard → **Connect**.
4. Start the site:
   ```bash
   npm run dev
   ```
   Then open the address it prints (usually http://localhost:3000).

## Setting up the database (new Supabase project)

In Supabase → **SQL Editor**, run each file in `supabase/migrations/` **once, in order**:

| File | What it creates |
|---|---|
| `0001_profiles.sql` | User profiles (client / freelancer) |
| `0002_freelancer_profiles.sql` | Categories, skills, freelancer profiles |
| `0003_projects.sql` | Projects and the skills they need |
| `0004_proposals.sql` | Proposals and "accept & hire" |
| `0005_match_explanations.sql` | Saved AI match summaries |
| `0006_contracts_messages_reviews.sql` | Contracts, messages, reviews |
| `0007_track_records_and_kpis.sql` | Public track records, private admin list, KPI functions |
| `0008_anti_ghosting.sql` | Client reply rates, 14-day auto-close for unanswered proposals |
| `0009_milestones.sql` | Contract milestones: plan, accept, deliver and approve part by part |
| `0010_done_when.sql` | "Done when" points per milestone, change requests with reasons |
| `0011_public_stats.sql` | Public totals and rates for the /trust page (hidden below 20 cases) |

Every table has **Row Level Security** (database safety rules), so people can only see
and change what they're allowed to, even if they bypass the website.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site locally, reloading as you edit |
| `npm run build` | Builds the production version (catches errors) |
| `npm run lint` | Checks the code for common mistakes |

## Where things live

```
src/app/            pages (each folder is a web address)
  (auth)/           log in, sign up, log out
  dashboard/        private pages: profile, projects, proposals, contracts
  projects/         browse projects, project page, proposals
  freelancers/[id]  public freelancer profiles
src/components/     reusable pieces (navbar, badges, forms…)
src/lib/            database helpers, matching, AI
src/proxy.ts        keeps logins fresh and protects private pages
supabase/migrations database setup files
```

See `DEVELOPMENT_PLAN.md` for the full build plan.

## Before going live

- In Supabase → Authentication → Sign In / Providers → Email, turn **Confirm email** back on.
- In Supabase → Authentication → URL Configuration, set **Site URL** to your live address
  and add `https://YOUR-SITE/auth/callback` to **Redirect URLs**.
- Add the same `.env.local` values as environment variables on your hosting service.
- Delete the test accounts (Supabase → Authentication → Users).
