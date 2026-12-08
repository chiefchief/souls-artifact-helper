import { describe, expect, it } from "vitest";
import { getLastClearedJourneyRates } from "./journeyRewards";

describe("Journey reward stage", () => {
  it("uses the last cleared stage for the displayed stage", () => {
    expect(getLastClearedJourneyRates("81-30")).toEqual([1513, 11922, 227]);
    expect(getLastClearedJourneyRates("81-31")).toEqual([1515, 11937, 227]);
  });
  it("handles chapter transitions and invalid stages", () => {
    expect(getLastClearedJourneyRates("40-1")).toEqual([627, 4467, 103]);
    expect(getLastClearedJourneyRates("1-2")).toEqual([20, 50, 10]);
    expect(getLastClearedJourneyRates("1-1")).toBeNull();
    expect(getLastClearedJourneyRates("81-99")).toBeNull();
  });
});
