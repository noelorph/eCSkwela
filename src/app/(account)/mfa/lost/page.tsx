import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { MfaView, RecoveryGuidance } from "../view";

export const metadata = { title: "Authenticator recovery" };

export default function MfaLostPage() {
  return <MfaView view="lost">{() => (
    <main className="account-surface account-surface-auth">
      <PageTitle>Authenticator recovery</PageTitle>
      <RecoveryGuidance />
      <Link href="/mfa">Back to verification</Link>
    </main>
  )}</MfaView>;
}
