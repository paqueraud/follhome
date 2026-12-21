// Objectifs de l'appareil photo vus par le navigateur : reconnaître l'ultra grand-angle,
// le grand-angle principal et le téléobjectif d'après le nom donné par le système.
//   iPhone (Safari) : « Back Ultra Wide Camera », « Back Camera », « Back Telephoto Camera »,
//                     « Back Dual Wide Camera »… (traduits selon la langue du téléphone) ;
//   Android (Chrome) : « camera2 0, facing back », « camera2 2, facing back »… (sans indication
//                     d'objectif : on les numérote) ; l'ultra grand-angle passe souvent par le zoom.

export type SorteObjectif = 'ultra' | 'principal' | 'tele' | 'multiple' | 'avant' | 'arriere';

export interface Objectif {
  id: string;
  sorte: SorteObjectif;
  /** Libellé court du bouton (« 0,5× », « 1× », « Télé », « Selfie »…). */
  libelle: string;
  /** Nom d'origine, pour l'info-bulle. */
  nom: string;
}

export function sorteObjectif(nom: string): SorteObjectif {
  const n = nom.toLowerCase();
  if (/front|avant|user|frontale|selfie|truedepth/.test(n)) return 'avant';
  if (/ultra/.test(n)) return 'ultra';
  if (/t[ée]l[ée]|tele/.test(n)) return 'tele';
  if (/dual|triple|double|multi/.test(n)) return 'multiple';
  if (/^back camera$|^caméra arrière$|^cámara trasera$|^rückkamera$/.test(n.trim())) return 'principal';
  return 'arriere';
}

const ORDRE: SorteObjectif[] = ['ultra', 'principal', 'arriere', 'tele', 'multiple', 'avant'];

/**
 * Objectifs à proposer, dans l'ordre 0,5× → 1× → Télé → Selfie. Les caméras « multiples » de
 * l'iPhone (qui changent d'objectif toutes seules) ne sont gardées que s'il n'y a rien d'autre à
 * l'arrière. Sans nom (permission pas encore donnée), rien n'est proposé.
 */
export function objectifsProposes(appareils: { deviceId: string; label: string }[]): Objectif[] {
  const tous = appareils
    .filter((a) => a.deviceId && a.label)
    .map((a) => ({ id: a.deviceId, nom: a.label, sorte: sorteObjectif(a.label) }));
  const arriereSimples = tous.filter((o) => o.sorte !== 'avant' && o.sorte !== 'multiple');
  const gardes = arriereSimples.length > 0 ? tous.filter((o) => o.sorte !== 'multiple') : tous;
  gardes.sort((a, b) => ORDRE.indexOf(a.sorte) - ORDRE.indexOf(b.sorte));
  let rangArriere = 0;
  const nbArriere = gardes.filter((o) => o.sorte === 'arriere').length;
  const aPrincipal = gardes.some((o) => o.sorte === 'principal');
  return gardes.map((o) => {
    let libelle: string;
    if (o.sorte === 'ultra') libelle = '0,5×';
    else if (o.sorte === 'principal') libelle = '1×';
    else if (o.sorte === 'tele') libelle = 'Télé';
    else if (o.sorte === 'avant') libelle = 'Selfie';
    else if (o.sorte === 'multiple') libelle = 'Auto';
    else {
      rangArriere++;
      libelle = nbArriere === 1 && !aPrincipal ? '1×' : `Objectif ${rangArriere}`;
    }
    return { ...o, libelle };
  });
}

/** Paliers de zoom à proposer quand l'objectif sait zoomer (Android : le 0,5× passe souvent par là). */
export function paliersZoom(zoom: { min: number; max: number } | undefined): number[] {
  if (!zoom || !(zoom.max > zoom.min)) return [];
  const paliers = new Set<number>();
  if (zoom.min < 1) paliers.add(Math.round(zoom.min * 10) / 10);
  for (const z of [1, 2, 3, 5]) if (z >= zoom.min && z <= zoom.max) paliers.add(z);
  return paliers.size > 1 ? [...paliers].sort((a, b) => a - b) : [];
}

export function libelleZoom(z: number): string {
  return `${z.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}×`;
}

/** Le navigateur donne-t-il accès à la caméra (appareil photo de l'application) ? */
export function appareilPossible(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}
