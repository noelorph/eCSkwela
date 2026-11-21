import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import "@/src/styles/phase-one.css";
import { ResetRequestForm } from "./reset-request-form";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>Reset your password</PageTitle>
          <p>Enter the email address you used for your account.</p>
        </div>
        <ResetRequestForm />
        <div className="phase-one-links">
          <Link className="phase-one-link" href="/sign-in">Return to sign-in</Link>
        </div>
      </div>
    </main>
  );
}
