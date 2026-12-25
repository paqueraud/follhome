import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele, nomDepuisTitre } from './analyse.ts';
import {
  appliquerAjoutTravaux,
  contexteAjoutTravaux,
  dernierLotSynthese,
  positionTache,
  prochainNumeroLot,
  validerAjoutTravaux,
} from './ajoutTravaux.ts';
import { validerEcriture, appliquerEcritures } from './ecriture.ts';
import { SCHEMAS } from './schemas.ts';
import { lireTableau } from './tableaux.ts';

const reponse = creerReponseDemo('2026-03-01');
function sansClasseurVente() {
  const reste = { ...reponse };
  delete reste.travauxVente;
  delete reste.nomsTravaux;
  return reste;
}
const contexte = contexteAjoutTravaux(reponse.travaux);
const tacheBase = {
  sorte: 'poste',
  maison: 'achat',
  lot: '05 Menuiseries',
  poste: 'Porte de garage',
  quantite: '1',
  unite: 'forfait',
  puFourniture: '1 200,50',
  heuresParUnite: 6,
  metier: 'artisan',
  tva: '10 %',
  statut: 'Devis demandé',
  datePrevue: '15/04/2026',
};

describe('modèle des travaux par maison', () => {
  it('lit les deux maisons et leur nom', () => {
    const m = construireModele(reponse);
    expect(m.travaux.nom).toBe('Maison des Tilleuls');
    expect(m.travauxVente?.nom).toBe('Maison des Saules');
    expect(m.travauxVente?.lots.filter((l) => l.genre === 'lot')).toHaveLength(3);
    expect(m.travaux.metiers).toEqual(['Artisan', 'Peintre', 'Manœuvre']);
    const sansVente = construireModele(sansClasseurVente());
    expect(sansVente.travauxVente).toBeNull();
    expect(sansVente.travaux.nom).toBe('Maison achetée');
  });

  it('tire le nom de la maison du titre du classeur', () => {
    expect(nomDepuisTitre('Maison des Saules – suivi des travaux')).toBe('Maison des Saules');
    expect(nomDepuisTitre('Chalet - Suivi des travaux (copie)')).toBe('Chalet');
    expect(nomDepuisTitre('Autre classeur')).toBe('Autre classeur');
  });
});

describe('ajout d’un poste', () => {
  it('propose le numéro suivant', () => {
    expect(prochainNumeroLot(contexte.lots)).toBe('11');
    expect(prochainNumeroLot([])).toBe('00');
  });

  it('valide le nom et refuse les doublons et les noms réservés', () => {
    expect(
      validerAjoutTravaux(
        { sorte: 'lot', maison: 'achat', nom: ' 11  Garage ', enveloppe: '2 000' },
        contexte,
      ),
    ).toEqual({
      ok: true,
      demande: { sorte: 'lot', maison: 'achat', nom: '11 Garage', enveloppe: 2000 },
    });
    const refus = (d: object) => validerAjoutTravaux({ sorte: 'lot', maison: 'achat', ...d }, contexte);
    expect(refus({ nom: '09 peinture' })).toEqual({ ok: false, erreur: 'lot_existant' });
    expect(refus({ nom: 'TOTAL' })).toEqual({ ok: false, erreur: 'nom_reserve' });
    expect(refus({ nom: '' })).toEqual({ ok: false, erreur: 'libelle_manquant' });
    expect(refus({ nom: '11 Garage', enveloppe: -5 })).toEqual({ ok: false, erreur: 'montant_invalide' });
    expect(validerAjoutTravaux({ sorte: 'lot', maison: 'autre', nom: 'X' }, contexte)).toEqual({
      ok: false,
      erreur: 'maison_invalide',
    });
  });

  it('s’affiche tout de suite après le dernier poste, avant les aléas', () => {
    const r = appliquerAjoutTravaux(reponse, {
      sorte: 'lot',
      maison: 'vente',
      nom: '04 Cave',
      enveloppe: 300,
    });
    const m = construireModele(r!);
    const lots = m.travauxVente!.lots;
    expect(lots.map((l) => l.lot).slice(0, 5)).toEqual([
      '01 Rafraîchissement avant visites',
      '02 Jardin',
      '03 Petites réparations',
      '04 Cave',
      'Aléas et imprévus',
    ]);
    expect(lots[3]).toMatchObject({ enveloppe: 300, postes: 0 });
    // La maison achetée n'a pas bougé.
    expect(m.travaux.lots).toEqual(construireModele(reponse).travaux.lots);
  });

  it('repère le dernier poste de l’onglet « Synthèse »', () => {
    const grille = [
      ['Sous-total TTC', 100],
      [],
      ['Lot', 'Total TTC', 'Fournitures HT'],
      ['00 Divers', 50, 10],
      ['01 Peinture', 50, 10],
      [],
      ['Note'],
    ];
    expect(dernierLotSynthese(grille)).toEqual({ ligne: 5, colonne: 0 });
    expect(dernierLotSynthese([['Lot', 'Total TTC']])).toBeNull();
  });
});

describe('ajout d’une tâche', () => {
  it('normalise les détails saisis', () => {
    const r = validerAjoutTravaux(tacheBase, contexte);
    expect(r).toEqual({
      ok: true,
      demande: expect.objectContaining({
        lot: '05 Menuiseries',
        poste: 'Porte de garage',
        quantite: 1,
        puFourniture: 1200.5,
        heuresParUnite: 6,
        metier: 'Artisan',
        tva: 0.1,
        statut: 'Devis demandé',
        datePrevue: '2026-04-15',
        entreprise: '',
        devis: null,
      }),
    });
  });

  it('refuse un poste inconnu, une tâche en double, un métier absent de « Taux »', () => {
    const refus = (d: object) => validerAjoutTravaux({ ...tacheBase, ...d }, contexte);
    expect(refus({ lot: '99 Rien' })).toEqual({ ok: false, erreur: 'lot_inconnu' });
    expect(refus({ poste: 'Menuiseries – poste 1' })).toEqual({ ok: false, erreur: 'poste_existant' });
    expect(refus({ metier: 'Astronaute' })).toEqual({ ok: false, erreur: 'metier_inconnu' });
    expect(refus({ tva: '50 %' })).toEqual({ ok: false, erreur: 'tva_invalide' });
    expect(refus({ quantite: 'beaucoup' })).toEqual({ ok: false, erreur: 'nombre_invalide' });
    expect(refus({ datePrevue: '31/02/2026' })).toEqual({ ok: false, erreur: 'date_invalide' });
    // Les tâches « Option » sont acceptées (poste présent seulement dans « Détail »).
    expect(refus({ lot: 'option' })).toMatchObject({ ok: true, demande: { lot: 'Option' } });
  });

  it('s’insère après la dernière tâche de son poste', () => {
    const tDetail = lireTableau(reponse.travaux['Détail']!, SCHEMAS.detail)!;
    const derniere = tDetail.lignes.filter((l) => l.valeurs.lot === '05 Menuiseries').at(-1)!;
    expect(positionTache(tDetail, '05 Menuiseries')).toEqual({ apres: derniere.ligne });
    const v = validerAjoutTravaux(tacheBase, contexte);
    if (!v.ok) throw new Error(v.erreur);
    const m = construireModele(appliquerAjoutTravaux(reponse, v.demande)!);
    const postes = m.travaux.postes;
    const i = postes.findIndex((p) => p.poste === 'Porte de garage');
    expect(postes[i - 1]?.lot).toBe('05 Menuiseries');
    expect(postes[i]).toMatchObject({ quantite: 1, metier: 'Artisan', statut: 'Devis demandé' });
    expect(m.travaux.lots.find((l) => l.lot === '05 Menuiseries')?.postes).toBe(
      construireModele(reponse).travaux.lots.find((l) => l.lot === '05 Menuiseries')!.postes! + 1,
    );
  });

  it('refuse un onglet sans tâche à copier ou déjà plein', () => {
    const tVide = lireTableau([reponse.travaux['Détail']![0]!], SCHEMAS.detail)!;
    expect(positionTache(tVide, '05 Menuiseries')).toEqual({ erreur: 'tableau_vide' });
    const plein = [...reponse.travaux['Détail']!];
    while (plein.length < 301) plein.push(['05 Menuiseries', `Tâche ${plein.length}`]);
    expect(positionTache(lireTableau(plein, SCHEMAS.detail)!, '05 Menuiseries')).toEqual({
      erreur: 'tableau_plein',
    });
  });
});

describe('écriture des détails d’une tâche, par maison', () => {
  const base = {
    tableau: 'detail' as const,
    cle: { lot: '02 Jardin', poste: 'Jardin – tâche 1' },
    libelle: 'Jardin – tâche 1',
  };
  it('valide quantités et TVA', () => {
    expect(validerEcriture({ ...base, colonne: 'quantite', valeur: '12,5' })).toEqual({
      ok: true,
      valeur: 12.5,
    });
    expect(validerEcriture({ ...base, colonne: 'tva', valeur: '5,5 %' })).toEqual({
      ok: true,
      valeur: 0.055,
    });
    expect(validerEcriture({ ...base, colonne: 'tva', valeur: '40' })).toEqual({
      ok: false,
      erreur: 'tva_invalide',
    });
    expect(validerEcriture({ ...base, colonne: 'metier', valeur: 'Peintre' })).toEqual({
      ok: true,
      valeur: 'Peintre',
    });
    expect(validerEcriture({ ...base, maison: 'ailleurs' as never, colonne: 'notes', valeur: 'x' })).toEqual({
      ok: false,
      erreur: 'maison_invalide',
    });
  });

  it('écrit dans le classeur de la maison vendue', () => {
    const r = appliquerEcritures(reponse, [
      { ...base, maison: 'vente', colonne: 'notes', valeur: 'Haie taillée' },
    ]);
    const m = construireModele(r!);
    expect(m.travauxVente!.postes.find((p) => p.poste === 'Jardin – tâche 1')?.notes).toBe('Haie taillée');
    // Sans « maison », la tâche est cherchée chez la maison achetée : introuvable.
    expect(appliquerEcritures(reponse, [{ ...base, colonne: 'notes', valeur: 'x' }])).toBeNull();
  });
});
