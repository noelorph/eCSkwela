import NextLink from "next/link";
import type { ComponentProps } from "react";
import { NavigationFeedback } from "./navigation-feedback";

export function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink {...props}>{children}<NavigationFeedback /></NextLink>;
}
