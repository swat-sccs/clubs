import { getRegistrySummary } from "@/lib/registry";

const number = new Intl.NumberFormat("en-US");

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section className="mt-10 rounded-2xl border border-border bg-card p-6">
      <h2 className="font-heading text-2xl font-semibold">Current students</h2>
      <p className="mt-1 text-muted-foreground">
        Live head count from the student registry, by class year.
      </p>
      {children}
    </section>
  );
}

export function StudentRegistrySummarySkeleton() {
  return (
    <Panel>
      <p className="mt-6 text-muted-foreground">Loading...</p>
    </Panel>
  );
}

/** Rendered inside Suspense: a slow or down registry must not hold up /admin. */
export default async function StudentRegistrySummary() {
  const summary = await getRegistrySummary().catch((error: unknown) => {
    console.error("Student registry summary failed", error);
    return null;
  });
  if (!summary) {
    return (
      <Panel>
        <p className="mt-6 text-muted-foreground">
          The student registry isn&apos;t responding right now.
        </p>
      </Panel>
    );
  }

  const rows = [
    ["All students", summary.total] as const,
    ...summary.classYears.map(
      ({ year, count }) => [`Class of ${year}`, count] as const,
    ),
    // Years with only a few students are combined so nobody is singled out.
    ...(summary.other > 0 ? [["Other years", summary.other] as const] : []),
  ];

  return (
    <Panel>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {rows.map(([label, count]) => (
          <div key={label}>
            <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-heading text-2xl font-bold text-foreground">
              {number.format(count)}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
