"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import * as c from "@campus/shared/src/communities";
import { id } from "@campus/shared/src/feed";
async function request<T>(
  schema: z.ZodType<T>,
  path: string,
  method = "GET",
  body?: unknown,
) {
  const res = await fetch("/api/communities" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw Error(
      res.status === 404
        ? "This community is unavailable."
        : res.status === 429
          ? "Please wait a minute and try again."
          : "Could not complete your request. Please try again.",
    );
  return schema.parse(await res.json());
}
const message = (e: unknown) => (e instanceof Error ? e.message : "Try again.");
function Editor({
  group,
  done,
}: {
  group?: c.Group;
  done: (g: c.Group) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  return (
    <>
      <button className="solid" onClick={() => ref.current?.showModal()}>
        {group ? "Edit community" : "Create"}
      </button>
      <dialog
        aria-label={group ? "Edit community" : "Create community"}
        ref={ref}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            fail("");
            const input = (group ? c.editGroup : c.createGroup).safeParse(
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            if (!input.success) {
              fail(
                "Enter a name between 2 and 80 characters and a description up to 600 characters.",
              );
              return;
            }
            wait(true);
            try {
              const next = await request(
                c.group,
                group ? "/" + group.id : "",
                group ? "PATCH" : "POST",
                input.data,
              );
              ref.current?.close();
              done(next);
            } catch (e) {
              fail(message(e));
            } finally {
              wait(false);
            }
          }}
        >
          <h2>{group ? "Edit community" : "Create community"}</h2>
          <label>
            Community name
            <input
              name="name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={group?.name}
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              rows={4}
              maxLength={600}
              defaultValue={group?.description}
            />
          </label>
          {!group && (
            <label>
              Visibility
              <select name="visibility">
                <option value="PUBLIC">Public</option>
              </select>
              <small>
                Anyone at your college can join. Only members can read posts.
              </small>
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="line">
            <button type="button" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button className="solid" disabled={busy}>
              {group ? "Save changes" : "Create community"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
function count(g: c.Group) {
  return g.memberCount + " member" + (g.memberCount === 1 ? "" : "s");
}
export function Communities() {
  const router = useRouter();
  const [tab, choose] = useState("mine"),
    [cursor, more] = useState(""),
    [result, set] = useState<z.infer<typeof c.groups>>();
  const [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [retry, reload] = useState(0);
  useEffect(() => {
    let stale = false;
    wait(true);
    fail("");
    request(c.groups, "?tab=" + tab + (cursor ? "&cursor=" + cursor : ""))
      .then((r) => {
        if (!stale)
          set((old) => ({
            ...r,
            data: cursor ? [...(old?.data ?? []), ...r.data] : r.data,
          }));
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
  }, [tab, cursor, retry]);
  return (
    <section className="quad clubs">
      <div className="line tabs">
        {Object.entries({ mine: "My Communities", discover: "Discover" }).map(
          ([key, label]) => (
            <button
              key={key}
              aria-pressed={key === tab}
              onClick={() => {
                if (tab !== key) {
                  choose(key);
                  more("");
                  set(undefined);
                }
              }}
            >
              {label}
            </button>
          ),
        )}
        <Editor done={(g) => router.push("/c/" + g.slug)} />
      </div>
      <div className="club-grid">
        {result?.data.map((g) => (
          <Link className="paper club" href={"/c/" + g.slug} key={g.id}>
            <span className="kicker">
              {g.kind.toLowerCase()} · {count(g)}
            </span>
            <h3>{g.name}</h3>
            {g.description && <p>{g.description}</p>}
            <strong>{g.joined ? "Open community" : "Explore"} ↗</strong>
          </Link>
        ))}
      </div>
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => reload(retry + 1)}>Retry</button>
        </p>
      )}
      {busy ? (
        <p role="status">Loading communities…</p>
      ) : result?.nextCursor ? (
        <button onClick={() => more(result.nextCursor!)}>
          More communities
        </button>
      ) : (
        !error &&
        !result?.data.length && (
          <p>
            {tab === "mine"
              ? "Explore Discover to join a community."
              : "No new communities. Create one for your classmates."}
          </p>
        )
      )}
    </section>
  );
}
export function Community({
  slug,
  children,
}: {
  slug: string;
  children: (g: c.Group) => ReactNode;
}) {
  const [g, set] = useState<c.Group>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [retry, reload] = useState(0);
  useEffect(() => {
    let stale = false;
    fail("");
    if (!id.safeParse(slug).success) {
      fail("Invalid community address.");
      return;
    }
    request(c.group, "/" + slug)
      .then((row) => {
        if (!stale) set(row);
      })
      .catch((e) => {
        if (!stale) fail(message(e));
      });
    return () => {
      stale = true;
    };
  }, [slug, retry]);
  async function change(group: c.Group) {
    wait(true);
    fail("");
    try {
      set(
        await request(
          c.group,
          "/" + group.id + "/join",
          group.joined ? "DELETE" : "POST",
        ),
      );
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="quad clubs">
      <Link href="/communities">← Communities</Link>
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => reload(retry + 1)}>Retry</button>
        </p>
      )}
      {g ? (
        <>
          <div className="paper club-hero">
            <div className="kicker">
              {g.visibility.toLowerCase()} · {count(g)}
            </div>
            <h1>{g.name}</h1>
            <p>{g.description}</p>
            <div className="line">
              {g.isAutoJoin ? (
                <small>Joined through enrollment</small>
              ) : (
                g.visibility === "PUBLIC" &&
                g.kind === "PUBLIC" && (
                  <button
                    className="solid"
                    disabled={busy}
                    onClick={() => change(g)}
                  >
                    {g.joined ? "Leave" : "Join"}
                  </button>
                )
              )}
              {g.owner && <Editor group={g} done={set} />}
            </div>
          </div>
          {g.joined ? (
            children(g)
          ) : (
            <p className="paper">Join to see posts and take part.</p>
          )}
        </>
      ) : (
        !error && <p role="status">Loading community…</p>
      )}
    </section>
  );
}
