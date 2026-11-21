import Link from "next/link";
import { MfaPanel, MfaView, RecoveryGuidance } from "../view";

export const metadata = { title: "Authenticator recovery" };

export default function MfaLostPage() {
  return <MfaView view="lost">{() => (
    <MfaPanel title="Authenticator recovery" description="Recovering access requires an in-person identity check.">
      <RecoveryGuidance open />
      <div className="phase-one-links">
        <Link className="phase-one-link" href="/mfa">Back to verification</Link>
      </div>
    </MfaPanel>
  )}</MfaView>;
}
