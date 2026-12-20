"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import * as schema from "@guild/shared/src/profile";
import { branchNames } from "@guild/shared/src/branches";
import SecretName from "./SecretName";
import Flair from "../../components/Flair";
export default function Profile({
  userId,
  editing,
}: {
  userId?: string;
  editing: boolean;
}) {
  const [p, set] = useState<schema.Profile>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [edit, open] = useState(editing),
    [retry, reload] = useState(0);
  useEffect(() => {
    let active = true;
    fetch(
      "/api/profile" + (userId ? "?userId=" + encodeURIComponent(userId) : ""),
    )
      .then(async (r) => {
        if (!r.ok) throw Error("Profile unavailable");
        return schema.profile.parse(await r.json());
      })
      .then((row) => {
        if (active) set(row);
      })
      .catch(() => {
        if (active) fail("Profile unavailable");
      });
    return () => {
      active = false;
    };
  }, [userId, retry]);
  async function save(path: string, input: unknown) {
    wait(true);
    fail("");
    try {
      const r = await fetch("/api/profile" + path, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!r.ok) throw Error("Could not save. Check your inputs.");
      set(schema.profile.parse(await r.json()));
    } catch (e) {
      fail(e instanceof Error ? e.message : "Save failed");
    } finally {
      wait(false);
    }
  }
  if (!p)
    return error ? (
      <p role="alert">
        {error}
        <button
          onClick={() => {
            fail("");
            reload((n) => n + 1);
          }}
        >
          Retry
        </button>
      </p>
    ) : (
      <p role="status">Loading profile…</p>
    );
  return (
    <section className="quad profile-view">
      <div className="paper">
        <div className="line">
          {p.avatarUrl ? (
            <Image
              unoptimized
              src={p.avatarUrl}
              width={80}
              height={80}
              alt="Profile avatar"
            />
          ) : (
            <span className="initial">{p.fullName[0]}</span>
          )}
          <div>
            <h2>{p.fullName}</h2>
            <p>
              {branchNames[p.branch]} · Admission {p.admissionYear} · Year{" "}
              {p.academicYear ?? "—"} · Division {p.division}
            </p>
            <Flair badges={p.flairs} />
          </div>
        </div>
        {p.owner && (
          <button onClick={() => open(!edit)}>
            {edit ? "Close editing" : "Edit profile"}
          </button>
        )}
      </div>
      <div className="paper">
        <h3>Bio</h3>
        <p>{p.bio || "No bio yet."}</p>
        {p.owner && edit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void save("", {
                bio: d.get("bio"),
                avatarUrl: d.get("avatar") || null,
              });
            }}
          >
            <label>
              Bio
              <textarea name="bio" maxLength={500} defaultValue={p.bio ?? ""} />
            </label>
            <label>
              Avatar URL
              <input
                type="url"
                name="avatar"
                defaultValue={p.avatarUrl ?? ""}
              />
            </label>
            <button disabled={busy}>Save bio</button>
          </form>
        )}
      </div>
      <div className="paper">
        <h3>Academics</h3>
        {p.academic ? (
          <p>
            <strong>{p.academic.sgpa.toFixed(2)}</strong> ·{" "}
            {p.academic.verified ? "Verified" : "Self-reported"}
            {p.academic.semester ? " · Semester " + p.academic.semester : ""}
          </p>
        ) : (
          <p>{p.owner ? "No academic record" : "Not shown"}</p>
        )}
        {p.owner && edit && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                void save("/academic", {
                  sgpa: Number(d.get("sgpa")),
                  semester: d.get("semester")
                    ? Number(d.get("semester"))
                    : null,
                });
              }}
            >
              <label>
                SGPA
                <input
                  name="sgpa"
                  type="number"
                  min="0"
                  max="10"
                  step="0.01"
                  required
                  defaultValue={p.selfReport?.sgpa}
                />
              </label>
              <label>
                Semester
                <input
                  name="semester"
                  type="number"
                  min="1"
                  max="12"
                  defaultValue={p.selfReport?.semester ?? ""}
                />
              </label>
              <button disabled={busy}>Save SGPA</button>
            </form>
            <label>
              <input
                type="checkbox"
                checked={p.showSgpaOnProfile ?? false}
                disabled={busy}
                onChange={(e) =>
                  save("/privacy", { showSgpaOnProfile: e.target.checked })
                }
              />{" "}
              Show SGPA on profile
            </label>
          </>
        )}
      </div>
      {p.owner && edit && <SecretName initial={p.secretName ?? null} />}
      {error && <p role="alert">{error}</p>}
      <div className="paper">
        <h3>Activity stats</h3>
        <p>
          {p.stats.posts} posts · {p.stats.comments} comments · {p.stats.corner}{" "}
          corner questions · {p.stats.helpful} helpful marks
        </p>
      </div>
      <div className="paper">
        <h3>Recent activity</h3>
        {p.activity.length ? (
          p.activity.map((row) => (
            <div key={row.id}>
              <small>
                {row.kind.toLowerCase()} ·{" "}
                {new Date(row.createdAt).toLocaleDateString()}
              </small>
              <p className="copy">{row.body}</p>
            </div>
          ))
        ) : (
          <p>No visible activity.</p>
        )}
      </div>
    </section>
  );
}
