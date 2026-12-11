"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { loadCatalogueView } from "../actions/load-catalogue-view";
import { clearCatalogueCache, readCatalogueCache, storeCatalogueCache } from "../catalogue-cache";
import { catalogueSelection, type CatalogueCard, type CatalogueSelection } from "../catalogue-entry";
import { PATHS } from "@/src/config/paths";
import { setCourseBookmark } from "@/src/features/learning/enrollment/actions/set-course-bookmark";
import { CourseCard, CourseCardList, CourseCardListSkeleton } from "./course-card";
import { CourseActionForm } from "../../shared/components/course-action-form";
import { EmptyState } from "@/src/components/ui/empty-state";
import { PageHeader } from "@/src/components/ui/page-header";
import panel from "@/src/components/ui/panel.module.css";
import { Tabs } from "@/src/components/ui/tabs";

export function CatalogueView({ initialView }: { initialView: CatalogueSelection }) {
  const pathname = usePathname();
  const viewedRevisions = useRef(new Map<CatalogueSelection, string>());
  useLayoutEffect(() => {
    const revisions = viewedRevisions.current;
    return () => revisions.clear();
  }, [pathname]);

  const searchParams = useSearchParams();
  const view = searchParams ? catalogueSelection(searchParams.get("view")) : initialView;
  const header = useRef<HTMLDivElement>(null);
  const saved = view === "saved";
  const enrolled = view === "enrolled";
  return (
    <>
      <div ref={header}>
        <PageHeader key={view} title={saved ? "Saved courses" : enrolled ? "Enrolled courses" : "Browse courses"}
          description={saved
            ? "Courses you bookmarked. Saving a course does not enrol you."
            : enrolled
              ? "Supplementary courses you’re enrolled in."
              : "Supplementary courses you can enrol in and study at any time."} />
      </div>
      <Tabs label="Course catalogue" onSelect={(href) => window.history.pushState(null, "", href)} tabs={[
        { href: PATHS.STUDENT.COURSES, label: "Enrolled", current: enrolled },
        { href: `${PATHS.STUDENT.COURSES}?view=all`, label: "All courses", current: view === "all" },
        { href: `${PATHS.STUDENT.COURSES}?view=saved`, label: "Saved", current: saved },
      ]} />
      <CatalogueResults key={view} view={view} viewedRevisions={viewedRevisions} onBookmarkSaved={saved ? () => header.current?.querySelector("h1")?.focus() : undefined} />
    </>
  );
}

type Results =
  | { status: "checking" | "loading" | "unavailable" }
  | { status: "ready"; cards: CatalogueCard[] };

function CatalogueResults({ view, viewedRevisions, onBookmarkSaved }: {
  view: CatalogueSelection;
  viewedRevisions: RefObject<Map<CatalogueSelection, string>>;
  onBookmarkSaved?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [results, setResults] = useState<Results>({ status: "checking" });
  const [refresh, setRefresh] = useState(0);
  const content = useRef<HTMLDivElement>(null);
  const validated = useRef(false);
  const saved = view === "saved";
  const enrolled = view === "enrolled";

  useLayoutEffect(() => {
    // React can restore a previously hidden page with its state intact.
    // Hide those cards before paint until this visit passes the server check.
    const container = content.current;
    validated.current = false;
    container?.setAttribute("hidden", "");
    if (pathname !== PATHS.STUDENT.COURSES) return;
    const revisions = viewedRevisions.current;
    let active = true;
    let request = 0;

    function validate() {
      const currentRequest = ++request;
      validated.current = false;
      container?.setAttribute("hidden", "");
      const { entry, generation } = readCatalogueCache(view);
      // Switching tabs within the open catalogue only displays data the browser
      // already received. Leaving the catalogue requires a fresh server check.
      if (entry && revisions.get(view) === entry.revision) {
        validated.current = true;
        setResults({ status: "ready", cards: entry.cards });
        return;
      }
      void Promise.resolve().then(async () => {
        if (!active || currentRequest !== request) return;
        setResults({ status: entry ? "checking" : "loading" });
        try {
          const result = await loadCatalogueView({ view, revision: entry?.revision });
          if (!active || currentRequest !== request) return;
          if (readCatalogueCache(view).generation !== generation) {
            setResults({ status: "unavailable" });
            return;
          }
          if (result.status === "loaded") {
            storeCatalogueCache(view, result.scope, { revision: result.revision, cards: result.cards });
            revisions.set(view, result.revision);
            validated.current = true;
            setResults({ status: "ready", cards: result.cards });
          } else if (result.status === "unchanged" && entry) {
            revisions.set(view, entry.revision);
            validated.current = true;
            setResults({ status: "ready", cards: entry.cards });
          } else {
            revisions.clear();
            clearCatalogueCache();
            setResults({ status: "unavailable" });
            if (result.status === "redirect") router.replace(result.href);
          }
        } catch {
          if (active && currentRequest === request) setResults({ status: "unavailable" });
        }
      });
    }

    function onPageHide() {
      request += 1;
      validated.current = false;
      container?.setAttribute("hidden", "");
      revisions.clear();
      clearCatalogueCache();
    }

    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) validate();
    }

    validate();
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      active = false;
      validated.current = false;
      container?.setAttribute("hidden", "");
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [pathname, refresh, router, view, viewedRevisions]);

  useLayoutEffect(() => {
    if (validated.current && results.status === "ready") content.current?.removeAttribute("hidden");
  }, [results]);

  const bookmark: typeof setCourseBookmark = async (previous, form) => {
    const result = await setCourseBookmark(previous, form);
    if (result.status === "success") {
      viewedRevisions.current.clear();
      onBookmarkSaved?.();
      setRefresh((value) => value + 1);
    }
    return result;
  };

  const courses = results.status === "ready" ? results.cards : [];
  return (
    <>
      {results.status === "unavailable" && <AccessUnavailable />}
      <div role="group" aria-label="Course list" aria-busy={results.status === "loading" || results.status === "checking"}>
        {results.status === "loading" && <CourseCardListSkeleton />}
        <div ref={content} hidden>
          {saved && <p role="status" className="sr-only">{courses.length} {courses.length === 1 ? "saved course" : "saved courses"}</p>}
          {courses.length ? (
            <CourseCardList>
              {courses.map((course) => "unavailable" in course ? (
                <CourseCard key={course.id} title="Unavailable course"
                  summary="This course is no longer published. You can remove the bookmark."
                  action={
                    <CourseActionForm action={bookmark} fields={{ course_id: course.id, saved: "false" }}
                      label="Remove unavailable bookmark" pendingMessage="Removing bookmark" variant="secondary" />
                  } />
              ) : (
                <CourseCard key={course.id} title={course.title ?? ""} href={PATHS.STUDENT.COURSE(course.id)}
                  version={course.version_number} summary={course.summary} enrolled={course.enrolled}
                  action={
                    <CourseActionForm action={bookmark}
                      fields={{ course_id: course.id, saved: String(!course.saved) }}
                      label={course.saved ? "Remove from saved courses" : "Save course"}
                      labelContext={course.title ?? undefined}
                      pendingMessage={course.saved ? "Removing bookmark" : "Saving course"} variant="secondary" />
                  } />
              ))}
            </CourseCardList>
          ) : (
            <section aria-label="No courses" className={panel.panel}>
              <div className={panel.panelBody}>
                <EmptyState icon={saved ? "saved" : "courses"}>
                  <p>{saved ? "You have no saved courses."
                    : enrolled ? "You have no enrolled courses in the catalogue. Explore All courses to get started."
                      : "There are no published courses available yet."}</p>
                </EmptyState>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
