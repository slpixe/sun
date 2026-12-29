import { expect, it } from "vitest";

// Temporary PR-only test. Remove after confirming that the failed check is visible.
it("reports an intentional CI failure to Factory", () => {
  expect("failing").toBe("passing");
});
