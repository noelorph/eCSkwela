import { PublicFrame } from "@/src/app/_components/public-frame";
import { Button, buttonClass } from "@/src/components/ui/button";
import { AuthPanel } from "@/src/features/accounts/authentication/components/auth-panel";

export const pageLoadErrorTitle = "This page couldn’t load";

export function PageLoadError({ retry }: { retry?: () => void }) {
  return (
    <PublicFrame>
      <AuthPanel title={pageLoadErrorTitle} description="Try loading the page again.">
        {retry
          ? <Button variant="primary" onClick={retry}>Try again</Button>
          : <a href="" className={buttonClass} data-variant="primary">Try again</a>}
      </AuthPanel>
    </PublicFrame>
  );
}
