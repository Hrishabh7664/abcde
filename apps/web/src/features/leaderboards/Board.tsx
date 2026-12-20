import Link from "next/link";
import Image from "next/image";
import Flair from "../../components/Flair";
import type { Row } from "@guild/shared/src/leaderboards";
import { branchNames, type Branch } from "@guild/shared/src/branches";
export type Tab = "academic" | "community" | "gaming";
function Identity({ row }: { row: Row }) {
  return (
    <div className="rank-identity">
      {row.avatarUrl ? (
        <Image unoptimized src={row.avatarUrl} width={44} height={44} alt="" />
      ) : (
        <span className="rank-avatar">{row.name[0]}</span>
      )}
      <div>
        <Link href={"/u/" + row.userId}>{row.name}</Link>
        <small>
          {branchNames[row.branch as Branch] ?? row.branch} · Year{" "}
          {row.year ?? "—"}
        </small>
        <Flair badges={row.badges} />
      </div>
    </div>
  );
}
function Value({ row, tab }: { row: Row; tab: Tab }) {
  return (
    <div className="rank-value">
      <strong>
        {row.value.toFixed(
          tab === "academic" ? 2 : tab === "community" ? 1 : 0,
        )}
      </strong>
      {tab === "academic" && !row.verified && (
        <small title="Not yet verified against college records">
          Self-reported
        </small>
      )}
    </div>
  );
}
export default function Board({
  tab,
  rows,
  error,
}: {
  tab: Tab;
  rows: Row[];
  error: boolean;
}) {
  return (
    <section className="quad rankings" data-board={tab}>
      <nav aria-label="Leaderboard tabs" className="line tabs">
        {(["academic", "gaming", "community"] as const).map((t) => (
          <Link
            href={"/leaderboards?tab=" + t}
            key={t}
            aria-current={t === tab ? "page" : undefined}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </Link>
        ))}
      </nav>
      {error ? (
        <p role="alert">
          Ranking unavailable.{" "}
          <Link href={"/leaderboards?tab=" + tab}>Retry</Link>
        </p>
      ) : !rows.length ? (
        <div className="paper">
          <p>
            {tab === "gaming"
              ? "No gaming data yet — play a game to appear here"
              : tab === "academic"
                ? "No academic records yet. Add your SGPA on your profile."
                : "No community scores yet."}
          </p>
          {tab === "academic" && <Link href="/profile">Edit profile</Link>}
        </div>
      ) : (
        <>
          <section className="podium" aria-label="Top three">
            {rows.slice(0, 3).map((row) => (
              <article className="paper" key={row.userId} data-rank={row.rank}>
                <span className="medal" aria-label={"Rank " + row.rank}>
                  {["◆", "◈", "◇"][row.rank - 1]} {row.rank}
                </span>
                <Identity row={row} />
                <Value row={row} tab={tab} />
              </article>
            ))}
          </section>
          <div className="paper rank-table">
            <table aria-label="Rankings">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>
                    {tab === "academic"
                      ? "SGPA"
                      : tab === "community"
                        ? "Score"
                        : "Wins"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(3).map((row) => (
                  <tr key={row.userId}>
                    <td>{row.rank}</td>
                    <td>
                      <Identity row={row} />
                    </td>
                    <td>
                      <Value row={row} tab={tab} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            Updated{" "}
            {new Date(rows[0].computedAt).toLocaleDateString("en-IN", {
              timeZone: "UTC",
            })}{" "}
            · Top {rows.length} students
          </small>
        </>
      )}
    </section>
  );
}
