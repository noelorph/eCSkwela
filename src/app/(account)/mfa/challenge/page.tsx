import { PageTitle } from "@/src/components/ui/page-title";
import { AuthenticatorForm } from "../authenticator-form";
import { MfaView, RecoveryGuidance } from "../view";

export const metadata = { title: "Verify authenticator code" };

export default function MfaChallengePage() {
  return <MfaView view="challenge">{(factorId) => (
    <main className="account-surface account-surface-auth">
      <PageTitle>Administrator verification</PageTitle>
      <p>Verify an authenticator code before accessing administrator functions.</p>
      <AuthenticatorForm factorId={factorId} />
      <RecoveryGuidance />
    </main>
  )}</MfaView>;
}
