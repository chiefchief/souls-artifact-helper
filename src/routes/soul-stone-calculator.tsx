import { createFileRoute } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  getNextSoulStoneUpgrade,
  getReachableLevelAfterSoulStoneUpgrade,
  getSoulStoneUpgradesFrom,
  MAX_SOUL_LINK_LEVEL,
  MIN_SOUL_LINK_LEVEL,
} from "#/lib/soulLinkUpgradeCosts";
import { findOptimalChestUsage, type ChestPlanMode } from "#/lib/soulStoneChestPlanning";
import { getLastClearedJourneyRates } from "#/lib/journeyRewards";
import {
  EMPTY_RESOURCE_INPUTS,
  RESOURCE_CHEST_HOURS,
  makeResourcePlans,
  planResourceChests,
  type ResourceInputs,
} from "#/lib/resourceChestPlan";
import { AppHeader } from "../components/AppHeader";
import { ResourceSummary } from "../components/ResourceSummary";
import { JourneyResourcePlanner } from "../components/JourneyResourcePlanner";

export const Route = createFileRoute("/soul-stone-calculator")({
  component: SoulStoneCalculatorPage,
});

type SoulStoneChest = {
  id: string;
  name: string;
  hours: number;
  imageUrl: string;
};
type ChestPlanItem = {
  chestId: string;
  chestName: string;
  chestImageUrl: string;
  chestHours: number;
  used: number;
  available: number;
  perChestValue: number;
  totalValue: number;
};
type ChestPlanResult = {
  items: ChestPlanItem[];
  addedSoulStones: number;
  finalSoulStones: number;
  overflowAfterRequirement: number;
  targetLevel: number;
  reachableLevel: number;
  totalUpgradeCost: number;
  nextUpgradeSummary: {
    totalRemainingValue: number;
    remainingChestValue: number;
    targetLevel: number | null;
    cost: number | null;
    missingSoulStones: number;
  } | null;
};
const RESOURCE_STORAGE_KEY = "souls_journey_resource_planner_v1";
const SOUL_STONE_CALC_STORAGE_KEY = "souls_soul_stone_calculator_v1";
const SOUL_STONE_CHAPTER_STORAGE_KEY = "souls_soul_stone_chapter_v1";
const SOUL_STONE_CURRENT_STORAGE_KEY = "souls_soul_stone_current_v1";
const SOUL_LINK_LEVEL_STORAGE_KEY = "souls_soul_link_level_v2";
const SOUL_STONE_HIDDEN_COEFFICIENT = 1.08475;
const MIN_CHAPTER = 1;
const MIN_LEVEL = 1;
const MIN_JOURNEY_LEVEL = 2;
const MAX_CHAPTER = 90;
const MAX_LEVEL = 60;
const soulStoneChests: SoulStoneChest[] = [
  {
    id: "chest-1h",
    name: "Soul Stone 1 Hour Chest",
    hours: 1,
    imageUrl: `${import.meta.env.BASE_URL}artifacts/soulStoneChests/soul-stone-chest-1h.png`,
  },
  {
    id: "chest-3h",
    name: "Soul Stone 3 Hour Chest",
    hours: 3,
    imageUrl: `${import.meta.env.BASE_URL}artifacts/soulStoneChests/soul-stone-chest-3h.png`,
  },
  {
    id: "chest-6h",
    name: "Soul Stone 6 Hour Chest",
    hours: 6,
    imageUrl: `${import.meta.env.BASE_URL}artifacts/soulStoneChests/soul-stone-chest-6h.png`,
  },
  {
    id: "chest-12h",
    name: "Soul Stone 12 Hour Chest",
    hours: 12,
    imageUrl: `${import.meta.env.BASE_URL}artifacts/soulStoneChests/soul-stone-chest-12h.png`,
  },
  {
    id: "chest-24h",
    name: "Soul Stone 24 Hour Chest",
    hours: 24,
    imageUrl: `${import.meta.env.BASE_URL}artifacts/soulStoneChests/soul-stone-chest-24h.png`,
  },
];

const materialChests: SoulStoneChest[] = RESOURCE_CHEST_HOURS.map((hours) => ({
  id: `materials-${hours}h`,
  name: `Hero Upgrade Materials ${hours} Hour Pack`,
  hours,
  imageUrl: `${import.meta.env.BASE_URL}artifacts/resourceChests/hero-materials.png`,
}));

function SoulStoneCalculatorPage() {
  const [resourceInputs, setResourceInputs] = useState<ResourceInputs>(EMPTY_RESOURCE_INPUTS);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [chapterInput, setChapterInput] = useState("");
  const [currentSoulStonesInput, setCurrentSoulStonesInput] = useState("");
  const [soulLinkLevelInput, setSoulLinkLevelInput] = useState("");
  const [isStorageHydrated, setIsStorageHydrated] = useState(false);
  const [planResult, setPlanResult] = useState<ChestPlanResult | null>(null);
  const [planMessage, setPlanMessage] = useState<string | null>(null);
  const [planMode, setPlanMode] = useState<ChestPlanMode>("min-overuse");

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const saved = window.localStorage.getItem(RESOURCE_STORAGE_KEY);
      if (saved) setResourceInputs({ ...EMPTY_RESOURCE_INPUTS, ...JSON.parse(saved) });
    } catch {
      /* Ignore malformed saved resources. */
    }

    const serialized = window.localStorage.getItem(SOUL_STONE_CALC_STORAGE_KEY);
    if (serialized) {
      try {
        const parsed = JSON.parse(serialized) as Record<string, unknown>;
        const normalized = Object.fromEntries(
          Object.entries(parsed)
            .map(([key, value]) => [key, Number(value)] as const)
            .filter(([, value]) => Number.isFinite(value) && value > 0),
        ) as Record<string, number>;
        setQuantities(normalized);
      } catch {
        // ignore malformed storage payload
      }
    }

    const storedChapter = window.localStorage.getItem(SOUL_STONE_CHAPTER_STORAGE_KEY);
    if (storedChapter) {
      setChapterInput(storedChapter);
    }

    const storedCurrent = window.localStorage.getItem(SOUL_STONE_CURRENT_STORAGE_KEY);
    const storedSoulLinkLevel = window.localStorage.getItem(SOUL_LINK_LEVEL_STORAGE_KEY);
    if (storedCurrent) {
      setCurrentSoulStonesInput(storedCurrent);
    }
    if (storedSoulLinkLevel) {
      setSoulLinkLevelInput(storedSoulLinkLevel);
    }

    setIsStorageHydrated(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    if (!isStorageHydrated) {
      return;
    }

    window.localStorage.setItem(SOUL_STONE_CALC_STORAGE_KEY, JSON.stringify(quantities));
  }, [isStorageHydrated, quantities]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    if (!isStorageHydrated) {
      return;
    }

    window.localStorage.setItem(SOUL_STONE_CHAPTER_STORAGE_KEY, chapterInput);
  }, [chapterInput, isStorageHydrated]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    if (!isStorageHydrated) {
      return;
    }

    window.localStorage.setItem(SOUL_STONE_CURRENT_STORAGE_KEY, currentSoulStonesInput);
  }, [currentSoulStonesInput, isStorageHydrated]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    if (!isStorageHydrated) {
      return;
    }

    window.localStorage.setItem(SOUL_LINK_LEVEL_STORAGE_KEY, soulLinkLevelInput);
  }, [isStorageHydrated, soulLinkLevelInput]);

  useEffect(() => {
    if (isStorageHydrated) window.localStorage.setItem(RESOURCE_STORAGE_KEY, JSON.stringify(resourceInputs));
  }, [isStorageHydrated, resourceInputs]);

  useEffect(() => {
    setPlanResult(null);
    setPlanMessage(null);
  }, [chapterInput, soulLinkLevelInput, currentSoulStonesInput, quantities, resourceInputs, planMode]);

  const chapterValidation = useMemo(() => validateChapterInput(chapterInput), [chapterInput]);
  const chapterIndex = useMemo(() => {
    if (!chapterValidation.valid || !chapterValidation.parsed) {
      return null;
    }

    return (
      getLastClearedJourneyRates(`${chapterValidation.parsed.chapter}-${chapterValidation.parsed.level}`)?.[2] ?? null
    );
  }, [chapterValidation]);

  const currentSoulStones = parseNonNegativeNumber(currentSoulStonesInput);
  const soulLinkLevelValidation = useMemo(() => validateSoulLinkLevel(soulLinkLevelInput), [soulLinkLevelInput]);
  const nextSoulStoneUpgrade = useMemo(
    () =>
      soulLinkLevelValidation.valid && soulLinkLevelValidation.level
        ? getNextSoulStoneUpgrade(soulLinkLevelValidation.level)
        : null,
    [soulLinkLevelValidation],
  );
  const totalPossibleFromAllChests = useMemo(() => {
    if (chapterIndex === null) {
      return null;
    }

    return [...soulStoneChests, ...materialChests].reduce((sum, chest) => {
      const quantity = quantities[chest.id] ?? 0;
      const perChest = Math.floor(chapterIndex * SOUL_STONE_HIDDEN_COEFFICIENT * chest.hours);
      return sum + quantity * perChest;
    }, 0);
  }, [chapterIndex, quantities]);

  function setQuantity(chestId: string, nextQuantity: number) {
    if (!Number.isFinite(nextQuantity) || nextQuantity < 0) {
      return;
    }

    const normalized = Math.floor(nextQuantity);
    setQuantities((current) => {
      const next = { ...current };
      if (normalized <= 0) {
        delete next[chestId];
      } else {
        next[chestId] = normalized;
      }
      return next;
    });
  }

  function resetQuantity(chestId: string) {
    setQuantities((current) => {
      const next = { ...current };
      delete next[chestId];
      return next;
    });
  }

  function resetAll() {
    setResourceInputs(EMPTY_RESOURCE_INPUTS);
    setQuantities({});
    setChapterInput("");
    setCurrentSoulStonesInput("");
    setSoulLinkLevelInput("");
    setPlanResult(null);
    setPlanMessage(null);
  }

  function calculateChestPlan(isMaximumUpgrade: boolean) {
    setPlanResult(null);

    if (!chapterValidation.valid || chapterIndex === null) {
      setPlanMessage("Enter a valid chapter first.");
      return;
    }

    if (currentSoulStones === null || !soulLinkLevelValidation.valid || !soulLinkLevelValidation.level) {
      setPlanMessage("Enter your current Soul Link level and soul stones.");
      return;
    }

    const upgrades = getSoulStoneUpgradesFrom(soulLinkLevelValidation.level);
    if (upgrades.length === 0) {
      setPlanMessage(`No more Soul Stones are needed through level ${MAX_SOUL_LINK_LEVEL}.`);
      return;
    }
    const allChests = [...soulStoneChests, ...materialChests];
    const chestsWithValues = allChests.map((chest) => ({
      ...chest,
      available: quantities[chest.id] ?? 0,
      value: Math.floor(chapterIndex * SOUL_STONE_HIDDEN_COEFFICIENT * chest.hours),
    }));
    const totalAvailableSoulStones = chestsWithValues.reduce((sum, chest) => sum + chest.available * chest.value, 0);
    const totalBudget = currentSoulStones + totalAvailableSoulStones;
    const selectedUpgrades = isMaximumUpgrade ? getMaximumAffordableUpgrades(upgrades, totalBudget) : [upgrades[0]];

    if (selectedUpgrades.length === 0) {
      setPlanMessage(
        `Not enough soul stones for the next upgrade to level ${upgrades[0].targetLevel}. Need ${upgrades[0].cost.toLocaleString("en-US")}.`,
      );
      return;
    }

    const totalUpgradeCost = selectedUpgrades.reduce((sum, upgrade) => sum + upgrade.cost, 0);
    const deficit = Math.max(totalUpgradeCost - currentSoulStones, 0);

    if (totalAvailableSoulStones < deficit) {
      setPlanMessage(
        `Not enough chests. Missing ${(deficit - totalAvailableSoulStones).toLocaleString("en-US")} soul stones.`,
      );
      return;
    }

    // Identical-duration packs and Soul Stone chests share one solver slot.
    // Use single-resource chests first when either gives the same Soul Stones.
    const merged = soulStoneChests.map((_, index) => ({
      value: chestsWithValues[index].value,
      available: chestsWithValues[index].available + chestsWithValues[index + soulStoneChests.length].available,
    }));
    const selected = deficit === 0 ? merged.map(() => 0) : findOptimalChestUsage(deficit, merged, planMode);
    if (!selected) {
      setPlanMessage("Could not find a valid chest combination for this target.");
      return;
    }
    const usedCounts = [
      ...selected.map((count, i) => Math.min(count, chestsWithValues[i].available)),
      ...selected.map((count, i) => Math.max(0, count - chestsWithValues[i].available)),
    ];

    // If tracked Gold or Magic Stone remains short after individual chests,
    // use remaining packs to cover as much of the shortage as possible.
    const rates = getLastClearedJourneyRates(chapterInput)!;
    const reachable = getReachableLevelAfterSoulStoneUpgrade(selectedUpgrades.at(-1)!.targetLevel);
    const firstPackHours = materialChests.reduce(
      (sum, chest, i) => sum + chest.hours * usedCounts[i + soulStoneChests.length],
      0,
    );
    const preliminary = makeResourcePlans(
      soulLinkLevelValidation.level,
      reachable,
      rates,
      resourceInputs,
      planMode,
      firstPackHours,
    );
    const extraHours = preliminary.reduce((max, plan, i) => {
      const tracked = resourceInputs[plan.resource].trim() !== "" || plan.counts.some(Boolean);
      return tracked ? Math.max(max, Math.ceil(plan.missing / (rates[i] * 60))) : max;
    }, 0);
    if (extraHours > 0) {
      const remainingPacks = materialChests.map(
        (_, i) => chestsWithValues[i + soulStoneChests.length].available - usedCounts[i + soulStoneChests.length],
      );
      const extra = planResourceChests(extraHours, 0, 1, remainingPacks, planMode);
      extra.used.forEach((count, i) => {
        usedCounts[i + soulStoneChests.length] += count;
      });
    }

    const items = chestsWithValues.map((chest, index) => {
      const used = usedCounts[index] ?? 0;
      const totalValue = used * chest.value;
      return {
        chestId: chest.id,
        chestName: chest.name,
        chestImageUrl: chest.imageUrl,
        chestHours: chest.hours,
        used,
        available: chest.available,
        perChestValue: chest.value,
        totalValue,
      };
    });

    const addedSoulStones = items.reduce((sum, item) => sum + item.totalValue, 0);
    const finalSoulStones = currentSoulStones + addedSoulStones - totalUpgradeCost;
    const overflowAfterRequirement = finalSoulStones;
    const reachableLevel = getReachableLevelAfterSoulStoneUpgrade(selectedUpgrades.at(-1)!.targetLevel);

    setPlanMessage(null);
    setPlanResult({
      items,
      addedSoulStones,
      finalSoulStones,
      overflowAfterRequirement,
      targetLevel: selectedUpgrades.at(-1)!.targetLevel,
      reachableLevel,
      totalUpgradeCost,
      nextUpgradeSummary: getNextUpgradeSummary(isMaximumUpgrade, reachableLevel, finalSoulStones, items),
    });
  }

  const resourcePlans = useMemo(() => {
    const rates = getLastClearedJourneyRates(chapterInput);
    const level = soulLinkLevelValidation.level;
    return planResult && rates && level !== undefined
      ? makeResourcePlans(
          level,
          planResult.reachableLevel,
          rates,
          resourceInputs,
          planMode,
          planResult.items
            .filter((item) => item.chestId.startsWith("materials-"))
            .reduce((sum, item) => sum + item.chestHours * item.used, 0),
        )
      : null;
  }, [planResult, chapterInput, soulLinkLevelValidation, resourceInputs, planMode]);

  function applyPlanResult() {
    if (!planResult) {
      return;
    }

    setQuantities((current) => {
      const next = { ...current };
      planResult.items.forEach((item) => {
        const currentQty = next[item.chestId] ?? 0;
        const updatedQty = Math.max(currentQty - item.used, 0);
        if (updatedQty <= 0) {
          delete next[item.chestId];
        } else {
          next[item.chestId] = updatedQty;
        }
      });
      return next;
    });

    if (resourcePlans) {
      setResourceInputs((current) => {
        const next = { ...current, chests: { ...current.chests } };
        resourcePlans.forEach((plan) => {
          RESOURCE_CHEST_HOURS.forEach((hours, index) => {
            const key = `${plan.resource}-${hours}`;
            const remaining = plan.counts[index] - plan.used[index];
            next.chests[key] = remaining > 0 ? String(remaining) : "";
          });
          if (current[plan.resource] !== "" || plan.used.some((count) => count > 0) || plan.packAdded > 0) {
            next[plan.resource] = String(plan.remaining);
          }
        });
        return next;
      });
    }
    setCurrentSoulStonesInput(String(planResult.overflowAfterRequirement));
    setSoulLinkLevelInput(String(planResult.reachableLevel));
    setPlanResult(null);
    setPlanMessage(`Plan applied. Level is now ${planResult.reachableLevel}; remaining soul stones were saved.`);
  }

  return (
    <main className="min-h-screen bg-souls-void text-souls-parchment">
      <section className="hero-shell min-h-screen py-4">
        <div className="mx-auto w-full max-w-7xl px-5 md:px-8">
          <AppHeader activePath="/soul-stone-calculator" />

          <section className="artifact-preview p-4 md:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-souls-spirit/20 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-souls-spirit">Calculator</p>
                <h1 className="mt-1 text-3xl font-black text-souls-parchment md:text-4xl">Soul Stone Calculator</h1>
              </div>
              <button
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded border border-souls-ember/30 px-3 py-1.5 text-sm font-medium text-souls-panel transition hover:border-souls-ember hover:bg-souls-ember hover:text-souls-void"
                onClick={resetAll}
                type="button"
              >
                <RotateCcw className="size-4" />
                Reset all
              </button>
            </div>

            <div className="mt-4 grid gap-3 rounded border border-souls-spirit/20 bg-souls-void/45 p-3 sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs uppercase tracking-[0.12em] text-souls-spirit">Current chapter</span>
                <input
                  className="min-h-9 w-full rounded border border-souls-spirit/25 bg-souls-void/65 px-3 text-sm text-souls-parchment outline-none placeholder:text-souls-panel/55 focus:border-souls-spirit"
                  onChange={(event) => setChapterInput(event.target.value)}
                  placeholder="81-30"
                  value={chapterInput}
                />
                <span
                  className={`text-xs ${chapterInput && !chapterValidation.valid ? "text-souls-ember" : "text-souls-panel"}`}
                >
                  {chapterInput && !chapterValidation.valid
                    ? chapterValidation.message
                    : `Chapter-level · ${MIN_CHAPTER}-${MIN_JOURNEY_LEVEL} to ${MAX_CHAPTER}-${MAX_LEVEL}`}
                </span>
              </label>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs uppercase tracking-[0.12em] text-souls-spirit">Current Soul Link level</span>
                <input
                  className="min-h-9 w-full rounded border border-souls-spirit/25 bg-souls-void/65 px-3 text-sm text-souls-parchment outline-none placeholder:text-souls-panel/55 focus:border-souls-spirit"
                  inputMode="numeric"
                  max={MAX_SOUL_LINK_LEVEL}
                  min={MIN_SOUL_LINK_LEVEL}
                  onChange={(event) => setSoulLinkLevelInput(event.target.value)}
                  placeholder="220"
                  type="number"
                  value={soulLinkLevelInput}
                />
                <span className={`text-xs ${soulLinkLevelValidation.valid ? "text-souls-panel" : "text-souls-ember"}`}>
                  {!soulLinkLevelValidation.valid ? (
                    soulLinkLevelValidation.message
                  ) : nextSoulStoneUpgrade ? (
                    <>
                      Next payment at level {nextSoulStoneUpgrade.targetLevel}:{" "}
                      <strong className="text-souls-gold">
                        {nextSoulStoneUpgrade.cost.toLocaleString("en-US")} stones
                      </strong>
                    </>
                  ) : (
                    `No further Soul Stones are needed through level ${MAX_SOUL_LINK_LEVEL}.`
                  )}
                </span>
              </label>
            </div>

            <section className="mt-4 rounded border border-souls-spirit/20 bg-souls-void/45 p-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-souls-parchment">Soul Stone chests</h2>
                    {totalPossibleFromAllChests === null ? (
                      <p className="mt-1 text-sm text-souls-panel">Set chapter</p>
                    ) : (
                      <ResourceSummary
                        fromChests={totalPossibleFromAllChests}
                        total={totalPossibleFromAllChests + (currentSoulStones ?? 0)}
                      />
                    )}
                  </div>
                  <label className="text-xs text-souls-panel">
                    Current Soul Stones
                    <input
                      className="mt-1 block min-h-9 w-36 rounded border border-souls-spirit/25 bg-souls-void/65 px-2 text-sm text-souls-parchment"
                      inputMode="numeric"
                      min="0"
                      onChange={(event) => setCurrentSoulStonesInput(event.target.value)}
                      placeholder="53421"
                      type="number"
                      value={currentSoulStonesInput}
                    />
                  </label>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {soulStoneChests.map((chest) => (
                    <SoulStoneChestCard
                      chest={chest}
                      key={chest.id}
                      onSetQuantity={setQuantity}
                      onResetQuantity={resetQuantity}
                      perChestSoulStones={
                        chapterIndex === null ? null : chapterIndex * SOUL_STONE_HIDDEN_COEFFICIENT * chest.hours
                      }
                      quantity={quantities[chest.id] ?? 0}
                    />
                  ))}
                </div>
              </div>

              <section className="mt-3 border-t border-souls-spirit/20 pt-3">
                <h2 className="text-base font-bold text-souls-parchment">Hero Upgrade Materials packs</h2>
                <p className="mt-1 text-xs text-souls-panel">
                  Each pack contains Soul Stones, Gold and Magic Stones; all resource totals include these packs.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {materialChests.map((chest) => (
                    <SoulStoneChestCard
                      key={chest.id}
                      additionalRates={getLastClearedJourneyRates(chapterInput)}
                      chest={chest}
                      onSetQuantity={setQuantity}
                      onResetQuantity={resetQuantity}
                      perChestSoulStones={
                        chapterIndex === null ? null : chapterIndex * SOUL_STONE_HIDDEN_COEFFICIENT * chest.hours
                      }
                      quantity={quantities[chest.id] ?? 0}
                    />
                  ))}
                </div>
              </section>
              <JourneyResourcePlanner
                chapter={chapterInput}
                inputs={resourceInputs}
                setInputs={setResourceInputs}
                packHours={materialChests.reduce((sum, chest) => sum + chest.hours * (quantities[chest.id] ?? 0), 0)}
              />
            </section>

            <div className="mt-4 rounded border border-souls-spirit/20 bg-souls-void/45 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className="rounded border border-souls-gold bg-souls-gold px-3 py-1.5 text-sm font-semibold text-souls-void transition hover:brightness-95"
                  onClick={() => calculateChestPlan(false)}
                  type="button"
                >
                  Plan next Soul Stone upgrade
                </button>
                <button
                  className="rounded border border-souls-spirit/55 bg-souls-spirit/15 px-3 py-1.5 text-sm font-semibold text-souls-parchment transition hover:border-souls-spirit hover:bg-souls-spirit/25"
                  onClick={() => calculateChestPlan(true)}
                  type="button"
                >
                  Plan maximum Soul Stone upgrades
                </button>
                <span className="hidden h-7 w-px bg-souls-spirit/20 sm:block" />
                <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-souls-spirit/20 bg-souls-void/55 px-2 py-1">
                  <span
                    className={`text-xs font-semibold ${
                      planMode === "min-overuse" ? "text-souls-parchment" : "text-souls-panel/65"
                    }`}
                  >
                    Min overuse
                  </span>
                  <button
                    aria-label="Toggle plan mode"
                    className={`relative h-5 w-10 rounded-full transition ${
                      planMode === "balanced" ? "bg-souls-gold/85" : "bg-souls-dusk/70"
                    }`}
                    onClick={() => setPlanMode((current) => (current === "balanced" ? "min-overuse" : "balanced"))}
                    type="button"
                  >
                    <span
                      className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-souls-panel transition-transform duration-200 ease-out ${
                        planMode === "balanced" ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                  <span className="sr-only">
                    {planMode === "balanced" ? "Balanced mode enabled" : "Min overuse mode enabled"}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      planMode === "balanced" ? "text-souls-parchment" : "text-souls-panel/65"
                    }`}
                  >
                    Balanced
                  </span>
                </label>
                {planMessage ? <span className="text-sm text-souls-ember">{planMessage}</span> : null}
              </div>

              {planResult ? (
                <div className="mt-3 space-y-2">
                  <div className="grid gap-3 lg:grid-cols-[minmax(240px,0.45fr)_minmax(0,1.55fr)]">
                    <section className="rounded border border-souls-gold/30 bg-souls-gold/5 p-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-souls-gold">Level result</p>
                      <div className="mt-2">
                        <StatCard label="Reachable level" value={planResult.reachableLevel.toLocaleString("en-US")} />
                      </div>
                    </section>
                    <section className="rounded border border-souls-spirit/20 bg-souls-void/30 p-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-souls-spirit">
                        Soul Stone summary
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        <StatCard
                          label="Total Soul Stones needed"
                          value={planResult.totalUpgradeCost.toLocaleString("en-US")}
                        />
                        <StatCard
                          label="Soul Stones from chests"
                          value={planResult.addedSoulStones.toLocaleString("en-US")}
                        />
                        <StatCard
                          label="Loose Soul Stones remaining"
                          value={planResult.finalSoulStones.toLocaleString("en-US")}
                        />
                      </div>
                    </section>
                  </div>
                  {planResult.nextUpgradeSummary ? (
                    <section className="rounded border border-souls-leaf/30 bg-souls-leaf/5 p-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-souls-leaf">
                        Next Soul Stone payment
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        <StatCard
                          label="Total value remaining"
                          value={planResult.nextUpgradeSummary.totalRemainingValue.toLocaleString("en-US")}
                        />
                        {planResult.nextUpgradeSummary.targetLevel !== null &&
                        planResult.nextUpgradeSummary.cost !== null ? (
                          <>
                            <StatCard
                              label={`Needed for level ${planResult.nextUpgradeSummary.targetLevel}`}
                              value={planResult.nextUpgradeSummary.cost.toLocaleString("en-US")}
                            />
                            <StatCard
                              label="Still missing"
                              value={planResult.nextUpgradeSummary.missingSoulStones.toLocaleString("en-US")}
                            />
                          </>
                        ) : (
                          <div className="rounded border border-souls-leaf/25 bg-souls-void/45 p-3 sm:col-span-2">
                            <p className="text-xs uppercase tracking-[0.12em] text-souls-leaf">Progress</p>
                            <p className="mt-1 text-2xl font-black text-souls-parchment">Maximum level reached</p>
                          </div>
                        )}
                      </div>
                      <p className="mt-2 text-xs text-souls-panel">
                        Total value remaining includes loose Soul Stones and{" "}
                        {planResult.nextUpgradeSummary.remainingChestValue.toLocaleString("en-US")} Soul Stones still
                        stored in unopened chests.
                      </p>
                    </section>
                  ) : null}
                  {resourcePlans && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {resourcePlans.map((plan) => (
                        <section
                          key={plan.resource}
                          className="rounded border border-souls-spirit/20 bg-souls-void/45 p-3"
                        >
                          <p className="font-bold text-souls-parchment">
                            {plan.resource === "gold" ? "Gold" : "Magic Stone"}
                          </p>
                          {resourceInputs[plan.resource] === "" && (
                            <p className="mt-1 text-xs text-souls-panel">Current amount not entered; counted as 0.</p>
                          )}
                          <p className="mt-1 text-sm text-souls-panel">
                            Required: {plan.cost.toLocaleString("en-US")} · Missing:{" "}
                            <strong className={plan.missing ? "text-souls-ember" : "text-souls-leaf"}>
                              {plan.missing.toLocaleString("en-US")}
                            </strong>
                          </p>
                          {plan.packAdded > 0 && (
                            <p className="mt-1 text-xs text-souls-spirit">
                              From materials packs: {plan.packAdded.toLocaleString("en-US")}
                            </p>
                          )}
                          {plan.used.some(Boolean) && (
                            <p className="mt-1 text-xs text-souls-panel">
                              From chests: {plan.added.toLocaleString("en-US")} · Remaining after upgrade:{" "}
                              {plan.remaining.toLocaleString("en-US")}
                            </p>
                          )}
                        </section>
                      ))}
                    </div>
                  )}
                  <div className="rounded border border-souls-spirit/18 bg-souls-void/45 p-2">
                    <p className="text-xs uppercase tracking-[0.12em] text-souls-spirit">Soul Stone chest usage plan</p>
                    <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
                      {planResult.items
                        .filter((item) => !item.chestId.startsWith("materials-"))
                        .map((item) => (
                          <ChestUsageCard
                            key={item.chestId}
                            imageUrl={item.chestImageUrl}
                            name={item.chestName}
                            hours={item.chestHours}
                            used={item.used}
                            available={item.available}
                            totalValue={item.totalValue}
                          />
                        ))}
                    </div>
                  </div>
                  {planResult.items.some((item) => item.chestId.startsWith("materials-") && item.available > 0) && (
                    <section className="rounded border border-souls-spirit/18 bg-souls-void/45 p-2">
                      <p className="text-xs uppercase tracking-[0.12em] text-souls-spirit">
                        Hero Upgrade Materials packs
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
                        {planResult.items
                          .filter((item) => item.chestId.startsWith("materials-"))
                          .map((item) => (
                            <ChestUsageCard
                              key={item.chestId}
                              imageUrl={item.chestImageUrl}
                              name={item.chestName}
                              hours={item.chestHours}
                              used={item.used}
                              available={item.available}
                              totalValue={item.totalValue}
                            />
                          ))}
                      </div>
                      <p className="mt-1 text-xs text-souls-panel">
                        Reward shown is Soul Stones; Gold and Magic Stones are included in their summaries.
                      </p>
                    </section>
                  )}
                  {resourcePlans?.map((plan) => {
                    const resourceName = plan.resource === "gold" ? "Gold" : "Magic Stone";
                    const imageName = plan.resource === "gold" ? "gold" : "magic-stone";
                    return (
                      <section
                        className="rounded border border-souls-spirit/18 bg-souls-void/45 p-2"
                        key={plan.resource}
                      >
                        <p className="text-xs uppercase tracking-[0.12em] text-souls-spirit">
                          {resourceName} chest usage plan
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
                          {RESOURCE_CHEST_HOURS.map((hours, index) => (
                            <ChestUsageCard
                              key={hours}
                              imageUrl={`${import.meta.env.BASE_URL}artifacts/resourceChests/${imageName}.png`}
                              name={`${resourceName} ${hours} Hour Chest`}
                              hours={hours}
                              used={plan.used[index]}
                              available={plan.counts[index]}
                              totalValue={plan.used[index] * plan.perHour * hours}
                            />
                          ))}
                        </div>
                      </section>
                    );
                  })}
                  <div className="rounded border border-souls-spirit/18 bg-souls-void/45 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        className="rounded border border-souls-leaf bg-souls-leaf px-3 py-1.5 text-sm font-semibold text-souls-void transition hover:brightness-95"
                        onClick={applyPlanResult}
                        type="button"
                      >
                        Apply this plan
                      </button>
                      <p className="text-sm text-souls-panel">
                        Subtracts the listed chests and updates the level and entered resource balances.
                        {resourcePlans?.some((plan) => plan.missing > 0) &&
                          " Missing resources are assumed to be obtained separately before upgrading."}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

function ChestUsageCard({
  imageUrl,
  name,
  hours,
  used,
  available,
  totalValue,
}: {
  imageUrl: string;
  name: string;
  hours: number;
  used: number;
  available: number;
  totalValue: number;
}) {
  return (
    <div className="min-w-0 rounded border border-souls-spirit/18 bg-souls-night p-2">
      <div className="flex items-center gap-2">
        <img alt={name} className="size-10 shrink-0 rounded object-contain" src={imageUrl} />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-souls-panel">{hours}h chest</p>
          <p className="mt-0.5 text-xs text-souls-panel">
            Open{" "}
            <strong className="text-sm font-black tabular-nums text-souls-gold">{used.toLocaleString("en-US")}</strong>{" "}
            <span className="text-souls-panel/75">/ {available.toLocaleString("en-US")}</span>
          </p>
        </div>
      </div>
      <p className="mt-1 border-t border-souls-spirit/15 pt-1 text-xs text-souls-panel">
        Reward{" "}
        <strong className="font-semibold tabular-nums text-souls-spirit">{totalValue.toLocaleString("en-US")}</strong>
      </p>
    </div>
  );
}

function getNextUpgradeSummary(
  isMaximumUpgrade: boolean,
  reachableLevel: number,
  looseSoulStones: number,
  items: ChestPlanItem[],
): ChestPlanResult["nextUpgradeSummary"] {
  if (!isMaximumUpgrade) {
    return null;
  }

  const remainingChestValue = items.reduce((sum, item) => sum + (item.available - item.used) * item.perChestValue, 0);
  const totalRemainingValue = looseSoulStones + remainingChestValue;
  const nextUpgrade = getNextSoulStoneUpgrade(reachableLevel);

  return {
    totalRemainingValue,
    remainingChestValue,
    targetLevel: nextUpgrade?.targetLevel ?? null,
    cost: nextUpgrade?.cost ?? null,
    missingSoulStones: nextUpgrade ? Math.max(nextUpgrade.cost - totalRemainingValue, 0) : 0,
  };
}

function parseNonNegativeNumber(input: string): number | null {
  const normalized = input.trim();
  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return Math.floor(parsed);
}

function validateSoulLinkLevel(input: string): { valid: boolean; message: string; level?: number } {
  const level = parseNonNegativeNumber(input);
  if (level === null) {
    return { valid: false, message: `Enter a Soul Link level from ${MIN_SOUL_LINK_LEVEL} to ${MAX_SOUL_LINK_LEVEL}.` };
  }
  if (level < MIN_SOUL_LINK_LEVEL || level > MAX_SOUL_LINK_LEVEL) {
    return {
      valid: false,
      message: `Soul Link level must be between ${MIN_SOUL_LINK_LEVEL} and ${MAX_SOUL_LINK_LEVEL}.`,
    };
  }
  return { valid: true, message: "ok", level };
}

function getMaximumAffordableUpgrades(upgrades: Array<{ targetLevel: number; cost: number }>, totalBudget: number) {
  const affordable: Array<{ targetLevel: number; cost: number }> = [];
  let spent = 0;

  for (const upgrade of upgrades) {
    if (spent + upgrade.cost > totalBudget) {
      break;
    }
    affordable.push(upgrade);
    spent += upgrade.cost;
  }

  return affordable;
}

function validateChapterInput(input: string): {
  valid: boolean;
  message: string;
  parsed?: { chapter: number; level: number };
} {
  const normalized = input.trim();
  if (!normalized) {
    return {
      valid: false,
      message: "Enter your current chapter in format chapter-level (example: 40-12).",
    };
  }

  const match = normalized.match(/^(\d+)-(\d+)$/);
  if (!match) {
    return {
      valid: false,
      message: "Invalid format. Use chapter-level, for example 40-12.",
    };
  }

  const chapter = Number(match[1]);
  const level = Number(match[2]);
  if (!Number.isInteger(chapter) || !Number.isInteger(level)) {
    return {
      valid: false,
      message: "Chapter and level must be integers.",
    };
  }

  if (level < MIN_LEVEL || level > MAX_LEVEL) {
    return {
      valid: false,
      message: `Level must be between ${MIN_LEVEL} and ${MAX_LEVEL}.`,
    };
  }

  const isBelowMin = chapter < MIN_CHAPTER || (chapter === MIN_CHAPTER && level < MIN_JOURNEY_LEVEL);
  const isAboveMax = chapter > MAX_CHAPTER || (chapter === MAX_CHAPTER && level > MAX_LEVEL);

  if (isBelowMin || isAboveMax) {
    return {
      valid: false,
      message: `Allowed range is ${MIN_CHAPTER}-${MIN_JOURNEY_LEVEL} to ${MAX_CHAPTER}-${MAX_LEVEL}.`,
    };
  }

  if (!getLastClearedJourneyRates(`${chapter}-${level}`)) {
    return { valid: false, message: "This Journey stage is not available." };
  }

  return {
    valid: true,
    message: "ok",
    parsed: { chapter, level },
  };
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-souls-spirit/20 bg-souls-void/45 p-3">
      <p className="text-xs uppercase tracking-[0.12em] text-souls-spirit">{label}</p>
      <p className="mt-1 text-2xl font-black text-souls-parchment">{value}</p>
    </div>
  );
}

function SoulStoneChestCard({
  chest,
  quantity,
  onSetQuantity,
  onResetQuantity,
  perChestSoulStones,
  additionalRates,
}: {
  chest: SoulStoneChest;
  quantity: number;
  onSetQuantity: (chestId: string, nextQuantity: number) => void;
  onResetQuantity: (chestId: string) => void;
  perChestSoulStones: number | null;
  additionalRates?: number[] | null;
}) {
  const quantityInput = quantity > 0 ? String(quantity) : "";

  return (
    <article className="flex min-w-0 flex-col rounded border border-souls-spirit/18 bg-souls-night p-2">
      <div className="flex items-center gap-2">
        <img alt={chest.name} className="aspect-square w-11 shrink-0 object-contain" src={chest.imageUrl} />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-souls-panel">{chest.hours}h chest</p>
          <p className="text-sm font-semibold tabular-nums text-souls-spirit">
            {perChestSoulStones === null
              ? "Set chapter"
              : `${Math.floor(perChestSoulStones).toLocaleString("en-US")} / chest`}
          </p>
        </div>
      </div>
      {additionalRates && (
        <p className="mt-1 text-xs leading-tight text-souls-panel">
          Gold: {(additionalRates[0] * 60 * chest.hours).toLocaleString("en-US")} · Magic:{" "}
          {(additionalRates[1] * 60 * chest.hours).toLocaleString("en-US")}
        </p>
      )}
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_1.75rem] gap-1">
        <input
          className="min-h-8 min-w-0 rounded border border-souls-spirit/20 bg-souls-void/65 px-2 text-[11px] text-souls-parchment outline-none placeholder:text-souls-panel/55 focus:border-souls-spirit"
          inputMode="numeric"
          min="0"
          onChange={(event) => {
            const nextRaw = event.target.value.trim();
            if (nextRaw === "") {
              onSetQuantity(chest.id, 0);
              return;
            }

            const parsedQuantity = Number(nextRaw);
            if (!Number.isFinite(parsedQuantity) || parsedQuantity < 0) {
              return;
            }

            onSetQuantity(chest.id, parsedQuantity);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              (event.currentTarget as HTMLInputElement).blur();
            }
          }}
          placeholder="Qty"
          type="number"
          value={quantityInput}
        />
        <button
          aria-label={`Reset ${chest.name}`}
          tabIndex={-1}
          className="grid size-7 shrink-0 place-items-center rounded border border-souls-spirit/20 bg-souls-void/65 text-souls-panel transition hover:border-souls-gold hover:text-souls-gold disabled:cursor-not-allowed disabled:opacity-35"
          disabled={quantity <= 0}
          onClick={() => onResetQuantity(chest.id)}
          type="button"
        >
          <RotateCcw className="size-3.5" />
        </button>
      </div>
    </article>
  );
}
