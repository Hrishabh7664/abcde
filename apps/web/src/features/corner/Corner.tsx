"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { z } from "zod";
import * as c from "@guild/shared/src/corner";
import { publicPost } from "@guild/shared/src/feed";
import Flair from "../../components/Flair";

async function request<T>(schema: z.ZodType<T>, path: string, body?: unknown) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw Error(
      res.status === 403
        ? "You don’t have permission for this action."
        : res.status === 400
          ? "Check the fields or refresh to see the latest status."
          : res.status === 429
            ? "Too many requests. Try again in a minute."
            : "Request failed. Try again.",
    );
  return schema.parse(await res.json());
}
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Please try again.";
type Thread = (id: string, added: () => void) => ReactNode;

function Ask({ done }: { done: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  return (
    <>
      <button className="solid" onClick={() => ref.current?.showModal()}>
        + Ask a question
      </button>
      <dialog ref={ref} aria-label="Ask a question">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            const input = c.create.safeParse({
              title: data.get("title"),
              body: data.get("body"),
              isAnonymous: data.has("anonymous"),
            });
            if (!input.success) {
              fail("Please include a title and details.");
              return;
            }
            wait(true);
            fail("");
            try {
              await request(c.question, "corner/questions", input.data);
              form.reset();
              ref.current?.close();
              done();
            } catch (e) {
              fail(message(e));
            } finally {
              wait(false);
            }
          }}
        >
          <h2>Ask a question</h2>
          <label>
            Title
            <input
              required
              name="title"
              maxLength={160}
              placeholder="What would you like to change?"
            />
          </label>
          <label>
            Details
            <textarea
              name="body"
              required
              rows={5}
              maxLength={5000}
              placeholder="Share the issue and how it affects students."
            />
          </label>
          <label>
            <input type="checkbox" name="anonymous" /> Post anonymously
          </label>
          <small>Visible to everyone at your college.</small>
          {error && <p role="alert">{error}</p>}
          <div className="line">
            <button type="button" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button className="solid" disabled={busy}>
              Publish question
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
function Ranking({ revision }: { revision: number }) {
  const [board, set] = useState<c.Board>(),
    [error, fail] = useState(false),
    [retry, reload] = useState(0);
  useEffect(() => {
    let current = true;
    fail(false);
    request(c.board, "corner/leaderboard")
      .then((data) => {
        if (current) set(data);
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [revision, retry]);
  return (
    <aside className="paper ranking" aria-label="Support leaderboard">
      <span className="kicker">Top 50 · College-wide</span>
      <h2>Most supported</h2>
      <small>Vote score + student comments</small>
      {error ? (
        <p role="alert">
          Ranking unavailable.{" "}
          <button onClick={() => reload(retry + 1)}>Retry</button>
        </p>
      ) : !board ? (
        <p role="status">Loading ranking…</p>
      ) : !board.data.length ? (
        <p>No questions yet.</p>
      ) : (
        <ol>
          {board.data.map((row) => (
            <li key={row.postId}>
              <span>{row.rank}</span>
              <div>
                {row.title}
                <small>{c.labels[row.status]}</small>
              </div>
              <strong>{row.support}</strong>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
function Note({
  question,
  rights,
  thread,
  changed,
}: {
  question: c.Question;
  rights: c.List;
  thread: Thread;
  changed: (q: c.Question) => void;
}) {
  const { post: p, status, responses } = question;
  const [comments, show] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const base = "corner/questions/" + p.id;
  const next = rights.canAdvance
    ? (c.advance[status] ?? (rights.canReopen ? "OPEN" : undefined))
    : undefined;
  async function update(work: () => Promise<c.Question>) {
    wait(true);
    fail("");
    try {
      changed(await work());
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <article className="paper note">
      <div className="line">
        <span className="stamp" data-status={status}>
          {c.labels[status]}
        </span>
        <small>{new Date(p.createdAt).toLocaleDateString()}</small>
      </div>
      <h3>{p.title}</h3>
      <p className="copy">{p.body}</p>
      <strong>{p.author.name}</strong>
      <Flair author={p.author} />
      <div className="line tools">
        <strong>
          ↑ {p.score} {p.score === 1 ? "vote" : "votes"}
        </strong>
        <button aria-expanded={comments} onClick={() => show(!comments)}>
          {p.commentCount} {p.commentCount === 1 ? "signature" : "signatures"}
        </button>
        <button
          className="solid"
          disabled={busy || p.myVote === 1}
          onClick={() =>
            update(async () => {
              const post = await request(
                publicPost,
                "posts/" + p.id + "/vote",
                { value: 1 },
              );
              show(true);
              return {
                ...question,
                post,
                support: post.score + post.commentCount,
              };
            })
          }
        >
          {p.myVote === 1 ? "✓ Supported" : "Add your signature"}
        </button>
      </div>
      {responses.map((r) => (
        <section key={r.id} className="official">
          <div className="line">
            <strong>{r.name}</strong>
            <Flair badges={r.badges} />
            <span>College representative</span>
            {r.isVerified && <b>✓ Verified</b>}
          </div>
          <p className="copy">{r.body}</p>
          <small>{new Date(r.createdAt).toLocaleString()}</small>
        </section>
      ))}
      {rights.canRespond && (
        <details>
          <summary>Official response</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const body = String(new FormData(form).get("body")).trim();
              if (!body) {
                fail("Enter a response.");
                return;
              }
              void update(async () => {
                const result = await request(c.question, base + "/respond", {
                  body,
                });
                form.reset();
                return result;
              });
            }}
          >
            <textarea
              aria-label="Response text"
              name="body"
              maxLength={5000}
              required
            />
            <button disabled={busy}>Post official response</button>
          </form>
        </details>
      )}
      {next && (
        <button
          disabled={busy}
          onClick={() =>
            update(() =>
              request(c.question, base + "/status", { status: next }),
            )
          }
        >
          {next === "OPEN" ? "Reopen question" : "Mark " + c.labels[next]}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <button onClick={() => show(!comments)} aria-expanded={comments}>
        {comments ? "Hide student comments" : "Student comments"}
      </button>
      {comments && (
        <section className="students">
          <b>Student comments</b>
          <small>
            {p.myVote === 1
              ? "Your vote is recorded. Add an optional comment below."
              : "Join the discussion."}
          </small>
          {thread(p.id, () =>
            changed({
              ...question,
              support: question.support + 1,
              post: { ...p, commentCount: p.commentCount + 1 },
            }),
          )}
        </section>
      )}
    </article>
  );
}
export default function Corner({ thread }: { thread: Thread }) {
  const [filter, choose] = useState<c.Status | "ALL">("ALL"),
    [sort, order] = useState("most_supported"),
    [cursor, more] = useState("");
  const [rows, set] = useState<c.List>(),
    [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [retry, reload] = useState(0),
    [revision, refresh] = useState(0);
  useEffect(() => {
    let current = true;
    wait(true);
    fail("");
    if (!cursor) set(undefined);
    const qs = new URLSearchParams({
      sort,
      ...(filter !== "ALL" ? { status: filter } : {}),
      ...(cursor ? { cursor } : {}),
    });
    request(c.list, "corner/questions?" + qs)
      .then((result) => {
        if (current)
          set((old) => ({
            ...result,
            data: cursor ? [...(old?.data ?? []), ...result.data] : result.data,
          }));
      })
      .catch((e) => {
        if (current) fail(message(e));
      })
      .finally(() => {
        if (current) wait(false);
      });
    return () => {
      current = false;
    };
  }, [cursor, filter, sort, retry]);
  function reset() {
    more("");
    reload((x) => x + 1);
  }
  function changed(q: c.Question) {
    set(
      (old) =>
        old && {
          ...old,
          data: old.data
            .map((item) => (item.post.id === q.post.id ? q : item))
            .filter((item) => filter === "ALL" || item.status === filter),
        },
    );
    refresh((x) => x + 1);
  }
  return (
    <section className="quad corner">
      <div className="line">
        <p>Ask the college. Support a question. Follow its progress.</p>
        <Ask
          done={() => {
            choose("ALL");
            order("recent");
            reset();
            refresh((x) => x + 1);
          }}
        />
      </div>
      <div className="line tabs">
        {(["ALL", ...c.status.options] as const).map((value) => (
          <button
            key={value}
            aria-pressed={filter === value}
            onClick={() => {
              choose(value);
              reset();
            }}
          >
            {value === "ALL" ? "All" : c.labels[value]}
          </button>
        ))}
        <select
          aria-label="Sort questions"
          value={sort}
          onChange={(e) => {
            order(e.target.value);
            reset();
          }}
        >
          <option value="most_supported">Most supported</option>
          <option value="recent">Recent</option>
        </select>
      </div>
      <div className="board-layout">
        <section className="notes">
          {error && (
            <p role="alert">
              {error}
              <button onClick={reset}>Retry</button>
            </p>
          )}
          {rows?.data.map((q) => (
            <Note
              key={q.post.id}
              question={q}
              rights={rows}
              thread={thread}
              changed={changed}
            />
          ))}
          {busy ? (
            <p role="status">Loading questions…</p>
          ) : rows?.nextCursor ? (
            <button onClick={() => more(rows.nextCursor!)}>
              More questions
            </button>
          ) : (
            !error &&
            !rows?.data.length && (
              <p className="paper">No questions here yet.</p>
            )
          )}
        </section>
        <Ranking revision={revision} />
      </div>
    </section>
  );
}
