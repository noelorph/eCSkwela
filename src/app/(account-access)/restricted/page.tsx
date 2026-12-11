import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { SignOutForm } from "@/src/features/accounts/authentication/sessions/components/sign-out-form";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import { ButtonLink } from "@/src/components/ui/button";
import text from "@/src/components/ui/text.module.css";
import styles from "@/src/features/accounts/applications/status/components/application-status.module.css";

export const metadata = { title: "Account access restricted" };

export default function RestrictedPage() {
  return (
    <AuthPanel title="This account cannot access approved features"
      description="Use one of the available account actions below."
      footer={<Link className={text.textLink} href={PATHS.AUTH.SIGN_IN}>Sign in</Link>}>
      <div className={styles.actions}>
        <ButtonLink variant="primary" href={PATHS.AUTH.FORGOT_PASSWORD}>Request password reset</ButtonLink>
        {/* SignOutForm renders its own button; the attribute themes it until it takes a Button. */}
        <div data-phase-one-action="secondary"><SignOutForm /></div>
      </div>
    </AuthPanel>
  );
}
