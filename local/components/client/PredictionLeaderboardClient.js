"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function PredictionLeaderboardClient({ matchId }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("Loading leaderboard...");

  async function load() {
    try {
      const response = await fetch(`/api/predictions/${matchId}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error || "Could not load leaderboard.");
        return;
      }
      setData(payload);
      setMessage("");
    } catch {
      setMessage("Could not reach leaderboard service.");
    }
  }

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, [matchId]);

  if (!data) {
    return <div className="rounded-lg bg-white p-6 font-black text-pitch shadow-sm">{message}</div>;
  }

  return (
    <div className="grid gap-6">
      <div className="motion-card rounded-lg bg-pitch p-5 text-white shadow-lift sm:p-6">
        <p className="text-sm font-black uppercase text-crease">Match Leaderboard</p>
        <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">{data.match.team1} vs {data.match.team2}</h1>
        <p className="mt-2 text-sm font-semibold text-white/70">{data.participantCount} participants - updates every few seconds</p>
        <Link href={`/predict/${matchId}`} className="shine-button tap-target mt-5 inline-flex rounded-md bg-crease px-4 py-2 text-sm font-black text-pitch">
          Open Predict Page
        </Link>
      </div>

      <section className="motion-card overflow-hidden rounded-lg border border-graphite/10 bg-white shadow-sm">
        {data.leaderboard?.length ? (
          <div className="divide-y divide-graphite/10">
            {data.leaderboard.map((entry) => {
              const active = data.user?.id === entry.userId;
              return (
                <article key={entry.userId} className={`grid gap-3 p-4 sm:grid-cols-[72px_1fr_110px_110px_110px] sm:items-center ${active ? "bg-crease/12" : ""}`}>
                  <div className="flex items-center gap-2">
                    <span className="grid h-11 w-11 place-items-center rounded-md bg-pitch text-sm font-black text-white">#{entry.rank}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-black text-pitch">{entry.name}</p>
                    <p className="text-xs font-bold uppercase text-graphite/45">{entry.answeredBalls} scored predictions</p>
                  </div>
                  <div className="rounded-md bg-floodlight p-3 sm:text-center">
                    <p className="text-xs font-black uppercase text-graphite/45">Points</p>
                    <p className="text-xl font-black text-turf">{entry.points}</p>
                  </div>
                  <div className="rounded-md bg-floodlight p-3 sm:text-center">
                    <p className="text-xs font-black uppercase text-graphite/45">Correct</p>
                    <p className="text-xl font-black text-pitch">{entry.correctGuesses}</p>
                  </div>
                  <div className="rounded-md bg-floodlight p-3 sm:text-center">
                    <p className="text-xs font-black uppercase text-graphite/45">Accuracy</p>
                    <p className="text-xl font-black text-scoreboard">{entry.accuracy}%</p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="p-8 text-center text-sm font-bold text-graphite/60">No predictions have been scored yet.</p>
        )}
      </section>
    </div>
  );
}
