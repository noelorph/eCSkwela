const feedbackTiming = {
  immediate: "Immediately after submission",
  after_attempt_limit: "After the attempt limit",
  never: "Answers and explanations are withheld",
};

export function describeAttempts(remaining: number | null | "unavailable"): string {
  if (remaining === "unavailable") return "Unavailable";
  return remaining === null ? "Unlimited" : String(remaining);
}

export function describeFeedback(timing: keyof typeof feedbackTiming | undefined): string {
  return timing ? feedbackTiming[timing] : "Unavailable";
}
