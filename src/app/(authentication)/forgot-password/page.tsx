import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import text from "@/src/components/ui/text.module.css";
import { ResetRequestForm } from "@/src/features/accounts/authentication/password/components/reset-request-form";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPanel title="Reset your password" description="Enter the email address you used for your account."
      footer={<Link className={text.textLink} href={PATHS.AUTH.SIGN_IN}>Return to sign-in</Link>}>
      <ResetRequestForm />
    </AuthPanel>
  );
}
