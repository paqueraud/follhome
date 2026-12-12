import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele } from './analyse.ts';
import { appliquerEcritures, ecrituresDerivees, validerEcriture, type DemandeEcriture } from './ecriture.ts';

const base: DemandeEcriture = {
  tableau: 'jalons',
  cle: { n: '3' },
  libelle: 'Signature de la promesse de vente',
  colonne: 'statut',
  valeur: 'Fait',
};

describe('validerEcriture', () => {
  it('n’autorise que la liste fermée', () => {
    expect(validerEcriture(base)).toEqual({ ok: true, valeur: 'Fait' });
    expect(validerEcriture({ ...base, colonne: 'date' })).toEqual({ ok: false, erreur: 'colonne_interdite' });
    expect(validerEcriture({ ...base, tableau: 'planification' })).toEqual({
      ok: false,
      erreur: 'colonne_interdite',
    });
    expect(validerEcriture({ ...base, tableau: 'Charges' as never })).toEqual({
      ok: false,
      erreur: 'tableau_interdit',
    });
    expect(validerEcriture({ ...base, tableau: 'toString' as never }).ok).toBe(false);
  });
  it('contrôle les valeurs', () => {
    expect(validerEcriture({ ...base, valeur: 'Terminé' }).ok).toBe(false);
    expect(
      validerEcriture({ ...base, tableau: 'detail', cle: { lot: 'a', poste: 'b' }, valeur: 'Terminé' }).ok,
    ).toBe(true);
    expect(validerEcriture({ ...base, tableau: 'aFaire', colonne: 'faitLe', valeur: '31/12/2026' })).toEqual({
      ok: true,
      valeur: '2026-12-31',
    });
    expect(validerEcriture({ ...base, tableau: 'aFaire', colonne: 'faitLe', valeur: 'demain' }).ok).toBe(
      false,
    );
    const travaux = { ...base, tableau: 'detail' as const, cle: { lot: 'a', poste: 'b' } };
    expect(validerEcriture({ ...travaux, colonne: 'paye', valeur: -5 }).ok).toBe(false);
    expect(validerEcriture({ ...travaux, colonne: 'paye', valeur: '' })).toEqual({ ok: true, valeur: null });
    expect(validerEcriture({ ...travaux, colonne: 'notes', valeur: 'x'.repeat(5000) })).toMatchObject({
      ok: true,
    });
    expect(validerEcriture({ ...base, cle: {} }).ok).toBe(false);
  });
});

describe('ecrituresDerivees', () => {
  it('renseigne puis vide « Fait le » pour une démarche', () => {
    const d = { ...base, tableau: 'aFaire' as const };
    expect(ecrituresDerivees(d, '2027-01-13').map((e) => [e.colonne, e.valeur])).toEqual([
      ['statut', 'Fait'],
      ['faitLe', '2027-01-13'],
    ]);
    expect(ecrituresDerivees({ ...d, valeur: 'En cours' }, '2027-01-13')[1]?.valeur).toBeNull();
    expect(ecrituresDerivees(base, '2027-01-13')).toHaveLength(1);
  });
});

describe('appliquerEcritures', () => {
  const r = creerReponseDemo('2027-01-13');
  it('modifie une copie et laisse l’original intact', () => {
    const apres = appliquerEcritures(r, [base])!;
    expect(construireModele(apres).jalons.find((j) => j.n === '3')?.statut).toBe('Fait');
    expect(construireModele(r).jalons.find((j) => j.n === '3')?.statut).toBe('À faire');
  });
  it('refuse si le libellé a changé', () => {
    expect(appliquerEcritures(r, [{ ...base, libelle: 'Autre' }])).toBeNull();
  });
});
