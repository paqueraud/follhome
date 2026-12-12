// Présentation des niveaux d'urgence : couleur, icône et libellé (jamais la couleur seule).
import type { Niveau, TypeElement } from '../noyau/urgences.ts';

export const STYLE_NIVEAU: Record<Niveau, { barre: string; pastille: string; libelle: string }> = {
  retard: {
    barre: 'bg-red-600',
    pastille: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
    libelle: 'En retard',
  },
  critique: {
    barre: 'bg-orange-600',
    pastille: 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200',
    libelle: 'Moins de 7 jours',
  },
  proche: {
    barre: 'bg-amber-500',
    pastille: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
    libelle: 'Moins de 15 jours',
  },
  avenir: {
    barre: 'bg-yellow-400',
    pastille: 'bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-200',
    libelle: 'Moins de 30 jours',
  },
  plusTard: {
    barre: 'bg-slate-300 dark:bg-slate-600',
    pastille: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    libelle: 'Plus tard',
  },
};

export const LIBELLE_TYPE: Record<TypeElement, string> = {
  jalon: 'Jalon',
  demarche: 'Démarche',
  vigilance: 'Vigilance',
};

export const LIBELLE_TYPE_PLURIEL: Record<TypeElement, string> = {
  jalon: 'Jalons',
  demarche: 'Démarches',
  vigilance: 'Vigilance',
};
