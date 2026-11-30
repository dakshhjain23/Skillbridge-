-- ============================================================
-- SkillBridge · Step 2 of the database: categories, skills and
-- freelancer profiles.  Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   categories          the kinds of work ("Web Development", "Design"...)
--   skills              the master list of skills, each in a category
--   freelancer_details  a freelancer's headline, bio, rate, experience
--   freelancer_skills   which skills each freelancer has (and how well)
--
-- Safety rules:
--   - everyone can VIEW all of this (profiles are public, like on Fiverr)
--   - only a freelancer can create/edit THEIR OWN details and skills
--   - categories and skills are managed by us, not by users
-- ============================================================

-- ---------- Categories ----------
create table public.categories (
  id          smallint generated always as identity primary key,
  slug        text not null unique,
  name        text not null unique,
  description text not null default '',
  sort_order  smallint not null default 0
);

-- ---------- Skills ----------
create table public.skills (
  id          integer generated always as identity primary key,
  name        text not null unique,
  category_id smallint not null references public.categories (id) on delete restrict
);
create index skills_category_id_idx on public.skills (category_id);

-- ---------- Freelancer details (one row per freelancer) ----------
create table public.freelancer_details (
  id               uuid primary key references public.profiles (id) on delete cascade,
  headline         text not null default '' check (char_length(headline) <= 120),
  bio              text not null default '' check (char_length(bio) <= 2000),
  category_id      smallint references public.categories (id) on delete set null,
  hourly_rate      numeric(10, 2) check (hourly_rate is null or (hourly_rate >= 1 and hourly_rate <= 1000)),
  years_experience smallint check (years_experience is null or (years_experience between 0 and 60)),
  portfolio_url    text check (portfolio_url is null or portfolio_url ~* '^https?://'),
  is_available     boolean not null default true,
  updated_at       timestamptz not null default now()
);
create index freelancer_details_category_id_idx on public.freelancer_details (category_id);

create trigger freelancer_details_set_updated_at
  before update on public.freelancer_details
  for each row execute procedure public.set_updated_at();

-- ---------- Freelancer skills ----------
create type public.skill_level as enum ('beginner', 'intermediate', 'expert');

create table public.freelancer_skills (
  freelancer_id uuid not null references public.freelancer_details (id) on delete cascade,
  skill_id      integer not null references public.skills (id) on delete cascade,
  level         public.skill_level not null default 'intermediate',
  primary key (freelancer_id, skill_id)
);
create index freelancer_skills_skill_id_idx on public.freelancer_skills (skill_id);

-- ---------- Helper: is the logged-in person a freelancer? ----------
create function public.is_freelancer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'freelancer'
  );
$$;

-- ---------- Safety rules (Row Level Security) ----------
alter table public.categories enable row level security;
alter table public.skills enable row level security;
alter table public.freelancer_details enable row level security;
alter table public.freelancer_skills enable row level security;

create policy "Categories are viewable by everyone"
  on public.categories for select using (true);

create policy "Skills are viewable by everyone"
  on public.skills for select using (true);

create policy "Freelancer details are viewable by everyone"
  on public.freelancer_details for select using (true);

create policy "Freelancers can create their own details"
  on public.freelancer_details for insert to authenticated
  with check ((select auth.uid()) = id and (select public.is_freelancer()));

create policy "Freelancers can update their own details"
  on public.freelancer_details for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id and (select public.is_freelancer()));

create policy "Freelancer skills are viewable by everyone"
  on public.freelancer_skills for select using (true);

create policy "Freelancers can add their own skills"
  on public.freelancer_skills for insert to authenticated
  with check ((select auth.uid()) = freelancer_id and (select public.is_freelancer()));

create policy "Freelancers can remove their own skills"
  on public.freelancer_skills for delete to authenticated
  using ((select auth.uid()) = freelancer_id);

-- Newer Supabase projects don't open new tables to the website
-- automatically. Reading is open to all; writing only where rules allow.
grant select on public.categories, public.skills,
                public.freelancer_details, public.freelancer_skills
  to anon, authenticated;
grant insert, update on public.freelancer_details to authenticated;
grant insert, delete on public.freelancer_skills to authenticated;

-- ---------- Starter data ----------
-- (These match the categories on the home page.)
insert into public.categories (slug, name, description, sort_order) values
  ('web-development',   'Web Development',    'Websites, web apps, e-commerce',  1),
  ('mobile-apps',       'Mobile Apps',        'iOS, Android, cross-platform',    2),
  ('design-branding',   'Design & Branding',  'Logos, UI/UX, brand kits',        3),
  ('writing-content',   'Writing & Content',  'Blogs, copywriting, editing',     4),
  ('digital-marketing', 'Digital Marketing',  'SEO, social media, ads',          5),
  ('video-animation',   'Video & Animation',  'Editing, motion graphics',        6),
  ('data-ai',           'Data & AI',          'Analytics, dashboards, ML',       7),
  ('business-support',  'Business Support',   'Virtual assistants, research',    8);

insert into public.skills (name, category_id)
select s.name, c.id
from (values
  ('HTML & CSS', 'web-development'), ('JavaScript', 'web-development'), ('TypeScript', 'web-development'),
  ('React', 'web-development'), ('Next.js', 'web-development'), ('Node.js', 'web-development'),
  ('WordPress', 'web-development'), ('Shopify', 'web-development'), ('PHP', 'web-development'),
  ('Python (Django/Flask)', 'web-development'),

  ('Flutter', 'mobile-apps'), ('React Native', 'mobile-apps'), ('Swift (iOS)', 'mobile-apps'),
  ('Kotlin (Android)', 'mobile-apps'), ('App Store Publishing', 'mobile-apps'),

  ('Logo Design', 'design-branding'), ('Brand Identity', 'design-branding'), ('UI Design', 'design-branding'),
  ('UX Research', 'design-branding'), ('Figma', 'design-branding'), ('Illustration', 'design-branding'),
  ('Adobe Photoshop', 'design-branding'),

  ('Blog Writing', 'writing-content'), ('Copywriting', 'writing-content'), ('Technical Writing', 'writing-content'),
  ('Proofreading & Editing', 'writing-content'), ('Translation', 'writing-content'),

  ('SEO', 'digital-marketing'), ('Social Media Marketing', 'digital-marketing'), ('Google Ads', 'digital-marketing'),
  ('Email Marketing', 'digital-marketing'), ('Content Strategy', 'digital-marketing'),

  ('Video Editing', 'video-animation'), ('Motion Graphics', 'video-animation'), ('2D Animation', 'video-animation'),
  ('YouTube Editing', 'video-animation'), ('Adobe Premiere Pro', 'video-animation'),

  ('Data Analysis', 'data-ai'), ('Excel & Google Sheets', 'data-ai'), ('SQL', 'data-ai'),
  ('Power BI / Tableau', 'data-ai'), ('Machine Learning', 'data-ai'), ('AI Chatbots', 'data-ai'),

  ('Virtual Assistance', 'business-support'), ('Market Research', 'business-support'),
  ('Data Entry', 'business-support'), ('Customer Support', 'business-support'),
  ('Project Management', 'business-support')
) as s(name, category_slug)
join public.categories c on c.slug = s.category_slug;
