// Bouton flottant « Ajouter », au-dessus de la barre d'onglets.
import { Link } from 'react-router-dom';
import type { TypeAjout } from '../noyau/ajout.ts';
import { IconeAjout } from './Icones.tsx';

export function BoutonAjouter({ type }: { type?: TypeAjout }) {
  return (
    <Link
      to={type ? `/ajouter?type=${type}` : '/ajouter'}
      className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex min-h-14 items-center gap-2 rounded-full bg-teal-700 pr-5 pl-4 font-semibold text-white shadow-lg shadow-teal-900/30 active:scale-95 md:right-8 md:bottom-8 dark:bg-teal-400 dark:text-slate-950"
    >
      <IconeAjout className="text-2xl" />
      Ajouter
    </Link>
  );
}
