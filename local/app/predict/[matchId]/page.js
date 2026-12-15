import PredictionMatchClient from "../../../components/client/PredictionMatchClient";
import SectionHeader from "../../../components/SectionHeader";

export const metadata = {
  title: "Predict Match"
};

export const dynamic = "force-dynamic";

export default function PredictMatchPage({ params }) {
  return (
    <main className="px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <SectionHeader
          eyebrow="Live Prediction"
          title="Ball-by-ball prediction room"
          description="Pick the next outcome before the admin locks the ball. Correct predictions earn points instantly."
        />
        <div className="mt-8">
          <PredictionMatchClient matchId={params.matchId} />
        </div>
      </div>
    </main>
  );
}
