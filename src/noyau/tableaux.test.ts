import { describe, expect, it } from 'vitest';
import type { Grille } from './cellules.ts';
import { SCHEMAS } from './schemas.ts';
import { lireTableau, trouverLigne } from './tableaux.ts';

const base = (): Grille => [
  ['VIGILANCE', null, null],
  [null, null, null],
  ['N°', 'Échéance', 'Point de vigilance', 'Statut', 'Alerte', 'Risque si on le rate', 'Parade', 'Qui'],
  [1, '2027-01-10', 'Point un', 'À faire', null, 'Risque un', 'Parade un', 'Vous'],
  [2, '2027-01-20', 'Point deux', 'Fait', null, 'Risque deux', 'Parade deux', 'Banque'],
  [null, null, null, null],
  ['Notes libres sous le tableau', null, null],
  [99, 'ne doit pas être lu'],
];

describe('lireTableau', () => {
  it('repère la ligne d’en-têtes et s’arrête au premier N° vide', () => {
    const t = lireTableau(base(), SCHEMAS.vigilance);
    expect(t?.ligneEnTetes).toBe(3);
    expect(t?.lignes.map((l) => l.valeurs.libelle)).toEqual(['Point un', 'Point deux']);
    expect(t?.lignes[0]?.ligne).toBe(4);
    expect(t?.manquantes).toEqual([]);
  });

  it('survit à une ligne insérée au-dessus du tableau', () => {
    const g = base();
    g.splice(1, 0, ['Ligne ajoutée à la main', null], ['Autre ligne', 'avec une valeur']);
    const t = lireTableau(g, SCHEMAS.vigilance);
    expect(t?.ligneEnTetes).toBe(5);
    expect(t?.lignes).toHaveLength(2);
  });

  it('survit à une ligne insérée au milieu du tableau', () => {
    const g = base();
    g.splice(4, 0, [7, '2027-01-15', 'Point inséré', 'En cours', null, null, null, 'Les deux']);
    const t = lireTableau(g, SCHEMAS.vigilance);
    expect(t?.lignes.map((l) => l.valeurs.n)).toEqual([1, 7, 2]);
    expect(trouverLigne(t!, { n: 2 })?.ligne).toBe(6);
  });

  it('survit à des colonnes déplacées et décalées', () => {
    const g: Grille = [
      [null, 'Qui', 'Statut', 'N°', 'Point de vigilance', 'Échéance'],
      [null, 'Vous', 'À faire', 3, 'Point trois', '2027-02-01'],
    ];
    const t = lireTableau(g, SCHEMAS.vigilance);
    expect(t?.lignes[0]?.valeurs).toMatchObject({
      n: 3,
      libelle: 'Point trois',
      statut: 'À faire',
      qui: 'Vous',
    });
    expect(t?.manquantes.map((m) => m.cle)).toEqual(['alerte', 'risque', 'parade']);
  });

  it('accepte un en-tête avec apostrophe droite et espaces superflus', () => {
    const g: Grille = [
      [
        'N°',
        'Date cible',
        'À faire',
        'Responsable',
        'Statut',
        'Alerte',
        'Avec qui',
        'Comment faire',
        "Impact si ce n'est pas fait à temps",
        'Repère',
        'Décalage (jours)',
      ],
      [1, null, 'Une démarche', 'Vous', 'À faire', null, null, null, 'Gros impact', null, 0],
    ];
    const t = lireTableau(g, SCHEMAS.planification);
    expect(t?.lignes[0]?.valeurs.impact).toBe('Gros impact');
  });

  it('signale une colonne obligatoire manquante', () => {
    const g: Grille = [
      ['N°', 'Échéance', 'Point de vigilance'],
      [1, '2027-01-10', 'Sans statut'],
    ];
    const t = lireTableau(g, SCHEMAS.vigilance);
    expect(t?.manquantes.find((m) => m.cle === 'statut')?.requise).toBe(true);
  });

  it('renvoie null si les en-têtes sont introuvables', () => {
    expect(lireTableau([['Rien'], ['du tout']], SCHEMAS.jalons)).toBeNull();
  });

  it('ne prend pas un « N° » isolé pour une ligne d’en-têtes', () => {
    const g: Grille = [
      ['N°', 'quelque chose'],
      ['N°', 'Date', 'Jalon', 'Statut'],
      [1, '2027-01-01', 'Jalon un', 'Fait'],
    ];
    expect(lireTableau(g, SCHEMAS.jalons)?.ligneEnTetes).toBe(2);
  });

  it('identifie une ligne de « Détail » par le couple Lot + Poste', () => {
    const g: Grille = [
      ['Lot', 'Poste', 'Statut'],
      ['04 Plomberie', 'Évier', 'À chiffrer'],
      ['05 Menuiseries', 'Évier', 'Devis signé'],
    ];
    const t = lireTableau(g, SCHEMAS.detail)!;
    expect(trouverLigne(t, { lot: '05 menuiseries', poste: 'évier' })?.valeurs.statut).toBe('Devis signé');
  });
});
