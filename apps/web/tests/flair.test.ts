import { it } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Flair from "../src/components/Flair";
it("Flair renders stored badges and leaves empty or anonymous attribution blank", () => {
  const badge = { key: "campus_elite", name: "Campus Elite", icon: "★" };
  assert.match(
    renderToStaticMarkup(createElement(Flair, { badges: [badge] })),
    /Campus Elite/,
  );
  assert.equal(renderToStaticMarkup(createElement(Flair, {})), "");
  assert.equal(
    renderToStaticMarkup(
      createElement(Flair, { author: { anonymous: true, name: "Anonymous" } }),
    ),
    "",
  );
});
