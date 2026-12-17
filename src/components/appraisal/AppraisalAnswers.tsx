import { APPRAISAL_SECTIONS, type AppraisalAnswers as Answers } from "@/lib/appraisal-questions";

/** Read-only view of a submitted (or draft) appraisal form. */
export function AppraisalAnswers({ answers }: { answers: Answers }) {
  return (
    <div className="flex flex-col gap-6">
      {APPRAISAL_SECTIONS.map((section) => (
        <section key={section.title}>
          <h3 className="ef-h3 mb-1">{section.title}</h3>
          {section.note && <p className="ef-caption mb-2">{section.note}</p>}
          <dl className="flex flex-col gap-3">
            {section.questions.map((q) => {
              const value = answers[q.id];
              return (
                <div key={q.id}>
                  <dt className="ef-small font-semibold">{q.text}</dt>
                  <dd className="ef-small mt-1 whitespace-pre-wrap">
                    {value === undefined || value === "" ? (
                      <span className="ef-caption">Not answered</span>
                    ) : q.kind === "rating" ? (
                      <span className="ef-badge ef-badge-info">{value} / 5</span>
                    ) : (
                      String(value)
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
}

/** The observations, goals and KPIs an admin sent after the appraisal meeting. */
export function AppraisalFeedback({
  observations,
  goals,
  kpis,
}: {
  observations: string | null;
  goals: string | null;
  kpis: string | null;
}) {
  const items = [
    { title: "Observations", value: observations },
    { title: "Goals", value: goals },
    { title: "KPIs", value: kpis },
  ];
  return (
    <div className="flex flex-col gap-4">
      {items.map((item) => (
        <section key={item.title}>
          <h3 className="ef-h3 mb-1">{item.title}</h3>
          <p className="ef-small whitespace-pre-wrap">{item.value}</p>
        </section>
      ))}
    </div>
  );
}
