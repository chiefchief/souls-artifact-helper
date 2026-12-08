import { it, expect } from "vitest";
import { planResourceChests } from "./resourceChestPlan";
it("handles large balanced inventories", () => {
  const result = planResourceChests(1100000000, 0, 90000, [4081, 423, 497, 320, 420], "balanced");
  expect(result.missing).toBe(0);
});
