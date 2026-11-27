import Link from "next/link";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";

export const metadata = { title: "Email confirmed" };

export default function VerifiedConfirmationPage() {
  return (
    <AuthPanel title="Email confirmed" description="Your application is ready for review.">
      <Link data-phase-one-action="primary" href="/sign-in">Sign in</Link>
    </AuthPanel>
  );
}
