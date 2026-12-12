#!/usr/bin/env node
// Garde-fou de confidentialité.
// Parcourt les fichiers du dépôt (suivis, et non suivis mais non ignorés) et échoue
// s'il trouve un identifiant de document Google, une adresse de script Apps Script,
// une adresse de courriel, ou un fichier qui n'a rien à faire dans le dépôt.
//
// Utilisation : npm run verifier
// Lancé aussi par le hook pre-commit (.githooks/pre-commit) et en intégration continue.
//
// Liste locale facultative : prive/mots-interdits.txt (ignoré par Git), un mot ou une
// expression par ligne (noms, adresses, montants réels…). Lignes vides et « # » ignorées.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Motifs construits par morceaux pour que ce fichier ne se signale pas lui-même.
const HOTE_SCRIPT = ['script', 'google', 'com'].join('\\.');
// Adresse réelle d'un déploiement : identifiant d'au moins 20 caractères après /macros/s/.
// Le modèle « https://script.google.com/macros/s/…/exec » reste permis dans la documentation.
const MOTIF_SCRIPT = new RegExp(HOTE_SCRIPT + '/macros/s/[A-Za-z0-9_-]{20,}', 'i');

// Identifiant Google : 44 caractères [A-Za-z0-9_-], isolé (pas collé à d'autres
// caractères d'identifiant ou de base64, pour ne pas confondre avec les empreintes
// sha512 du package-lock).
const MOTIF_ID_GOOGLE = /(?<![A-Za-z0-9_\-+/=])[A-Za-z0-9_-]{44}(?![A-Za-z0-9_\-+/=])/g;
// Forme « /d/<identifiant> » des liens Google, quelle que soit la longueur.
const MOTIF_LIEN_DOCUMENT = /\/d\/(?:e\/)?[A-Za-z0-9_-]{25,}/g;

const MOTIF_COURRIEL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const COURRIELS_AUTORISES = [
  /^exemple@exemple\.fr$/i,
  /^[a-z0-9.+-]*noreply@(users\.)?(noreply\.)?github\.com$/i,
  /@users\.noreply\.github\.com$/i,
  /^noreply@anthropic\.com$/i,
];

const EXTENSIONS_INTERDITES = [
  '.xlsx',
  '.xlsm',
  '.xls',
  '.ods',
  '.csv',
  '.pdf',
  '.zip',
  '.7z',
  '.rar',
  '.catpart',
  '.catproduct',
  '.glb',
  '.gltf',
  '.fbx',
  '.obj',
  '.doc',
  '.docx',
];
const EXTENSIONS_IMAGE = [
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.heic',
  '.bmp',
  '.tif',
  '.tiff',
  '.ico',
  '.svg',
];
// Dossiers où des images sont admises : icônes de l'application, captures du mode démonstration.
const DOSSIERS_IMAGES_AUTORISES = ['public/icones/', 'docs/captures/'];

// Fichiers générés à partir du registre npm public : exemptés des contrôles
// d'identifiant (empreintes sha512) et de courriel (adresses d'auteurs de paquets).
// Les autres contrôles (adresse de script, liens /d/, liste privée) s'y appliquent.
const FICHIERS_GENERES = ['package-lock.json'];

/** Analyse le nom d'un fichier. Renvoie une liste de problèmes. */
export function analyserChemin(chemin) {
  const normal = chemin.replace(/\\/g, '/');
  const ext = path.extname(normal).toLowerCase();
  const problemes = [];
  if (EXTENSIONS_INTERDITES.includes(ext)) {
    problemes.push({ chemin: normal, ligne: 0, motif: 'fichier interdit', extrait: ext });
  }
  if (EXTENSIONS_IMAGE.includes(ext) && !DOSSIERS_IMAGES_AUTORISES.some((d) => normal.startsWith(d))) {
    problemes.push({ chemin: normal, ligne: 0, motif: 'image hors des dossiers autorisés', extrait: ext });
  }
  return problemes;
}

/** Masque le milieu d'une valeur pour ne pas la recopier en entier dans le rapport. */
function masquer(valeur) {
  if (valeur.length <= 8) return '***';
  return `${valeur.slice(0, 4)}…${valeur.slice(-2)} (${valeur.length} car.)`;
}

/** Analyse le contenu texte d'un fichier. Renvoie une liste de problèmes. */
export function analyserTexte(chemin, texte, motsInterdits = []) {
  const normal = chemin.replace(/\\/g, '/');
  const genere = FICHIERS_GENERES.includes(path.basename(normal));
  const problemes = [];
  const lignes = texte.split(/\r?\n/);
  lignes.forEach((ligne, i) => {
    const numero = i + 1;
    if (MOTIF_SCRIPT.test(ligne)) {
      problemes.push({
        chemin: normal,
        ligne: numero,
        motif: 'adresse de script Apps Script',
        extrait: '…/macros/…',
      });
    }
    for (const m of ligne.matchAll(MOTIF_LIEN_DOCUMENT)) {
      problemes.push({
        chemin: normal,
        ligne: numero,
        motif: 'lien vers un document Google',
        extrait: masquer(m[0]),
      });
    }
    if (!genere) {
      for (const m of ligne.matchAll(MOTIF_ID_GOOGLE)) {
        // Une suite de 44 caractères faite d'une seule classe (que des lettres
        // minuscules, que des chiffres, que des tirets…) n'est pas un identifiant.
        const v = m[0];
        const classes = [/[a-z]/, /[A-Z]/, /[0-9]/].filter((r) => r.test(v)).length;
        if (classes >= 2) {
          problemes.push({
            chemin: normal,
            ligne: numero,
            motif: 'identifiant de document Google (44 caractères)',
            extrait: masquer(v),
          });
        }
      }
    }
    for (const m of genere ? [] : ligne.matchAll(MOTIF_COURRIEL)) {
      const adresse = m[0];
      // Les versions de paquets du type « nom@1.2.3 » ou « @scope/nom » ne sont pas des courriels.
      if (/@\d/.test(adresse)) continue;
      if (COURRIELS_AUTORISES.some((r) => r.test(adresse))) continue;
      problemes.push({
        chemin: normal,
        ligne: numero,
        motif: 'adresse de courriel',
        extrait: masquer(adresse),
      });
    }
    const minuscule = ligne.toLowerCase();
    for (const mot of motsInterdits) {
      if (mot && minuscule.includes(mot.toLowerCase())) {
        problemes.push({
          chemin: normal,
          ligne: numero,
          motif: 'mot de la liste privée',
          extrait: masquer(mot),
        });
      }
    }
  });
  return problemes;
}

function listerFichiers(racine) {
  const sortie = (args) =>
    execFileSync('git', args, { cwd: racine, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      .split('\0')
      .filter(Boolean);
  const suivis = sortie(['ls-files', '-z', '--cached']);
  const nouveaux = sortie(['ls-files', '-z', '--others', '--exclude-standard']);
  return [...new Set([...suivis, ...nouveaux])];
}

function lireMotsInterdits(racine) {
  const fichier = path.join(racine, 'prive', 'mots-interdits.txt');
  if (!existsSync(fichier)) return [];
  return readFileSync(fichier, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

function estBinaire(tampon) {
  const n = Math.min(tampon.length, 8000);
  for (let i = 0; i < n; i++) if (tampon[i] === 0) return true;
  return false;
}

export function verifierDepot(racine) {
  const motsInterdits = lireMotsInterdits(racine);
  const problemes = [];
  for (const chemin of listerFichiers(racine)) {
    problemes.push(...analyserChemin(chemin));
    const complet = path.join(racine, chemin);
    if (!existsSync(complet)) continue; // fichier supprimé mais encore suivi
    const tampon = readFileSync(complet);
    if (estBinaire(tampon)) continue;
    problemes.push(...analyserTexte(chemin, tampon.toString('utf8'), motsInterdits));
  }
  return { problemes, motsInterdits: motsInterdits.length };
}

const estLanceDirectement =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (estLanceDirectement) {
  const racine = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  if (!/\/application$/i.test(racine.replace(/\\/g, '/')) && !process.env.CI) {
    console.error(`Garde-fou : le dépôt courant (${racine}) n'est pas application/. Arrêt.`);
    process.exit(2);
  }
  const { problemes, motsInterdits } = verifierDepot(racine);
  if (problemes.length === 0) {
    const info = motsInterdits ? ` (${motsInterdits} mots de la liste privée contrôlés)` : '';
    console.log(`Garde-fou de confidentialité : rien à signaler${info}.`);
    process.exit(0);
  }
  console.error(`Garde-fou de confidentialité : ${problemes.length} problème(s).`);
  for (const p of problemes) {
    console.error(`  ${p.chemin}${p.ligne ? `:${p.ligne}` : ''}  ${p.motif}  ${p.extrait}`);
  }
  console.error('Retirer ces éléments avant de committer (voir le skill confidentialite-depot).');
  process.exit(1);
}
