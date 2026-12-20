import type { sections } from "@guild/shared/src/auth";
export const navigation = [
  ["profile", "Profile"],
  ["feed", "Feed"],
  ["communities", "Communities"],
  ["confessions", "Confessions"],
  ["corner", "College Corner"],
  ["tech-club", "Tech Club"],
  ["leaderboards", "Leaderboards"],
  ["gaming", "Gaming"],
  ["messages", "Messages"],
  ["discover", "Discover"],
] as const;
export const primaryMobile = [
  "profile",
  "feed",
  "communities",
  "gaming",
] as const;

export function sectionForPath(path: string): (typeof sections)[number] {
  const key = path.split("/")[1];
  switch (key) {
    case "c":
      return "communities";
    case "messages":
    case "discover":
    case "profile":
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
