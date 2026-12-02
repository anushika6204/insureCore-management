# InsureCore

Synthetic digital insurance policy, underwriting, and claims platform.

## Quick start

```bash
cp .env.example .env
npm install
npm run docker:up
```

Open the web app at `http://localhost:3000`, API at `http://localhost:4000`, and analytics at `http://localhost:8000/docs`.

## Local development

```bash
npm install
npm run dev
```

Start PostgreSQL and Redis first, or use Docker Compose:

```bash
docker compose up postgres redis -d
npm run dev
```

The Express API applies migrations and seeds demo users at startup.

Demo users (password `Insure123!`):

| Email | Role |
|---|---|
| policyholder@insurecore.test | POLICYHOLDER |
| agent@insurecore.test | AGENT |
| underwriter@insurecore.test | UNDERWRITER |
| claims@insurecore.test | CLAIMS_OFFICER |
| finance@insurecore.test | FINANCE_OFFICER |
| admin@insurecore.test | ADMINISTRATOR |

## Validation

```bash
npm test
npm run lint
npm run build
npx playwright test
```

See `docs/` for architecture, API, security, deployment, testing, operations, and assessment evidence.
