import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { Icon } from "@/src/components/ui/icon";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import actions from "@/src/components/ui/actions.module.css";
import { CourseBadge, CourseBadgeGrid } from "@/src/features/learning/progress/components/course-badge";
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
        <Link href={`${PATHS.STUDENT.COURSES}?view=saved`} className={text.textLink}><Icon name="saved" size={16} />Saved courses</Link>
      </div>
      <div className={panel.panelBody}>
        {badges.length ? (
          <CourseBadgeGrid>
            {badges.map((badge) => <CourseBadge key={badge.completion_id} badge={badge} />)}
          </CourseBadgeGrid>
        ) : <p className={text.meta}>Verified course completions will appear here.</p>}
      </div>
    </section>
  );
}
