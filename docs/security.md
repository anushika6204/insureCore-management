# Security

- JWT access tokens expire after 15 minutes.
- Server-side RBAC and record ownership checks are mandatory.
- Passwords use bcrypt.
- Helmet and restricted JSON request limits are enabled.
- No secrets are committed; `.env.example` contains placeholders.
- Logs must avoid tokens and sensitive payload fields.
- Production deployment requires HTTPS, restricted database network access, encrypted object storage, and least-privilege service users.
