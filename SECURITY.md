# Security Policy

## Reporting a Vulnerability

Because **FloodMind** is a public-safety early warning platform, we take security and data integrity seriously.

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, report vulnerabilities privately by emailing **floodmind.sl@gmail.com** with:
- A clear description of the vulnerability and potential impact.
- Steps to reproduce or a proof-of-concept.
- Any affected endpoints, components, or configuration details.

We aim to acknowledge reports within **48 hours** and provide a remediation timeline once verified.

## Security Practices

- **Never commit secrets**: `.env`, `.env.local`, and `serviceAccountKey.json` are excluded via `.gitignore`.
- **Session cookies**: Always override `SESSION_SECRET_KEY` with a strong random value in production.
- **Admin routes**: All administrative endpoints require authenticated admin session verification.
- **Dependencies**: Dependency updates are tracked via Dependabot (`.github/dependabot.yml`).
