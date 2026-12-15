"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

function outcomeTone(outcome) {
  if (outcome === "wicket") return "border-red-500/30 bg-red-50 text-red-700";
  if (outcome === "four" || outcome === "six") return "border-crease/50 bg-crease/20 text-pitch";
  return "border-graphite/10 bg-white text-pitch";
}

function StatusPill({ status }) {
  const live = status === "open" || status === "live";
  const locked = status === "locked";
  const complete = status === "completed" || status === "scored";
  const className = live
    ? "bg-red-600 text-white pulse-live"
    : locked
      ? "bg-scoreboard text-white"
      : complete
        ? "bg-turf text-white"
        : "bg-crease text-pitch";

  return <span className={`rounded-md px-3 py-1 text-xs font-black uppercase ${className}`}>{status || "pending"}</span>;
}

export default function PredictionMatchClient({ matchId }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("Loading prediction match...");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);

  async function load({ quiet = false } = {}) {
    try {
      const response = await fetch(`/api/predictions/${matchId}`, { cache: "no-store" });
      const payload = await response.json();

      if (!response.ok) {
        setMessage(payload.error || "Could not load prediction match.");
        return;
      }

      setData(payload);
      setSelected(payload.userPick?.chosenOutcome || "");
      setMessage("");
    } catch {
      if (!quiet) {
        setMessage("Could not reach prediction service.");
      }
    }
  }

  useEffect(() => {
    let mounted = true;

    async function firstLoad() {
      if (mounted) {
        await load();
      }
    }

    firstLoad();
    const timer = window.setInterval(() => load({ quiet: true }), 5000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [matchId]);

  async function submitPrediction(outcome) {
    setBusy(true);
    setMessage("");
    setSelected(outcome);

    try {
      const response = await fetch(`/api/predictions/${matchId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome })
      });
      const payload = await response.json();

      if (!response.ok) {
        setMessage(payload.error || "Could not submit prediction.");
        await load({ quiet: true });
        return;
      }

      setData(payload);
      setSelected(payload.userPick?.chosenOutcome || outcome);
      setMessage("Prediction saved.");
    } catch {
      setMessage("Could not submit prediction.");
    } finally {
      setBusy(false);
    }
  }

  const topLeaderboard = useMemo(() => (data?.leaderboard || []).slice(0, 5), [data]);

  if (!data) {
    return <div className="rounded-lg bg-white p-6 font-black text-pitch shadow-sm">{message}</div>;
  }

  const currentBall = data.currentBall;
  const activeInnings = data.activeInnings;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr]">
      <section className="motion-card rounded-lg border border-graphite/10 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-black uppercase text-turf">{data.match.team1} vs {data.match.team2}</p>
            <h1 className="mt-2 text-3xl font-black leading-tight text-pitch sm:text-4xl">Predict the next ball</h1>
            <p className="mt-2 text-sm font-semibold leading-6 text-graphite/68">
              {activeInnings?.battingTeam || "Batting side"} - Innings {data.match.activeInningsNumber} - {data.participantCount} participants
            </p>
          </div>
          <StatusPill status={currentBall?.status || data.match.status} />
        </div>

        <div className="mt-6 rounded-lg bg-floodlight p-5">
          <p className="text-xs font-black uppercase text-graphite/45">Current Ball</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <p className="text-5xl font-black text-pitch">{currentBall?.label || "Done"}</p>
            <p className="text-sm font-black uppercase text-turf">
              {currentBall?.status === "open" ? "Predictions Open" : currentBall?.status === "locked" ? "Locked" : currentBall?.status === "scored" ? `Result: ${currentBall.actualOutcome}` : "Waiting"}
            </p>
          </div>
        </div>

        {!data.user ? (
          <div className="mt-5 rounded-lg border border-crease/35 bg-crease/15 p-4">
            <p className="text-sm font-black text-pitch">Login to submit your prediction.</p>
            <Link href={`/login?next=/predict/${matchId}`} className="shine-button tap-target mt-3 inline-flex rounded-md bg-pitch px-4 py-2 text-sm font-black text-white">
              Login
            </Link>
          </div>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {(data.outcomes || []).map((outcome) => (
            <button
              key={outcome.outcome}
              type="button"
              disabled={!data.canPredict || busy}
              onClick={() => submitPrediction(outcome.outcome)}
              className={`tap-target rounded-lg border px-4 py-4 text-left transition disabled:cursor-not-allowed disabled:opacity-55 ${selected === outcome.outcome ? "ring-4 ring-turf/20" : ""} ${outcomeTone(outcome.outcome)}`}
            >
              <span className="block text-lg font-black">{outcome.label}</span>
              <span className="mt-1 block text-xs font-black uppercase opacity-70">{outcome.points} points</span>
            </button>
          ))}
        </div>

        {message ? <p className="mt-5 rounded-md bg-floodlight px-4 py-3 text-sm font-black text-pitch">{message}</p> : null}

        <div className="mt-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-sm font-black uppercase text-turf">Live Split</p>
              <h2 className="mt-1 text-xl font-black text-pitch">Prediction distribution</h2>
            </div>
            <p className="text-sm font-bold text-graphite/55">{(data.distribution || []).reduce((sum, item) => sum + item.count, 0)} picks</p>
          </div>
          <div className="mt-4 grid gap-2">
            {(data.distribution || []).map((item) => (
              <div key={item.outcome} className="grid grid-cols-[72px_1fr_42px] items-center gap-3 text-sm font-bold">
                <span className="text-pitch">{item.shortLabel}</span>
                <span className="h-2 overflow-hidden rounded-full bg-graphite/10">
                  <span className="block h-full rounded-full bg-turf" style={{ width: `${item.percent}%` }} />
                </span>
                <span className="text-right text-graphite/70">{item.percent}%</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <aside className="grid gap-5">
        <section className="motion-card rounded-lg border border-graphite/10 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-black uppercase text-turf">Leaderboard</p>
              <h2 className="mt-1 text-xl font-black text-pitch">Top players</h2>
            </div>
            <Link href={`/leaderboard/${matchId}`} className="rounded-md bg-pitch px-3 py-2 text-xs font-black text-white">
              Full Board
            </Link>
          </div>
          <div className="mt-4 grid gap-2">
            {topLeaderboard.length ? topLeaderboard.map((entry) => (
              <div key={entry.userId} className="grid grid-cols-[44px_1fr_auto] items-center gap-3 rounded-md bg-floodlight px-3 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-md bg-pitch text-xs font-black text-white">#{entry.rank}</span>
                <div className="min-w-0">
                  <p className="truncate font-black text-pitch">{entry.name}</p>
                  <p className="text-xs font-bold text-graphite/55">{entry.correctGuesses} correct - {entry.accuracy}%</p>
                </div>
                <p className="font-black text-turf">{entry.points}</p>
              </div>
            )) : <p className="rounded-md bg-floodlight p-4 text-sm font-bold text-graphite/60">No leaderboard entries yet.</p>}
          </div>
        </section>

        <section className="motion-card rounded-lg border border-graphite/10 bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm font-black uppercase text-turf">Ball History</p>
          <div className="mt-4 grid gap-2">
            {(data.history || []).slice(-8).reverse().map((ball) => (
              <div key={ball.id} className="grid grid-cols-[54px_1fr_auto] items-center gap-3 rounded-md bg-floodlight px-3 py-3 text-sm">
                <span className="font-black text-pitch">{ball.label}</span>
                <span className="font-bold text-graphite/65">{ball.battingTeam}</span>
                <span className="font-black text-turf">{ball.actualOutcome || ball.status}</span>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
