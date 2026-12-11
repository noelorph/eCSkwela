import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";

export const metadata = { title: "Confirmation link unavailable" };

export default function InvalidConfirmationPage() {
  return (
    <AuthPanel title="Confirmation link unavailable" description="This link is invalid or has expired.">
      <Link data-phase-one-action="primary" href={PATHS.AUTH.CONFIRM_EMAIL}>Return to email confirmation</Link>
    </AuthPanel>
  );
}
