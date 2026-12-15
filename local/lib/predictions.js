import crypto from "crypto";
import { ensureSchema, getSql, hasDatabase } from "./db";
import { listScoreboard } from "./platformRepository";

export const predictionOutcomes = [
  { outcome: "dot", label: "Dot Ball", shortLabel: "Dot", points: 1 },
  { outcome: "single", label: "Single", shortLabel: "1", points: 1 },
  { outcome: "double", label: "Double", shortLabel: "2", points: 1 },
  { outcome: "four", label: "Four", shortLabel: "4", points: 2 },
  { outcome: "six", label: "Six", shortLabel: "6", points: 1 },
  { outcome: "wicket", label: "Wicket", shortLabel: "W", points: 2 }
];

const outcomeSet = new Set(predictionOutcomes.map((item) => item.outcome));
const defaultPoints = Object.fromEntries(predictionOutcomes.map((item) => [item.outcome, item.points]));

function safeId(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || crypto.randomUUID();
}

function predictionMatchId(tournamentSlug, sourceMatchId) {
  return `${safeId(tournamentSlug)}-${safeId(sourceMatchId)}`;
}

function formatBall(overNumber, ballNumber) {
  return `${Number(overNumber || 0)}.${Number(ballNumber || 1)}`;
}

function sortBalls(left, right) {
  if (left.innings_number !== right.innings_number) {
    return left.innings_number - right.innings_number;
  }

  return left.over_number * 6 + left.ball_number - (right.over_number * 6 + right.ball_number);
}

function nextBall(overNumber, ballNumber) {
  if (Number(ballNumber) === 6) {
    return { overNumber: Number(overNumber) + 1, ballNumber: 1 };
  }

  return { overNumber: Number(overNumber), ballNumber: Number(ballNumber) + 1 };
}

function isFinalBall(ball, oversLimit) {
  return Number(ball.over_number) === Number(oversLimit) - 1 && Number(ball.ball_number) === 6;
}

function matchFromRow(row) {
  return {
    id: row.id,
    tournamentSlug: row.tournament_slug,
    sourceMatchId: row.source_match_id,
    team1: row.team1,
    team2: row.team2,
    status: row.status,
    activeInningsNumber: row.active_innings_number,
    predictionOversLimit: row.prediction_overs_limit,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function inningsFromRow(row) {
  return {
    id: row.id,
    predictionMatchId: row.prediction_match_id,
    battingTeam: row.batting_team,
    inningsNumber: row.innings_number
  };
}

function ballFromRow(row) {
  return {
    id: row.id,
    inningsId: row.innings_id,
    overNumber: row.over_number,
    ballNumber: row.ball_number,
    label: formatBall(row.over_number, row.ball_number),
    status: row.status,
    actualOutcome: row.actual_outcome,
    resultType: row.result_type,
    isFreeHit: row.is_free_hit,
    openedAt: row.opened_at,
    lockedAt: row.locked_at,
    scoredAt: row.scored_at,
    scoredBy: row.scored_by,
    updatedAt: row.updated_at
  };
}

function pickFromRow(row) {
  return {
    id: row.id,
    ballId: row.ball_id,
    userId: row.user_id,
    userName: row.user_name,
    chosenOutcome: row.chosen_outcome,
    isCorrect: row.is_correct,
    pointsAwarded: row.points_awarded,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at
  };
}

function currentBallFor(match, inningsRows, ballRows) {
  const activeInnings = inningsRows.find((row) => Number(row.innings_number) === Number(match.active_innings_number));
  if (!activeInnings) {
    return null;
  }

  const balls = ballRows
    .filter((row) => row.innings_id === activeInnings.id)
    .sort((left, right) => left.over_number * 6 + left.ball_number - (right.over_number * 6 + right.ball_number));

  return balls.find((row) => row.status === "open" || row.status === "locked" || row.status === "pending") || balls[balls.length - 1] || null;
}

function buildLeaderboard(matchId, participants, picks) {
  const entries = new Map();

  for (const participant of participants) {
    entries.set(participant.user_id, {
      userId: participant.user_id,
      name: participant.user_name || "Player",
      points: 0,
      correctGuesses: 0,
      answeredBalls: 0,
      firstPredictionAt: null
    });
  }

  for (const pick of picks) {
    if (!entries.has(pick.user_id)) {
      entries.set(pick.user_id, {
        userId: pick.user_id,
        name: pick.user_name || "Player",
        points: 0,
        correctGuesses: 0,
        answeredBalls: 0,
        firstPredictionAt: null
      });
    }

    const entry = entries.get(pick.user_id);
    entry.points += Number(pick.points_awarded || 0);
    if (pick.is_correct !== null) {
      entry.answeredBalls += 1;
    }
    if (pick.is_correct === true) {
      entry.correctGuesses += 1;
    }
    if (!entry.firstPredictionAt || new Date(pick.submitted_at) < new Date(entry.firstPredictionAt)) {
      entry.firstPredictionAt = pick.submitted_at;
    }
  }

  return [...entries.values()]
    .map((entry) => ({
      ...entry,
      predictionMatchId: matchId,
      accuracy: entry.answeredBalls ? Math.round((entry.correctGuesses / entry.answeredBalls) * 100) : 0
    }))
    .sort((left, right) => {
      if (right.points !== left.points) return right.points - left.points;
      if (right.correctGuesses !== left.correctGuesses) return right.correctGuesses - left.correctGuesses;
      if (right.accuracy !== left.accuracy) return right.accuracy - left.accuracy;
      return new Date(left.firstPredictionAt || "9999-01-01").getTime() - new Date(right.firstPredictionAt || "9999-01-01").getTime();
    })
    .map((entry, index) => ({
      ...entry,
      rank: index + 1
    }));
}

function distributionFor(ballId, picks) {
  const total = picks.filter((pick) => pick.ball_id === ballId).length;
  return predictionOutcomes.map((outcome) => {
    const count = picks.filter((pick) => pick.ball_id === ballId && pick.chosen_outcome === outcome.outcome).length;
    return {
      ...outcome,
      count,
      percent: total ? Math.round((count / total) * 100) : 0
    };
  });
}

function historyFor(match, inningsRows, ballRows, picks) {
  const inningsMap = new Map(inningsRows.map((row) => [row.id, row]));
  return [...ballRows]
    .map((row) => ({
      ...row,
      innings_number: inningsMap.get(row.innings_id)?.innings_number || 1
    }))
    .sort(sortBalls)
    .map((row) => {
      const ballPicks = picks.filter((pick) => pick.ball_id === row.id);
      return {
        ...ballFromRow(row),
        inningsNumber: inningsMap.get(row.innings_id)?.innings_number || 1,
        battingTeam: inningsMap.get(row.innings_id)?.batting_team || "",
        responses: ballPicks.length,
        correct: ballPicks.filter((pick) => pick.is_correct === true).length,
        pointsAwarded: ballPicks.reduce((total, pick) => total + Number(pick.points_awarded || 0), 0)
      };
    })
    .filter((row) => row.status !== "pending" || row.id === currentBallFor(match, inningsRows, ballRows)?.id);
}

async function rawPredictionState(sql, matchId) {
  const matchRows = await sql`SELECT * FROM prediction_matches WHERE id = ${matchId} LIMIT 1`;
  if (!matchRows.length) {
    return null;
  }

  const [inningsRows, ballRows, pointRows, participantRows, pickRows] = await Promise.all([
    sql`SELECT * FROM prediction_innings WHERE prediction_match_id = ${matchId} ORDER BY innings_number ASC`,
    sql`
      SELECT pb.*, pi.innings_number
      FROM prediction_balls pb
      JOIN prediction_innings pi ON pi.id = pb.innings_id
      WHERE pi.prediction_match_id = ${matchId}
      ORDER BY pi.innings_number ASC, pb.over_number ASC, pb.ball_number ASC
    `,
    sql`SELECT * FROM prediction_points_rules WHERE prediction_match_id = ${matchId}`,
    sql`
      SELECT pp.*, users.name AS user_name
      FROM prediction_participants pp
      JOIN users ON users.id = pp.user_id
      WHERE pp.prediction_match_id = ${matchId}
      ORDER BY pp.joined_at ASC
    `,
    sql`
      SELECT picks.*, users.name AS user_name
      FROM prediction_picks picks
      JOIN users ON users.id = picks.user_id
      JOIN prediction_balls balls ON balls.id = picks.ball_id
      JOIN prediction_innings innings ON innings.id = balls.innings_id
      WHERE innings.prediction_match_id = ${matchId}
      ORDER BY picks.submitted_at ASC
    `
  ]);

  return {
    match: matchRows[0],
    inningsRows,
    ballRows,
    pointRows,
    participantRows,
    pickRows
  };
}

async function ensureFirstBall(sql, matchId, inningsNumber = 1) {
  const inningsRows = await sql`
    SELECT *
    FROM prediction_innings
    WHERE prediction_match_id = ${matchId}
      AND innings_number = ${Number(inningsNumber)}
    LIMIT 1
  `;
  const innings = inningsRows[0];
  if (!innings) {
    throw new Error("Prediction innings was not found.");
  }

  await sql`
    INSERT INTO prediction_balls (id, innings_id, over_number, ball_number, status, updated_at)
    VALUES (${`${innings.id}-0-1`}, ${innings.id}, 0, 1, 'pending', NOW())
    ON CONFLICT (innings_id, over_number, ball_number) DO NOTHING
  `;
}

export async function listPredictionSetup() {
  const scoreboard = await listScoreboard();
  const fixtures = scoreboard.flatMap((event) =>
    (event.matches || [])
      .filter(() => String(event.sport || "").toLowerCase() === "cricket")
      .map((match) => ({
        id: predictionMatchId(event.tournamentSlug, match.id),
        tournamentSlug: event.tournamentSlug,
        tournamentName: event.tournamentName,
        sourceMatchId: match.id,
        team1: match.team1,
        team2: match.team2,
        date: match.date,
        time: match.time,
        venue: match.venue,
        status: match.status
      }))
  );

  const predictionMatches = await listPredictionMatches();
  const predictionIds = new Set(predictionMatches.map((match) => match.id));

  return {
    fixtures: fixtures.map((fixture) => ({
      ...fixture,
      predictionEnabled: predictionIds.has(fixture.id)
    })),
    predictionMatches
  };
}

export async function listPredictionMatches() {
  if (!hasDatabase()) {
    return [];
  }

  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT
      pm.*,
      tournaments.name AS tournament_name,
      COUNT(DISTINCT pp.user_id)::int AS participant_count
    FROM prediction_matches pm
    LEFT JOIN tournaments ON tournaments.slug = pm.tournament_slug
    LEFT JOIN prediction_participants pp ON pp.prediction_match_id = pm.id
    GROUP BY pm.id, tournaments.name
    ORDER BY pm.updated_at DESC, pm.created_at DESC
  `;

  return rows.map((row) => ({
    ...matchFromRow(row),
    tournamentName: row.tournament_name || row.tournament_slug,
    participantCount: row.participant_count || 0
  }));
}

export async function getPredictionMatchState(matchId, userId = "") {
  if (!hasDatabase()) {
    return null;
  }

  await ensureSchema();
  const sql = getSql();
  const raw = await rawPredictionState(sql, matchId);
  if (!raw) {
    return null;
  }

  const match = matchFromRow(raw.match);
  const currentBall = currentBallFor(raw.match, raw.inningsRows, raw.ballRows);
  const picks = raw.pickRows;
  const userPick = userId && currentBall ? picks.find((pick) => pick.ball_id === currentBall.id && pick.user_id === userId) : null;
  const activeInnings = raw.inningsRows.find((innings) => innings.innings_number === raw.match.active_innings_number);

  return {
    match,
    innings: raw.inningsRows.map(inningsFromRow),
    activeInnings: activeInnings ? inningsFromRow(activeInnings) : null,
    currentBall: currentBall ? ballFromRow(currentBall) : null,
    outcomes: predictionOutcomes.map((outcome) => ({
      ...outcome,
      points: raw.pointRows.find((rule) => rule.outcome === outcome.outcome)?.points ?? outcome.points
    })),
    userPick: userPick ? pickFromRow(userPick) : null,
    participantCount: raw.participantRows.length,
    history: historyFor(raw.match, raw.inningsRows, raw.ballRows, picks),
    distribution: currentBall ? distributionFor(currentBall.id, picks) : [],
    leaderboard: buildLeaderboard(matchId, raw.participantRows, picks),
    canPredict: Boolean(userId && raw.match.status === "live" && currentBall?.status === "open")
  };
}

export async function createPredictionMatch(payload = {}) {
  if (!hasDatabase()) {
    throw new Error("Database is not configured.");
  }

  await ensureSchema();
  const sql = getSql();
  const id = payload.id || predictionMatchId(payload.tournamentSlug, payload.sourceMatchId);
  const team1 = String(payload.team1 || "").trim();
  const team2 = String(payload.team2 || "").trim();
  const tournamentSlug = String(payload.tournamentSlug || "").trim();
  const sourceMatchId = String(payload.sourceMatchId || "").trim();

  if (!team1 || !team2 || !tournamentSlug || !sourceMatchId) {
    throw new Error("Tournament, source match, and both teams are required.");
  }

  const oversLimit = Math.max(1, Math.min(20, Number(payload.predictionOversLimit || 10)));

  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO prediction_matches (
        id, tournament_slug, source_match_id, team1, team2, status,
        active_innings_number, prediction_overs_limit, created_by, updated_at
      )
      VALUES (
        ${id}, ${tournamentSlug}, ${sourceMatchId}, ${team1}, ${team2}, ${payload.status || "live"},
        1, ${oversLimit}, ${payload.createdBy || null}, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        team1 = EXCLUDED.team1,
        team2 = EXCLUDED.team2,
        status = EXCLUDED.status,
        prediction_overs_limit = EXCLUDED.prediction_overs_limit,
        updated_at = NOW()
    `;
    await tx`
      INSERT INTO prediction_innings (id, prediction_match_id, batting_team, innings_number)
      VALUES
        (${`${id}-innings-1`}, ${id}, ${team1}, 1),
        (${`${id}-innings-2`}, ${id}, ${team2}, 2)
      ON CONFLICT (prediction_match_id, innings_number) DO UPDATE SET
        batting_team = EXCLUDED.batting_team
    `;
    await tx`
      INSERT INTO prediction_balls (id, innings_id, over_number, ball_number, status, updated_at)
      VALUES (${`${id}-innings-1-0-1`}, ${`${id}-innings-1`}, 0, 1, 'pending', NOW())
      ON CONFLICT (innings_id, over_number, ball_number) DO NOTHING
    `;

    for (const outcome of predictionOutcomes) {
      await tx`
        INSERT INTO prediction_points_rules (prediction_match_id, outcome, points)
        VALUES (${id}, ${outcome.outcome}, ${Number(payload.points?.[outcome.outcome] ?? defaultPoints[outcome.outcome])})
        ON CONFLICT (prediction_match_id, outcome) DO UPDATE SET points = EXCLUDED.points
      `;
    }
  });

  return getPredictionMatchState(id);
}

export async function submitPrediction(matchId, user, outcome) {
  if (!hasDatabase()) {
    throw new Error("Database is not configured.");
  }

  if (!user?.id) {
    throw new Error("Login is required before predicting.");
  }

  if (!outcomeSet.has(outcome)) {
    throw new Error("Choose a valid prediction outcome.");
  }

  await ensureSchema();
  const sql = getSql();
  const raw = await rawPredictionState(sql, matchId);
  if (!raw) {
    throw new Error("Prediction match was not found.");
  }

  const currentBall = currentBallFor(raw.match, raw.inningsRows, raw.ballRows);
  if (raw.match.status !== "live" || currentBall?.status !== "open") {
    throw new Error("Predictions are not open for this ball.");
  }

  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO prediction_participants (prediction_match_id, user_id)
      VALUES (${matchId}, ${user.id})
      ON CONFLICT (prediction_match_id, user_id) DO NOTHING
    `;
    await tx`
      INSERT INTO prediction_picks (
        id, ball_id, user_id, chosen_outcome, is_correct, points_awarded, submitted_at, updated_at
      )
      VALUES (${crypto.randomUUID()}, ${currentBall.id}, ${user.id}, ${outcome}, NULL, 0, NOW(), NOW())
      ON CONFLICT (ball_id, user_id) DO UPDATE SET
        chosen_outcome = EXCLUDED.chosen_outcome,
        is_correct = NULL,
        points_awarded = 0,
        updated_at = NOW()
    `;
  });

  return getPredictionMatchState(matchId, user.id);
}

export async function openPredictionBall(matchId) {
  await ensureSchema();
  const sql = getSql();
  const raw = await rawPredictionState(sql, matchId);
  const currentBall = raw ? currentBallFor(raw.match, raw.inningsRows, raw.ballRows) : null;

  if (!raw || !currentBall) {
    throw new Error("No prediction ball is available.");
  }

  if (currentBall.status === "scored") {
    throw new Error("This ball is already scored.");
  }

  await sql`
    UPDATE prediction_balls
    SET status = 'open',
      actual_outcome = NULL,
      opened_at = COALESCE(opened_at, NOW()),
      locked_at = NULL,
      scored_at = NULL,
      updated_at = NOW()
    WHERE id = ${currentBall.id}
  `;
  await sql`UPDATE prediction_matches SET status = 'live', updated_at = NOW() WHERE id = ${matchId}`;

  return getPredictionMatchState(matchId);
}

export async function lockPredictionBall(matchId) {
  await ensureSchema();
  const sql = getSql();
  const raw = await rawPredictionState(sql, matchId);
  const currentBall = raw ? currentBallFor(raw.match, raw.inningsRows, raw.ballRows) : null;

  if (!raw || !currentBall || currentBall.status !== "open") {
    throw new Error("Open a ball before locking predictions.");
  }

  await sql`
    UPDATE prediction_balls
    SET status = 'locked', locked_at = NOW(), updated_at = NOW()
    WHERE id = ${currentBall.id}
  `;

  return getPredictionMatchState(matchId);
}

export async function scorePredictionBall(matchId, outcome, adminUserId = null) {
  if (!outcomeSet.has(outcome)) {
    throw new Error("Choose a valid scoring outcome.");
  }

  await ensureSchema();
  const sql = getSql();
  const raw = await rawPredictionState(sql, matchId);
  const currentBall = raw ? currentBallFor(raw.match, raw.inningsRows, raw.ballRows) : null;

  if (!raw || !currentBall || currentBall.status !== "locked") {
    throw new Error("Lock the active ball before scoring it.");
  }

  const points = raw.pointRows.find((rule) => rule.outcome === outcome)?.points ?? defaultPoints[outcome];
  const activeInnings = raw.inningsRows.find((innings) => innings.innings_number === raw.match.active_innings_number);

  await sql.begin(async (tx) => {
    await tx`
      UPDATE prediction_picks
      SET
        is_correct = (chosen_outcome = ${outcome}),
        points_awarded = CASE WHEN chosen_outcome = ${outcome} THEN ${Number(points)} ELSE 0 END,
        updated_at = NOW()
      WHERE ball_id = ${currentBall.id}
    `;
    await tx`
      UPDATE prediction_balls
      SET status = 'scored',
        actual_outcome = ${outcome},
        scored_at = COALESCE(scored_at, NOW()),
        scored_by = ${adminUserId},
        updated_at = NOW()
      WHERE id = ${currentBall.id}
    `;
    await tx`
      UPDATE prediction_matches
      SET updated_at = NOW()
      WHERE id = ${matchId}
    `;

    const next = nextBall(currentBall.over_number, currentBall.ball_number);
    if (!isFinalBall(currentBall, raw.match.prediction_overs_limit) && next.overNumber < raw.match.prediction_overs_limit) {
      await tx`
        INSERT INTO prediction_balls (id, innings_id, over_number, ball_number, status, updated_at)
        VALUES (${`${activeInnings.id}-${next.overNumber}-${next.ballNumber}`}, ${activeInnings.id}, ${next.overNumber}, ${next.ballNumber}, 'pending', NOW())
        ON CONFLICT (innings_id, over_number, ball_number) DO NOTHING
      `;
    } else if (Number(raw.match.active_innings_number) === 2) {
      await tx`UPDATE prediction_matches SET status = 'completed', updated_at = NOW() WHERE id = ${matchId}`;
    }
  });

  return getPredictionMatchState(matchId);
}

export async function setPredictionInnings(matchId, inningsNumber) {
  const nextInnings = Number(inningsNumber) === 2 ? 2 : 1;
  await ensureSchema();
  const sql = getSql();
  await ensureFirstBall(sql, matchId, nextInnings);
  await sql`
    UPDATE prediction_matches
    SET active_innings_number = ${nextInnings}, status = 'live', updated_at = NOW()
    WHERE id = ${matchId}
  `;

  return getPredictionMatchState(matchId);
}

export async function completePredictionMatch(matchId) {
  await ensureSchema();
  const sql = getSql();
  await sql`UPDATE prediction_matches SET status = 'completed', updated_at = NOW() WHERE id = ${matchId}`;
  return getPredictionMatchState(matchId);
}

export async function deletePredictionMatch(matchId) {
  await ensureSchema();
  const sql = getSql();
  await sql`DELETE FROM prediction_matches WHERE id = ${matchId}`;
  return { ok: true };
}

export async function adminPredictionData() {
  const setup = await listPredictionSetup();
  return {
    ...setup,
    outcomes: predictionOutcomes
  };
}
