import { describe, expect, it } from "vitest";
import { planResourceChests, resourceCostBetween } from "./resourceChestPlan";

describe("resource chest plans", () => {
  it("selects the least excess instead of using an unnecessary smaller chest", () => {
    expect(planResourceChests(7, 0, 1, [0, 0, 1, 1, 0])).toMatchObject({
      used: [0, 0, 0, 1, 0],
      added: 12,
      missing: 0,
      remaining: 5,
    });
  });
  it("keeps the largest possible unused combination", () => {
    expect(planResourceChests(37, 0, 1, [0, 0, 0, 1, 2])).toMatchObject({
      used: [0, 0, 0, 0, 2],
      added: 48,
      missing: 0,
    });
  });
  it("uses available chests and reports a remaining shortage", () => {
    expect(planResourceChests(100, 10, 2, [2, 1, 0, 0, 0])).toMatchObject({
      used: [2, 1, 0, 0, 0],
      added: 10,
      missing: 80,
      remaining: 0,
    });
  });
  it("sums costs for each level up to the target", () => {
    expect(resourceCostBetween(220, 221)).toEqual([1323000, 7548000]);
  });
});

describe("resource plan modes", () => {
  it("prefers fewer chests when the excess is equal", () => {
    expect(planResourceChests(24, 0, 1, [24, 8, 4, 2, 1]).used).toEqual([0, 0, 0, 0, 1]);
  });
  it("honors balanced mode for gold and magic stones", () => {
    const counts = [24, 8, 4, 2, 1];
    const plan = planResourceChests(24, 0, 1, counts, "balanced");
    expect(plan.used).not.toEqual([0, 0, 0, 0, 1]);
    expect(plan.added).toBe(24);
  });
});

describe("materials packs", () => {
  it("adds pack rewards to both resource budgets before choosing their chests", async () => {
    const { makeResourcePlans } = await import("./resourceChestPlan");
    const plans = makeResourcePlans(
      220,
      221,
      [1000, 2000, 1],
      { gold: "0", magic: "0", chests: {} },
      "min-overuse",
      24,
    );
    expect(plans[0].packAdded).toBe(1440000);
    expect(plans[0].remaining).toBe(117000);
    expect(plans[1].packAdded).toBe(2880000);
    expect(plans[1].missing).toBe(4668000);
  });
});
