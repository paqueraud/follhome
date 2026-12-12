import { describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele } from '../noyau/analyse.ts';
import { extrait, rechercher, sansAccents, surligner, termes, type Segment } from './recherche-moteur.ts';

const modele = construireModele(creerReponseDemo('2026-12-12'));
const marques = (s: Segment[]) => s.filter((x) => x.marque).map((x) => x.texte);
const texte = (s: Segment[]) => s.map((x) => x.texte).join('');

describe('pliage', () => {
  it('ignore casse, accents, apostrophes et espaces multiples', () => {
    expect(sansAccents('  Échéance   du PRÊT ’ œuvre ')).toBe("echeance du pret ' oeuvre");
    expect(termes('  Frais  NOTAIRE ')).toEqual(['frais', 'notaire']);
  });

  it('met en évidence le passage d’origine, accents compris', () => {
    const s = surligner('Dernière échéance du prêt', ['echeance']);
    expect(marques(s)).toEqual(['échéance']);
    expect(texte(s)).toBe('Dernière échéance du prêt');
    expect(marques(surligner('Main-d’œuvre', ["d'oeuvre"]))).toEqual(['d’œuvre']);
  });

  it('coupe un texte long autour de la correspondance', () => {
    const long = `${'avant '.repeat(30)}cible${' après'.repeat(30)}`;
    const s = extrait(long, ['cible']);
    expect(marques(s)).toEqual(['cible']);
    expect(texte(s).startsWith('… ')).toBe(true);
    expect(texte(s).endsWith(' …')).toBe(true);
    expect(texte(s).length).toBeLessThan(long.length);
  });
});

describe('rechercher', () => {
  it('refuse un terme trop court', () => {
    expect(rechercher(modele, '').tropCourt).toBe(true);
    expect(rechercher(modele, ' a ').tropCourt).toBe(true);
    expect(rechercher(modele, 'ab').tropCourt).toBe(false);
  });

  it('trouve sans accents ce qui est écrit avec', () => {
    const r = rechercher(modele, 'echeance');
    const synthese = r.groupes.find((g) => g.type === 'synthese');
    expect(synthese?.resultats.some((x) => marques(x.titre).includes('échéance'))).toBe(true);
    expect(synthese?.resultats[0]?.lien).toBe('/finances');
  });

  it('regroupe par type avec les bons liens', () => {
    const r = rechercher(modele, 'diagnostic');
    const types = r.groupes.map((g) => g.type);
    expect(types).toContain('demarche');
    expect(types).toContain('vigilance');
    const d = r.groupes.find((g) => g.type === 'demarche')?.resultats[0];
    expect(d?.lien).toMatch(/^\/a-faire\/.+/);
    expect(r.groupes.find((g) => g.type === 'vigilance')?.resultats[0]?.lien).toBe('/vigilance');
    expect(r.total).toBe(r.groupes.reduce((n, g) => n + g.total, 0));
  });

  it('cherche dans les jalons, astuces, idées, postes et tables de référence', () => {
    const jalon = modele.jalons[0]!;
    const rj = rechercher(modele, jalon.libelle);
    expect(rj.groupes.find((g) => g.type === 'jalon')?.resultats.map((x) => x.lien)).toContain(
      `/jalons/${encodeURIComponent(jalon.n)}`,
    );
    expect(rechercher(modele, 'photos').groupes.find((g) => g.type === 'astuce')?.resultats[0]?.lien).toBe(
      '/conseils',
    );
    expect(rechercher(modele, 'justificatifs').groupes.find((g) => g.type === 'idee')?.total).toBe(1);
    const poste = rechercher(modele, 'chauffe-eau').groupes.find((g) => g.type === 'poste')?.resultats[0];
    expect(poste?.lien).toBe(
      `/travaux/poste?${new URLSearchParams({ lot: '04 Plomberie', poste: 'Ancien chauffe-eau à déposer' }).toString()}`,
    );
    const ref = rechercher(modele, 'emoluments').groupes.find((g) => g.type === 'reference');
    expect(ref?.resultats[0]?.titre.map((s) => s.texte).join('')).toBe('Frais de notaire');
    expect(marques(ref?.resultats[0]?.passage?.segments ?? [])).toEqual(['Émoluments']);
  });

  it('exige tous les mots, dans n’importe quel champ', () => {
    const r = rechercher(modele, 'banques concurrence');
    expect(r.groupes.find((g) => g.type === 'astuce')?.total).toBe(1);
    expect(rechercher(modele, 'banques zzzz').total).toBe(0);
  });

  it('limite le nombre de résultats par type', () => {
    const tous = rechercher(modele, 'de');
    const limite = rechercher(modele, 'de', 2);
    for (const g of limite.groupes) {
      expect(g.resultats.length).toBeLessThanOrEqual(2);
      expect(g.total).toBe(tous.groupes.find((x) => x.type === g.type)?.total);
    }
  });
});
