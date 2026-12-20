"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { secretNameResult } from "@guild/shared/src/anonymous";
export function useSecretChoice() {
  const [name, setName] = useState<string | null>(null),
    [choice, setChoice] = useState(false),
    [loading, wait] = useState(true),
    [error, fail] = useState(false);
  useEffect(() => {
    let current = true;
    fetch("/api/profile/secret-name")
      .then(async (res) => {
        if (!res.ok) throw Error();
        return secretNameResult.parse(await res.json());
      })
      .then((result) => {
        if (current) {
          setName(result.secretName);
          setChoice(!!result.secretName);
        }
      })
      .catch(() => {
        if (current) fail(true);
      })
      .finally(() => {
        if (current) wait(false);
      });
    return () => {
      current = false;
    };
  }, []);
  return { name, choice, setChoice, loading, error };
}
export function AnonymousChoice({
  state,
}: {
  state: ReturnType<typeof useSecretChoice>;
}) {
  if (state.loading)
    return <small role="status">Loading anonymous options…</small>;
  return (
    <fieldset className="anonymous-choice">
      <legend>Anonymous identity</legend>
      {state.name && (
        <label>
          <input
            type="radio"
            checked={state.choice}
            onChange={() => state.setChoice(true)}
          />{" "}
          Post with my secret name ({state.name})
        </label>
      )}
      <label>
        <input
          type="radio"
          checked={!state.choice}
          onChange={() => state.setChoice(false)}
        />{" "}
        Post as random anonymous
      </label>
      {!state.name && !state.error && (
        <Link href="/profile">Set a secret name in your profile</Link>
      )}
      {state.error && (
        <small>
          Secret-name options unavailable. You can still post randomly.
        </small>
      )}
    </fieldset>
  );
}
