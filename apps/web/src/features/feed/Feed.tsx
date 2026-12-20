"use client";
import { useEffect, useState } from "react";
import type { z } from "zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import * as f from "@campus/shared/src/feed";
import { api, message } from "./api";
import Composer from "./Composer";
import Card from "./Card";
export default function Feed() {
  const router = useRouter();
  const [result, setResult] = useState<z.infer<typeof f.feed>>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  const [sort, order] = useState("trending"),
    [scope, filter] = useState("college"),
    [search, setSearch] = useState(""),
    [saved, save] = useState(false),
    [refresh, reload] = useState(0),
    [cursor, more] = useState("");
  const [single, open] = useState("");
  useEffect(() => {
    open(
      f.id.safeParse(new URLSearchParams(location.search).get("post")).data ??
        "",
    );
  }, []);
  const query = new URLSearchParams({
    sort,
    scope,
    ...(search ? { q: search } : {}),
    ...(saved ? { saved: "1" } : {}),
    ...(cursor ? { cursor } : {}),
  }).toString();
  useEffect(() => {
    let stale = false;
    setError("");
    setBusy(true);
    if (!cursor) setResult(undefined);
    const load = single
      ? api(f.publicPost, "/" + f.id.parse(single)).then((p) => ({
          data: [p],
          nextCursor: null,
          people: [],
          communities: [],
        }))
      : api(f.feed, "?" + query);
    load
      .then((r) => {
        if (!stale)
          setResult((old) => ({
            ...r,
            data: cursor ? [...(old?.data ?? []), ...r.data] : r.data,
          }));
      })
      .catch((e) => {
        if (!stale) setError(message(e));
      })
      .finally(() => {
        if (!stale) setBusy(false);
      });
    return () => {
      stale = true;
    };
  }, [query, refresh, single, cursor]);
  function reset() {
    more("");
    reload((x) => x + 1);
  }
  return (
    <section className="quad">
      {single ? (
        <button
          onClick={() => {
            history.replaceState(null, "", "/feed");
            open("");
            reset();
          }}
        >
          ← All posts
        </button>
      ) : (
        <>
          <form
            className="line search"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(String(new FormData(e.currentTarget).get("q")).trim());
              reset();
            }}
          >
            <input
              name="q"
              type="search"
              maxLength={100}
              aria-label="Search campus"
              placeholder="Search posts, people and communities"
              onChange={(e) => {
                if (!e.target.value && search) {
                  setSearch("");
                  reset();
                }
              }}
            />
            <button>Search</button>
          </form>
          {search && result && (
            <div className="paper">
              <b>People</b>
              <div className="line">
                {result.people.map((p) => (
                  <Link key={p.id} href={"/u/" + p.id}>
                    {p.name}
                  </Link>
                ))}
                {!result.people.length && "No matches"}
              </div>
              <b>Communities</b>
              <div className="line">
                {result.communities
                  .filter((g) =>
                    g.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((g) => (
                    <Link key={g.id} href={"/c/" + g.slug}>
                      {g.name}
                    </Link>
                  ))}
                {!result.communities.some((g) =>
                  g.name.toLowerCase().includes(search.toLowerCase()),
                ) && "No matches"}
              </div>
            </div>
          )}
          {!search && !saved && (
            <Composer
              groups={result?.communities ?? []}
              done={(post) => {
                const g = result?.communities.find(
                  (g) => g.id === post.communityId,
                );
                if (g) {
                  router.push("/c/" + g.slug);
                  return;
                }
                order("new");
                filter("college");
                reset();
              }}
            />
          )}
          <div className="line tabs">
            {Object.entries({
              trending: "Trending",
              new: "Latest",
              top: "Top",
            }).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={sort === key}
                onClick={() => {
                  order(key);
                  reset();
                }}
              >
                {label}
              </button>
            ))}
            <button
              aria-pressed={saved}
              onClick={() => {
                save(!saved);
                reset();
              }}
            >
              Saved
            </button>
            <select
              aria-label="Scope"
              value={scope}
              onChange={(e) => {
                filter(e.target.value);
                reset();
              }}
            >
              {["College", "Branch", "Year", "Division"].map((s) => (
                <option key={s} value={s.toLowerCase()}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
      {error && (
        <p role="alert">
          {error} <button onClick={reset}>Retry</button>
        </p>
      )}
      {result?.data.map((p) => (
        <Card
          key={p.id}
          initial={p}
          expanded={!!single}
          removed={() => {
            if (saved) reset();
          }}
        />
      ))}
      {busy ? (
        <p role="status">Loading posts…</p>
      ) : result?.nextCursor ? (
        <button onClick={() => more(result.nextCursor!)}>More posts ↓</button>
      ) : result && !result.data.length ? (
        <div className="paper">
          {search
            ? "No posts match your search."
            : saved
              ? "Your saved posts will appear here."
              : "No posts yet. Start a conversation."}
        </div>
      ) : null}
    </section>
  );
}
