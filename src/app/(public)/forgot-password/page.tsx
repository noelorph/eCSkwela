import Link from "next/link";
import { AuthPanel } from "@/src/components/app-shell/public-frame";
import text from "@/src/components/ui/text.module.css";
import { ResetRequestForm } from "./reset-request-form";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPanel title="Reset your password" description="Enter the email address you used for your account."
      footer={<Link className={text.textLink} href="/sign-in">Return to sign-in</Link>}>
      <ResetRequestForm />
    </AuthPanel>
  );
}
