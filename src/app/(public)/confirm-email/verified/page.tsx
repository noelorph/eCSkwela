import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";

export const metadata = { title: "Email confirmed" };

export default function VerifiedConfirmationPage() {
  return (
    <main className="account-surface account-surface-auth">
      <PageTitle>Email confirmed</PageTitle>
      <p>Your application is ready for review.</p>
      <Link href="/sign-in">Sign in</Link>
    </main>
  );
}
