import { useEffect, useState } from "react";
import * as f from "@guild/shared/src/feed";
import Flair from "../../components/Flair";
import { api, message } from "./api";
function Branch({
  rows,
  parent = null,
  depth = 0,
  reply,
}: {
  rows: f.Reply[];
  parent?: string | null;
  depth?: number;
  reply: (row: f.Reply) => void;
}) {
  const children = rows.filter((c) => c.parentId === parent);
  if (!children.length) return null;
  const list = children.map((row) => (
    <div className="reply" key={row.id}>
      <strong>{row.author.name}</strong>
      <Flair author={row.author} />
      <p className="copy">{row.body}</p>
      <button onClick={() => reply(row)}>Reply</button>
      <Branch rows={rows} parent={row.id} depth={depth + 1} reply={reply} />
    </div>
  ));
  return depth >= 3 ? (
    <details>
      <summary>More replies</summary>
      {list}
    </details>
  ) : (
    <>{list}</>
  );
}
export default function Thread({
  path,
  anonymous = false,
  added,
}: {
  path: string;
  anonymous?: boolean;
  added: () => void;
}) {
  const [rows, set] = useState<f.Reply[]>([]),
    [parent, reply] = useState<f.Reply>(),
    [next, page] = useState<string | null>(null);
  const [error, fail] = useState(""),
    [busy, wait] = useState(true);
  async function load(cursor?: string | null) {
    wait(true);
    fail("");
    try {
      const data = await api(
        f.thread,
        path + (cursor ? "?cursor=" + cursor : ""),
      );
      set((old) =>
        Array.from(
          new Map(
            [...(cursor ? old : []), ...data.data].map((c) => [c.id, c]),
          ).values(),
        ),
      );
      page(data.nextCursor);
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, [path]);
  return (
    <section>
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => load()}>Reload</button>
        </p>
      )}
      {!rows.length && !busy && !error && (
        <small>Be the first to comment.</small>
      )}
      <Branch rows={rows} reply={reply} />
      {next && (
        <button disabled={busy} onClick={() => load(next)}>
          More comments
        </button>
      )}
      {busy && <p role="status">Loading…</p>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            data = new FormData(form);
          wait(true);
          fail("");
          try {
            const input = f.comment.parse({
              body: data.get("body"),
              parentId: parent?.id,
              isAnonymous: anonymous || data.has("anonymous"),
            });
            const row = await api(
              f.publicComment,
              path,
              input,
              "POST",
              anonymous ? "/api/confessions" : "/api/posts",
            );
            set((old) => [...old, row]);
            reply(undefined);
            form.reset();
            added();
          } catch (e) {
            fail(message(e));
          } finally {
            wait(false);
          }
        }}
      >
        {parent && (
          <button type="button" onClick={() => reply(undefined)}>
            Replying to {parent.author.name} · Cancel
          </button>
        )}
        <input
          aria-label="Comment"
          name="body"
          maxLength={2000}
          placeholder="Add to the discussion…"
          required
        />
        <div className="line">
          {anonymous ? (
            <small>Replying anonymously</small>
          ) : (
            <label>
              <input type="checkbox" name="anonymous" /> Anonymous
            </label>
          )}
          <button disabled={busy} className="solid">
            {parent ? "Send reply" : "Add comment"}
          </button>
        </div>
      </form>
    </section>
  );
}
