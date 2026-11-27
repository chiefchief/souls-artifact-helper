import { heroImageUrl, type Hero } from "../../types";

export const tades: Hero = {
  id: "tades",
  name: "Tades",
  rarity: "epic",
  race: "undead",
  role: "dealer",
  attribute: "strength",
  imageUrl: heroImageUrl("undead", "tades"),
  skills: [
    {
      id: "tades_execution_blade",
      type: "active",
      name: "Execution Blade",
      description:
        "Attacks all enemies afflicted with the Tomb Brand debuff, dealing 150% of ATK as DMG with a 100% chance to remove 1 buff. (Attacks default target if no enemies are afflicted with Tomb Brand.)",
      tags: ["remove-enemy-buff"],
    },
    {
      id: "tades_curse_of_the_tomb",
      type: "passive",
      name: "Curse of the Tomb",
      description:
        "When hit by an Active Skill or a Normal Attack, inflicts the Tomb Brand debuff on the attacking enemy hero. ※ Tomb Brand reduces enemy Penetration by 30%. Only 1 stack of Tomb Brand can be applied, and it is removed when the target is hit by Tades.",
      tags: [],
    },
    {
      id: "tades_blade_revenant",
      type: "passive",
      name: "Blade Revenant",
      description: "Tades's Lifesteal increases as his HP decreases. (Lifesteal increases by 0,3% per 1% HP lost)",
      tags: ["increase-self-lifesteal"],
    },
    {
      id: "tades_brand_of_protection",
      type: "passive",
      name: "Brand of Protection",
      description:
        "Increases DEF of allied Strength-type heroes, including self, by 5% for each enemy afflicted with Tomb Brand.",
      tags: ["increase-allies-defense"],
    },
    {
      id: "tades_brand_manifestation",
      type: "awaken",
      name: "Brand Manifestation",
      description:
        "At the start of every 2 rounds, attacks enemy heroes afflicted with the Tomb Brand debuff, dealing 140% of ATK as DMG with a 30% chance to inflict Silence for 1 turn.",
      tags: ["silence"],
      statBonus: [{ stat: "crit_rate", value: 20 }],
    },
    {
      id: "tades_engraving",
      type: "engraving",
      name: "Tades's Engraving",
      description:
        "When an allied Strength-type hero is hit by an Active Skill or Normal Attack, has a 60% chance to inflict the Tomb Brand debuff on the attacking enemy hero if they do not have it.",
      tags: [],
    },
  ],
};
