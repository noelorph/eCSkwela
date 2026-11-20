import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";

export const metadata = { title: "Confirmation link unavailable" };

export default function InvalidConfirmationPage() {
  return (
    <main className="account-surface account-surface-auth">
      <PageTitle>Confirmation link unavailable</PageTitle>
      <p>This link is invalid or has expired.</p>
      <Link href="/confirm-email">Return to email confirmation</Link>
    </main>
  );
}
