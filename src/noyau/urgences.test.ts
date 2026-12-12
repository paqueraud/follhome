import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele } from './analyse.ts';
import { ajouterJours, dernierJourOuvre, estOuvre, jourSemaine, paques, raisonNonOuvre } from './dates.ts';
import {
  avancement,
  calculerEcheance,
  echeancesCritiques,
  elementsSansDate,
  elementsSuivis,
  niveauPourEcart,
  prochaineEtape,
  rappelsDuJour,
  type ElementSuivi,
} from './urgences.ts';
import type { Jalon } from './modele.ts';

// Mercredi 13/01/2027 : tous les écarts testés tombent sur des jours ouvrés sauf mention.
const AUJ = '2027-01-13';

const el = (date: string | null, extra: Partial<ElementSuivi> = {}): ElementSuivi => ({
  type: 'jalon',
  n: '1',
  libelle: 'Élément',
  date,
  statut: 'À faire',
  qui: 'Vous',
  commentFaire: null,
  avertissement: null,
  ...extra,
});

/** Premier jour ouvré à au moins n jours, pour des tests indépendants du calendrier. */
function ouvreA(n: number): string {
  let d = ajouterJours(AUJ, n);
  while (!estOuvre(d)) d = ajouterJours(d, 1);
  return d;
}

describe('dates', () => {
  it('calcule Pâques', () => {
    expect(paques(2024)).toBe('2024-03-31');
    expect(paques(2025)).toBe('2025-04-20');
    expect(paques(2027)).toBe('2027-03-28');
    expect(paques(2038)).toBe('2038-04-25');
  });

  it('connaît les jours de la semaine', () => {
    expect(jourSemaine('2027-01-13')).toBe(3); // mercredi
    expect(jourSemaine('2027-01-16')).toBe(6); // samedi
  });

  it('reconnaît les jours non ouvrés', () => {
    expect(raisonNonOuvre('2027-01-16')).toBe('samedi');
    expect(raisonNonOuvre('2027-01-17')).toBe('dimanche');
    expect(raisonNonOuvre('2027-01-01')).toBe('Jour de l’an');
    expect(raisonNonOuvre('2027-03-29')).toBe('Lundi de Pâques');
    expect(raisonNonOuvre('2027-05-06')).toBe('Ascension');
    expect(raisonNonOuvre('2027-05-17')).toBe('Lundi de Pentecôte');
    expect(raisonNonOuvre('2027-01-13')).toBeNull();
  });

  it('remonte au dernier jour ouvré précédent', () => {
    expect(dernierJourOuvre('2027-01-16')).toBe('2027-01-15'); // samedi → vendredi
    expect(dernierJourOuvre('2027-01-17')).toBe('2027-01-15'); // dimanche → vendredi
    expect(dernierJourOuvre('2027-01-01')).toBe('2026-12-31'); // 1er janvier (vendredi) → jeudi
    expect(dernierJourOuvre('2027-03-29')).toBe('2027-03-26'); // lundi de Pâques → vendredi
    expect(dernierJourOuvre('2026-12-26')).toBe('2026-12-24'); // samedi après Noël → jeudi
  });
});

describe('niveaux d’urgence', () => {
  it.each([
    [-1, 'retard'],
    [0, 'critique'],
    [7, 'critique'],
    [8, 'proche'],
    [15, 'proche'],
    [16, 'avenir'],
    [30, 'avenir'],
    [31, 'plusTard'],
  ] as const)('écart %i → %s', (ecart, niveau) => {
    expect(niveauPourEcart(ecart)).toBe(niveau);
  });

  it('calcule l’écart sur des dates ouvrées : aujourd’hui, hier, J+7, J+8', () => {
    expect(calculerEcheance(el(AUJ), AUJ)?.ecart).toBe(0);
    expect(calculerEcheance(el('2027-01-12'), AUJ)?.niveau).toBe('retard');
    expect(calculerEcheance(el('2027-01-20'), AUJ)).toMatchObject({ ecart: 7, niveau: 'critique' });
    expect(calculerEcheance(el('2027-01-21'), AUJ)).toMatchObject({ ecart: 8, niveau: 'proche' });
  });

  it('décale une échéance du week-end au vendredi, et calcule l’urgence sur ce jour', () => {
    const e = calculerEcheance(el('2027-01-17'), AUJ); // dimanche
    expect(e).toMatchObject({ dateAction: '2027-01-15', decalage: 'dimanche', ecart: 2 });
  });

  it('ignore un élément sans date', () => {
    expect(calculerEcheance(el(null), AUJ)).toBeNull();
    expect(elementsSansDate([el(null), el(AUJ)])).toHaveLength(1);
  });
});

describe('échéances critiques', () => {
  it('garde les éléments ouverts en retard ou à 30 jours au plus', () => {
    const liste = [el(ouvreA(30), { n: 'a' }), el(ouvreA(31), { n: 'b' }), el('2027-01-05', { n: 'c' })];
    const r = echeancesCritiques(liste, AUJ).map((e) => e.n);
    expect(r).toContain('c');
    expect(r).not.toContain('b');
  });

  it('exclut « Fait » et « Sans objet »', () => {
    const liste = [
      el(AUJ, { statut: 'Fait' }),
      el(AUJ, { statut: 'Sans objet' }),
      el(AUJ, { statut: 'En cours' }),
    ];
    expect(echeancesCritiques(liste, AUJ)).toHaveLength(1);
  });

  it('inclut un jalon avec avertissement de cohérence à J+60', () => {
    const e = el(ouvreA(60), { avertissement: 'Tombe un week-end' });
    expect(echeancesCritiques([e], AUJ)).toHaveLength(1);
  });

  it('trie retards d’abord, puis par date, puis jalon, vigilance, démarche', () => {
    const liste = [
      el(ouvreA(5), { type: 'demarche', n: 'd' }),
      el(ouvreA(5), { type: 'vigilance', n: 'v' }),
      el(ouvreA(5), { type: 'jalon', n: 'j' }),
      el('2027-01-11', { n: 'r2' }),
      el('2027-01-04', { n: 'r1' }),
    ];
    expect(echeancesCritiques(liste, AUJ).map((e) => e.n)).toEqual(['r1', 'r2', 'j', 'v', 'd']);
  });
});

describe('prochaine étape', () => {
  const jalon = (n: string, date: string | null, statut: Jalon['statut'] = 'À faire'): Jalon => ({
    n,
    ligne: 1,
    date,
    libelle: `Jalon ${n}`,
    responsable: null,
    statut,
    statutBrut: statut,
    alerte: null,
    commentFaire: null,
    regle: null,
    avertissement: null,
  });

  it('prend le plus ancien jalon en retard', () => {
    const r = prochaineEtape(
      [jalon('1', ouvreA(3)), jalon('2', '2027-01-05'), jalon('3', '2027-01-08')],
      AUJ,
    );
    expect(r?.n).toBe('2');
  });

  it('sinon le jalon à venir le plus proche, en ignorant les jalons fermés', () => {
    const r = prochaineEtape(
      [jalon('1', ouvreA(10)), jalon('2', ouvreA(2), 'Fait'), jalon('3', ouvreA(4))],
      AUJ,
    );
    expect(r?.n).toBe('3');
  });

  it('renvoie null s’il ne reste rien', () => {
    expect(prochaineEtape([jalon('1', AUJ, 'Fait')], AUJ)).toBeNull();
  });
});

describe('avancement', () => {
  it('exclut « Sans objet » du dénominateur', () => {
    expect(avancement(['Fait', 'Fait', 'À faire', 'Sans objet'])).toEqual({
      fermes: 2,
      total: 3,
      part: 2 / 3,
    });
    expect(avancement([]).part).toBeNull();
  });
});

describe('rappels du jour', () => {
  it('rappelle à J-14, J-7, J-3, J-1, J et chaque jour de retard', () => {
    const ecarts = [-3, -1, 0, 1, 2, 3, 5, 7, 10, 14, 15, 21];
    const liste = ecarts.map((e) => el(ajouterJours(AUJ, e), { n: String(e) }));
    // Ne garder que les dates ouvrées pour que l'écart reste celui indiqué.
    const ouvres = liste.filter((e) => estOuvre(e.date!));
    const r = rappelsDuJour(ouvres, AUJ).map((e) => e.ecart);
    for (const e of r) expect([-3, -1, 0, 1, 3, 7, 14].includes(e) || e < 0).toBe(true);
    expect(r).not.toContain(2);
    expect(r).not.toContain(10);
    expect(r).not.toContain(21);
  });

  it('ajoute J-21 pour un élément avec avertissement de cohérence', () => {
    const date = ajouterJours(AUJ, 21); // mercredi 03/02/2027
    expect(rappelsDuJour([el(date)], AUJ)).toHaveLength(0);
    expect(rappelsDuJour([el(date, { avertissement: 'Attention' })], AUJ)).toHaveLength(1);
  });

  it('ne renvoie rien quand il n’y a rien à signaler', () => {
    expect(rappelsDuJour([el(ajouterJours(AUJ, 40)), el(AUJ, { statut: 'Fait' })], AUJ)).toEqual([]);
  });
});

describe('sur le jeu de démonstration', () => {
  it('produit des échéances critiques variées', () => {
    const m = construireModele(creerReponseDemo(AUJ));
    const critiques = echeancesCritiques(elementsSuivis(m), AUJ);
    const niveaux = new Set(critiques.map((e) => e.niveau));
    expect(niveaux).toEqual(new Set(['retard', 'critique', 'proche', 'avenir', 'plusTard']));
    expect(critiques.some((e) => e.type === 'demarche')).toBe(true);
    expect(critiques.some((e) => e.type === 'vigilance')).toBe(true);
    expect(prochaineEtape(m.jalons, AUJ)?.libelle).toBe('Envoyer le dossier complet au courtier');
  });
});
