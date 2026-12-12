// Briques d'interface communes.
import type { ReactNode } from 'react';

export function Carte({
  titre,
  action,
  children,
  className = '',
}: {
  titre?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800 ${className}`}
    >
      {(titre || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {titre && <h2 className="text-base font-semibold">{titre}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function TitreEcran({ children, sousTitre }: { children: ReactNode; sousTitre?: ReactNode }) {
  return (
    <header className="mb-4">
      <h1 className="text-2xl font-bold tracking-tight">{children}</h1>
      {sousTitre && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{sousTitre}</p>}
    </header>
  );
}

/** Texte long replié par défaut, dépliable. */
export function Repliable({ resume, children }: { resume: ReactNode; children: ReactNode }) {
  return (
    <details className="group rounded-xl bg-slate-50 dark:bg-slate-800/60">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium text-teal-800 dark:text-teal-300">
        {resume}
        <span aria-hidden className="transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="px-3 pb-3 text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">
        {children}
      </div>
    </details>
  );
}

export function Pastille({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${className}`}
    >
      {children}
    </span>
  );
}

export function BarreProgression({ part, libelle }: { part: number | null; libelle: string }) {
  const pc = part === null ? 0 : Math.round(part * 100);
  return (
    <div
      role="progressbar"
      aria-label={libelle}
      aria-valuenow={pc}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
    >
      <div className="h-full rounded-full bg-teal-600 dark:bg-teal-400" style={{ width: `${pc}%` }} />
    </div>
  );
}

export function Chargement() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      ))}
    </div>
  );
}

export function Erreur({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-2xl bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-200">
      {message}
    </div>
  );
}
