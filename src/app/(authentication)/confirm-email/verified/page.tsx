import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";

export const metadata = { title: "Email confirmed" };

export default function VerifiedConfirmationPage() {
  return (
    <AuthPanel title="Email confirmed" description="Your application is ready for review.">
      <Link data-phase-one-action="primary" href={PATHS.AUTH.SIGN_IN}>Sign in</Link>
    </AuthPanel>
  );
}
