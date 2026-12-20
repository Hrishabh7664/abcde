"use client";
import { useEffect, useState } from "react";
import Flair from "../../components/Flair";
import Markdown from "react-markdown";
import type { z } from "zod";
import * as schema from "@guild/shared/src/tech-club";
import { ok } from "@guild/shared/src/feed";
async function request<T>(
  shape: z.ZodType<T>,
  path = "",
  method = "GET",
  body?: unknown,
) {
  const result = await fetch("/api/tech-club/posts" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!result.ok)
    throw Error(
      result.status === 403
        ? "Maintainer access required."
        : "Request failed. Try again.",
    );
  return shape.parse(await result.json());
}
function Render({ body }: { body: string }) {
  return (
    <div className="markdown">
      <Markdown skipHtml disallowedElements={["img"]}>
        {body}
      </Markdown>
    </div>
  );
}
function Editor({
  post,
  done,
  cancel,
}: {
  post?: schema.Post;
  done: () => void;
  cancel?: () => void;
}) {
  const [title, setTitle] = useState(post?.title ?? ""),
    [body, setBody] = useState(post?.body ?? ""),
    [preview, setPreview] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className="paper"
      onSubmit={async (e) => {
        e.preventDefault();
        wait(true);
        fail("");
        try {
          await request(
            schema.post,
            post ? "/" + post.id : "",
            post ? "PATCH" : "POST",
            schema.create.parse({ title, body }),
          );
          if (!post) {
            setTitle("");
            setBody("");
            setPreview(false);
          }
          done();
        } catch (e) {
          fail(e instanceof Error ? e.message : "Save failed.");
        } finally {
          wait(false);
        }
      }}
    >
      <h3>{post ? "Edit post" : "Publish a technical note"}</h3>
      <label>
        Title
        <input
          required
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Markdown body
        <textarea
          required
          rows={7}
          maxLength={12000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share a project, tutorial, or announcement…"
        />
      </label>
      <div className="line">
        <button
          type="button"
          aria-pressed={preview}
          onClick={() => setPreview(!preview)}
        >
          Preview
        </button>
        {cancel && (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
        <button className="solid" disabled={busy}>
          {post ? "Save changes" : "Publish"}
        </button>
      </div>
      {preview && <Render body={body} />}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
function Note({
  post,
  canWrite,
  done,
}: {
  post: schema.Post;
  canWrite: boolean;
  done: () => void;
}) {
  const [editing, edit] = useState(false),
    [confirm, ask] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return editing ? (
    <Editor
      post={post}
      cancel={() => edit(false)}
      done={() => {
        edit(false);
        done();
      }}
    />
  ) : (
    <article className="paper tech-note">
      <small>
        {post.authorName} <Flair badges={post.badges} /> ·{" "}
        {new Date(post.createdAt).toLocaleString()}
      </small>
      <h3>{post.title}</h3>
      <Render body={post.body} />
      {canWrite && (
        <div className="line">
          <button onClick={() => edit(true)}>Edit</button>
          <button onClick={() => ask(true)}>Delete</button>
        </div>
      )}
      {confirm && (
        <div className="line">
          <span>Remove this post?</span>
          <button onClick={() => ask(false)}>Cancel</button>
          <button
            disabled={busy}
            onClick={async () => {
              wait(true);
              fail("");
              try {
                await request(ok, "/" + post.id, "DELETE");
                done();
              } catch (e) {
                fail(e instanceof Error ? e.message : "Delete failed.");
              } finally {
                wait(false);
              }
            }}
          >
            Confirm delete
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
export default function TechClub() {
  const [rows, setRows] = useState<z.infer<typeof schema.list>>(),
    [cursor, more] = useState(""),
    [revision, reload] = useState(0),
    [busy, wait] = useState(true),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    wait(true);
    fail("");
    request(schema.list, cursor ? "?cursor=" + cursor : "")
      .then((result) => {
        if (active)
          setRows((old) => ({
            ...result,
            data: cursor ? [...(old?.data ?? []), ...result.data] : result.data,
          }));
      })
      .catch((e) => {
        if (active)
          fail(e instanceof Error ? e.message : "Unable to load posts.");
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [cursor, revision]);
  function refresh() {
    more("");
    reload((n) => n + 1);
  }
  return (
    <section className="quad tech">
      {rows &&
        (rows.canWrite ? (
          <Editor done={refresh} />
        ) : (
          <p className="paper read-only">
            Read-only access · Maintainers publish technical updates here.
          </p>
        ))}
      {error && (
        <p role="alert">
          {error}
          <button onClick={refresh}>Retry</button>
        </p>
      )}
      {rows?.data.map((post) => (
        <Note
          key={post.id}
          post={post}
          canWrite={rows.canWrite}
          done={refresh}
        />
      ))}
      {busy ? (
        <p role="status">Loading technical notes…</p>
      ) : rows?.nextCursor ? (
        <button onClick={() => more(rows.nextCursor!)}>More posts</button>
      ) : (
        rows && !rows.data.length && <p>No technical notes yet.</p>
      )}
    </section>
  );
}
