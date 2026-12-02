# Deployment and operations

```bash
docker compose up --build -d
docker compose ps
docker compose logs --tail=200
```

Use a production reverse proxy for HTTPS and DNS. Restrict PostgreSQL and Redis to private networks. Configure secrets in the deployment platform. Back up PostgreSQL with encrypted snapshots and test restores. Monitor health/readiness endpoints and structured logs.
