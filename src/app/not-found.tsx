import { PublicFrame } from "@/src/app/_components/public-frame";
import { ButtonLink } from "@/src/components/ui/button";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PublicFrame>
      <AuthPanel title="404" description="We couldn’t find that page. Check the address or return to sign-in.">
        <ButtonLink href="/sign-in" variant="primary">Return to sign-in</ButtonLink>
      </AuthPanel>
    </PublicFrame>
  );
}
