const completionDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "long",
  timeZone: "Asia/Manila",
});

export function CourseBadge({ badge }: { badge: { title: string; completed_at: string } }) {
  return (
    <article className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-950">
      <h3 className="font-semibold">{badge.title}</h3>
      <p className="text-sm">Course completion badge</p>
      <p className="text-sm">Completed <time dateTime={badge.completed_at}>
        {completionDate.format(new Date(badge.completed_at))}
      </time></p>
    </article>
  );
}
