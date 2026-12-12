import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import {
  appliquerEntree,
  depuisSaisie,
  entreesModifiables,
  genreEntree,
  validerEntree,
  versSaisie,
} from './entrees.ts';

const sans = creerReponseDemo('2027-01-13');
const avec = creerReponseDemo('2027-01-13', { revenus: true });
const trouver = (r: typeof sans, libelle: string) =>
  entreesModifiables(r.principal, r.saisies).find((e) => e.libelle === libelle)!;

describe('entreesModifiables', () => {
  it('liste le bloc 1 de Synthèse et les hypothèses de calendrier, avec leur genre', () => {
    const liste = entreesModifiables(sans.principal, sans.saisies);
    expect(liste.map((e) => e.libelle)).toEqual(
      expect.arrayContaining([
        'Prix d’achat de la maison',
        'Taux nominal',
        'Durée (années)',
        'Durée du relais (mois)',
      ]),
    );
    expect(liste.some((e) => e.libelle === 'Coût total du crédit')).toBe(false);
    expect(trouver(sans, 'Taux nominal')).toMatchObject({
      genre: 'pourcent',
      ligne: 24,
      colonne: 2,
      modifiable: true,
    });
    expect(trouver(sans, 'Durée (années)')).toMatchObject({ genre: 'choix', choix: ['15', '20', '25'] });
    expect(trouver(sans, 'Date de la promesse de vente')).toMatchObject({
      genre: 'date',
      groupe: 'calendrier',
    });
    expect(trouver(sans, 'Travaux avant emménagement (semaines)')).toMatchObject({
      formule: true,
      modifiable: false,
    });
  });
  it('ne montre les revenus que s’ils sont lus, et les marque sensibles', () => {
    expect(entreesModifiables(sans.principal, sans.saisies).some((e) => e.sensible)).toBe(false);
    const salaire = trouver(avec, 'Salaire net mensuel – personne A');
    expect(salaire).toMatchObject({ sensible: true, genre: 'montant' });
    expect(validerEntree(salaire, 2700, false)).toEqual({ ok: false, erreur: 'revenus_bloques' });
    expect(validerEntree(salaire, 2700, true)).toEqual({ ok: true, valeur: 2700 });
  });
});

describe('saisie', () => {
  it('convertit les pourcentages et les montants', () => {
    expect(depuisSaisie('pourcent', '3,42 %')).toBe(0.0342);
    expect(versSaisie('pourcent', 0.0365)).toBe('3,65');
    expect(depuisSaisie('montant', '320 000 €')).toBe(320000);
    expect(genreEntree('Taux de l’assurance', 0.0028)).toBe('pourcent');
    expect(genreEntree('Durée (années)', 20)).toBe('nombre');
    expect(
      genreEntree('Apport', 1, {
        onglet: 'x',
        ligne: 1,
        colonne: 1,
        formule: false,
        format: 'dd/mm/yyyy',
        choix: null,
      }),
    ).toBe('date');
  });
  it('valide selon le genre', () => {
    const taux = trouver(sans, 'Taux nominal');
    expect(validerEntree(taux, 0.034, false)).toEqual({ ok: true, valeur: 0.034 });
    expect(validerEntree(taux, 3.4, false).ok).toBe(false);
    const duree = trouver(sans, 'Durée (années)');
    expect(validerEntree(duree, '25', false)).toEqual({ ok: true, valeur: 25 });
    expect(validerEntree(duree, '30', false)).toEqual({ ok: false, erreur: 'choix_invalide' });
    expect(validerEntree(trouver(sans, 'Travaux avant emménagement (semaines)'), 3, false).ok).toBe(false);
  });
  it('s’applique à une copie de la réponse', () => {
    const t = trouver(sans, 'Taux nominal');
    const r = appliquerEntree(sans, { cle: t.cle, libelle: t.libelle, valeur: 0.03 })!;
    expect(trouver(r, 'Taux nominal').valeur).toBe(0.03);
    expect(trouver(sans, 'Taux nominal').valeur).toBe(0.0365);
    expect(appliquerEntree(sans, { cle: t.cle, libelle: 'Autre', valeur: 0.03 })).toBeNull();
  });
});
