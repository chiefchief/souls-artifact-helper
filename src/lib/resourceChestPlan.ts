import data from "#/lib/journeyResourceData.json";
import { findOptimalChestUsage, type ChestPlanMode } from "#/lib/soulStoneChestPlanning";

export const RESOURCE_CHEST_HOURS = [1, 3, 6, 12, 24] as const;
export type ResourceInputs = { gold: string; magic: string; chests: Record<string, string> };
export const EMPTY_RESOURCE_INPUTS: ResourceInputs = { gold: "", magic: "", chests: {} };
const amount = (value: string | undefined) => Math.max(0, Math.floor(Number(value) || 0));

export function resourceCostBetween(from: number, to: number): [number, number] {
  const costs: [number, number] = [0, 0];
  for (let level = from; level < to; level++) {
    const cost = data.soulLinkCosts[level - 220];
    if (cost) {
      costs[0] += cost[0];
      costs[1] += cost[1];
    }
  }
  return costs;
}

export function planResourceChests(
  required: number,
  current: number,
  perHour: number,
  counts: number[],
  mode: ChestPlanMode = "min-overuse",
) {
  const deficit = Math.max(0, required - current);
  const total = counts.reduce((sum, count, i) => sum + amount(String(count)) * perHour * RESOURCE_CHEST_HOURS[i], 0);
  let used = counts.map(() => 0);
  if (deficit > total) {
    used = counts.map((count) => amount(String(count)));
  } else if (deficit > 0) {
    // Maximize the value left unopened without exceeding the surplus.
    // Each duration divides the next, so bounded descending selection is optimal.
    let spare = total - deficit;
    used = counts.map((count) => amount(String(count)));
    for (let i = RESOURCE_CHEST_HOURS.length - 1; i >= 0; i--) {
      const value = perHour * RESOURCE_CHEST_HOURS[i];
      const keep = Math.min(used[i], Math.floor(spare / value));
      used[i] -= keep;
      spare -= keep * value;
    }
  }

  if (deficit > 0 && deficit <= total) {
    const targetHours = used.reduce((sum, count, i) => sum + count * RESOURCE_CHEST_HOURS[i], 0);
    if (mode === "balanced") {
      used =
        findOptimalChestUsage(
          Math.ceil(deficit / perHour),
          RESOURCE_CHEST_HOURS.map((value, i) => ({ value, available: amount(String(counts[i])) })),
          "balanced",
        ) ?? used;
    } else {
      // Among plans with the same minimum value, prefer fewer chests.
      let remainingHours = targetHours;
      for (let i = RESOURCE_CHEST_HOURS.length - 1; i >= 0; i--) {
        used[i] = Math.min(amount(String(counts[i])), Math.floor(remainingHours / RESOURCE_CHEST_HOURS[i]));
        remainingHours -= used[i] * RESOURCE_CHEST_HOURS[i];
      }
    }
  }

  const added = used.reduce((sum, count, i) => sum + count * perHour * RESOURCE_CHEST_HOURS[i], 0);
  return {
    used,
    added,
    missing: Math.max(0, required - current - added),
    remaining: Math.max(0, current + added - required),
  };
}

export function makeResourcePlans(
  from: number,
  to: number,
  rates: number[],
  inputs: ResourceInputs,
  mode: ChestPlanMode = "min-overuse",
  packHours = 0,
) {
  const costs = resourceCostBetween(from, to);
  return (["gold", "magic"] as const).map((resource, index) => {
    const current = amount(inputs[resource]) + packHours * rates[index] * 60;
    const counts = RESOURCE_CHEST_HOURS.map((hours) => amount(inputs.chests[`${resource}-${hours}`]));
    return {
      resource,
      cost: costs[index],
      current,
      packAdded: packHours * rates[index] * 60,
      counts,
      perHour: rates[index] * 60,
      ...planResourceChests(costs[index], current, rates[index] * 60, counts, mode),
    };
  });
}
