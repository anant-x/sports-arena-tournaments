"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

function Panel({ children, className = "" }) {
  return <section className={`rounded-lg border border-white/10 bg-white/[0.075] p-4 shadow-2xl shadow-black/10 sm:p-5 ${className}`}>{children}</section>;
}

function Field({ label, value, onChange, type = "text", options, className = "" }) {
  return (
    <label className={`grid gap-2 text-xs font-black uppercase tracking-wide text-white/58 ${className}`}>
      {label}
      {options ? (
        <select value={value ?? ""} onChange={(event) => onChange(event.target.value)} className="w-full rounded-md border border-white/12 bg-white/10 px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-emerald-300">
          {options.map((option) => {
            const item = Array.isArray(option) ? { value: option[0], label: option[1] } : { value: option, label: option };
            return (
              <option key={item.value} value={item.value} className="bg-[#0b1711] text-white">
                {item.label}
              </option>
            );
          })}
        </select>
      ) : (
        <input value={value ?? ""} onChange={(event) => onChange(event.target.value)} type={type} className="w-full rounded-md border border-white/12 bg-white/10 px-3 py-2.5 text-sm font-semibold text-white outline-none placeholder:text-white/35 focus:border-emerald-300" />
      )}
    </label>
  );
}

function ActionButton({ children, onClick, busy, variant = "primary", type = "button", href }) {
  const palette =
    variant === "danger"
      ? "bg-red-500 text-white hover:bg-red-400"
      : variant === "muted"
        ? "border border-white/12 bg-white/8 text-white hover:bg-white/14"
        : "bg-emerald-300 text-[#0b1711] hover:bg-white";
  const className = `tap-target inline-flex items-center justify-center rounded-md px-3 py-2 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-55 ${palette}`;

  if (href) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} onClick={onClick} disabled={busy} className={className}>
      {busy ? "Working..." : children}
    </button>
  );
}

function StatusBadge({ status }) {
  const value = String(status || "pending").toLowerCase();
  const palette =
    value === "open" || value === "live"
      ? "bg-emerald-400/16 text-emerald-100 ring-emerald-300/20"
      : value === "locked"
        ? "bg-amber-400/16 text-amber-100 ring-amber-300/20"
        : value === "completed" || value === "scored"
          ? "bg-sky-400/16 text-sky-100 ring-sky-300/20"
          : value === "cancelled"
            ? "bg-red-400/16 text-red-100 ring-red-300/20"
            : "bg-white/10 text-white/70 ring-white/15";

  return <span className={`rounded-md px-2 py-1 text-xs font-black uppercase ring-1 ${palette}`}>{status || "pending"}</span>;
}

function EmptyState({ children }) {
  return <div className="rounded-lg border border-dashed border-white/12 bg-white/[0.045] p-6 text-center text-sm font-bold text-white/58">{children}</div>;
}

function ballTitle(ball) {
  if (!ball) {
    return "No ball selected";
  }

  return `Over ${ball.label}`;
}

export default function AdminPredictionManager() {
  const [setup, setSetup] = useState(null);
  const [state, setState] = useState(null);
  const [selectedMatchId, setSelectedMatchId] = useState("");
  const [selectedFixtureId, setSelectedFixtureId] = useState("");
  const [oversLimit, setOversLimit] = useState(10);
  const [scoreOutcome, setScoreOutcome] = useState("dot");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("Loading prediction controls...");

  const enabledMatches = setup?.predictionMatches || [];
  const fixtures = setup?.fixtures || [];
  const outcomes = setup?.outcomes || [];

  const selectedFixture = useMemo(
    () => fixtures.find((fixture) => fixture.id === selectedFixtureId) || fixtures.find((fixture) => !fixture.predictionEnabled) || fixtures[0],
    [fixtures, selectedFixtureId]
  );

  async function loadSetup(nextSelectedMatchId = selectedMatchId) {
    try {
      const response = await fetch("/api/admin/predictions", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));

      if (response.status === 401) {
        window.location.href = "/admin/login";
        return;
      }

      if (!response.ok) {
        throw new Error(payload.error || "Could not load prediction setup.");
      }

      setSetup(payload);
      const nextId = nextSelectedMatchId || payload.predictionMatches?.[0]?.id || "";
      setSelectedMatchId(nextId);
      setSelectedFixtureId((current) => current || payload.fixtures?.find((fixture) => !fixture.predictionEnabled)?.id || payload.fixtures?.[0]?.id || "");
      setMessage(payload.predictionMatches?.length ? "" : "No prediction matches are enabled yet. Choose a cricket fixture below to start.");

      if (nextId) {
        await loadState(nextId, false);
      } else {
        setState(null);
      }
    } catch (error) {
      setMessage(error.message || "Could not load prediction setup.");
    }
  }

  async function loadState(matchId = selectedMatchId, showMessage = true) {
    if (!matchId) {
      setState(null);
      return;
    }

    try {
      const response = await fetch(`/api/admin/predictions/${matchId}`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));

      if (response.status === 401) {
        window.location.href = "/admin/login";
        return;
      }

      if (!response.ok) {
        throw new Error(payload.error || "Could not load prediction match.");
      }

      setState(payload);
      if (showMessage) {
        setMessage("Prediction match refreshed.");
      }
    } catch (error) {
      setMessage(error.message || "Could not load prediction match.");
    }
  }

  useEffect(() => {
    loadSetup();
  }, []);

  useEffect(() => {
    if (outcomes.length && !outcomes.some((outcome) => outcome.outcome === scoreOutcome)) {
      setScoreOutcome(outcomes[0].outcome);
    }
  }, [outcomes, scoreOutcome]);

  async function createMatch() {
    if (!selectedFixture) {
      setMessage("Choose a cricket fixture first.");
      return;
    }

    setBusy("create");
    setMessage("");

    try {
      const response = await fetch("/api/admin/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tournamentSlug: selectedFixture.tournamentSlug,
          sourceMatchId: selectedFixture.sourceMatchId,
          team1: selectedFixture.team1,
          team2: selectedFixture.team2,
          predictionOversLimit: oversLimit,
          status: "live"
        })
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(payload.error || "Could not enable predictions.");
      }

      setState(payload);
      setSelectedMatchId(payload.match?.id || selectedFixture.id);
      await loadSetup(payload.match?.id || selectedFixture.id);
      setMessage("Prediction room enabled. Open the first ball when players are ready.");
    } catch (error) {
      setMessage(error.message || "Could not enable predictions.");
    } finally {
      setBusy("");
    }
  }

  async function runMatchAction(action, payload = {}, success = "Prediction match updated.") {
    if (!selectedMatchId) {
      setMessage("Select a prediction match first.");
      return;
    }

    setBusy(action);
    setMessage("");

    try {
      const response = await fetch(`/api/admin/predictions/${selectedMatchId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload })
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || "Could not update prediction match.");
      }

      if (action === "deleteMatch") {
        setState(null);
        setSelectedMatchId("");
        await loadSetup("");
      } else {
        setState(result);
        await loadSetup(selectedMatchId);
      }

      setMessage(success);
    } catch (error) {
      setMessage(error.message || "Could not update prediction match.");
    } finally {
      setBusy("");
    }
  }

  const currentBall = state?.currentBall;
  const activeInnings = state?.activeInnings;
  const history = state?.history || [];
  const leaderboard = state?.leaderboard || [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-emerald-200/80">Predictions</p>
          <h1 className="mt-1 text-2xl font-black tracking-normal text-white sm:text-3xl">Ball-by-ball prediction admin</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionButton onClick={() => loadSetup()} variant="muted" busy={busy === "refresh"}>Refresh</ActionButton>
          {selectedMatchId ? <ActionButton href={`/predict/${selectedMatchId}`} variant="muted">Public Room</ActionButton> : null}
          {selectedMatchId ? <ActionButton href={`/leaderboard/${selectedMatchId}`} variant="muted">Leaderboard</ActionButton> : null}
        </div>
      </div>

      {message ? <div className="rounded-lg border border-emerald-200/16 bg-emerald-300/12 px-4 py-3 text-sm font-black text-emerald-50">{message}</div> : null}

      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <Panel>
          <p className="text-xs font-black uppercase tracking-wide text-emerald-200/80">Enable a fixture</p>
          <div className="mt-4 grid gap-3">
            <Field
              label="Cricket fixture"
              value={selectedFixtureId}
              onChange={setSelectedFixtureId}
              options={fixtures.map((fixture) => [
                fixture.id,
                `${fixture.tournamentName}: ${fixture.team1} vs ${fixture.team2}${fixture.predictionEnabled ? " (enabled)" : ""}`
              ])}
            />
            <Field label="Prediction overs" type="number" value={oversLimit} onChange={setOversLimit} />
            <ActionButton onClick={createMatch} busy={busy === "create"}>Enable Predictions</ActionButton>
          </div>
          {!fixtures.length ? <div className="mt-4"><EmptyState>No cricket fixtures are available. Add fixtures from Admin Matches first.</EmptyState></div> : null}
        </Panel>

        <Panel>
          <p className="text-xs font-black uppercase tracking-wide text-emerald-200/80">Manage enabled match</p>
          <div className="mt-4 grid gap-3">
            <Field
              label="Prediction match"
              value={selectedMatchId}
              onChange={(value) => {
                setSelectedMatchId(value);
                loadState(value);
              }}
              options={[["", "Select match"], ...enabledMatches.map((match) => [match.id, `${match.tournamentName}: ${match.team1} vs ${match.team2}`])]}
            />
            {state?.match ? (
              <div className="rounded-lg bg-black/18 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xl font-black text-white">{state.match.team1} vs {state.match.team2}</p>
                    <p className="mt-1 text-sm font-semibold text-white/58">{activeInnings?.battingTeam || "Batting team pending"} batting - Innings {state.match.activeInningsNumber}</p>
                  </div>
                  <StatusBadge status={state.match.status} />
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-md bg-white/8 p-3">
                    <p className="text-xs font-black uppercase text-white/42">Current ball</p>
                    <p className="mt-1 text-lg font-black text-white">{ballTitle(currentBall)}</p>
                    <div className="mt-2"><StatusBadge status={currentBall?.status || "pending"} /></div>
                  </div>
                  <div className="rounded-md bg-white/8 p-3">
                    <p className="text-xs font-black uppercase text-white/42">Participants</p>
                    <p className="mt-1 text-lg font-black text-white">{state.participantCount || 0}</p>
                  </div>
                  <div className="rounded-md bg-white/8 p-3">
                    <p className="text-xs font-black uppercase text-white/42">Overs</p>
                    <p className="mt-1 text-lg font-black text-white">{state.match.predictionOversLimit}</p>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState>Select or enable a prediction match to score balls.</EmptyState>
            )}
          </div>
        </Panel>
      </div>

      {state?.match ? (
        <div className="grid gap-5 xl:grid-cols-[0.85fr_1.15fr]">
          <Panel>
            <p className="text-xs font-black uppercase tracking-wide text-emerald-200/80">Scoring controls</p>
            <div className="mt-4 grid gap-3">
              <div className="grid gap-2 min-[420px]:grid-cols-2">
                <ActionButton onClick={() => runMatchAction("setInnings", { inningsNumber: 1 }, "First innings selected.")} variant={state.match.activeInningsNumber === 1 ? "primary" : "muted"} busy={busy === "setInnings"}>Innings 1</ActionButton>
                <ActionButton onClick={() => runMatchAction("setInnings", { inningsNumber: 2 }, "Second innings selected.")} variant={state.match.activeInningsNumber === 2 ? "primary" : "muted"} busy={busy === "setInnings"}>Innings 2</ActionButton>
              </div>
              <div className="grid gap-2 min-[420px]:grid-cols-2">
                <ActionButton onClick={() => runMatchAction("openBall", {}, "Ball opened for predictions.")} busy={busy === "openBall"}>Open Ball</ActionButton>
                <ActionButton onClick={() => runMatchAction("lockBall", {}, "Predictions locked for this ball.")} variant="muted" busy={busy === "lockBall"}>Lock Ball</ActionButton>
              </div>
              <Field
                label="Actual outcome"
                value={scoreOutcome}
                onChange={setScoreOutcome}
                options={outcomes.map((outcome) => [outcome.outcome, `${outcome.label} (${outcome.points} pts)`])}
              />
              <ActionButton onClick={() => runMatchAction("scoreBall", { outcome: scoreOutcome }, "Ball scored and leaderboard updated.")} busy={busy === "scoreBall"}>Score Ball</ActionButton>
              <div className="grid gap-2 min-[420px]:grid-cols-2">
                <ActionButton onClick={() => runMatchAction("completeMatch", {}, "Prediction match completed.")} variant="muted" busy={busy === "completeMatch"}>Complete Match</ActionButton>
                <ActionButton
                  onClick={() => window.confirm("Delete this prediction match and all prediction picks?") && runMatchAction("deleteMatch", {}, "Prediction match deleted.")}
                  variant="danger"
                  busy={busy === "deleteMatch"}
                >
                  Delete Match
                </ActionButton>
              </div>
            </div>

            <div className="mt-6">
              <p className="text-xs font-black uppercase tracking-wide text-white/48">Current prediction split</p>
              <div className="mt-3 grid gap-2">
                {(state.distribution || []).map((item) => (
                  <div key={item.outcome} className="rounded-md bg-black/18 p-3">
                    <div className="flex items-center justify-between gap-3 text-sm font-black text-white">
                      <span>{item.label}</span>
                      <span>{item.count} picks - {item.percent}%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-emerald-300" style={{ width: `${item.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Panel>

          <div className="grid gap-5">
            <Panel>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-black uppercase tracking-wide text-emerald-200/80">Leaderboard</p>
                  <h2 className="mt-1 text-xl font-black text-white">Live prediction ranks</h2>
                </div>
                <ActionButton href={`/leaderboard/${selectedMatchId}`} variant="muted">Open</ActionButton>
              </div>
              <div className="mt-4 grid gap-2">
                {leaderboard.slice(0, 8).map((entry) => (
                  <div key={entry.userId} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-md bg-white/8 p-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-300 text-sm font-black text-[#07120d]">{entry.rank}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-white">{entry.name}</p>
                      <p className="text-xs font-bold text-white/48">{entry.correctGuesses} correct - {entry.accuracy}% accuracy</p>
                    </div>
                    <p className="text-lg font-black text-white">{entry.points}</p>
                  </div>
                ))}
                {!leaderboard.length ? <EmptyState>No predictions have been submitted yet.</EmptyState> : null}
              </div>
            </Panel>

            <Panel>
              <p className="text-xs font-black uppercase tracking-wide text-emerald-200/80">Ball history</p>
              <div className="mobile-scroll mt-4 max-h-[520px] overflow-auto pr-1">
                <div className="grid gap-2">
                  {history.map((ball) => (
                    <div key={ball.id} className="rounded-md bg-white/8 p-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-sm font-black text-white">{ball.battingTeam} - {ball.label}</p>
                          <p className="mt-1 text-xs font-bold text-white/48">{ball.responses} responses - {ball.correct} correct - {ball.pointsAwarded} pts awarded</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <StatusBadge status={ball.status} />
                          {ball.actualOutcome ? <span className="rounded-md bg-white/10 px-2 py-1 text-xs font-black uppercase text-white">{ball.actualOutcome}</span> : null}
                        </div>
                      </div>
                    </div>
                  ))}
                  {!history.length ? <EmptyState>No balls are available yet.</EmptyState> : null}
                </div>
              </div>
            </Panel>
          </div>
        </div>
      ) : null}
    </div>
  );
}
