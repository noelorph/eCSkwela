import { PageTitle } from "@/src/components/ui/page-title";
import Link from "next/link";
import { redirect } from "next/navigation";
import "@/src/styles/phase-one.css";
import { RequestLinkButton } from "./request-link-button";

export const metadata = { title: "This password reset link cannot be used" };

async function requestNewLink() {
  "use server";
  redirect("/forgot-password");
}

export default function InvalidResetPage() {
  return (
    <main className="phase-one-page">
      <div className="phase-one-panel">
        <div className="phase-one-heading">
          <PageTitle>This password reset link cannot be used</PageTitle>
          <p>It may be invalid or expired. Request a new link to continue.</p>
        </div>
        <form className="phase-one-form" action={requestNewLink}><RequestLinkButton /></form>
        <p className="phase-one-notice">If you just submitted a new password, try signing in with it.</p>
        <div className="phase-one-links">
          <Link className="phase-one-link" href="/sign-in">Sign in</Link>
        </div>
      </div>
    </main>
  );
}
