import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import "@/src/styles/phase-one.css";

export const metadata = { title: "Confirmation link unavailable" };

export default function InvalidConfirmationPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>Confirmation link unavailable</PageTitle>
          <p>This link is invalid or has expired.</p>
        </div>
        <div className="phase-one-actions">
          <Link data-phase-one-action="primary" href="/confirm-email">Return to email confirmation</Link>
        </div>
      </div>
    </main>
  );
}
