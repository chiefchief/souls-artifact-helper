import data from "#/lib/journeyResourceData.json";

const stages = data.stages as Record<string, number[]>;
const stageKeys = Object.keys(stages);

// The game displays the next stage, while idle rewards use the last cleared stage.
export function getLastClearedJourneyRates(chapterInput: string): number[] | null {
  const match = /^(\d+)-(\d+)$/.exec(chapterInput.trim());
  if (!match) return null;
  const key = `${Number(match[1])}-${Number(match[2])}`;
  const index = stageKeys.indexOf(key);
  return index > 0 ? stages[stageKeys[index - 1]] : null;
}
