import { test } from "vitest";
import { assertHostedTestReadiness } from "../support/hosted-project";

test("OI-022 and OI-023 verify hosted Auth readiness for the isolated test project", async () => {
  await assertHostedTestReadiness();
}, 15_000);
