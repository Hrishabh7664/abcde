import { createElement, Fragment } from "react";
import type { Post } from "@guild/shared/src/feed";
import type { Flair as Badge } from "@guild/shared/src/flair";
// Authors are loaded with badges in the parent query. Rendering performs no fetches.
export default function Flair({
  author,
  badges,
}: {
  author?: Post["author"];
  badges?: Badge[];
}) {
  const list = author
    ? author.anonymous
      ? []
      : author.badges
    : (badges ?? []);
  if (!list.length) return null;
  return createElement(
    Fragment,
    null,
    list.map((b) =>
      createElement(
        "span",
        { className: "flair", key: b.key },
        b.icon + " " + b.name,
      ),
    ),
  );
}
