# Free Deployment Guide

This app is built to run free using:

- Frontend: Cloudflare Pages
- Auth/database/API: Supabase free plan
- Region recommendation for UAE: Supabase APAC/Singapore

## Business Defaults

- Business name: Al Nujha Electronics Repairs
- Admin email: masudctg00@gmail.com
- First shop address: Marfa, Abu Dhabi, UAE
- Currency: AED

## Supabase Setup

1. Create a new Supabase project.
2. Choose the Singapore/APAC region.
3. Open SQL Editor.
4. Run `supabase/schema.sql`.
5. Go to Authentication, create your brother's admin user.
6. Copy that new auth user's ID.
7. Insert the admin profile:

```sql
insert into public.profiles (id, name, email, phone, role, shop_id)
select
  'PASTE_AUTH_USER_ID_HERE',
  'Admin',
  'masudctg00@gmail.com',
  '+971...',
  'ADMIN',
  id
from public.shops
limit 1;
```

## Frontend Environment

Create `frontend/.env`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Without these values, the app runs in local demo mode.

## Employee Creation Function

The website creates employee login accounts through a Supabase Edge Function. This is needed because the protected `service_role` key must never be placed inside the React frontend.

Install the Supabase CLI, then login:

```bash
npm install -g supabase
supabase login
```

Link this local project to your Supabase project:

```bash
supabase link --project-ref tdohonnydddhnrmbkpbo
```

In Supabase, go to `Project Settings` > `API` and copy the `service_role` key. Then set it as a function secret:

```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Deploy the function:

```bash
supabase functions deploy create-employee
```

After this, your brother can add employees from the website by entering name, email, phone, password, and shop.

## Cloudflare Pages

Build settings:

```txt
Framework preset: Vite
Root directory: frontend
Build command: npm run build
Build output directory: dist
```

Add the same environment variables in Cloudflare Pages:

```txt
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

Then deploy. The free URL will look like:

```txt
https://your-project.pages.dev
```
