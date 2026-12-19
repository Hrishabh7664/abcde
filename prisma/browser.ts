import { PrismaClient } from "@prisma/client";
import { defaultDomain } from "../packages/shared/src/auth";
async function prepare() {
  const url = process.env.TEST_DATABASE_URL;
  if (
    !url ||
    url !== process.env.DATABASE_URL ||
    new URL(url).searchParams.get("schema") !== "campushub_test"
  )
    throw Error("Invalid test database");
  const client = new PrismaClient({ datasourceUrl: url });
  try {
    await client.college.upsert({
      where: { emailDomain: defaultDomain },
      create: { name: "Synthetic", emailDomain: defaultDomain },
      update: {},
    });
  } finally {
    await client.$disconnect();
  }
}
prepare().catch(() => {
  console.error(
    "Could not prepare the browser test schema. Run pnpm run setup.",
  );
  process.exitCode = 1;
});
