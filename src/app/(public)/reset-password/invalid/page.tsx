import { PageTitle } from "@/src/components/ui/page-title";
import { redirect } from "next/navigation";
import { RequestLinkButton } from "./request-link-button";

export const metadata = { title: "This password reset link cannot be used" };

async function requestNewLink() {
  "use server";
  redirect("/forgot-password");
}

export default function InvalidResetPage() {
  return (
    <main className="account-surface account-surface-auth">
      <PageTitle>This password reset link cannot be used</PageTitle>
      <p>It may be invalid or expired. Request a new link to continue.</p>
      <form action={requestNewLink}><RequestLinkButton /></form>
    </main>
  );
}
