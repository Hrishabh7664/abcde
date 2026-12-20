import type { Post } from "@campus/shared/src/feed";
export default function Flair({ author }: { author: Post["author"] }) {
  return (
    <strong>
      {author.name}
      {!author.anonymous &&
        author.badges.map((b) => <small key={b}> · {b}</small>)}
    </strong>
  );
}
