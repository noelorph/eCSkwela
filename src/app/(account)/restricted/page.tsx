import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { SignOutForm } from "@/src/features/accounts/authentication/sign-out-form";
import "@/src/styles/phase-one.css";

export const metadata = { title: "Account access restricted" };

export default function RestrictedPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>This account cannot access approved features</PageTitle>
          <p>Use one of the available account actions below.</p>
        </div>
        <div className="phase-one-actions">
          <Link data-phase-one-action="primary" href="/forgot-password">Request password reset</Link>
          <div data-phase-one-action="secondary"><SignOutForm /></div>
        </div>
        <div className="phase-one-links">
          <Link className="phase-one-link" href="/sign-in">Sign in</Link>
        </div>
      </div>
    </main>
  );
}
