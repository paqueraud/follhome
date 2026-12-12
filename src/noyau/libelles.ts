// Normalisation des libellés avant comparaison.
// Ce module, comme tout src/noyau/, n'a aucune dépendance : il est aussi compilé
// pour le script Apps Script.

/**
 * Met un libellé sous une forme comparable :
 * minuscules, espaces (y compris insécables) réduites à une seule,
 * apostrophes droites et typographiques confondues, guillemets retirés,
 * espaces de début et de fin retirées.
 */
export function normaliser(texte: unknown): string {
  if (texte === null || texte === undefined) return '';
  return String(texte)
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u00B4`]/g, "'")
    .replace(/[\u00AB\u00BB"\u201C\u201D\u201E\u201F\u2039\u203A]/g, ' ')
    .replace(/[\s\u00A0\u202F\u2007\u2009\u200B]+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

export function memeLibelle(a: unknown, b: unknown): boolean {
  return normaliser(a) === normaliser(b);
}

export function commencePar(texte: unknown, debut: string): boolean {
  return normaliser(texte).startsWith(normaliser(debut));
}
