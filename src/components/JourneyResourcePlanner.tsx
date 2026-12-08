import { RotateCcw } from "lucide-react";
import { useMemo, type Dispatch, type SetStateAction } from "react";
import { RESOURCE_CHEST_HOURS as HOURS, type ResourceInputs } from "#/lib/resourceChestPlan";
import { getLastClearedJourneyRates } from "#/lib/journeyRewards";
import { ResourceSummary } from "./ResourceSummary";

const number = (value: string | undefined) => Math.max(0, Number(value) || 0);
const format = (value: number) => value.toLocaleString("en-US");

export function JourneyResourcePlanner({
  chapter,
  inputs,
  setInputs,
  packHours,
}: {
  chapter: string;
  inputs: ResourceInputs;
  packHours: number;
  setInputs: Dispatch<SetStateAction<ResourceInputs>>;
}) {
  const rates = getLastClearedJourneyRates(chapter);
  const budgets = useMemo(() => {
    if (!rates) return null;
    return (["gold", "magic"] as const).map((resource, index) => {
      const perHour = rates[index] * 60;
      const fromChests =
        packHours * perHour +
        HOURS.reduce(
          (sum, hours) => sum + Math.floor(number(inputs.chests[`${resource}-${hours}`])) * Math.floor(perHour * hours),
          0,
        );
      return { perHour, fromChests, total: Math.floor(number(inputs[resource])) + fromChests };
    });
  }, [rates, inputs, packHours]);
  const inputClass =
    "mt-1 block min-h-9 w-36 rounded border border-souls-spirit/25 bg-souls-void/65 px-2 text-sm text-souls-parchment";
  return (
    <>
      {!rates && <p className="mt-2 text-sm text-souls-ember">Enter a supported Journey chapter above.</p>}
      <div className="mt-3 grid gap-3">
        {(["gold", "magic"] as const).map((resource, index) => {
          const name = resource === "gold" ? "Gold" : "Magic Stone";
          return (
            <section className="min-w-0 border-t border-souls-spirit/20 pt-3" key={resource}>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-souls-parchment">{name} chests</h3>
                  {budgets && <ResourceSummary fromChests={budgets[index].fromChests} total={budgets[index].total} />}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="text-xs text-souls-panel">
                    Current {name}
                    <input
                      aria-label={`Current ${resource}`}
                      className={inputClass}
                      type="number"
                      min="0"
                      value={inputs[resource]}
                      onChange={(e) => setInputs((s) => ({ ...s, [resource]: e.target.value }))}
                    />
                  </label>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {HOURS.map((hours) => {
                  const key = `${resource}-${hours}`;
                  const quantity = Math.floor(number(inputs.chests[key]));
                  const chestName = `${name} ${hours} Hour Chest`;
                  return (
                    <article
                      className="flex min-w-0 flex-col rounded border border-souls-spirit/18 bg-souls-night p-2"
                      key={hours}
                    >
                      <div className="flex items-center gap-2">
                        <div className="relative aspect-square w-11 shrink-0 rounded bg-souls-void/45">
                          <img
                            alt={chestName}
                            className="h-full w-full object-contain"
                            src={`${import.meta.env.BASE_URL}artifacts/resourceChests/${resource === "gold" ? "gold" : "magic-stone"}.png`}
                          />
                          <span className="absolute bottom-0 right-0 rounded bg-souls-void/80 px-1 text-[10px] font-black text-souls-parchment">
                            {hours}H
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-souls-panel">{hours}h chest</p>
                          <p className="text-sm font-semibold tabular-nums text-souls-spirit">
                            {budgets ? `${format(Math.floor(budgets[index].perHour * hours))} / chest` : "Set chapter"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_1.75rem] gap-1">
                        <input
                          aria-label={`${resource} ${hours} hour chests`}
                          className="min-h-8 min-w-0 rounded border border-souls-spirit/20 bg-souls-void/65 px-2 text-[11px] text-souls-parchment outline-none placeholder:text-souls-panel/55 focus:border-souls-spirit"
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          placeholder="Qty"
                          value={inputs.chests[key] ?? ""}
                          onChange={(e) => {
                            const value = e.target.value;
                            if (value === "" || (Number.isInteger(Number(value)) && Number(value) >= 0))
                              setInputs((s) => ({ ...s, chests: { ...s.chests, [key]: value } }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                        />
                        <button
                          aria-label={`Reset ${chestName}`}
                          tabIndex={-1}
                          className="grid size-7 shrink-0 place-items-center rounded border border-souls-spirit/20 bg-souls-void/65 text-souls-panel transition hover:border-souls-gold hover:text-souls-gold disabled:cursor-not-allowed disabled:opacity-35"
                          disabled={!quantity}
                          type="button"
                          onClick={() => setInputs((s) => ({ ...s, chests: { ...s.chests, [key]: "" } }))}
                        >
                          <RotateCcw className="size-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
