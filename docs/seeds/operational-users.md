# Operational users seed

`seed_operational_users` creates local development users for the product user-management baseline.

Run it from the repository root:

```bash
pnpm --filter backend seed:users
```

Seeded users:

- `admin@example.com` with product role `admin`
- `staff@example.com` with product role `staff`
- `coach@example.com` with product role `coach`
- `coach.basketball@example.com` with product role `coach`
- `coach.volleyball@example.com` with product role `coach`
- `coach.merced@example.com` with product role `coach`
- `coach.marianistas@example.com` with product role `coach`
- `coach.sanagustin@example.com` with product role `coach`
- `coach.assistant@example.com` with product role `coach`

All users use the password `Dinosaurios1!`.

The command is idempotent. If a seed user already exists, it normalizes `username` and `email`, restores the expected role, reactivates the user, and resets the password for local development convenience.

This seed is for local and development environments only. It does not run automatically during migrations and must not be used as a production account-provisioning mechanism.
