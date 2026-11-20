import { PageTitle } from "@/src/components/ui/page-title";
import { RegistrationForm } from "./registration-form";

export const metadata = { title: "Register" };

export default function RegisterPage() {
  return (
    <main className="account-surface account-surface-auth">
      <PageTitle>Register</PageTitle>
      <p>Apply for a student or professor account.</p>
      <RegistrationForm />
    </main>
  );
}
