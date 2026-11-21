import Link from "next/link";
import { PageTitle } from "@/src/components/ui/page-title";
import { RegistrationForm } from "./registration-form";
import "@/src/styles/phase-one.css";
import styles from "./registration.module.css";

export const metadata = { title: "Create your account" };

export default function RegisterPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>Create your account</PageTitle>
          <p>Apply for student or professor access. You’ll confirm your email after submitting.</p>
        </div>
        <RegistrationForm />
        <Link className={styles.signIn} href="/sign-in">Back to sign in</Link>
      </div>
    </main>
  );
}
