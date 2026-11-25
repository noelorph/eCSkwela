import Link from "next/link";
import { StudentIcon } from "@/src/components/student/student-icons";
import ui from "@/src/components/student/student-ui.module.css";
import { AssessmentDate } from "./assessment-history";
import type { HomeBadge } from "./home-metrics";
import styles from "./student-home.module.css";

export function BadgesStrip({ badges }: { badges: ReadonlyArray<HomeBadge> }) {
  return (
    <section aria-labelledby="badges-heading" className={ui.panel}>
      <div className={ui.panelHeader}>
        <div className={ui.actions}>
          <h2 id="badges-heading"><StudentIcon name="award" />Earned badges</h2>
          <span className={styles.count}>{badges.length}<span className="sr-only"> earned</span></span>
        </div>
        <Link href="/student/courses?view=saved" className={ui.textLink}><StudentIcon name="saved" size={16} />Saved courses</Link>
      </div>
      <div className={ui.panelBody}>
        {badges.length ? (
          <div className={styles.badges}>
            {badges.map((badge) => (
              <article key={badge.completion_id} className={styles.badge}>
                <span className={styles.badgeIcon}><StudentIcon name="award" /></span>
                <div>
                  <h3>{badge.title}</h3>
                  <p className={styles.badgeKind}>Course completion badge</p>
                  <p>Completed <AssessmentDate date={badge.completed_at} /></p>
                </div>
              </article>
            ))}
          </div>
        ) : <p className={ui.meta}>Verified course completions will appear here.</p>}
      </div>
    </section>
  );
}
