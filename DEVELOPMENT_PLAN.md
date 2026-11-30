# SkillBridge – Development Plan

A freelance marketplace that borrows proven ideas from sites like Fiverr and
Upwork, plus an AI layer that matches freelancers to projects.

> **Status (2026-11-25): LIVE at https://skillbridge-dusky-xi.vercel.app**
>
> Done: Phases 0–7 and 9 (accounts, profiles, projects, browsing, proposals,
> rule-based match scores, contracts, messages, reviews, polish, launch).
> Two test accounts ("Test Client", "Priya Test") are kept as example content.
>
> Not done yet:
> - Phase 6 extras: similar-skills matching; AI match summaries (code is in
>   place, switched off until an `ANTHROPIC_API_KEY` is added)
> - Phase 8 (optional): Fiverr-style fixed-price services
> - A custom email sender (free Supabase sends only a few emails per hour),
>   spam protection on sign-up, a custom domain, payments
>
> Code backup: https://github.com/dakshhjain23/Skillbridge- (public).
> To save a version: `git add -A`, `git commit -m "what changed"`, `git push`.
> To publish changes: `npx vercel@66.6.0 deploy --prod` in this folder.
>
> This file is the roadmap; each step below was built and checked in small steps.

---

## 1. What already exists

| Piece | Status | Notes |
|---|---|---|
| Next.js 16.4.6 (App Router, `src/` folder) | ✅ Set up | `npm run build` passes |
| React 19.3 | ✅ Set up | |
| TypeScript (strict mode) | ✅ Set up | `@/` import alias points to `src/` |
| Tailwind CSS 4.3 | ✅ Set up | Loaded through the Turbopack loader in `next.config.ts` |
| ESLint (Next rules) | ✅ Set up | `npm run lint` |
| Cache Components + Partial Prefetching | ✅ Turned on | Newer Next.js features; they affect how data fetching is written |
| `.gitignore` (already ignores `.env*`) | ✅ Set up | Your secret keys will never be committed by accident |
| `AGENTS.md` | ✅ Present | Says to check `node_modules/next/dist/docs/` before writing code, because Next 16 differs from older tutorials |

## 2. What's missing

| Missing | Why it matters |
|---|---|
| **Supabase packages** (`@supabase/supabase-js`, `@supabase/ssr`) | Without them the app can't talk to the database |
| **A Supabase project** + `.env.local` with its URL and anon key | The database and logins live there |
| **Database tables** | Nowhere to store users, projects, or proposals |
| **Login / sign-up** | Users can't create accounts yet |
| **`src/proxy.ts`** (Next 16's new name for "middleware") | Keeps logged-out users away from private pages |
| **Shared UI pieces** (navbar, buttons, cards) | Every page needs them |
| **Git** | Not installed on this PC. Strongly recommended so you can undo mistakes |
| **AI provider + API key** | Needed only from Phase 6 on |

Placeholder content to replace later: the default page (`src/app/page.tsx`)
and the "Create Next App" title in `src/app/layout.tsx`.

---

## 3. Ideas from Fiverr (adapted for SkillBridge)

We copy *how things work*, never Fiverr's name, logo, wording, or design.

| Fiverr idea | SkillBridge version |
|---|---|
| Category browsing on the home page | Browse projects and freelancers by category |
| Seller profile with skills, level, reviews | Freelancer profile: headline, skills, years of experience, hourly rate, portfolio, reviews |
| "Gigs" with Basic / Standard / Premium packages | **Services**: freelancers sell fixed-price packages (optional, Phase 8) |
| Buyer requests | **Projects**: clients post work and freelancers send **proposals** (your core idea) |
| Search with filters (budget, delivery time) | Search with filters on skills, budget, and experience |
| Order page with status and delivery | Contract: active → delivered → completed |
| Inbox | Messages between client and freelancer |
| Ratings after an order | Reviews after a contract finishes |
| "Recommended for you" | **AI matching**: best freelancers for a project, best projects for a freelancer |

---

## 4. The database we'll need (simple version)

```
profiles            one row per user: name, avatar, role (client | freelancer)
freelancer_details  headline, bio, hourly_rate, years_experience, portfolio links
skills              master list of skills ("React", "Logo Design", ...)
freelancer_skills   which freelancer has which skill (plus level)
categories          "Web Development", "Design", "Writing", ...
projects            posted by a client: title, description, budget_min/max,
                    deadline, category, status (open | in_progress | closed)
project_skills      skills a project needs
proposals           freelancer → project: cover letter, bid amount, status
contracts           the accepted proposal: status, delivery
messages            chat between two users
reviews             star rating + comment after a contract
(later) services, service_packages, orders   ← Fiverr-style gigs
```

Every table gets **Row Level Security** (Supabase rules that decide who can
read or change each row, for example "only the client who posted a project can
edit it").

---

## 5. Step-by-step roadmap

Each step ends with **"✅ Test:"**, something you can check yourself in the
browser before moving on.

### Phase 0 – Groundwork
1. **Install Git** and save a first snapshot of the project.
   ✅ Test: `git log` shows one commit.
2. **Brand the shell**: change the page title, add a simple navbar and footer,
   and replace the starter home page with a "SkillBridge" placeholder.
   ✅ Test: `npm run dev`, open http://localhost:3000, see the new layout.

### Phase 1 – Connect Supabase
3. Create a free Supabase project (you do this on supabase.com; I'll guide you).
4. Add `.env.local` with the project URL and anon key, then install the
   Supabase packages.
5. Add helper files `src/lib/supabase/server.ts` and `client.ts`.
   ✅ Test: a temporary page shows "Connected to Supabase".

### Phase 2 – Accounts
6. Sign-up page with the choice **"I want to hire"** or **"I want to work"**.
7. Log-in and log-out.
8. `profiles` table, created automatically when someone signs up.
9. `src/proxy.ts` to protect private pages.
   ✅ Test: sign up as a client and as a freelancer; logged-out users get
   sent to the login page.

### Phase 3 – Freelancer profiles
10. Skills and categories tables, filled with starter data.
11. "Edit my profile" page: headline, bio, rate, experience, skills.
12. Public profile page `/freelancers/[id]`.
   ✅ Test: fill in a profile and view it as a logged-out visitor.

### Phase 4 – Projects (client side)
13. "Post a project" form: title, description, budget, deadline, skills.
14. "My projects" dashboard for clients.
15. Public project page `/projects/[id]`.
   ✅ Test: post a project and see it listed.

### Phase 5 – Browse and apply (freelancer side)
16. `/projects` list with search and filters (category, budget, skills).
17. "Send proposal" form on a project page.
18. Client sees the proposals and can accept or reject them.
   ✅ Test: a freelancer applies and the client accepts.

### Phase 6 – AI matching ⭐ (the main feature)
Built in three layers, so something works at every stage:
19. **Rule-based score (no AI yet)**: score = skill overlap + experience fit +
    budget fit (the freelancer's rate vs. the project budget), from 0 to 100.
    Easy to understand and test.
   ✅ Test: a project page shows "Top 5 matching freelancers" with scores.
20. **Smarter skill matching**: understand that "Next.js" ≈ "React" and
    "logo" ≈ "branding", using text embeddings stored in Supabase (pgvector).
21. **AI explanation**: an LLM writes one short sentence on *why* each match
    is good ("4 of 5 required skills, 6 years in e-commerce, rate fits budget").
   ✅ Test: matches look sensible for 3–4 sample projects.
22. The same idea in reverse: "Recommended projects" on a freelancer's dashboard.

### Phase 7 – Working together
23. Contracts (from an accepted proposal) with status tracking.
24. Messages between client and freelancer.
25. Reviews and star ratings after completion. These also feed the match score.

### Phase 8 – Fiverr-style services (optional)
26. Freelancers create services with Basic / Standard / Premium packages.
27. Clients browse services and place orders.

### Phase 9 – Polish and launch
28. Landing page with categories, "how it works", and featured freelancers.
29. Mobile layout check, loading states, error pages.
30. Deploy (for example to Vercel) with the Supabase production keys.

*Payments (Stripe) are deliberately left out. They add a lot of complexity and
legal work; we can plan them separately once everything above works.*

---

## 6. Proposed folder layout (added gradually, not all at once)

```
src/
  app/
    (auth)/login, signup       ← sign-in pages
    dashboard/                 ← private area (client / freelancer views)
    projects/                  ← browse + [id] detail
    freelancers/[id]/          ← public profiles
  components/                  ← reusable UI (Navbar, Button, ProjectCard…)
  lib/
    supabase/                  ← database helpers
    matching/                  ← AI matching logic
  proxy.ts                     ← route protection
supabase/
  migrations/                  ← SQL that creates the tables (version-controlled)
```

## 7. Decisions I'll ask you about when we get there
- Folder location: now on the Desktop (`OneDrive\Desktop\skillbridge`). OneDrive
  syncing makes `npm install` very slow here (about 1 hour the first time).
  Consider pausing OneDrive while installing packages.
- Whether to include Fiverr-style services (Phase 8) or only projects + proposals
- Which AI provider to use for Phase 6
- Whether to add a UI component library (e.g. shadcn/ui) or write plain Tailwind
