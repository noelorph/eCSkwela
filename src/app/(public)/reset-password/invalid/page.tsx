import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";
import { formClasses as form } from "@/src/components/ui/field";
import { Notice } from "@/src/components/ui/notice";
import text from "@/src/components/ui/text.module.css";
import { RequestLinkButton } from "@/src/features/accounts/authentication/password/components/request-link-button";

export const metadata = { title: "This password reset link cannot be used" };

async function requestNewLink() {
  "use server";
  redirect("/forgot-password");
}

export default function InvalidResetPage() {
  return (
    <AuthPanel title="This password reset link cannot be used"
      description="It may be invalid or expired. Request a new link to continue."
      footer={<Link className={text.textLink} href="/sign-in">Sign in</Link>}>
      <form className={form.form} action={requestNewLink}><RequestLinkButton /></form>
      <Notice>If you just submitted a new password, try signing in with it.</Notice>
    </AuthPanel>
  );
}
