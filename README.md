# RPA Project Tracker

Admin and developer tracker. Data lives in `data/db.json` inside a **private** GitHub data repository. The app reads and writes that file through the GitHub Contents API, so data survives Render restarts, sleeps, and redeploys.

## Repositories

| Repo | Visibility | Purpose | Connected to Render? |
|------|------------|---------|----------------------|
| `rpa-tracker` | Public or private | This application code | **Yes** (auto-deploys on push) |
| `rpa-tracker-data` | **Private** | Holds only `data/db.json` | **No** (never connect it) |

## Local test (optional)

```bash
npm install
cp .env.example .env        # fill in the values
npm start                   # open http://localhost:3000
```

Local runs still save to the GitHub data repo, so use a test data repo while experimenting.

## Create an admin password hash

```bash
node scripts/hash-password.js "your-admin-password"
```

Paste the output into `ADMIN_PASSWORD_HASH` (wrap it in single quotes in `.env`).

## Render settings

- **Build command:** `npm install`
- **Start command:** `npm start`
- **Environment variables:** every variable in `.env.example`, plus `NODE_ENV=production`. Render sets `PORT` automatically.

## Notes

- Run **one** instance only. Each instance keeps its own copy of the data, so multiple instances would overwrite each other.
- Login sessions are stored in memory, so a restart logs everyone out. Data is not affected.
- Developers are deactivated rather than deleted, so their recorded hours are kept.
- The GitHub token should only have Contents read and write access to the data repo. Rotate it if it is ever exposed.
