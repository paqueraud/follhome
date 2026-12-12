// Écran pas encore construit.
import { Link } from 'react-router-dom';
import { Carte, TitreEcran } from '../composants/Base.tsx';

export default function AVenir({ titre }: { titre: string }) {
  return (
    <div>
      <TitreEcran>{titre}</TitreEcran>
      <Carte>
        <p className="text-sm">Cet écran arrive dans une prochaine étape.</p>
        <Link
          to="/"
          className="mt-3 inline-flex min-h-11 items-center font-medium text-teal-800 dark:text-teal-300"
        >
          Retour au tableau de bord
        </Link>
      </Carte>
    </div>
  );
}
