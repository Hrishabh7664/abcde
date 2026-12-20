import { useEffect, useState } from "react";
import { feed, ok, type Post } from "@campus/shared/src/feed";
import { removal, type Group } from "@campus/shared/src/communities";
import Composer from "./Composer";
import Card from "./Card";
import { message } from "./api";
export default function CommunityFeed({ group }: { group: Group }) {
  const [rows, set] = useState<Post[]>([]),
    [cursor, more] = useState(""),
    [next, page] = useState<string | null>(null);
  const [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [retry, reload] = useState(0),
    [saved, save] = useState(false);
  const path = "/api/communities/" + group.id + "/posts";
  useEffect(() => {
    let stale = false;
    wait(true);
    fail("");
    fetch(
      path +
        "?sort=new" +
        (cursor ? "&cursor=" + cursor : "") +
        (saved ? "&saved=1" : ""),
    )
      .then(async (res) => {
        if (!res.ok) throw Error("Community posts unavailable.");
        const data = feed.parse(await res.json());
        if (!stale) {
          set((old) => (cursor ? [...old, ...data.data] : data.data));
          page(data.nextCursor);
        }
      })
      .catch((e) => {
        if (!stale) fail(message(e));
      })
      .finally(() => {
        if (!stale) wait(false);
      });
    return () => {
      stale = true;
    };
  }, [path, cursor, retry, saved]);
  const remove = (id: string) => set((old) => old.filter((p) => p.id !== id));
  return (
    <>
      {!saved && (
        <Composer
          groups={[group]}
          fixed
          done={() => {
            more("");
            reload(retry + 1);
          }}
        />
      )}
      <div className="line tabs">
        {["Posts", "Saved"].map((label, i) => (
          <button
            key={label}
            aria-pressed={saved === !!i}
            onClick={() => {
              if (saved !== !!i) {
                set([]);
                more("");
                save(!!i);
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => reload(retry + 1)}>Retry</button>
        </p>
      )}
      {rows.map((p) => (
        <div key={p.id}>
          <Card
            initial={p}
            expanded={false}
            removed={() => {
              if (saved) remove(p.id);
            }}
          />
          {group.owner && (
            <details className="moderate">
              <summary>Remove post</summary>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = removal.safeParse({
                    postId: p.id,
                    reason: new FormData(e.currentTarget).get("reason"),
                  });
                  if (!data.success) {
                    fail("Enter a removal reason.");
                    return;
                  }
                  try {
                    const res = await fetch(path, {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(data.data),
                    });
                    if (!res.ok) throw Error("Could not remove the post.");
                    ok.parse(await res.json());
                    remove(p.id);
                    fail("");
                  } catch (e) {
                    fail(message(e));
                  }
                }}
              >
                <input
                  aria-label="Removal reason"
                  name="reason"
                  required
                  maxLength={200}
                />
                <button>Confirm removal</button>
              </form>
            </details>
          )}
        </div>
      ))}
      {busy ? (
        <p role="status">Loading posts…</p>
      ) : next ? (
        <button onClick={() => more(next)}>More posts</button>
      ) : (
        !error &&
        !rows.length && (
          <p>
            {saved
              ? "No saved posts here."
              : "No posts yet. Start the conversation."}
          </p>
        )
      )}
    </>
  );
}
