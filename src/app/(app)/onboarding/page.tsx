import type { Metadata } from "next";
import { CreateTeamForm } from "./create-team-form";

export const metadata: Metadata = { title: "Create a team" };

export default function OnboardingPage() {
  return (
    <div className="mx-auto max-w-md py-12">
      <h1 className="text-2xl font-semibold">Create a team</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">Teams share billing, files and members.</p>
      <CreateTeamForm />
    </div>
  );
}
