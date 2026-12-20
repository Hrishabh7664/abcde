import { useState } from "react";
import Image from "next/image";
import * as f from "@guild/shared/src/feed";
import Flair from "../../components/Flair";
import Thread from "./Thread";
import { api, message } from "./api";
export default function Card({
  initial,
  expanded,
  removed,
}: {
  initial: f.Post;
  expanded: boolean;
  removed: () => void;
}) {
  const [p, set] = useState(initial),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [status, notify] = useState("");
  const [comments, show] = useState(expanded),
    [report, toggle] = useState(false),
    [choice, pick] = useState("");
  const path = "/" + p.id;
  async function update(
    route: string,
    input: unknown,
    optimistic?: f.Post,
    method = "POST",
  ) {
    wait(true);
    fail("");
    notify("");
    if (optimistic) set(optimistic);
    try {
      const next = await api(f.publicPost, path + route, input, method);
      set(next);
      if (p.type === "CONFESSION" && route === "/vote")
        window.dispatchEvent(new Event("confession-change"));
      if (method === "DELETE") removed();
    } catch (e) {
      set(p);
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  const total = p.options.reduce((sum, o) => sum + o.count, 0);
  const voted = p.options.some((o) => o.chosen);
  const share = () => {
    const url =
      location.origin +
      (p.type === "CONFESSION" ? "/confessions?post=" : "/feed?post=") +
      p.id;
    navigator.clipboard
      ?.writeText(url)
      .then(() => notify("Link copied"))
      .catch(() => notify(url));
    if (!navigator.clipboard) notify(url);
  };
  const arrow = (value: number) => (
    <button
      disabled={busy}
      aria-pressed={p.myVote === value}
      aria-label={value === 1 ? "Upvote" : "Downvote"}
      onClick={() =>
        update(
          "/vote",
          { value },
          { ...p, score: p.score + value - p.myVote, myVote: value },
        )
      }
    >
      {value === 1 ? "↑" : "↓"}
    </button>
  );
  return (
    <article className="paper">
      <div className="line">
        <strong>{p.author.name}</strong>
        <Flair author={p.author} />
        <small>{new Date(p.createdAt).toLocaleString()}</small>
        <small>
          {p.visibility.toLowerCase()} · {p.type.toLowerCase()}
        </small>
      </div>
      {p.title && <h3>{p.title}</h3>}
      {p.type === "LINK" ? (
        <a href={p.body} target="_blank" rel="noreferrer">
          {p.body}
        </a>
      ) : (
        <p className="copy">{p.body}</p>
      )}
      {p.image && (
        <Image
          unoptimized
          src={p.image}
          width={900}
          height={600}
          alt={p.body}
          onError={() => fail("Image unavailable. Refresh to renew the link.")}
        />
      )}
      {!!p.options.length && (
        <div className="poll">
          {p.options.map((o) => (
            <button
              key={o.id}
              disabled={busy || voted}
              aria-pressed={o.chosen || choice === o.id}
              onClick={() => pick(o.id)}
            >
              <span>
                {o.label} · {o.count}
              </span>
              <progress max={total || 1} value={o.count} />
            </button>
          ))}
          {voted ? (
            <small>Vote recorded</small>
          ) : (
            <button
              disabled={!choice || busy}
              onClick={() => update("/poll-vote", { optionId: choice })}
            >
              Vote
            </button>
          )}
        </div>
      )}
      <div className="line tools">
        {arrow(1)}
        <output aria-label="Score">{p.score}</output>
        {arrow(-1)}
        <button onClick={() => show(!comments)}>
          Comments ({p.commentCount})
        </button>
        <button onClick={share}>Share</button>
        <button
          disabled={busy}
          aria-pressed={p.bookmarked}
          onClick={() =>
            update(
              "/bookmark",
              undefined,
              { ...p, bookmarked: !p.bookmarked },
              p.bookmarked ? "DELETE" : "POST",
            )
          }
        >
          {p.bookmarked ? "Bookmarked" : "Bookmark"}
        </button>
        <button aria-expanded={report} onClick={() => toggle(!report)}>
          Report
        </button>
      </div>
      {report && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            fail("");
            const data = new FormData(e.currentTarget);
            try {
              await api(
                f.ok,
                path + "/report",
                f.report.parse({
                  reason: data.get("reason"),
                  note: data.get("note") || undefined,
                }),
              );
              toggle(false);
              notify("Report submitted");
            } catch (e) {
              fail(message(e));
            } finally {
              wait(false);
            }
          }}
        >
          <select aria-label="Reason" name="reason">
            <option>Spam</option>
            <option>Harassment</option>
            <option>Other</option>
          </select>
          <input
            name="note"
            aria-label="Report note"
            placeholder="Details (optional)"
            maxLength={500}
          />
          <button disabled={busy}>Submit report</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      {comments && (
        <Thread
          anonymous={p.type === "CONFESSION"}
          path={path + "/comments"}
          added={() => set((x) => ({ ...x, commentCount: x.commentCount + 1 }))}
        />
      )}
    </article>
  );
}
