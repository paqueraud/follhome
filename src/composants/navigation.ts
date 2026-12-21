// Entrées de navigation.
import type { ComponentType, SVGProps } from 'react';
import {
  IconeAccueil,
  IconeAmpoule,
  IconeBouclier,
  IconeCalendrier,
  IconeDrapeau,
  IconeEuro,
  IconeFrise,
  IconeListe,
  IconeLoupe,
  IconeOutils,
  IconePhoto,
  IconeSignature,
  IconeBanque,
  IconePlus,
  IconeReglages,
  IconeNuage,
} from './Icones.tsx';

export interface EntreeNav {
  chemin: string;
  libelle: string;
  Icone: ComponentType<SVGProps<SVGSVGElement>>;
}

/** Les cinq entrées de la barre du bas. */
export const NAV_PRINCIPALE: EntreeNav[] = [
  { chemin: '/', libelle: 'Accueil', Icone: IconeAccueil },
  { chemin: '/frise', libelle: 'Frise', Icone: IconeFrise },
  { chemin: '/jalons', libelle: 'Jalons', Icone: IconeDrapeau },
  { chemin: '/a-faire', libelle: 'À faire', Icone: IconeListe },
  { chemin: '/plus', libelle: 'Plus', Icone: IconePlus },
];

/** Les écrans rangés dans « Plus » (et listés directement dans le menu latéral). */
export const NAV_SECONDAIRE: EntreeNav[] = [
  { chemin: '/compromis', libelle: 'Compromis', Icone: IconeSignature },
  { chemin: '/courtier', libelle: 'Courtier', Icone: IconeBanque },
  { chemin: '/echeances', libelle: 'Échéances', Icone: IconeCalendrier },
  { chemin: '/vigilance', libelle: 'Vigilance', Icone: IconeBouclier },
  { chemin: '/finances', libelle: 'Finances', Icone: IconeEuro },
  { chemin: '/travaux', libelle: 'Travaux', Icone: IconeOutils },
  { chemin: '/medias', libelle: 'Photos et 3D', Icone: IconePhoto },
  { chemin: '/hors-ligne', libelle: 'Hors connexion', Icone: IconeNuage },
  { chemin: '/conseils', libelle: 'Conseils', Icone: IconeAmpoule },
  { chemin: '/recherche', libelle: 'Recherche', Icone: IconeLoupe },
  { chemin: '/reglages', libelle: 'Réglages', Icone: IconeReglages },
];
