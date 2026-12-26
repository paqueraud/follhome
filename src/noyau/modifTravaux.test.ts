import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele } from './analyse.ts';
import { normaliser } from './libelles.ts';
import {
  appliquerModifTravaux,
  contexteModifTravaux,
  estModifTravaux,
  ligneLotSynthese,
  validerModifTravaux,
  type DemandeModifTravaux,
} from './modifTravaux.ts';

const reponse = creerReponseDemo('2026-03-01');
const contexte = contexteModifTravaux(reponse.travaux);
const contexteVente = contexteModifTravaux(reponse.travauxVente!);
const LOT = '00 Préparation';
const POSTE = 'Préparation – poste 1';

const valider = (d: Record<string, unknown>, c = contexte) =>
  validerModifTravaux({ maison: 'achat', ...d }, c);
const demande = (d: Record<string, unknown>, c = contexte): DemandeModifTravaux => {
  const v = valider(d, c);
  if (!v.ok) throw new Error(v.erreur);
  return v.demande;
};

describe('contexte de modification', () => {
  it('compte les tâches par poste et au total', () => {
    expect(contexte.nbTaches).toBeGreaterThan(5);
    expect(contexte.tachesParLot[normaliser(LOT)]).toBeGreaterThan(0);
    expect(estModifTravaux({ sorte: 'supprimerLot' })).toBe(true);
    expect(estModifTravaux({ sorte: 'lot' })).toBe(false);
  });
});

describe('validation', () => {
  it('renomme ou déplace une tâche, sans doublon', () => {
    expect(
      demande({
        sorte: 'modifierTache',
        lot: LOT,
        poste: POSTE,
        nouveauLot: '08 sols',
        nouveauPoste: '  Ragréage  ',
      }),
    ).toEqual({
      sorte: 'modifierTache',
      maison: 'achat',
      lot: LOT,
      poste: POSTE,
      nouveauLot: '08 Sols',
      nouveauPoste: 'Ragréage',
    });
    expect(
      valider({ sorte: 'modifierTache', lot: LOT, poste: POSTE, nouveauLot: LOT, nouveauPoste: POSTE }),
    ).toEqual({ ok: false, erreur: 'rien_a_modifier' });
    expect(
      valider({
        sorte: 'modifierTache',
        lot: LOT,
        poste: POSTE,
        nouveauLot: LOT,
        nouveauPoste: 'Préparation – poste 2',
      }),
    ).toEqual({ ok: false, erreur: 'poste_existant' });
    // Changer seulement la casse est permis.
    expect(
      valider({
        sorte: 'modifierTache',
        lot: LOT,
        poste: POSTE,
        nouveauLot: LOT,
        nouveauPoste: 'préparation – poste 1',
      }).ok,
    ).toBe(true);
    expect(
      valider({ sorte: 'modifierTache', lot: LOT, poste: 'Inconnue', nouveauLot: LOT, nouveauPoste: 'x' }),
    ).toEqual({ ok: false, erreur: 'tache_inconnue' });
    expect(
      valider({
        sorte: 'modifierTache',
        lot: LOT,
        poste: POSTE,
        nouveauLot: 'Nulle part',
        nouveauPoste: 'x',
      }),
    ).toEqual({ ok: false, erreur: 'lot_inconnu' });
  });

  it('supprime une tâche, jamais la dernière', () => {
    expect(demande({ sorte: 'supprimerTache', lot: LOT, poste: POSTE }).sorte).toBe('supprimerTache');
    const seule = { ...contexte, nbTaches: 1 };
    expect(valider({ sorte: 'supprimerTache', lot: LOT, poste: POSTE }, seule)).toEqual({
      ok: false,
      erreur: 'derniere_tache',
    });
  });

  it('renomme un poste en gardant son genre, et lit l’enveloppe à la française', () => {
    expect(
      demande({
        sorte: 'modifierLot',
        lot: LOT,
        nouveauNom: '00 Préparation du chantier',
        enveloppe: '1 250,5',
      }),
    ).toEqual({
      sorte: 'modifierLot',
      maison: 'achat',
      lot: LOT,
      nouveauNom: '00 Préparation du chantier',
      enveloppe: 1250.5,
    });
    expect(demande({ sorte: 'modifierLot', lot: LOT, nouveauNom: LOT, enveloppe: '' })).toMatchObject({
      enveloppe: null,
    });
    expect(valider({ sorte: 'modifierLot', lot: LOT, nouveauNom: 'TOTAL' })).toEqual({
      ok: false,
      erreur: 'nom_reserve',
    });
    expect(valider({ sorte: 'modifierLot', lot: LOT, nouveauNom: '08 Sols' })).toEqual({
      ok: false,
      erreur: 'lot_existant',
    });
    expect(valider({ sorte: 'modifierLot', lot: LOT, nouveauNom: '12' })).toEqual({
      ok: false,
      erreur: 'libelle_manquant',
    });
    expect(valider({ sorte: 'modifierLot', lot: LOT, nouveauNom: 'X', enveloppe: '-3' })).toEqual({
      ok: false,
      erreur: 'montant_invalide',
    });
  });

  it('supprime un poste, jamais le dernier ni toutes les tâches', () => {
    expect(demande({ sorte: 'supprimerLot', lot: LOT }).sorte).toBe('supprimerLot');
    expect(valider({ sorte: 'supprimerLot', lot: LOT }, { ...contexte, lots: [LOT] })).toEqual({
      ok: false,
      erreur: 'dernier_poste',
    });
    const n = contexte.tachesParLot[normaliser(LOT)]!;
    expect(valider({ sorte: 'supprimerLot', lot: LOT }, { ...contexte, nbTaches: n })).toEqual({
      ok: false,
      erreur: 'derniere_tache',
    });
    expect(validerModifTravaux({ sorte: 'supprimerLot', maison: 'ailleurs', lot: LOT }, contexte)).toEqual({
      ok: false,
      erreur: 'maison_invalide',
    });
  });
});

describe('affichage immédiat', () => {
  it('renomme une tâche et la change de poste', () => {
    const r = appliquerModifTravaux(
      reponse,
      demande({
        sorte: 'modifierTache',
        lot: LOT,
        poste: POSTE,
        nouveauLot: '08 Sols',
        nouveauPoste: 'Ragréage',
      }),
    )!;
    const m = construireModele(r);
    expect(m.travaux.postes.some((p) => p.poste === POSTE)).toBe(false);
    expect(m.travaux.postes.find((p) => p.poste === 'Ragréage')?.lot).toBe('08 Sols');
  });

  it('supprime une tâche', () => {
    const avant = construireModele(reponse).travaux.postes.length;
    const r = appliquerModifTravaux(reponse, demande({ sorte: 'supprimerTache', lot: LOT, poste: POSTE }))!;
    expect(construireModele(r).travaux.postes).toHaveLength(avant - 1);
    // Plus applicable une seconde fois.
    expect(appliquerModifTravaux(r, demande({ sorte: 'supprimerTache', lot: LOT, poste: POSTE }))).toBeNull();
  });

  it('renomme un poste et ses tâches, et change son enveloppe', () => {
    const r = appliquerModifTravaux(
      reponse,
      demande({ sorte: 'modifierLot', lot: LOT, nouveauNom: '00 Chantier', enveloppe: 999 }),
    )!;
    const m = construireModele(r).travaux;
    expect(m.lots.find((l) => l.lot === '00 Chantier')?.enveloppe).toBe(999);
    expect(m.postes.filter((p) => p.lot === LOT)).toHaveLength(0);
    expect(m.postes.filter((p) => p.lot === '00 Chantier').length).toBe(
      contexte.tachesParLot[normaliser(LOT)],
    );
  });

  it('supprime un poste de la maison vendue avec ses tâches', () => {
    const d = demande({ sorte: 'supprimerLot', lot: '02 Jardin', maison: 'vente' }, contexteVente);
    const r = appliquerModifTravaux(reponse, d)!;
    const m = construireModele(r).travauxVente!;
    expect(m.lots.some((l) => l.lot === '02 Jardin')).toBe(false);
    expect(m.postes.some((p) => p.lot === '02 Jardin')).toBe(false);
    expect(construireModele(r).travaux.postes.length).toBe(construireModele(reponse).travaux.postes.length);
  });
});

describe('repérage dans « Synthèse »', () => {
  it('trouve la ligne d’un poste dans le tableau des postes', () => {
    const g = [['Total', 1], [], ['Lot', 'Total TTC'], ['01 A', 1], ['02 B', 2], [], ['02 B', 3]];
    expect(ligneLotSynthese(g, '02 b')).toEqual({ ligne: 5, colonne: 0 });
    expect(ligneLotSynthese(g, '03 C')).toBeNull();
  });
});
