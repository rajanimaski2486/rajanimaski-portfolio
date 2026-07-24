import fs from "fs";
import path from "path";
import { PageFrame } from "@/components/page-frame";
import { InlineInvite } from "@/components/inline-invite";

export const metadata = { title: "Why trust Rajani's AI Assistant? · Rajani Maski" };

type Metrics = Record<string, number | null>;

type CategoryBreakdown = {
  count: number;
  pass_at_1: number;
  pass_at_k: number;
  metrics: Metrics;
};

type CaseResult = {
  query_id: string;
  query: string;
  category: string;
  pass_at_1: boolean;
  pass_at_k: boolean;
  scores: Metrics;
};

type Report = {
  eval_version: string;
  git_commit: string;
  dataset_size: number;
  k: number;
  model: string;
  timestamp: string;
  pass_at_1: number;
  pass_at_k: number;
  metrics: Metrics;
  latency: { p50_ms: number; p95_ms: number; avg_tokens_per_query: number };
  by_category: Record<string, CategoryBreakdown>;
  cases: CaseResult[];
};

function loadReport(): Report | null {
  try {
    const p = path.join(process.cwd(), "eval", "report.json");
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch {
    return null;
  }
}

function pct(v: number | null | undefined): string {
  if (v == null) return "n/a";
  return `${Math.round(v * 100)}%`;
}

function formatDate(ts: string): string {
  try {
    const y = ts.slice(0, 4);
    const m = ts.slice(4, 6);
    const d = ts.slice(6, 8);
    return `${y}-${m}-${d}`;
  } catch {
    return ts;
  }
}

const METRIC_INFO: Record<string, { label: string; description: string }> = {
  tool_correctness: {
    label: "Tool correctness",
    description: "Did the agent pick the right retrieval tools for the question?",
  },
  retrieval_grounding: {
    label: "Retrieval grounding",
    description: "Did the agent find the specific documents needed to answer?",
  },
  faithfulness: {
    label: "Faithfulness",
    description: "Is every claim in the answer supported by the retrieved chunks?",
  },
  answer_constraints: {
    label: "Answer constraints",
    description: "Does the answer contain the expected facts and avoid fabrication?",
  },
  step_efficiency: {
    label: "Step efficiency",
    description: "Did the agent solve it in the fewest tool calls possible?",
  },
  answer_quality: {
    label: "Answer quality",
    description: "Is the answer relevant, concise, and helpful?",
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  single_tool: "Single tool",
  multi_tool: "Multi tool",
  ambiguous: "Ambiguous",
  out_of_scope: "Out of scope",
};

function Bar({ value }: { value: number | null | undefined }) {
  if (value == null) return null;
  const w = Math.round(value * 100);
  return (
    <div className="mt-1.5 h-1 w-full rounded-full bg-white/[0.06]">
      <div
        className="h-full rounded-full transition-all"
        style={{
          width: `${w}%`,
          backgroundColor: w >= 80 ? "var(--accent)" : "#e5a04b",
          opacity: w === 100 ? 1 : 0.8,
        }}
      />
    </div>
  );
}

export default function EvaluationPage() {
  const report = loadReport();

  if (!report) {
    return (
      <PageFrame
        eyebrow="EVALUATION"
        title="Why trust Rajani's AI Assistant?"
        intro="The evaluation harness has not been run yet."
      >
        <div className="rounded-md border bg-surface p-6">
          <p className="text-[13px] text-secondary">
            Run the eval to generate results:
          </p>
          <pre className="mt-3 rounded border bg-base px-3 py-2 font-meta text-[11px] text-accent">
            npm run eval -- --k 4
          </pre>
          <p className="mt-3 text-[12px] text-tertiary">
            This runs the full golden dataset against the live agent, scores
            each trajectory, and writes eval/report.json.
          </p>
        </div>
      </PageFrame>
    );
  }

  const gateMetrics = ["tool_correctness", "retrieval_grounding", "faithfulness", "answer_constraints"];
  const infoMetrics = ["step_efficiency", "answer_quality"];
  const allMetrics = [...gateMetrics, ...infoMetrics].filter(
    (m) => report.metrics[m] != null
  );
  const categories = Object.entries(report.by_category);

  return (
    <PageFrame
      eyebrow="EVALUATION"
      title="Why trust Rajani's AI Assistant?"
    >
      <p className="text-[13.5px] leading-relaxed text-secondary">
        This page shows how the AI Agent was evaluated. It checks each step
        the agent took, including the tools it used, the information it found
        about Rajani in her portfolio, and whether its final answer stayed
        true to that information. The agent uses{" "}
        <span className="text-primary">{report.model}</span> for reasoning.
      </p>

      {/* ── Headline: pass@1 vs pass@k ── */}
      <section className="mt-8 grid grid-cols-2 gap-3">
        <div className="rounded-md border bg-surface px-4 py-3">
          <p className="font-meta text-[10px] uppercase tracking-[0.2em] text-primary">
            pass@1
          </p>
          <p className="mt-1 text-[20px] leading-none text-accent">
            {pct(report.pass_at_1)}
          </p>
          <p className="mt-1.5 text-[12px] leading-snug text-secondary">
            Single run accuracy
          </p>
        </div>
        <div className="rounded-md border bg-surface px-4 py-3">
          <p className="font-meta text-[10px] uppercase tracking-[0.2em] text-primary">
            pass@{report.k}
          </p>
          <p className="mt-1 text-[20px] leading-none text-accent">
            {pct(report.pass_at_k)}
          </p>
          <p className="mt-1.5 text-[12px] leading-snug text-secondary">
            All {report.k} runs correct
          </p>
        </div>
      </section>

      <p className="mt-3 text-[12px] leading-snug text-tertiary">
        pass@1 measures whether the agent gets it right on any single run.
        pass@{report.k} requires all {report.k} runs to pass — the gap
        between the two reveals how reliable the agent is across repeated
        attempts on the same query.
      </p>

      {/* ── Metric cards ── */}
      <section className="mt-8">
        <h2 className="font-meta text-[11px] uppercase tracking-[0.2em] text-tertiary">
          What gets measured
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {allMetrics.map((m) => {
            const info = METRIC_INFO[m] ?? { label: m, description: "" };
            return (
              <div key={m} className="rounded-md border bg-surface px-4 py-3">
                <p className="text-[13px] text-primary">
                  {info.label}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-tertiary">
                  {info.description}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[16px] leading-none text-primary">
                    {pct(report.metrics[m])}
                  </span>
                  {gateMetrics.includes(m) && (
                    <span className="rounded border px-1.5 py-0.5 font-meta text-[9px] text-tertiary">
                      gate
                    </span>
                  )}
                </div>
                <Bar value={report.metrics[m]} />
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-tertiary">
          Gate metrics must all pass for a run to count as correct.
          Step efficiency and answer quality are informational.
        </p>
      </section>

      {/* ── Latency & cost ── */}
      <section className="mt-8">
        <h2 className="font-meta text-[11px] uppercase tracking-[0.2em] text-tertiary">
          Latency and cost
        </h2>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <div className="rounded-md border bg-surface px-4 py-3">
            <p className="font-meta text-[10px] text-tertiary">p50 latency</p>
            <p className="mt-1 text-[16px] leading-none text-primary">
              {report.latency.p50_ms.toLocaleString()}
              <span className="ml-1 text-[11px] text-tertiary">ms</span>
            </p>
          </div>
          <div className="rounded-md border bg-surface px-4 py-3">
            <p className="font-meta text-[10px] text-tertiary">p95 latency</p>
            <p className="mt-1 text-[16px] leading-none text-primary">
              {report.latency.p95_ms.toLocaleString()}
              <span className="ml-1 text-[11px] text-tertiary">ms</span>
            </p>
          </div>
          <div className="rounded-md border bg-surface px-4 py-3">
            <p className="font-meta text-[10px] text-tertiary">Avg tokens</p>
            <p className="mt-1 text-[16px] leading-none text-primary">
              {report.latency.avg_tokens_per_query.toLocaleString()}
              <span className="ml-1 text-[11px] text-tertiary">/ query</span>
            </p>
          </div>
        </div>
      </section>

      {/* ── Per-category breakdown ── */}
      <section className="mt-8">
        <h2 className="font-meta text-[11px] uppercase tracking-[0.2em] text-tertiary">
          By category
        </h2>
        <div className="mt-3 overflow-x-auto rounded-md border">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b bg-surface text-left font-meta text-[11px] text-tertiary">
                <th className="sticky left-0 bg-surface px-3 py-2">Category</th>
                <th className="px-3 py-2 text-right">n</th>
                <th className="px-3 py-2 text-right">pass@1</th>
                <th className="px-3 py-2 text-right">pass@{report.k}</th>
                {allMetrics.map((m) => (
                  <th key={m} className="whitespace-nowrap px-3 py-2 text-right">
                    {(METRIC_INFO[m]?.label ?? m)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map(([cat, data]) => (
                <tr key={cat} className="border-b last:border-0">
                  <td className="sticky left-0 whitespace-nowrap bg-base px-3 py-2 font-meta text-secondary">
                    {CATEGORY_LABELS[cat] ?? cat}
                  </td>
                  <td className="px-3 py-2 text-right text-tertiary">
                    {data.count}
                  </td>
                  <td className="px-3 py-2 text-right text-primary">
                    {pct(data.pass_at_1)}
                  </td>
                  <td className="px-3 py-2 text-right text-primary">
                    {pct(data.pass_at_k)}
                  </td>
                  {allMetrics.map((m) => (
                    <td key={m} className="px-3 py-2 text-right text-secondary">
                      {pct(data.metrics[m])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Per-case results ── */}
      <section className="mt-8">
        <h2 className="font-meta text-[11px] uppercase tracking-[0.2em] text-tertiary">
          Test cases
        </h2>
        <ul className="mt-3 space-y-2">
          {report.cases.map((c) => (
            <li key={c.query_id} className="rounded-md border bg-surface p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                        c.pass_at_k ? "bg-accent" : "bg-[#e5a04b]"
                      }`}
                    />
                    <span className="font-meta text-[11px] text-tertiary">
                      {c.query_id}
                    </span>
                    <span className="rounded-full border px-2 py-0.5 font-meta text-[10px] text-tertiary">
                      {CATEGORY_LABELS[c.category] ?? c.category}
                    </span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-secondary">
                    {c.query}
                  </p>
                </div>
                <div className="shrink-0 text-right font-meta text-[11px]">
                  <span className={c.pass_at_1 ? "text-accent" : "text-[#e5a04b]"}>
                    @1 {c.pass_at_1 ? "pass" : "fail"}
                  </span>
                  <br />
                  <span className={c.pass_at_k ? "text-accent" : "text-[#e5a04b]"}>
                    @{report.k} {c.pass_at_k ? "pass" : "fail"}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Methodology ── */}
      <section className="mt-10 rounded-md border bg-surface p-5">
        <h2 className="font-meta text-[11px] uppercase tracking-[0.2em] text-tertiary">
          Methodology
        </h2>
        <p className="mt-3 text-[12.5px] leading-relaxed text-secondary">
          Trajectory-based evaluation harness implementing pass^k, a reliability
          metric introduced in tau-bench (Yao et al., ICLR 2025), with verifiable
          predicate scoring in the style of tau-Rec (arXiv 2606.10156).
        </p>
        <p className="mt-3 text-[12.5px] leading-relaxed text-secondary">
          Each query in the golden dataset is run {report.k} times against the
          live agent. A run passes only when all gate metrics score 1.0: the
          agent must call the correct tools, retrieve the expected documents,
          produce an answer that satisfies mechanically checkable predicates,
          and (when the judge is enabled) remain faithful to the retrieved
          chunks. pass@1 measures single-run accuracy; pass@{report.k}{" "}
          requires every run to pass, exposing nondeterminism.
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 font-meta text-[11px] sm:grid-cols-3">
          <div>
            <dt className="text-tertiary">Dataset</dt>
            <dd className="text-secondary">{report.dataset_size} cases</dd>
          </div>
          <div>
            <dt className="text-tertiary">Runs per query</dt>
            <dd className="text-secondary">k = {report.k}</dd>
          </div>
          <div>
            <dt className="text-tertiary">Model</dt>
            <dd className="text-secondary">{report.model}</dd>
          </div>
          <div>
            <dt className="text-tertiary">Commit</dt>
            <dd className="text-secondary">{report.git_commit}</dd>
          </div>
          <div>
            <dt className="text-tertiary">Date</dt>
            <dd className="text-secondary">{formatDate(report.timestamp)}</dd>
          </div>
          <div>
            <dt className="text-tertiary">Eval code</dt>
            <dd>
              <a
                href="https://github.com/rajanim/rajanimaski_portfolio/tree/main/eval"
                target="_blank"
                rel="noreferrer"
                className="text-accent"
              >
                eval/
              </a>
            </dd>
          </div>
        </dl>
      </section>

      <div className="mt-8">
        <InlineInvite prompt="How does the evaluation harness work?">
          Ask the agent about{" "}
          <span className="text-accent">the evaluation methodology</span>
        </InlineInvite>
      </div>
    </PageFrame>
  );
}
