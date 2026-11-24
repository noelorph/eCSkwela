import { PageTitle } from "@/src/components/ui/page-title";
import { RetryButton } from "@/src/components/ui/retry-button";

export function AccessUnavailable() {
  return (
    <div className="phase-one-heading">
      <PageTitle>Account access unavailable</PageTitle>
      <p role="alert">Your access could not be checked. Try again in a moment.</p>
      <div className="phase-one-actions" data-phase-one-action="primary"><RetryButton /></div>
    </div>
  );
}
