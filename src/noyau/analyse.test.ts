import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele, lireBlocLibelleValeur } from './analyse.ts';
import { filtrerEcheancier, filtrerSynthese } from './confidentialite.ts';
import { analyserSynthese } from './synthese.ts';
import type { ReponseLire } from './modele.ts';
import type { Grille } from './cellules.ts';

const AUJOURDHUI = '2027-01-11'; // un lundi

describe('construireModele sur le jeu de démonstration', () => {
  const m = construireModele(creerReponseDemo(AUJOURDHUI));

  it('ne produit aucun avertissement', () => {
    expect(m.avertissements).toEqual([]);
  });

  it('lit les chiffres clés du tableau de bord', () => {
    expect(m.chiffres.creditPendantRelais).toMatchObject({ b: 'OK', c: 'OK' });
    expect(m.chiffres.tauxEndettementRelais?.b).toBeCloseTo(0.3312);
    expect(m.chiffres.mensualiteRelais?.b).toBe(1987.42);
    expect(m.chiffres.mensualiteApresVente?.b).toBe(1764.18);
    expect(m.chiffres.coutCredit?.b).toBe(74350.27);
    expect(m.chiffres.venteVisee?.b).toBe('2027-09-15');
    expect(m.chiffres.derniereEcheance?.b).toBe('2045-06-05');
  });

  it('lit les jalons, avec les avertissements de cohérence hors « OK »', () => {
    expect(m.jalons).toHaveLength(17);
    const acte = m.jalons.find((j) => j.libelle.startsWith('Signature de l’acte'));
    expect(acte?.avertissement).toContain('week-end');
    const vente = m.jalons.find((j) => j.libelle === 'Vente de la maison actuelle');
    expect(vente?.avertissement).toBeNull();
    expect(m.jalons.find((j) => j.n === '17')?.date).toBeNull();
  });

  it('lit les hypothèses et les dates clés de « Jalons »', () => {
    expect(m.hypotheses.find((h) => h.libelle.startsWith('Condition suspensive'))?.valeur).toBe(60);
    expect(m.datesCles.find((d) => d.libelle === 'Fin de rétractation')?.date).toBe('2027-01-18');
  });

  it('joint « Planification » à « À faire » par le N°, quel que soit l’ordre', () => {
    const d = m.demarches.find((x) => x.libelle === 'Faire réaliser les diagnostics');
    expect(d).toMatchObject({
      responsable: 'Vous',
      avecQui: 'Diagnostiqueur',
      impact: 'Vente impossible sans diagnostics',
    });
    expect(m.demarches[1]?.notes).toBe('Commencer par le garage.');
    expect(m.demarches[0]?.faitLe).toBe('2026-12-29');
  });

  it('lit vigilance, astuces et idées', () => {
    expect(m.vigilance).toHaveLength(8);
    expect(m.astuces.map((a) => a.theme)).toContain('Financement');
    expect(m.idees[0]?.priorite).toBe('Haute');
  });

  it('lit l’échéancier sans les lignes vides de fin', () => {
    expect(m.echeancier.length).toBeGreaterThan(100);
    expect(m.echeancier.length).toBeLessThanOrEqual(240);
    expect(m.echeancier[0]?.phase).toBe('Relais');
    expect(m.echeancier.every((l) => l.date !== null)).toBe(true);
  });

  it('lit le suivi des travaux', () => {
    expect(m.travaux.lots.filter((l) => l.genre === 'lot')).toHaveLength(11);
    expect(m.travaux.lots.map((l) => l.genre)).toEqual(expect.arrayContaining(['aleas', 'total', 'option']));
    expect(m.travaux.resume.find((r) => r.libelle === 'Postes terminés')?.valeur).toMatch(/sur/);
    expect(m.travaux.aChiffrer).toEqual(['Clôture côté rue', 'Abri de jardin']);
    expect(m.travaux.postes.find((p) => p.lot === 'Option')?.poste).toBe('Pergola');
    expect(m.travaux.postes.some((p) => p.entreprise === 'nous-mêmes')).toBe(true);
  });

  it('lit les tableaux de référence, mais ni « Frise » ni « Charges »', () => {
    const onglets = m.references.map((r) => r.onglet);
    expect(onglets).toContain('Taux actuels');
    expect(onglets).toContain('Journal');
    expect(onglets).not.toContain('Frise');
    expect(m.charges).toBeNull();
  });
});

describe('revenus et charges', () => {
  it('sont absents par défaut', () => {
    const r = creerReponseDemo(AUJOURDHUI);
    expect(r.principal.Charges).toBeUndefined();
    const m = construireModele(r);
    const libelles = m.synthese.map((l) => l.libelle);
    expect(libelles).not.toContain('Revenus mensuels retenus');
    expect(libelles).not.toContain('Salaire net mensuel – personne A');
    expect(libelles).not.toContain('Charges courantes mensuelles');
    expect(libelles).toContain('Prix d’achat de la maison');
    expect(libelles).toContain('Taux nominal');
    expect(Object.keys(m.echeancier[0]?.detail ?? {})).toContain('Solde du mois');
    expect(m.echeancier[0]?.detail['Solde du mois']).toBeNull();
  });

  it('sont présents avec l’option', () => {
    const m = construireModele(creerReponseDemo(AUJOURDHUI, { revenus: true }));
    expect(m.synthese.map((l) => l.libelle)).toContain('Revenus mensuels retenus');
    expect(m.charges?.lignes.length).toBeGreaterThan(1);
    expect(m.echeancier[0]?.detail['Solde du mois']).toBe(120);
  });

  it('le modèle masque les lignes sensibles même si le script ne les a pas filtrées', () => {
    const r = creerReponseDemo(AUJOURDHUI, { revenus: true });
    const m = construireModele({ ...r, revenus: false });
    expect(m.synthese.map((l) => l.libelle)).not.toContain('Reste à vivre');
  });
});

describe('filtres de confidentialité', () => {
  const brute = creerReponseDemo(AUJOURDHUI, { revenus: true });

  it('vident les lignes de revenus de « Synthèse » sans décaler les autres', () => {
    const avant = brute.principal['Synthèse']!;
    const { grille, retirees } = filtrerSynthese(avant);
    expect(grille).toHaveLength(avant.length);
    expect(retirees).toBe(10);
    const texte = JSON.stringify(grille);
    for (const mot of [
      'Salaire net',
      'Reste à vivre',
      'Revenus mensuels',
      'Mensualité maximale',
      'Solde après',
      'Charges courantes',
    ]) {
      expect(texte).not.toContain(mot);
    }
    expect(texte).toContain('Taux nominal');
    expect(texte).toContain('Coût total du crédit');
  });

  it('la zone « Revenus et charges » court jusqu’au bloc suivant sans sous-titre rassurant', () => {
    const g = [
      ['TABLEAU DE BORD', null],
      ['1. DONNÉES D’ENTRÉE', null],
      ['Revenus et charges', null],
      ['Salaire', 3000],
      ['Pension reçue', null],
      ['Prime annuelle', 1200],
      ['2. SYNTHÈSE', null],
      ['Montant emprunté', 200000],
    ];
    const sensibles = analyserSynthese(g)
      .filter((l) => l.sensible)
      .map((l) => l.libelle);
    expect(sensibles).toEqual(['Revenus et charges', 'Salaire', 'Pension reçue', 'Prime annuelle']);
  });

  it('vident les colonnes « Solde » et les totaux du haut de « Échéancier »', () => {
    const { grille } = filtrerEcheancier(brute.principal['Échéancier']!);
    const texte = JSON.stringify(grille.slice(0, 5));
    expect(texte).not.toContain('Solde cumulé en fin de prêt');
    const enTetes = grille[5]!;
    const iSolde = enTetes.indexOf('Solde du mois');
    expect(grille[6]?.[iSolde]).toBeNull();
    expect(grille[6]?.[enTetes.indexOf('Capital restant dû')]).not.toBeNull();
  });

  it('n’envoient rien de « Échéancier » si sa structure n’est pas reconnue', () => {
    expect(filtrerEcheancier([['Solde', 1000]]).grille).toEqual([]);
  });
});

describe('robustesse', () => {
  it('signale un onglet manquant sans planter', () => {
    const r = creerReponseDemo(AUJOURDHUI);
    const principal = { ...r.principal };
    delete principal['Points de vigilance'];
    const m = construireModele({ ...r, principal } as ReponseLire);
    expect(m.vigilance).toEqual([]);
    expect(m.avertissements).toContainEqual(
      expect.objectContaining({ onglet: 'Points de vigilance', gravite: 'erreur' }),
    );
    expect(m.jalons.length).toBeGreaterThan(0);
  });

  it('trouve un onglet dont le nom diffère par la casse ou les espaces', () => {
    const r = creerReponseDemo(AUJOURDHUI);
    const principal: Record<string, Grille> = {
      ...r.principal,
      ' points  de VIGILANCE ': r.principal['Points de vigilance']!,
    };
    delete principal['Points de vigilance'];
    expect(construireModele({ ...r, principal }).vigilance).toHaveLength(8);
  });

  it('survit à une ligne insérée dans « Jalons » au-dessus du tableau', () => {
    const r = creerReponseDemo(AUJOURDHUI);
    const jalons = [...r.principal.Jalons!];
    jalons.splice(5, 0, [null, 15, 'Nouvelle hypothèse ajoutée à la main']);
    const m = construireModele({ ...r, principal: { ...r.principal, Jalons: jalons } });
    expect(m.jalons).toHaveLength(17);
    expect(m.hypotheses).toHaveLength(5);
  });

  it('lit un bloc libellé / valeur quelle que soit la colonne', () => {
    const blocs = lireBlocLibelleValeur(
      [
        [null, 'EN RÉSUMÉ'],
        [null, 'Postes terminés', '3 sur 12'],
        [null, 'Payé TTC', 1500],
      ],
      'EN RÉSUMÉ',
    );
    expect(blocs).toEqual([
      { libelle: 'Postes terminés', valeur: '3 sur 12', date: null },
      { libelle: 'Payé TTC', valeur: 1500, date: null },
    ]);
  });
});
