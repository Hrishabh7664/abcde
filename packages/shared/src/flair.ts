import { z } from "zod";
export const flair = z.object({
  key: z.string(),
  name: z.string(),
  icon: z.string(),
});
export type Flair = z.infer<typeof flair>;
export const badges = [
  ["campus_elite", "Campus Elite", "Top 50 verified students", "★"],
  ["academic_excellence", "Academic Excellence", "Academic achievement", "✦"],
  [
    "community_contributor",
    "Community Contributor",
    "Community contributions",
    "◆",
  ],
  ["gaming_champion", "Gaming Champion", "Gaming achievement", "♜"],
  ["tournament_winner", "Tournament Winner", "Competition winner", "♛"],
  ["helpful_student", "Helpful Student", "Helpful contributions", "✚"],
].map(([key, name, description, icon]) => ({ key, name, description, icon }));
