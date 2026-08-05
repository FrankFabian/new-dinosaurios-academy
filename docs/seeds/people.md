# People seed

`seed_people` creates local development students, guardians, and contact relationships for the people-management workflow.

Run it from the repository root:

```bash
pnpm --filter backend seed:people
```

Seeded coverage:

- 2 adult students with their own `student` user accounts.
- 2 minor students with only one primary guardian.
- 2 minor students with one primary guardian and one additional contact.

Primary guardians are configured with the default responsibilities required by the product:

- can pay
- receives notifications
- can authorize pickup

Additional contacts demonstrate configurable responsibility combinations, including emergency-only and pickup authorization.

All seeded user accounts use the password `Dinosaurios1!`.

The command is idempotent. It updates seeded people records by email or identity document and rebuilds contact relationships only for the seeded students.
