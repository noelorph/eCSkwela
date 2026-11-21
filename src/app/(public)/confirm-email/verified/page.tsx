import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import "@/src/styles/phase-one.css";

export const metadata = { title: "Email confirmed" };

export default function VerifiedConfirmationPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>Email confirmed</PageTitle>
          <p>Your application is ready for review.</p>
        </div>
        <div className="phase-one-actions">
          <Link data-phase-one-action="primary" href="/sign-in">Sign in</Link>
        </div>
      </div>
    </main>
  );
}
