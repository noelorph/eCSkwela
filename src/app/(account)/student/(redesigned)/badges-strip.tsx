import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import actions from "@/src/components/ui/actions.module.css";
import { AssessmentDate } from "@/src/features/assessments/attempts/assessment-history";
import type { HomeBadge } from "./home-metrics";
import styles from "./student-home.module.css";

export function BadgesStrip({ badges }: { badges: ReadonlyArray<HomeBadge> }) {
  return (
    <section aria-labelledby="badges-heading" className={panel.panel}>
      <div className={panel.panelHeader}>
        <div className={actions.actions}>
          <h2 id="badges-heading"><Icon name="award" />Earned badges</h2>
          <span className={styles.count}>{badges.length}<span className="sr-only"> earned</span></span>
        </div>
        <Link href="/student/courses?view=saved" className={text.textLink}><Icon name="saved" size={16} />Saved courses</Link>
      </div>
      <div className={panel.panelBody}>
        {badges.length ? (
          <div className={styles.badges}>
            {badges.map((badge) => (
              <article key={badge.completion_id} className={styles.badge}>
                <span className={styles.badgeIcon}><Icon name="award" /></span>
                <div>
                  <h3>{badge.title}</h3>
                  <p className={styles.badgeKind}>Course completion badge</p>
                  <p>Completed <AssessmentDate date={badge.completed_at} /></p>
                </div>
              </article>
            ))}
          </div>
        ) : <p className={text.meta}>Verified course completions will appear here.</p>}
      </div>
    </section>
  );
}
