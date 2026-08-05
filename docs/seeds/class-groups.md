# Class groups seed

`seed_class_groups` creates local development class groups with recurring schedules.

Run it from the repository root:

```bash
pnpm --filter backend seed:groups
```

The command is idempotent. It first ensures academic structure and operational users exist, then creates class groups across every seeded venue, discipline, and frequency.

Seeded coverage:

- 3 venues: Merced, Marianistas, San Agustin
- 2 disciplines: basketball and volleyball
- 3 frequencies for each venue and discipline: Monday/Wednesday/Friday, Tuesday/Thursday, Saturday
- 18 active groups and 36 active recurring schedules
- 1 inactive extra group with 2 recurring schedules to validate the status filter

Seeded coaches use password `Dinosaurios1!`:

- `coach.basketball@example.com`
- `coach.volleyball@example.com`
- `coach.merced@example.com`
- `coach.marianistas@example.com`
- `coach.sanagustin@example.com`
- `coach.assistant@example.com`
