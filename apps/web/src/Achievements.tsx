import { useQuery } from "@tanstack/react-query";
import { Award } from "lucide-react";
import { analytics } from "../../../packages/shared/analytics";
import { rewards } from "../../../packages/shared/learning";
import { db, result, owned, accountToken, type Props } from "./db";
import { Button } from "./components/ui/button";
export default function Achievements({
  data,
  run,
  busy,
  circlesOnly = false,
}: Props & { circlesOnly?: boolean }) {
  const { xp, level, badges } = rewards(data);
  const { current: streak, active } = analytics(data);
  const circle = useQuery({
    queryKey: ["circle", data.ownerId],
    retry: false,
    queryFn: async () => {
      const mine = await result(
        db()
          .from("study_circles")
          .select("owner_id,nickname,room,points")
          .eq("owner_id", data.ownerId)
          .maybeSingle<{
            owner_id: string;
            nickname: string;
            room: string;
            points: number;
          }>(),
      );
      if (mine) owned(mine, data.ownerId);
      await accountToken(data.ownerId);
      const ranks = mine
        ? ((await result(db().rpc("my_study_circle"))) as {
            nickname: string;
            points: number;
          }[])
        : [];
      await accountToken(data.ownerId);
      return { mine, ranks };
    },
  });
  const member = circle.data?.mine;
  async function publish(room: string, nickname: string) {
    const user = (await db().auth.getUser()).data.user;
    if (user?.id !== data.ownerId)
      throw Error("Your account changed. Sign in again.");
    await result(
      db()
        .from("study_circles")
        .upsert(
          { owner_id: user.id, room, nickname, points: xp },
          { onConflict: "owner_id" },
        ),
    );
    await circle.refetch();
  }
  return (
    <>
      {circlesOnly ? (
        <>
          <small>COMMUNITY</small>
          <h2>Study Circles</h2>
        </>
      ) : (
        <>
          <small>ACHIEVEMENTS</small>
          <h2>Your progress</h2>
          <div className="cards">
            <article>
              <small>LEVEL {level}</small>
              <h3>{xp} XP</h3>
              <progress max={100} value={xp % 100} />
              <p>{100 - (xp % 100)} XP to the next level</p>
            </article>
            <article>
              <small>STUDY STREAK</small>
              <h3>
                {streak} {streak === 1 ? "day" : "days"}
              </h3>
              <p>Learn on four of the last seven days · {active}/4</p>
              <progress max={4} value={Math.min(4, active)} />
            </article>
          </div>
          <details>
            <summary>How you earn points</summary>
            <p>
              Tutor turn +2 · completed task or study session +10 · quiz +5 and
              +3 per correct answer · review +2 or +5 if correct · saved Java
              challenge solved +20 · submitted mock +25. Reopening tasks removes
              their points.
            </p>
          </details>
          <h3>Badges</h3>
          <div className="cards">
            {badges.map(([name, earned]) => (
              <article key={name} className={earned ? "" : "opacity-60"}>
                <Award />
                <h3>{name}</h3>
                <p>{earned ? "Earned" : "Locked"}</p>
              </article>
            ))}
          </div>
        </>
      )}
      <h3>Friend leaderboard</h3>
      <p>
        Optional. Only your nickname and last shared XP appear to others with
        the invite code. Scores are self-reported.
      </p>
      {circle.isError ? (
        <p role="alert">
          Friend groups are unavailable. Check your connection or the database
          migration.
        </p>
      ) : circle.isPending ? (
        <p>Checking membership…</p>
      ) : member ? (
        <article className="mt-4">
          <small>PRIVATE GROUP</small>
          <details>
            <summary>Show invite code</summary>
            <code>{member.room}</code>
          </details>
          {circle.data?.ranks.map((x, i) => (
            <div className="row justify-between" key={x.nickname}>
              {i + 1}. {x.nickname}
              <strong>{x.points} XP</strong>
            </div>
          ))}
          <div className="flex gap-3">
            <Button
              disabled={busy}
              onClick={() => run(() => publish(member.room, member.nickname))}
            >
              Share current XP
            </Button>
            <Button
              secondary
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await result(
                    db()
                      .from("study_circles")
                      .delete()
                      .eq("owner_id", data.ownerId)
                      .eq("room", member.room),
                  );
                  await circle.refetch();
                })
              }
            >
              Leave group
            </Button>
          </div>
        </article>
      ) : (
        <form
          className="panel mt-4 grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              room = String(f.get("room")).trim(),
              nickname = String(f.get("nickname")).trim();
            run(() => publish(room || crypto.randomUUID(), nickname));
          }}
        >
          <label>
            Public nickname
            <input name="nickname" maxLength={32} required />
          </label>
          <label>
            Invite code · leave blank to create a group
            <input
              name="room"
              pattern="[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}"
            />
          </label>
          <Button disabled={busy}>Join or create and share XP</Button>
        </form>
      )}
    </>
  );
}
