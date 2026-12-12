// Étape 1 : squelette. Les écrans arrivent aux étapes suivantes.
export default function App() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4">
      <header className="pt-[env(safe-area-inset-top)]">
        <h1 className="text-2xl font-semibold">FollHome</h1>
        <p className="text-slate-600 dark:text-slate-300">Suivi du projet maison</p>
      </header>
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <h2 className="font-medium">Squelette en place</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Le tableau de bord et les échéances arrivent à l’étape suivante, d’abord en mode démonstration.
        </p>
      </section>
    </main>
  );
}
