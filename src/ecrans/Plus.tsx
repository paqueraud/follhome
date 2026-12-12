// Écran « Plus » : les écrans qui n'ont pas de place dans la barre du bas.
import { Link } from 'react-router-dom';
import { NAV_SECONDAIRE } from '../composants/navigation.ts';
import { TitreEcran } from '../composants/Base.tsx';
import { IconeChevron } from '../composants/Icones.tsx';

export default function Plus() {
  return (
    <div>
      <TitreEcran>Plus</TitreEcran>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
        {NAV_SECONDAIRE.map(({ chemin, libelle, Icone }) => (
          <li key={chemin}>
            <Link to={chemin} className="flex min-h-14 items-center gap-3 px-4">
              <Icone className="text-xl text-teal-700 dark:text-teal-300" />
              <span className="flex-1 font-medium">{libelle}</span>
              <IconeChevron className="text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
