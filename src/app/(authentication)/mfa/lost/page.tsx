import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import text from "@/src/components/ui/text.module.css";
import { MfaPanel, MfaView, RecoveryGuidance } from "@/src/features/accounts/authentication/mfa/components/mfa-view";

export const metadata = { title: "Authenticator recovery" };

export default function MfaLostPage() {
  return <MfaView view="lost">{() => (
    <MfaPanel title="Authenticator recovery" description="Recovering access requires an in-person identity check.">
      <RecoveryGuidance open />
      <Link className={text.textLink} style={{ justifySelf: "start" }} href={PATHS.AUTH.MFA}>Back to verification</Link>
    </MfaPanel>
  )}</MfaView>;
}
