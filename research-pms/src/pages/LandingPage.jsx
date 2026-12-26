import { Link } from 'react-router-dom';
import { Archive, ArrowRight, BarChart3, BookOpenCheck, Check, ClipboardCheck, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { buttonStyles } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';

/**
 * Public landing page for signed-out visitors, from Simon's Stitch design
 * ("ResearchHub Landing", light + dark). Authenticated users never see it:
 * App.jsx sends them straight to their role home.
 */

const WORKFLOW = [
  ['Title & proposal', 'Groups submit three title options with full proposals. The department approves one, asks for adjustments, or declines — with the reasoning on record.'],
  ['Advisor review', 'An advisor is assigned by workload, then reviews the proposal in versions. Every comment and decision stays attached to the project.'],
  ['Progress reports', 'Milestone reports with attachments, late flags and advisor feedback, so a group always knows what is due and what was said last time.'],
  ['Evaluation & defense', 'Advisor and examiner score against the same rubric. Marks publish to each student individually once both sides are in.'],
];

const ROLES = [
  ['Students', 'Submit titles, track milestones, message their advisor and see their own results.'],
  ['Advisors', 'Review proposals and progress for assigned groups, with workload kept visible.'],
  ['Examiners', 'Assess final submissions against the rubric, independent of the advisor.'],
  ['Department admin', 'Approve titles, assign advisors and report across the whole cohort.'],
  ['System admin', 'Manage accounts, settings and the audit trail behind every action.'],
];

function Brand() {
  return (
    <span className="flex items-center gap-3">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-brand text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_8px_18px_-8px_var(--brand)]">
        <BookOpenCheck className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-[0.9375rem] font-bold leading-tight text-foreground">ResearchHub</span>
        <span className="block truncate text-[11px] text-muted-foreground">St. Mary&rsquo;s University</span>
      </span>
    </span>
  );
}

function PreviewCard() {
  return (
    <figure className="glass-strong relative rounded-2xl p-5 sm:p-6" aria-label="Preview of a student project workspace">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="rh-mono text-xs text-primary">PRJ-01 · SENIOR I</p>
        <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Workspace preview</p>
      </div>
      <h2 className="mt-3 text-lg font-semibold leading-snug text-foreground">
        University Research Management System
      </h2>
      <div className="mt-5">
        <div className="mb-1.5 flex items-baseline justify-between text-xs text-muted-foreground">
          <span>Milestone completion</span>
          <span className="rh-mono text-sm text-foreground">60%</span>
        </div>
        <ProgressBar value={60} />
      </div>
      <ol className="mt-6 space-y-0">
        {[
          ['Title approved', true],
          ['Advisor assigned', true],
          ['Proposal v2 — approved by advisor', true],
          ['Development active', false],
          ['Evaluation pending', false],
        ].map(([label, done], index, list) => (
          <li key={label} className="relative flex gap-3 pb-4 last:pb-0">
            {index < list.length - 1 && <span className="absolute left-[9px] top-5 h-full w-px bg-border" aria-hidden="true" />}
            <span className={`z-10 inline-flex size-5 shrink-0 items-center justify-center rounded-full border ${done ? 'border-accent bg-accent text-white' : 'border-border bg-surface text-muted-foreground'}`}>
              {done ? <Check className="size-3" aria-hidden="true" /> : <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
            </span>
            <span className={`text-sm ${done ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{label}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2 border-t border-border/70 pt-4">
        <p className="text-xs text-muted-foreground">Next defense</p>
        <p className="text-sm text-foreground">
          in <span className="rh-mono font-medium">42 days</span>
          <span className="rh-mono ml-2 text-xs text-muted-foreground">31 Jan 2027</span>
        </p>
      </div>
    </figure>
  );
}

export function LandingPage() {
  const { resolvedTheme, toggleTheme } = useTheme();
  return (
    <div className="min-h-screen">
      <header className="glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" aria-label="ResearchHub home"><Brand /></Link>
          <nav aria-label="Landing" className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a className="transition-colors hover:text-foreground" href="#workflow">Workflow</a>
            <a className="transition-colors hover:text-foreground" href="#roles">Roles</a>
            <a className="transition-colors hover:text-foreground" href="#archive">Past Archive</a>
          </nav>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface/70 hover:text-foreground sm:size-10"
            >
              {resolvedTheme === 'dark' ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
            </button>
            <Link to="/login" className="hidden min-h-11 items-center px-2 text-sm font-medium text-foreground hover:text-primary sm:inline-flex">Sign in</Link>
            <Link to="/login" className={buttonStyles({ size: 'md' })}>Open Workspace</Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero: editorial split, copy left, real workspace preview right. */}
        <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14 lg:pb-20 lg:pt-20">
          <div>
            <p className="rh-eyebrow">Faculty of Informatics · Senior I &amp; II</p>
            <h1 className="mt-4 max-w-xl text-4xl font-bold leading-[1.08] text-foreground sm:text-5xl">
              Research, organized from first idea to final defense
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground">
              One minimal workspace for St. Mary&rsquo;s students, advisors, examiners and
              administrators — titles, proposals, progress and evaluation in a single
              continuous record, instead of paper forms and scattered email threads.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login" className={buttonStyles({ size: 'lg' })}>
                Submit Research Title <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link to="/login" className={buttonStyles({ variant: 'outline', size: 'lg' })}>
                Browse Past Projects
              </Link>
            </div>
            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-border/80 pt-6">
              <div>
                <dt className="sr-only">Roles</dt>
                <dd className="rh-mono text-2xl font-medium text-foreground">5</dd>
                <dd className="mt-1 text-xs leading-snug text-muted-foreground">Roles, one unified workflow</dd>
              </div>
              <div>
                <dt className="sr-only">Audit-trailed reviews</dt>
                <dd className="rh-mono text-2xl font-medium text-foreground">100%</dd>
                <dd className="mt-1 text-xs leading-snug text-muted-foreground">Audit-trailed reviews</dd>
              </div>
              <div>
                <dt className="sr-only">Senior I to II</dt>
                <dd className="rh-mono text-2xl font-medium text-foreground">I–II</dd>
                <dd className="mt-1 text-xs leading-snug text-muted-foreground">Senior I–II, continuous record</dd>
              </div>
            </dl>
          </div>
          <PreviewCard />
        </section>

        {/* Workflow: numbered rows, not three identical cards. */}
        <section id="workflow" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
            <div>
              <p className="rh-eyebrow">Workflow</p>
              <h2 className="mt-3 text-3xl font-bold leading-tight text-foreground">
                Every stage of senior research in one place
              </h2>
              <p className="mt-4 max-w-md leading-relaxed text-muted-foreground">
                Structured reviews, visible progress and rubric evaluation — the same record
                follows a group from Senior I into Senior II, so nothing has to be re-submitted
                or re-explained.
              </p>
            </div>
            <ol className="divide-y divide-border/80 border-y border-border/80">
              {WORKFLOW.map(([title, body], index) => (
                <li key={title} className="grid gap-2 py-5 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-4">
                  <span className="rh-mono text-sm text-primary">{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">{title}</h3>
                    <p className="mt-1 max-w-xl leading-relaxed text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Roles + archive: asymmetric glass panel beside a plain list. */}
        <section id="roles" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
            <div>
              <p className="rh-eyebrow">Roles</p>
              <h2 className="mt-3 text-3xl font-bold leading-tight text-foreground">
                Everyone sees their part of the same record
              </h2>
              <ul className="mt-8 divide-y divide-border/80 border-y border-border/80">
                {ROLES.map(([title, body]) => (
                  <li key={title} className="grid gap-1 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
                    <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                    <p className="leading-relaxed text-muted-foreground">{body}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div id="archive" className="scroll-mt-24 lg:pt-16">
              <div className="glass rounded-2xl p-6 sm:p-8">
                <Archive className="size-6 text-primary" aria-hidden="true" />
                <h2 className="mt-4 text-2xl font-bold leading-tight text-foreground">
                  Past projects, searchable before you choose a title
                </h2>
                <p className="mt-3 leading-relaxed text-muted-foreground">
                  The archive keeps completed Senior I and II projects — titles, abstracts and
                  documents — so new groups can check what has already been done and build on
                  it instead of repeating it.
                </p>
                <div className="mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <ClipboardCheck className="size-4 text-accent" aria-hidden="true" /> Rubric evaluation
                  </span>
                  <span className="flex items-center gap-2">
                    <BarChart3 className="size-4 text-accent" aria-hidden="true" /> Visible progress
                  </span>
                </div>
                <Link to="/login" className={`${buttonStyles({ variant: 'outline', size: 'md' })} mt-8`}>
                  Browse Past Projects <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/80">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Brand />
          <p>ResearchHub · Faculty of Informatics, St. Mary&rsquo;s University</p>
          <Link to="/login" className="font-medium text-primary hover:underline">Sign in to your workspace</Link>
        </div>
      </footer>
    </div>
  );
}
export default LandingPage;
