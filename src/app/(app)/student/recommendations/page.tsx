import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { ButtonLink } from "@/src/components/ui/button";
import { Link } from "@/src/components/ui/navigation-link";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { PageHeader } from "@/src/components/ui/page-header";
import { PATHS } from "@/src/config/paths";
import { readPathConversations } from "@/src/features/recommendations/paths/path-workspace.server";
import { StartPathConversation } from "@/src/features/recommendations/paths/start-path-conversation";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";

export const metadata = { title: "AI recommendations" };

export default function Page({ searchParams }: PageProps<"/student/recommendations">) {
  return <Suspense fallback={<PageFallback status="Loading AI recommendations" />}><Recommendations searchParams={searchParams} /></Suspense>;
}

async function Recommendations({ searchParams }: Pick<PageProps<"/student/recommendations">, "searchParams">) {
  await connection();
  const result = await readPathConversations();
  if (result.status === "unavailable") return <AccessUnavailable />;
  if (result.status !== "ready") notFound();
  if ((await searchParams).view === "new") {
    return <>
      <PageHeader title="New conversation"
        description="Describe what you want to learn. Recommendations use your saved profile, diagnostic results, and course progress."
        actions={<ButtonLink href={PATHS.STUDENT.RECOMMENDATIONS}>Conversations</ButtonLink>} />
      <StartPathConversation />
    </>;
  }

  return (
    <>
      <PageHeader title="AI recommendations"
        actions={<ButtonLink href={`${PATHS.STUDENT.RECOMMENDATIONS}?view=new`} variant="primary">Start a new conversation</ButtonLink>} />
      <section className={panel.panel} aria-labelledby="previous-conversations">
        <div className={panel.panelHeader}><h2 id="previous-conversations">Previous conversations</h2></div>
        <div className={panel.panelBody}>
          {result.value.length === 0 ? <p>No conversations yet.</p> : (
            <ul>{result.value.map((conversation) => (
              <li key={conversation.id}>
                <Link href={PATHS.STUDENT.RECOMMENDATION(conversation.id)} className={text.textLink}>{conversation.title}</Link>
              </li>
            ))}</ul>
          )}
        </div>
      </section>
    </>
  );
}
