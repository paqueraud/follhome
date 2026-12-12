// Génère les icônes de l'application (SVG et PNG) dans public/icones/.
// Usage : node scripts/generer-icones.mjs
// Dessin simple : une maison blanche sur fond sarcelle. Aucune dépendance externe.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const FOND = [15, 118, 110]; // #0f766e
const BLANC = [255, 255, 255];
const DOSSIER = new URL('../public/icones/', import.meta.url);

// Formes en coordonnées 0..1 sur la zone utile.
function dansToit(x, y) {
  // Triangle de sommets (0.5, 0.14), (0.12, 0.5), (0.88, 0.5)
  if (y < 0.14 || y > 0.5) return false;
  const demiLargeur = ((y - 0.14) / 0.36) * 0.38;
  return Math.abs(x - 0.5) <= demiLargeur;
}
function dansCorps(x, y) {
  return x >= 0.22 && x <= 0.78 && y >= 0.46 && y <= 0.84;
}
function dansPorte(x, y) {
  return x >= 0.43 && x <= 0.57 && y >= 0.6 && y <= 0.84;
}
function couleurZoneUtile(x, y) {
  if (dansPorte(x, y)) return FOND;
  if (dansToit(x, y) || dansCorps(x, y)) return BLANC;
  return FOND;
}

function crc32(tampon) {
  let c,
    crc = 0xffffffff;
  for (let n = 0; n < tampon.length; n++) {
    c = (crc ^ tampon[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function bloc(type, donnees) {
  const longueur = Buffer.alloc(4);
  longueur.writeUInt32BE(donnees.length);
  const corps = Buffer.concat([Buffer.from(type, 'ascii'), donnees]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corps));
  return Buffer.concat([longueur, corps, crc]);
}

function png(taille, marge, arrondi) {
  const ech = 4; // suréchantillonnage pour lisser les bords
  const lignes = [];
  for (let py = 0; py < taille; py++) {
    const ligne = Buffer.alloc(1 + taille * 4);
    for (let px = 0; px < taille; px++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let sy = 0; sy < ech; sy++)
        for (let sx = 0; sx < ech; sx++) {
          const u = (px + (sx + 0.5) / ech) / taille;
          const v = (py + (sy + 0.5) / ech) / taille;
          // Coins arrondis du fond (sauf icône masquable, pleine).
          if (arrondi > 0) {
            const cx = Math.min(Math.max(u, arrondi), 1 - arrondi);
            const cy = Math.min(Math.max(v, arrondi), 1 - arrondi);
            if ((u - cx) ** 2 + (v - cy) ** 2 > arrondi ** 2) continue;
          }
          const x = (u - marge) / (1 - 2 * marge);
          const y = (v - marge) / (1 - 2 * marge);
          const c = couleurZoneUtile(x, y);
          r += c[0];
          g += c[1];
          b += c[2];
          a += 255;
        }
      const n = ech * ech;
      const o = 1 + px * 4;
      const couverture = a / 255;
      ligne[o] = couverture ? Math.round(r / couverture) : 0;
      ligne[o + 1] = couverture ? Math.round(g / couverture) : 0;
      ligne[o + 2] = couverture ? Math.round(b / couverture) : 0;
      ligne[o + 3] = Math.round(a / n);
    }
    lignes.push(ligne);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(taille, 0);
  ihdr.writeUInt32BE(taille, 4);
  ihdr[8] = 8; // profondeur
  ihdr[9] = 6; // RVBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc('IHDR', ihdr),
    bloc('IDAT', deflateSync(Buffer.concat(lignes), { level: 9 })),
    bloc('IEND', Buffer.alloc(0)),
  ]);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="22" fill="#0f766e"/>
  <g transform="translate(12 12) scale(0.76)">
    <path d="M50 14 L12 50 L88 50 Z" fill="#fff"/>
    <rect x="22" y="46" width="56" height="38" fill="#fff"/>
    <rect x="43" y="60" width="14" height="24" fill="#0f766e"/>
  </g>
</svg>
`;

mkdirSync(DOSSIER, { recursive: true });
writeFileSync(new URL('icone.svg', DOSSIER), svg);
writeFileSync(new URL('icone-192.png', DOSSIER), png(192, 0.12, 0.22));
writeFileSync(new URL('icone-512.png', DOSSIER), png(512, 0.12, 0.22));
// Masquable : fond plein, dessin dans la zone de sécurité centrale (80 %).
writeFileSync(new URL('icone-512-masquable.png', DOSSIER), png(512, 0.2, 0));
writeFileSync(new URL('apple-touch-icon.png', DOSSIER), png(180, 0.14, 0));
console.log('Icônes générées dans public/icones/.');
