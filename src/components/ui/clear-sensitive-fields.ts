export function clearSensitiveFieldsOnHide(form: HTMLFormElement | null): (() => void) | undefined {
  if (!form) return;

  // Next.js can hide a route while keeping its uncontrolled inputs in the DOM.
  return () => {
    for (const input of form.querySelectorAll<HTMLInputElement>(
      'input[type="password"], input[data-password-input], input[autocomplete="one-time-code"]',
    )) {
      input.value = "";
    }
  };
}
