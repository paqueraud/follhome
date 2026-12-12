import { describe, expect, it } from 'vitest';
import { commencePar, memeLibelle, normaliser } from './libelles.ts';
import { enDate, enNombre, enStatut, enStatutTravaux, estOuvert } from './cellules.ts';

describe('normaliser', () => {
  it('confond les apostrophes droites et typographiques', () => {
    expect(memeLibelle('Taux d’endettement', "Taux d'endettement")).toBe(true);
  });
  it('ignore la casse, les espaces multiples et insécables', () => {
    expect(memeLibelle('  Coût total   du CRÉDIT ', 'coût total du crédit')).toBe(true);
    expect(memeLibelle('Coût total', 'Coût total')).toBe(true);
  });
  it('ignore les guillemets', () => {
    expect(memeLibelle('Entreprise (ou « nous-mêmes »)', 'Entreprise (ou "nous-mêmes")')).toBe(true);
  });
  it('gère les valeurs vides et non textuelles', () => {
    expect(normaliser(null)).toBe('');
    expect(normaliser(12)).toBe('12');
  });
  it('compare un début de libellé', () => {
    expect(
      commencePar(
        'Mensualité payée pendant le prêt relais (tout compris)',
        'Mensualité payée pendant le prêt relais',
      ),
    ).toBe(true);
  });
});

describe('cellules', () => {
  it('lit les dates ISO et jj/mm/aaaa, refuse les dates impossibles', () => {
    expect(enDate('2027-03-17')).toBe('2027-03-17');
    expect(enDate('17/03/2027')).toBe('2027-03-17');
    expect(enDate('2027-02-30')).toBeNull();
    expect(enDate('bientôt')).toBeNull();
    expect(enDate(null)).toBeNull();
    expect(enDate(46000)).toBeNull();
  });
  it('lit les nombres, y compris écrits en texte', () => {
    expect(enNombre(1234.5)).toBe(1234.5);
    expect(enNombre('1 234,50 €')).toBe(1234.5);
    expect(enNombre('33,79 %')).toBeCloseTo(0.3379);
    expect(enNombre('')).toBeNull();
    expect(enNombre('n/a')).toBeNull();
  });
  it('reconnaît les statuts des listes fermées', () => {
    expect(enStatut('fait')).toBe('Fait');
    expect(enStatut(' À  faire ')).toBe('À faire');
    expect(enStatut('Terminé')).toBeNull();
    expect(enStatutTravaux('devis signé')).toBe('Devis signé');
  });
  it('considère « Fait » et « Sans objet » comme fermés', () => {
    expect(estOuvert('Fait')).toBe(false);
    expect(estOuvert('Sans objet')).toBe(false);
    expect(estOuvert('En cours')).toBe(true);
    expect(estOuvert(null)).toBe(true);
  });
});
