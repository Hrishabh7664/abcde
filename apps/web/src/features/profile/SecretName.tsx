import { useState } from "react";
import { secretNameInput, secretNameResult } from "@guild/shared/src/anonymous";
export default function SecretName({ initial }: { initial: string | null }) {
  const [current, setCurrent] = useState(initial),
    [name, setName] = useState(initial ?? ""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [status, notify] = useState("");
  async function save(value: string | null) {
    const input = secretNameInput.safeParse({ secretName: value });
    if (!input.success) {
      fail("Use 3–20 letters, numbers or underscores.");
      return;
    }
    wait(true);
    fail("");
    notify("");
    try {
      const res = await fetch("/api/profile/secret-name", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      const data = await res.json();
      if (!res.ok)
        throw Error(
          data.error?.fieldErrors?.secretName?.[0] ?? "Could not save name.",
        );
      const { secretName } = secretNameResult.parse(data);
      setCurrent(secretName);
      setName(secretName ?? "");
      notify(secretName ? "Secret name saved." : "Secret name cleared.");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not save name.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="paper">
      <h3>Secret name</h3>
      <p>
        Choose a name to use when you post anonymously with your secret name.
        You can change it anytime. Existing posts keep the name they were posted
        with.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(name || null);
        }}
      >
        <label>
          Secret name
          <input
            aria-label="Secret name"
            maxLength={20}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="line">
          <button disabled={busy}>Save secret name</button>
          <button
            type="button"
            disabled={busy || !current}
            onClick={() => save(null)}
          >
            Clear secret name
          </button>
        </div>
      </form>
      {current ? (
        <p>
          When you choose post with secret name, your posts will appear as{" "}
          <strong>{current}</strong>.
        </p>
      ) : (
        <small>Random anonymous posting is available.</small>
      )}
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
    </div>
  );
}
