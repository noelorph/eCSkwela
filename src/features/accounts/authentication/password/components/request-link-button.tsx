import { SubmitButton } from "@/src/components/ui/submit-button";
import { formClasses as form } from "@/src/components/ui/field";

export function RequestLinkButton() {
  return <SubmitButton unstyled data-phase-one-action="primary" className={form.submit} pendingMessage="Requesting a new link">
    Request a new link
  </SubmitButton>;
}
