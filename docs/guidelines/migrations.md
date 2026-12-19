# Migration runbook

Use native PostgreSQL 16. Run `pnpm run setup` once and after pulling changes.
Keep campushub_dev and campushub_test in separate schemas. Never run dev,
seed or integration commands with production credentials.

## Author a change

1. Start from an up-to-date development schema and edit prisma/schema.prisma.
2. Run `pnpm prisma migrate dev --name <change> --create-only` against development.
   Use a role with shadow database privileges or set SHADOW_DATABASE_URL
   to an isolated, disposable database owned by the development role.
   Prisma resets the shadow database. Never reuse either application schema. Review SQL and stop on a reset prompt.
3. Add a rollback comment to the new SQL file covering data preservation and the
   forward repair. Apply with `pnpm prisma migrate dev`. Never edit applied or
   committed migrations.
4. Run `pnpm run setup` to deploy pending migrations to both schemas, then
   `pnpm test` and `pnpm test:e2e`. Submit the migration, schema and
   docs/data-model.md together.

## Breaking change checklist

- Add nullable columns first. Backfill and verify existing rows. Enforce NOT NULL
  in a second migration after every writer populates the field.
- Rename by adding a destination and copying values. Maintain both while versions
  overlap. Drop the old field in a later release after checking consumers.
- Get review and a recoverable backup before destructive changes. Check lock
  duration and run previous and next clients against the expanded schema.
- Every migration needs a rollback note. Reverse changes with a new reviewed
  migration. No manual production DDL or reset.

## Deploy and recover

CI migrates its disposable PostgreSQL service. The web service runs
`pnpm exec prisma migrate deploy` in the [Railway pre-deploy step](https://docs.railway.com/deployments/pre-deploy-command).
If migration fails, keep the prior app live, inspect the migration logs and
`pnpm exec prisma migrate status`, and repair through reviewed Prisma changes.
Do not blindly retry partially applied SQL. A Railway code rollback does not
undo database changes. Roll back code only to a version compatible with the
current schema. Otherwise deploy a forward repair first.
