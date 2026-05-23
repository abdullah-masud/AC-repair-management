# Al Nujha Electronics Repairs Manager

A mobile-friendly React + Supabase app for managing AC repair/service jobs, shops, employees, customers, payments, dues, and reports.

## What Is Built

- Admin and employee login flow
- Demo mode without Supabase keys
- Admin dashboard with jobs, income, dues, shop reports, and employee reports
- Employee-scoped records
- Add work entries from phone or desktop
- Customer history
- Search and filters
- Shop and employee management screens
- Supabase PostgreSQL schema with row level security policies
- Cloudflare Pages deployment guide

## Run Locally

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open:

```txt
http://127.0.0.1:5173
```

Demo login:

```txt
Admin: masudctg00@gmail.com
Employee: employee@demo.com
Password: any 4+ characters
```

## Production Free Hosting

Use:

- Cloudflare Pages for frontend
- Supabase free plan for database/auth/API

Follow `DEPLOYMENT.md`.
