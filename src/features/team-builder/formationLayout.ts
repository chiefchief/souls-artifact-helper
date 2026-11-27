import type { Matchup } from "./state";

const frontToBack = [
  [0, 1, 2],
  [3, 4],
  [5, 6, 7],
];
const backToFront = [...frontToBack].reverse();

export const emptyFormationSlots = {
  hero: `${import.meta.env.BASE_URL}formation/empty-hero.png`,
  pet: `${import.meta.env.BASE_URL}formation/empty-pet.png`,
};

export function formationRows(side: keyof Matchup): number[][] {
  return side === "enemy" ? backToFront : frontToBack;
}

export function formationPortraitUrl(unit: { imageUrl: string }): string {
  return unit.imageUrl.replace(/\/image\.png$/, "/formation.png");
}
