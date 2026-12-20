import {
  AnonymousChoice,
  useSecretChoice,
} from "../../components/AnonymousChoice";
import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Flair from "../../components/Flair";
import Link from "next/link";
import { id, type Post } from "@guild/shared/src/feed";
import * as c from "@guild/shared/src/confessions";
async function request(path: string, body?: string, useSecretName = false) {
  const res = await fetch(
    "/api/confessions" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            c.input.parse({ body, isAnonymous: true, useSecretName }),
          ),
        }
      : {},
  );
  if (!res.ok) throw Error("Unavailable");
  return res.json();
}
export function Daily() {
  const [winner, set] = useState<Post | null>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    function refresh() {
      request("/top-today")
        .then((r) => {
          if (active) {
            set(c.post.nullable().parse(r));
            fail(false);
          }
        })
        .catch(() => {
          if (active) fail(true);
        });
    }
    refresh();
    window.addEventListener("confession-change", refresh);
    return () => {
      active = false;
      window.removeEventListener("confession-change", refresh);
    };
  }, []);
  return (
    <aside className="night-strip">
      <span className="kicker">Top confession of the day</span>
      {error ? (
        <small>Today’s highlight is unavailable.</small>
      ) : winner ? (
        <Link href={"/confessions?post=" + winner.id}>
          <strong>↑ {winner.score}</strong> {winner.body}
          <Flair badges={winner.author.anonymous ? [] : winner.author.badges} />
        </Link>
      ) : (
        <small>
          {winner === null
            ? "No confessions in the past 24 hours."
            : "Loading…"}
        </small>
      )}
    </aside>
  );
}
export default function Confessions({
  card,
}: {
  card: (p: Post, expanded: boolean) => ReactNode;
}) {
  const [sort, order] = useState("top"),
    [rows, set] = useState<Post[]>([]),
    [cursor, more] = useState(""),
    [next, page] = useState<string | null>(null),
    [retry, reload] = useState(0),
    [busy, wait] = useState(true),
    [posting, send] = useState(false),
    [error, fail] = useState("");
  const secret = useSecretChoice();
  const single = id.safeParse(useSearchParams().get("post")).data ?? "";
  useEffect(() => {
    let stale = false;
    wait(true);
    fail("");
    if (!cursor || single) set([]);
    request(
      single
        ? "/" + single
        : "?sort=" + sort + (cursor ? "&cursor=" + cursor : ""),
    )
      .then((raw) => {
        if (stale) return;
        const result = single
          ? { data: [c.post.parse(raw)], nextCursor: null }
          : c.list.parse(raw);
        set((old) =>
          cursor && !single ? [...old, ...result.data] : result.data,
        );
        page(result.nextCursor);
      })
      .catch(() => {
        if (!stale) fail("Could not load confessions.");
      })
      .finally(() => {
        if (!stale) wait(false);
      });
    return () => {
      stale = true;
    };
  }, [single, sort, cursor, retry]);
  function reset(value: string) {
    order(value);
    more("");
    reload((n) => n + 1);
  }
  return (
    <section className="quad">
      {single ? (
        <button
          onClick={() => {
            history.replaceState(null, "", "/confessions");
            reset(sort);
          }}
        >
          ← All confessions
        </button>
      ) : (
        <>
          <form
            className="paper"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const body = String(new FormData(form).get("body")).trim();
              if (!body) {
                fail("Write a confession before posting.");
                return;
              }
              send(true);
              try {
                c.post.parse(await request("", body, secret.choice));
                form.reset();
                reset("recent");
                window.dispatchEvent(new Event("confession-change"));
              } catch {
                fail("Could not publish. Your draft is still here.");
              } finally {
                send(false);
              }
            }}
          >
            <label>
              Share anonymously
              <textarea
                name="body"
                maxLength={5000}
                rows={4}
                placeholder="What’s on your mind?"
                required
              />
            </label>
            <div className="line">
              <small>
                Your alias stays the same in this thread. Moderators can check
                identity with a recorded reason.
              </small>
              <AnonymousChoice state={secret} />
              <button disabled={posting || secret.loading} className="solid">
                Post confession
              </button>
            </div>
          </form>
          <div className="line tabs">
            {["top", "recent"].map((v) => (
              <button
                key={v}
                aria-pressed={sort === v}
                onClick={() => reset(v)}
              >
                {v === "top" ? "Top" : "Recent"}
              </button>
            ))}
          </div>
        </>
      )}
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => reset(sort)}>Retry</button>
        </p>
      )}
      {rows.map((p) => card(p, !!single))}
      {busy ? (
        <p role="status">Loading confessions…</p>
      ) : next ? (
        <button onClick={() => more(next)}>More confessions</button>
      ) : (
        !error && !rows.length && <p>Be the first to share a confession.</p>
      )}
    </section>
  );
}
