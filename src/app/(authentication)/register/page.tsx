import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import text from "@/src/components/ui/text.module.css";
import { RegistrationForm } from "@/src/features/accounts/applications/registration/components/registration-form";

export const metadata = { title: "Create your account" };

export default function RegisterPage() {
  return (
    <AuthPanel title="Create your account"
      description="Apply for student or professor access. You’ll confirm your email after submitting."
      footer={<Link className={text.textLink} href={PATHS.AUTH.SIGN_IN}>Back to sign in</Link>}>
      <RegistrationForm />
    </AuthPanel>
  );
}
