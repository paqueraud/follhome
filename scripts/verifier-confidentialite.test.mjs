import { describe, expect, it } from 'vitest';
import { analyserChemin, analyserTexte } from './verifier-confidentialite.mjs';

// Valeurs de test fabriquées à l'exécution : aucune ne figure telle quelle dans le fichier.
const faux44 = '1' + 'Ab9_'.repeat(10) + 'xY-';
const hote = ['script', 'google', 'com'].join('.');
const arobase = '@';

describe('garde-fou : contenu', () => {
  it('signale un identifiant de document Google isolé', () => {
    expect(faux44).toHaveLength(44);
    const p = analyserTexte('a.ts', `const id = "${faux44}";`);
    expect(p.map((x) => x.motif)).toContain('identifiant de document Google (44 caractères)');
  });

  it('signale un lien /d/ vers un document', () => {
    const p = analyserTexte('a.md', `https://docs.google.com/spreadsheets/d/${faux44}/edit`);
    expect(p.some((x) => x.motif === 'lien vers un document Google')).toBe(true);
  });

  it('signale une adresse de script Apps Script', () => {
    const p = analyserTexte('a.ts', `https://${hote}/macros/s/AKfy${'x9_Z'.repeat(15)}/exec`);
    expect(p.some((x) => x.motif === 'adresse de script Apps Script')).toBe(true);
  });

  it('laisse passer le modèle d’adresse de la documentation', () => {
    expect(analyserTexte('a.md', `https://${hote}/macros/s/…/exec`)).toEqual([]);
    expect(analyserTexte('a.ts', `'https://${hote}/macros/s/'`)).toEqual([]);
  });

  it('signale une adresse de courriel', () => {
    const p = analyserTexte('a.md', `écrire à quelquun${arobase}domaine.fr`);
    expect(p.some((x) => x.motif === 'adresse de courriel')).toBe(true);
  });

  it('accepte les adresses de la liste blanche', () => {
    expect(analyserTexte('a.md', `exemple${arobase}exemple.fr`)).toEqual([]);
    expect(analyserTexte('a.md', `41898282+bot${arobase}users.noreply.github.com`)).toEqual([]);
    expect(analyserTexte('a.md', `noreply${arobase}anthropic.com`)).toEqual([]);
  });

  it('ne confond pas une version de paquet avec un courriel', () => {
    expect(analyserTexte('a.json', `"vite${arobase}7.1.2"`)).toEqual([]);
  });

  it('ne signale pas une empreinte sha512 de package-lock', () => {
    const empreinte = 'sha512-' + 'Ab9+/xY'.repeat(12) + '==';
    expect(analyserTexte('package-lock.json', `"integrity": "${empreinte}"`)).toEqual([]);
    expect(analyserTexte('autre.json', `"integrity": "${empreinte}"`)).toEqual([]);
  });

  it('contrôle quand même le package-lock pour les adresses de script et les liens /d/', () => {
    expect(analyserTexte('package-lock.json', `auteur${arobase}domaine.fr`)).toEqual([]);
    expect(
      analyserTexte('package-lock.json', `https://${hote}/macros/s/AKfy${'x9_Z'.repeat(15)}/exec`),
    ).not.toEqual([]);
    expect(analyserTexte('package-lock.json', `/d/${faux44}`)).not.toEqual([]);
  });

  it('ne signale pas une suite de 44 caractères d’une seule classe', () => {
    expect(analyserTexte('a.ts', '"' + 'a'.repeat(44) + '"')).toEqual([]);
    expect(analyserTexte('a.ts', '-'.repeat(44))).toEqual([]);
  });

  it('ne signale pas une chaîne de 43 ou 45 caractères', () => {
    expect(analyserTexte('a.ts', `"${faux44.slice(1)}"`)).toEqual([]);
    expect(analyserTexte('a.ts', `"${faux44}Z"`)).toEqual([]);
  });

  it('signale les mots de la liste privée, sans tenir compte de la casse', () => {
    const p = analyserTexte('a.ts', 'rue des Mimosas', ['mimosas']);
    expect(p.some((x) => x.motif === 'mot de la liste privée')).toBe(true);
  });

  it('ne recopie pas la valeur entière dans le rapport', () => {
    const p = analyserTexte('a.ts', `"${faux44}"`);
    expect(p[0]?.extrait).not.toContain(faux44);
  });
});

describe('garde-fou : noms de fichiers', () => {
  it.each(['budget.xlsx', 'releve.pdf', 'justifs.zip', 'piece.CATPart', 'maison.glb', 'export.csv'])(
    'refuse %s',
    (f) => {
      expect(analyserChemin(f)).not.toEqual([]);
    },
  );

  it('refuse une image hors des dossiers autorisés', () => {
    expect(analyserChemin('src/photo.jpg')).not.toEqual([]);
  });

  it('accepte les icônes et les captures du mode démonstration', () => {
    expect(analyserChemin('public/icones/icone-192.png')).toEqual([]);
    expect(analyserChemin('docs/captures/tableau-de-bord.png')).toEqual([]);
  });

  it('accepte le code source', () => {
    expect(analyserChemin('src/main.tsx')).toEqual([]);
  });
});
