import PredictionLeaderboardClient from "../../../components/client/PredictionLeaderboardClient";
import SectionHeader from "../../../components/SectionHeader";

export const metadata = {
  title: "Prediction Leaderboard"
};

export const dynamic = "force-dynamic";

export default function MatchPredictionLeaderboardPage({ params }) {
  return (
    <main className="px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <SectionHeader
          eyebrow="Prediction Board"
          title="Live match leaderboard"
          description="Rankings for the ball-by-ball prediction game, calculated from scored balls and correct guesses."
        />
        <div className="mt-8">
          <PredictionLeaderboardClient matchId={params.matchId} />
        </div>
      </div>
    </main>
  );
}
