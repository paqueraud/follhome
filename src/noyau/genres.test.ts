import { describe, expect, it } from 'vitest';
import { afficherValeur, genreValeur, valeurSelonLibelle } from './genres.ts';

/** Espaces fines insécables (séparateur des milliers et avant % / €). */
const ESPACES = new RegExp(`[${String.fromCharCode(0x202f, 0xa0)}]`, 'g');

describe('genre et affichage des valeurs', () => {
  it.each([
    // Libellés du simulateur (capture de l'utilisateur) et cas voisins.
    ['Taux du prêt classique après la vente (% annuel)', 3.15, '3,15 %'],
    ['Taux du prêt classique après la vente (% annuel)', 0.85, '0,85 %'],
    ['Taux nominal', 0.0365, '3,65 %'],
    ['Taux de l’assurance', 0.0028, '0,28 %'],
    ['Taux de l’assurance (% du capital)', 0.34, '0,34 %'],
    ['Part du surplus de la vente remboursée par anticipation', 1, '100 %'],
    ['Part du surplus de la vente remboursée par anticipation', 0.5, '50 %'],
    ['Durée souhaitée du prêt classique après la vente (années)', 13, '13'],
    ['Frais d’avenant ou de renégociation', 0, '0 €'],
    ['Frais d’avenant ou de renégociation', 450.5, '450,50 €'],
    ['Remboursement anticipé annuel après la vente (€ par an, primes)', 3000, '3 000 €'],
    ['Mensualité payée pendant le prêt relais', 1987.42, '1 987,42 €'],
    ['Taux d’endettement pendant le relais', 0.33796, '33,796 %'],
    ['Durée du relais (mois)', 6, '6'],
    ['TVA', 0.1, '10 %'],
    ['Heures', 12.5, '12,5'],
    ['Taux horaire HT', 45, '45 €'],
    ['Coût total du crédit', 74350.27, '74 350,27 €'],
    ['Prix d’achat de la maison', 320000, '320 000 €'],
  ])('« %s » = %s → %s', (libelle, valeur, attendu) => {
    expect(valeurSelonLibelle(libelle, valeur).replace(ESPACES, ' ')).toBe(attendu);
  });

  it('le format de la cellule prime sur le libellé', () => {
    expect(genreValeur('Taux (% annuel)', 0.0315, { format: '0.00%' })).toBe('pourcent');
    expect(genreValeur('Taux horaire', 45, { format: '#,##0.00 €' })).toBe('montant');
    expect(genreValeur('Date de signature', 46000, { format: 'dd/mm/yyyy' })).toBe('date');
    expect(afficherValeur('date', '2027-03-14')).toBe('14/03/2027');
  });
});
