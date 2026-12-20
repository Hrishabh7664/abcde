import {
  AnonymousChoice,
  useSecretChoice,
} from "../../components/AnonymousChoice";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import * as f from "@guild/shared/src/feed";
import { api, message } from "./api";
const tabs = {
  TEXT: "Text",
  POLL: "Poll",
  QUESTION: "Question",
  LINK: "Link",
  IMAGE: "Image",
};
export default function Composer({
  groups,
  fixed = false,
  done,
}: {
  groups: z.infer<typeof f.feed>["communities"];
  fixed?: boolean;
  done: (p: f.Post) => void;
}) {
  const [count, setCount] = useState(2),
    [error, setError] = useState(""),
    [reading, setReading] = useState(false);
  const {
    register,
    setValue,
    watch,
    reset,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(f.createPost),
    defaultValues: {
      type: "TEXT",
      visibility: fixed ? "COMMUNITY" : "COLLEGE",
      isAnonymous: false,
    },
    shouldUnregister: true,
  });
  const secret = useSecretChoice();
  const anonymous = watch("isAnonymous");
  const type = watch("type") ?? "TEXT";
  const visibility = watch("visibility");
  const submit = handleSubmit(
    async (input) => {
      try {
        const p = await api(f.publicPost, "", {
          ...input,
          useSecretName: !!input.isAnonymous && secret.choice,
        });
        reset();
        setCount(2);
        setError("");
        done(p);
      } catch (e) {
        setError(message(e));
      }
    },
    () =>
      setError(
        "Check the post text and audience. Use distinct poll options, a complete URL or a supported image.",
      ),
  );
  return (
    <form className="paper" onSubmit={submit}>
      <input type="hidden" {...register("type")} />
      <div className="line tabs">
        {Object.entries(tabs).map(([k, label]) => (
          <button
            type="button"
            key={k}
            aria-pressed={type === k}
            disabled={reading}
            onClick={() => {
              setError("");
              setValue("type", k as f.Draft["type"]);
              setValue("image", undefined);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <input
        aria-label="Post title"
        placeholder="Title (optional)"
        maxLength={160}
        {...register("title", { setValueAs: (v) => v || undefined })}
      />
      <textarea
        aria-label="Post body"
        required
        rows={3}
        placeholder={
          type === "LINK"
            ? "https://…"
            : type === "QUESTION"
              ? "Ask your classmates…"
              : "What’s happening on campus?"
        }
        maxLength={5000}
        {...register("body")}
      />
      {type === "POLL" && (
        <>
          <div className="choices">
            {Array.from({ length: count }, (_, i) => (
              <input
                key={i}
                required
                maxLength={100}
                aria-label={"Option " + (i + 1)}
                placeholder={"Option " + (i + 1)}
                {...register(`options.${i}` as const)}
              />
            ))}
          </div>
          <div className="line">
            <button
              type="button"
              disabled={count === 8}
              onClick={() => setCount(count + 1)}
            >
              + Add option
            </button>
            <button
              type="button"
              disabled={count === 2}
              onClick={() => setCount(count - 1)}
            >
              Remove last
            </button>
          </div>
        </>
      )}
      {type === "IMAGE" && (
        <input
          disabled={reading}
          type="file"
          required
          aria-label="Pick image"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            setValue("image", undefined);
            if (!file || file.size > 5242880) {
              setError("Select a PNG, JPEG or WebP up to 5 MB.");
              return;
            }
            setReading(true);
            const reader = new FileReader();
            reader.onload = () => {
              setValue("image", String(reader.result));
              setError("");
            };
            reader.onerror = () => setError("Could not read that file.");
            reader.onloadend = () => setReading(false);
            reader.readAsDataURL(file);
          }}
        />
      )}
      <div className="line">
        {fixed ? (
          <>
            <input type="hidden" {...register("visibility")} />
            <input
              type="hidden"
              value={groups[0].id}
              {...register("communityId")}
            />
          </>
        ) : (
          <>
            <select aria-label="Audience" {...register("visibility")}>
              {f.visibility.options.map((v) => (
                <option
                  key={v}
                  value={v}
                  disabled={v === "COMMUNITY" && !groups.length}
                >
                  {v[0] + v.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
            {visibility === "COMMUNITY" && (
              <select aria-label="Community" {...register("communityId")}>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
        <label>
          <input type="checkbox" {...register("isAnonymous")} /> Anonymous
        </label>
        {anonymous && <AnonymousChoice state={secret} />}
        <button
          className="solid"
          disabled={reading || isSubmitting || (!!anonymous && secret.loading)}
        >
          {isSubmitting ? "Posting…" : "Post"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
