import { PRA_RESEARCH_CHECKED_ON, PRA_RESEARCH_TOPICS, praResearchPeriodNotice } from "@/lib/sales-tax/pra/research-guidance";

/** Read-only reference; no tax, review, database or portal state is changed. */
export function PraResearchGuidance({ periodStart, periodEnd }: { periodStart: string; periodEnd: string }) {
  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950" aria-labelledby="pra-research-heading">
      <h3 id="pra-research-heading" className="font-semibold">PRA research: review before filing</h3>
      <p className="mt-2 text-sm leading-6">Reference only, checked {PRA_RESEARCH_CHECKED_ON}. The 2026–27 compilation was supplied by the user and has not been authenticated as an official current edition. Later changes and extensions may exist. Nothing below determines your tax, eligibility, due date or filing status.</p>
      <p className="mt-2 rounded-lg border border-amber-200 bg-white/70 p-3 text-sm" role="note">{praResearchPeriodNotice(periodStart, periodEnd)}</p>
      <div className="mt-3 space-y-2">
        {PRA_RESEARCH_TOPICS.map((topic) => (
          <details key={topic.id} className="rounded-lg border border-amber-200 bg-white/80 p-3">
            <summary className="cursor-pointer text-sm font-semibold">{topic.title}</summary>
            <p className="mt-2 text-sm leading-6">{topic.reference}</p>
            <p className="mt-2 text-sm leading-6"><strong>Review:</strong> {topic.review}</p>
            <p className="mt-2 text-xs leading-5"><strong>Source:</strong> {topic.source}{topic.sourceUrl && <> {" "}<a className="underline underline-offset-2" href={topic.sourceUrl} target="_blank" rel="noreferrer">Open source link (availability and currentness unverified)</a>.</>}</p>
          </details>
        ))}
      </div>
      <p className="mt-3 text-xs leading-5">No facts, acknowledgements or checklist responses in this reference are saved. Ask PRA or a qualified adviser to confirm the current position for your facts before filing.</p>
    </section>
  );
}
