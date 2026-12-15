import Link from "next/link";
import SectionHeader from "../../components/SectionHeader";
import { listPredictionMatches } from "../../lib/predictions";

export const metadata = {
  title: "Predict"
};

export const dynamic = "force-dynamic";

export default async function PredictIndexPage() {
  const matches = await listPredictionMatches();

  return (
    <main className="px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <SectionHeader
          eyebrow="Predict"
          title="Ball-by-ball cricket predictions"
          description="Join a live cricket match, predict every ball, and climb the leaderboard as results are scored by the organizer."
        />

        <div className="stagger-list mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {matches.map((match) => (
            <article key={match.id} className="motion-card rounded-lg border border-graphite/10 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-black uppercase text-turf">{match.tournamentName}</p>
                  <h2 className="mt-2 text-xl font-black text-pitch">{match.team1} vs {match.team2}</h2>
                  <p className="mt-2 text-sm font-semibold text-graphite/62">{match.participantCount} participants - {match.predictionOversLimit} overs</p>
                </div>
                <span className="rounded-md bg-crease px-3 py-1 text-xs font-black uppercase text-pitch">{match.status}</span>
              </div>
              <div className="mt-5 grid gap-2 min-[420px]:grid-cols-2">
                <Link href={`/predict/${match.id}`} className="shine-button tap-target flex items-center justify-center rounded-md bg-pitch px-4 py-2 text-sm font-black text-white">
                  Predict
                </Link>
                <Link href={`/leaderboard/${match.id}`} className="tap-target flex items-center justify-center rounded-md border border-graphite/15 px-4 py-2 text-sm font-black text-pitch">
                  Leaderboard
                </Link>
              </div>
            </article>
          ))}
        </div>

        {!matches.length ? (
          <div className="mt-8 rounded-lg border border-graphite/10 bg-white p-6 shadow-sm">
            <p className="text-lg font-black text-pitch">No prediction matches are live yet.</p>
            <p className="mt-2 text-sm font-semibold leading-6 text-graphite/68">
              The organizer can enable ball-by-ball predictions from the admin panel.
            </p>
          </div>
        ) : null}
      </div>
    </main>
  );
}
