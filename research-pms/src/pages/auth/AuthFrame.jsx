import { Link } from 'react-router-dom';
import { BookOpenCheck, Check } from 'lucide-react';

export function AuthFrame({ children, eyebrow = 'RESEARCHHUB' }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0a1c30] p-12 text-white lg:flex">
        {/* Quiet colour fields in the product palette, behind frosted glass. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -right-32 -top-32 size-[28rem] rounded-full bg-sky-500/25 blur-3xl" />
          <div className="absolute -bottom-40 -left-24 size-[24rem] rounded-full bg-teal-500/20 blur-3xl" />
        </div>
        <div className="relative">
          <Link to="/" className="flex items-center gap-3" aria-label="ResearchHub home">
            <span className="inline-flex size-10 items-center justify-center rounded-[10px] bg-brand text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]">
              <BookOpenCheck className="size-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-[0.9375rem] font-bold leading-tight">ResearchHub</span>
              <span className="block text-[11px] text-white/65">St. Mary&rsquo;s University</span>
            </span>
          </Link>
          <p className="mt-3 text-sm text-white/65">Faculty of Informatics · Senior I &amp; II</p>
        </div>
        <div className="relative max-w-lg">
          <h2 className="text-4xl font-bold leading-[1.12]">Research, organized from first idea to final defense.</h2>
          <p className="mt-4 leading-relaxed text-white/75">
            One workspace for students, advisors, examiners and administrators — the same
            record from title submission to published result.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              ['Structured reviews', 'Clear decisions and documented feedback.'],
              ['Visible progress', 'Milestones, reports and deadlines together.'],
              ['Accountable workflows', 'Role-based access and an activity trail.'],
            ].map(([title, body]) => (
              <li key={title} className="flex gap-3">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 backdrop-blur-sm">
                  <Check className="size-4" aria-hidden="true" />
                </span>
                <span>
                  <b className="font-display">{title}</b>
                  <span className="block text-sm text-white/70">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/55">University research project management, tracking and approval</p>
      </aside>
      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="glass-strong w-full max-w-md rounded-2xl p-6 sm:p-8">
          <Link to="/" className="mb-8 flex items-center gap-3 lg:hidden" aria-label="ResearchHub home">
            <span className="inline-flex size-10 items-center justify-center rounded-[10px] bg-brand text-white">
              <BookOpenCheck className="size-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-[0.9375rem] font-bold leading-tight text-foreground">ResearchHub</span>
              <span className="block text-[11px] text-muted-foreground">St. Mary&rsquo;s University</span>
            </span>
          </Link>
          <p className="rh-eyebrow">{eyebrow}</p>
          {children}
        </div>
      </section>
    </main>
  );
}
export default AuthFrame;
