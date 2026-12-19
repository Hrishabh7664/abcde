import type { sections } from "@campus/shared/src/auth";
export const navigation = [
  ["feed", "Feed"],
  ["communities", "Communities"],
  ["messages", "Personal"],
  ["gaming", "Gaming"],
  ["confessions", "Confessions"],
  ["corner", "College Corner"],
  ["tech-club", "Tech Club"],
  ["leaderboards", "Leaderboards"],
  ["discover", "Discover"],
] as const;
export function sectionForPath(path: string): (typeof sections)[number] {
  const key = path.split("/")[1];
  switch (key) {
    case "c":
      return "communities";
    case "messages":
    case "discover":
    case "u":
      return "personal";
    case "communities":
    case "gaming":
    case "confessions":
    case "corner":
    case "tech-club":
    case "leaderboards":
      return key;
    default:
      return "feed";
  }
}
