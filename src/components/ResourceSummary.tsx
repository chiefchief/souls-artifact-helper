export function ResourceSummary({ fromChests, total }: { fromChests: number; total: number }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
      <span className="text-souls-panel">
        From chests{" "}
        <strong className="ml-1 font-semibold text-souls-spirit">{fromChests.toLocaleString("en-US")}</strong>
      </span>
      <span className="rounded border border-souls-gold/30 bg-souls-gold/10 px-2 py-0.5 text-souls-panel">
        Total <strong className="ml-1 font-bold text-souls-gold">{total.toLocaleString("en-US")}</strong>
      </span>
    </div>
  );
}
