import Link from "next/link";
import text from "@/src/components/ui/text.module.css";
import { MfaPanel, MfaView, RecoveryGuidance } from "@/src/features/accounts/authentication/mfa/components/mfa-view";

export const metadata = { title: "Authenticator recovery" };

export default function MfaLostPage() {
  return <MfaView view="lost">{() => (
    <MfaPanel title="Authenticator recovery" description="Recovering access requires an in-person identity check.">
      <RecoveryGuidance open />
      <Link className={text.textLink} style={{ justifySelf: "start" }} href="/mfa">Back to verification</Link>
    </MfaPanel>
  )}</MfaView>;
}
