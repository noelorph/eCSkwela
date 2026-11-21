import { AuthenticatorForm } from "../authenticator-form";
import { MfaPanel, MfaView, RecoveryGuidance } from "../view";

export const metadata = { title: "Verify authenticator code" };

export default function MfaChallengePage() {
  return <MfaView view="challenge">{(factorId) => (
    <MfaPanel title="Administrator verification"
      description="Enter the six-digit code from your authenticator app to access administrator functions.">
      <AuthenticatorForm factorId={factorId} />
      <RecoveryGuidance />
    </MfaPanel>
  )}</MfaView>;
}
