# Quizard (Nagad)

Quizard with Nagad Direct Debit payments and SMS (Reve) login codes, in place of bKash.

- `backend/`: Bun + Hono API. Nagad details in `backend/docs/20-nagad-direct-debit.md`.
- `frontend/`: Next.js site.

Secrets (Nagad keys, Reve keys, OTP hash secret, token encryption key, database password) live only in
environment files outside git. Never commit them.
