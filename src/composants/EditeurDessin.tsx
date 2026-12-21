// Éditeur de dessin à main levée sur une photo : crayon, droite, flèche, rectangle, cercle, texte,
// gomme, annuler/rétablir, zoom à deux doigts. L'image d'origine n'est jamais modifiée : le dessin
// est un calque séparé (coordonnées en pixels de l'image, voir src/noyau/dessin.ts).
// À charger en différé uniquement : React.lazy(() => import('./EditeurDessin.tsx')).
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  ajouter,
  annuler,
  arrondirPoint,
  creerFichierDessin,
  dessinerOperations,
  etatInitial,
  nouvelId,
  operationsVisibles,
  peutAnnuler,
  peutRetablir,
  retablir,
  simplifier,
  texteSous,
  boiteTexte,
  toutEffacer,
  type EtatDessin,
  type FichierDessin,
  type Operation,
  type OpTexte,
  type Point,
} from '../noyau/dessin.ts';

export interface PropsEditeurDessin {
  /** Image d'origine (jpeg, png, webp, svg). Elle n'est jamais modifiée. */
  image: Blob;
  /** Nom du fichier, pour les libellés accessibles. */
  titre: string;
  /** Dessin repris pour correction (opérations d'un fichier de dessin enregistré). */
  initial?: FichierDessin['operations'];
  original: { id: string; nom: string };
  /**
   * Reçoit l'image aplatie (JPEG qualité 0,9, image + dessin, à la résolution d'origine plafonnée
   * à 4096 px de côté) et le dessin modifiable (coordonnées de l'image d'origine).
   */
  onEnregistrer: (r: { image: Blob; dessin: FichierDessin }) => void | Promise<void>;
  onFermer: () => void;
}

type Outil = 'crayon' | 'droite' | 'fleche' | 'rectangle' | 'cercle' | 'texte' | 'gomme' | 'main';

interface ImageChargee {
  source: CanvasImageSource;
  largeur: number;
  hauteur: number;
  liberer: () => void;
}

/** Passage image → zone d'affichage (px CSS) : écran = image × echelle + (x, y). */
interface Vue {
  echelle: number;
  x: number;
  y: number;
}

interface Taille {
  l: number;
  h: number;
}

interface TexteEnCours {
  position: Point;
  contenu: string;
  /** Texte existant modifié, ou null pour un nouveau texte. */
  cible: OpTexte | null;
  taille: number;
  couleur: string;
}

type Geste =
  | { type: 'pincer'; d0: number; m0: Point; vue0: Vue }
  | { type: 'deplacer'; depart: Point; vue0: Vue }
  /** Texte en cours de saisie : glisser le déplace, toucher le place. */
  | { type: 'texte'; pointeur: number; depart: Point; client: Point; position0: Point }
  | null;

/** Tailles de texte proposées, pour une image de 1000 px de côté (mises à l'échelle). */
const TEXTE_MIN = 12;
const TEXTE_MAX = 200;

const COTE_MAX = 4096;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 20;

const COULEURS = [
  { nom: 'rouge', valeur: '#ef4444' },
  { nom: 'orange', valeur: '#f97316' },
  { nom: 'jaune', valeur: '#facc15' },
  { nom: 'vert', valeur: '#22c55e' },
  { nom: 'bleu', valeur: '#3b82f6' },
  { nom: 'blanc', valeur: '#ffffff' },
  { nom: 'noir', valeur: '#000000' },
] as const;

/** Épaisseurs pour une image de 1000 px de côté ; mises à l'échelle de l'image. */
const EPAISSEURS = [
  { nom: 'Trait fin', trait: 3, texte: 28, rond: 6 },
  { nom: 'Trait moyen', trait: 6, texte: 40, rond: 11 },
  { nom: 'Trait épais', trait: 12, texte: 60, rond: 17 },
] as const;

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1.4em"
      height="1.4em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const OUTILS: { id: Outil; nom: string; icone: ReactNode }[] = [
  {
    id: 'crayon',
    nom: 'Crayon',
    icone: (
      <Svg>
        <path d="M4 20l1-4L16 5l3 3L8 19z" />
      </Svg>
    ),
  },
  {
    id: 'droite',
    nom: 'Droite',
    icone: (
      <Svg>
        <path d="M5 19L19 5" />
      </Svg>
    ),
  },
  {
    id: 'fleche',
    nom: 'Flèche',
    icone: (
      <Svg>
        <path d="M5 19L19 5M10 5h9v9" />
      </Svg>
    ),
  },
  {
    id: 'rectangle',
    nom: 'Rectangle',
    icone: (
      <Svg>
        <rect x="4" y="6" width="16" height="12" rx="1" />
      </Svg>
    ),
  },
  {
    id: 'cercle',
    nom: 'Cercle',
    icone: (
      <Svg>
        <circle cx="12" cy="12" r="8" />
      </Svg>
    ),
  },
  {
    id: 'texte',
    nom: 'Texte',
    icone: (
      <Svg>
        <path d="M5 6V4h14v2M12 4v16M9 20h6" />
      </Svg>
    ),
  },
  {
    id: 'gomme',
    nom: 'Gomme',
    icone: (
      <Svg>
        <path d="M8 20h12M4 15l9-9 6 6-7 7H8z" />
        <path d="M9 10l6 6" />
      </Svg>
    ),
  },
  {
    id: 'main',
    nom: 'Déplacer la vue',
    icone: (
      <Svg>
        <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />
      </Svg>
    ),
  },
];

// ---------------------------------------------------------------------------------------------
// Fonctions utilitaires (hors composant)

async function chargerImage(blob: Blob): Promise<ImageChargee> {
  if (typeof createImageBitmap === 'function' && blob.type !== 'image/svg+xml') {
    try {
      const b = await createImageBitmap(blob);
      return { source: b, largeur: b.width, hauteur: b.height, liberer: () => b.close() };
    } catch {
      // Repli sur <img> ci-dessous.
    }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('image illisible'));
      img.src = url;
    });
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  // Un SVG sans dimensions intrinsèques reçoit une taille par défaut.
  return {
    source: img,
    largeur: img.naturalWidth || 1600,
    hauteur: img.naturalHeight || 1200,
    liberer: () => URL.revokeObjectURL(url),
  };
}

function vueAjustee(taille: Taille, image: ImageChargee | null): Vue {
  if (!image || taille.l <= 0 || taille.h <= 0) return { echelle: 1, x: 0, y: 0 };
  const echelle = Math.min(taille.l / image.largeur, taille.h / image.hauteur);
  return {
    echelle,
    x: (taille.l - image.largeur * echelle) / 2,
    y: (taille.h - image.hauteur * echelle) / 2,
  };
}

/** Zoom de `facteur` autour du point `p` (px de la zone), borné par rapport à la vue ajustée. */
function zoomer(v: Vue, facteur: number, p: Point, ajustee: Vue): Vue {
  const echelle = Math.min(
    Math.max(v.echelle * facteur, ajustee.echelle * ZOOM_MIN),
    ajustee.echelle * ZOOM_MAX,
  );
  const ix = (p.x - v.x) / v.echelle;
  const iy = (p.y - v.y) / v.echelle;
  return { echelle, x: p.x - ix * echelle, y: p.y - iy * echelle };
}

function ratioPixels(): number {
  return typeof window !== 'undefined' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
}

function preparerToile(toile: HTMLCanvasElement, taille: Taille): CanvasRenderingContext2D | null {
  const dpr = ratioPixels();
  const l = Math.max(1, Math.round(taille.l * dpr));
  const h = Math.max(1, Math.round(taille.h * dpr));
  if (toile.width !== l) toile.width = l;
  if (toile.height !== h) toile.height = h;
  const ctx = toile.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, l, h);
  return ctx;
}

function appliquerVue(ctx: CanvasRenderingContext2D, vue: Vue) {
  const dpr = ratioPixels();
  ctx.setTransform(dpr * vue.echelle, 0, 0, dpr * vue.echelle, dpr * vue.x, dpr * vue.y);
}

function peindreImage(toile: HTMLCanvasElement | null, taille: Taille, vue: Vue, image: ImageChargee | null) {
  if (!toile || !image) return;
  const ctx = preparerToile(toile, taille);
  if (!ctx) return;
  appliquerVue(ctx, vue);
  ctx.drawImage(image.source, 0, 0, image.largeur, image.hauteur);
}

function peindreDessin(
  toile: HTMLCanvasElement | null,
  taille: Taille,
  vue: Vue,
  image: ImageChargee | null,
  operations: readonly Operation[],
) {
  if (!toile || !image) return;
  const ctx = preparerToile(toile, taille);
  if (!ctx) return;
  appliquerVue(ctx, vue);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, image.largeur, image.hauteur);
  ctx.clip();
  dessinerOperations(ctx, operations);
  ctx.restore();
}

/** Image aplatie : photo + calque de dessin, en JPEG, plafonnée à COTE_MAX px de côté. */
async function aplatir(image: ImageChargee, operations: readonly Operation[]): Promise<Blob> {
  const s = Math.min(1, COTE_MAX / Math.max(image.largeur, image.hauteur));
  const l = Math.max(1, Math.round(image.largeur * s));
  const h = Math.max(1, Math.round(image.hauteur * s));
  const toile = document.createElement('canvas');
  toile.width = l;
  toile.height = h;
  const ctx = toile.getContext('2d');
  const calque = document.createElement('canvas');
  calque.width = l;
  calque.height = h;
  const cctx = calque.getContext('2d');
  if (!ctx || !cctx) throw new Error('Le navigateur ne permet pas de produire l’image.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, l, h);
  ctx.drawImage(image.source, 0, 0, l, h);
  // La gomme n'agit que sur le calque, jamais sur la photo.
  cctx.setTransform(s, 0, 0, s, 0, 0);
  dessinerOperations(cctx, operations);
  ctx.drawImage(calque, 0, 0);
  return new Promise<Blob>((resolve, reject) => {
    toile.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('L’image n’a pas pu être produite.'))),
      'image/jpeg',
      0.9,
    );
  });
}

function signature(operations: readonly Operation[]): string {
  return operationsVisibles(operations)
    .map((o) => o.id)
    .join(',');
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// ---------------------------------------------------------------------------------------------

/** Cadre pointillé autour du texte en cours de saisie, pour voir où il sera posé. */
function CadreTexte({ texte, vue }: { texte: TexteEnCours; vue: Vue }) {
  const b = boiteTexte({
    type: 'texte',
    id: 'cadre',
    couleur: texte.couleur,
    position: texte.position,
    contenu: texte.contenu.trim() || 'Texte',
    taille: texte.taille,
  });
  return (
    <div
      data-testid="cadre-texte"
      aria-hidden="true"
      className="pointer-events-none absolute rounded border-2 border-dashed border-teal-400 shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
      style={{
        left: b.x * vue.echelle + vue.x - 4,
        top: b.y * vue.echelle + vue.y - 4,
        width: b.largeur * vue.echelle + 8,
        height: b.hauteur * vue.echelle + 8,
      }}
    />
  );
}

export default function EditeurDessin({
  image: blob,
  titre,
  initial,
  original,
  onEnregistrer,
  onFermer,
}: PropsEditeurDessin) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const toileImage = useRef<HTMLCanvasElement>(null);
  const toileDessin = useRef<HTMLCanvasElement>(null);
  // État des gestes en cours (hors rendu React).
  const pointeurs = useRef(new Map<number, Point>());
  const brouillon = useRef<{ pointeur: number; op: Operation } | null>(null);
  const tapTexte = useRef<{ pointeur: number; client: Point; point: Point } | null>(null);
  const geste = useRef<Geste>(null);
  const rafEnCours = useRef<number | null>(null);

  const [image, setImage] = useState<ImageChargee | null>(null);
  const [erreurImage, setErreurImage] = useState<string | null>(null);
  const [taille, setTaille] = useState<Taille>({ l: 0, h: 0 });
  const [vueManuelle, setVueManuelle] = useState<Vue | null>(null);
  const [etat, setEtat] = useState<EtatDessin>(() => etatInitial(initial ?? []));
  const [signatureEnregistree, setSignatureEnregistree] = useState(() => signature(initial ?? []));
  const [outil, setOutil] = useState<Outil>('crayon');
  const [couleur, setCouleur] = useState<string>(COULEURS[0].valeur);
  const [niveau, setNiveau] = useState(1);
  const [texte, setTexte] = useState<TexteEnCours | null>(null);
  const [confirmer, setConfirmer] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const ajustee = useMemo(() => vueAjustee(taille, image), [taille, image]);
  const vue = vueManuelle ?? ajustee;
  const facteur = image ? Math.max(0.3, Math.max(image.largeur, image.hauteur) / 1000) : 1;
  const reglage = EPAISSEURS[niveau] ?? EPAISSEURS[1];
  const modifie = signature(etat.operations) !== signatureEnregistree;

  // Aperçu du texte en cours de saisie (il masque le texte modifié).
  const apercuTexte = useMemo<Operation | null>(() => {
    if (!texte) return null;
    if (!texte.cible && texte.contenu.trim() === '') return null;
    return {
      type: 'texte',
      id: 'apercu',
      couleur: texte.couleur,
      position: texte.position,
      contenu: texte.contenu.trim(),
      taille: texte.taille,
      ...(texte.cible ? { remplace: texte.cible.id } : {}),
    };
  }, [texte]);

  // Chargement de l'image d'origine.
  useEffect(() => {
    let actif = true;
    let chargee: ImageChargee | null = null;
    chargerImage(blob).then(
      (img) => {
        if (!actif) {
          img.liberer();
          return;
        }
        chargee = img;
        setImage(img);
      },
      () => {
        if (actif) setErreurImage('Cette image est illisible : elle ne peut pas être annotée.');
      },
    );
    return () => {
      actif = false;
      chargee?.liberer();
    };
  }, [blob]);

  // Taille de la zone d'affichage (et changement d'orientation).
  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;
    let largeur = -1;
    const mesurer = () => {
      const r = zone.getBoundingClientRect();
      // Largeur changée (rotation) : retour à la vue entière. Hauteur seule (clavier) : le zoom reste.
      if (largeur >= 0 && r.width !== largeur) setVueManuelle(null);
      largeur = r.width;
      setTaille((t) => (t.l === r.width && t.h === r.height ? t : { l: r.width, h: r.height }));
    };
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(mesurer);
      ro.observe(zone);
      return () => ro.disconnect();
    }
    const id = window.setTimeout(mesurer, 0);
    window.addEventListener('resize', mesurer);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('resize', mesurer);
    };
  }, []);

  // Safari ignore parfois touch-action : on bloque aussi « tirer pour actualiser » et le zoom de page.
  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;
    const bloquer = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    zone.addEventListener('touchmove', bloquer, { passive: false });
    return () => zone.removeEventListener('touchmove', bloquer);
  }, []);

  // Rendu des deux calques.
  useEffect(() => {
    peindreImage(toileImage.current, taille, vue, image);
  }, [taille, vue, image]);

  useEffect(() => {
    // Un rendu différé en attente porterait un état périmé : celui-ci le remplace.
    if (rafEnCours.current !== null) {
      cancelAnimationFrame(rafEnCours.current);
      rafEnCours.current = null;
    }
    const ops = [...etat.operations];
    if (apercuTexte) ops.push(apercuTexte);
    const b = brouillon.current;
    if (b) ops.push(b.op);
    peindreDessin(toileDessin.current, taille, vue, image, ops);
  }, [etat, apercuTexte, taille, vue, image]);

  /** Redessine le calque pendant un tracé, au plus une fois par image. */
  function planifierDessin() {
    if (rafEnCours.current !== null) return;
    const peindre = () => {
      rafEnCours.current = null;
      const ops = [...etat.operations];
      const b = brouillon.current;
      if (b) ops.push(b.op);
      peindreDessin(toileDessin.current, taille, vue, image, ops);
    };
    if (typeof requestAnimationFrame === 'function') rafEnCours.current = requestAnimationFrame(peindre);
    else peindre();
  }

  function pointZone(e: { clientX: number; clientY: number }): Point {
    const r = zoneRef.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  }

  function versImage(p: Point, v: Vue = vue): Point {
    return { x: (p.x - v.x) / v.echelle, y: (p.y - v.y) / v.echelle };
  }

  function nouveauBrouillon(p: Point): Operation | null {
    const id = nouvelId();
    const epaisseur = Math.round(reglage.trait * facteur * 10) / 10;
    const q = arrondirPoint(p);
    switch (outil) {
      case 'crayon':
        return { type: 'crayon', id, couleur, epaisseur, points: [q] };
      case 'gomme':
        return { type: 'gomme', id, epaisseur: epaisseur * 3, points: [q] };
      case 'droite':
      case 'fleche':
      case 'rectangle':
      case 'cercle':
        return { type: outil, id, couleur, epaisseur, de: q, a: q };
      default:
        return null;
    }
  }

  function abandonnerBrouillon() {
    if (!brouillon.current) return;
    brouillon.current = null;
    planifierDessin();
  }

  function finirBrouillon() {
    const b = brouillon.current;
    brouillon.current = null;
    if (!b) return;
    const op = b.op;
    let fini: Operation | null = null;
    if (op.type === 'crayon' || op.type === 'gomme') {
      const points = simplifier(op.points, 1.5 / vue.echelle);
      if (points.length > 0) fini = { ...op, points };
    } else if (
      op.type === 'droite' ||
      op.type === 'fleche' ||
      op.type === 'rectangle' ||
      op.type === 'cercle'
    ) {
      const a = arrondirPoint(op.a);
      if (distance(op.de, a) >= 3 / vue.echelle) fini = { ...op, a };
    }
    // Ajout : le nouveau rendu redessine le calque. Sinon (simple toucher d'une forme) : on efface l'aperçu.
    if (fini) {
      const ajout = fini;
      setEtat((e) => ajouter(e, ajout));
    } else planifierDessin();
  }

  function ouvrirTexte(p: Point) {
    const cible = texteSous(etat.operations, p, 12 / vue.echelle);
    if (cible) {
      setTexte({
        position: cible.position,
        contenu: cible.contenu,
        cible,
        taille: cible.taille,
        couleur: cible.couleur,
      });
    } else {
      setTexte({
        position: arrondirPoint(p),
        contenu: '',
        cible: null,
        taille: Math.round(reglage.texte * facteur),
        couleur,
      });
    }
  }

  const bloque = !image || enregistrement || confirmer;

  function surPointeurBas(e: PointerEvent<HTMLDivElement>) {
    if (bloque) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture indisponible : sans conséquence.
    }
    const p = pointZone(e);
    pointeurs.current.set(e.pointerId, p);
    const nb = pointeurs.current.size;
    if (nb === 2) {
      // Deux doigts : zoom et déplacement ; le tracé commencé par le premier doigt est abandonné.
      abandonnerBrouillon();
      tapTexte.current = null;
      const [a, b] = [...pointeurs.current.values()];
      if (a && b)
        geste.current = {
          type: 'pincer',
          d0: Math.max(1, distance(a, b)),
          m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          vue0: vue,
        };
      return;
    }
    if (nb !== 1) return;
    geste.current = null;
    if (texte) {
      // Saisie de texte ouverte : le doigt place ou fait glisser le texte, sans rien dessiner.
      geste.current = {
        type: 'texte',
        pointeur: e.pointerId,
        depart: versImage(p),
        client: p,
        position0: texte.position,
      };
      return;
    }
    if (outil === 'main') {
      geste.current = { type: 'deplacer', depart: p, vue0: vue };
      return;
    }
    const pi = versImage(p);
    if (outil === 'texte') {
      tapTexte.current = { pointeur: e.pointerId, client: p, point: pi };
      return;
    }
    const op = nouveauBrouillon(pi);
    if (op) {
      brouillon.current = { pointeur: e.pointerId, op };
      planifierDessin();
    }
  }

  function surPointeurBouge(e: PointerEvent<HTMLDivElement>) {
    if (!pointeurs.current.has(e.pointerId)) return;
    const p = pointZone(e);
    pointeurs.current.set(e.pointerId, p);
    const g = geste.current;
    if (g?.type === 'pincer') {
      const [a, b] = [...pointeurs.current.values()];
      if (!a || !b) return;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const zoomee = zoomer(g.vue0, distance(a, b) / g.d0, g.m0, ajustee);
      setVueManuelle({ echelle: zoomee.echelle, x: zoomee.x + m.x - g.m0.x, y: zoomee.y + m.y - g.m0.y });
      return;
    }
    if (g?.type === 'deplacer') {
      setVueManuelle({ ...g.vue0, x: g.vue0.x + p.x - g.depart.x, y: g.vue0.y + p.y - g.depart.y });
      return;
    }
    if (g?.type === 'texte') {
      if (g.pointeur !== e.pointerId || distance(g.client, p) < 6) return;
      const pi = versImage(p);
      const position = arrondirPoint({
        x: g.position0.x + pi.x - g.depart.x,
        y: g.position0.y + pi.y - g.depart.y,
      });
      setTexte((t) => (t ? { ...t, position } : t));
      return;
    }
    const b = brouillon.current;
    if (!b || b.pointeur !== e.pointerId) return;
    const pi = versImage(p);
    const op = b.op;
    if (op.type === 'crayon' || op.type === 'gomme') op.points.push(pi);
    else if (op.type === 'droite' || op.type === 'fleche' || op.type === 'rectangle' || op.type === 'cercle')
      b.op = { ...op, a: pi };
    planifierDessin();
  }

  function surPointeurHaut(e: PointerEvent<HTMLDivElement>, annule: boolean) {
    if (!pointeurs.current.delete(e.pointerId)) return;
    const g = geste.current;
    if (g?.type === 'texte' && g.pointeur === e.pointerId) {
      geste.current = null;
      // Simple toucher : le texte vient à cet endroit (son coin haut gauche).
      if (!annule && distance(g.client, pointZone(e)) < 6) {
        const position = arrondirPoint(g.depart);
        setTexte((t) => (t ? { ...t, position } : t));
      }
      return;
    }
    if (pointeurs.current.size === 0) geste.current = null;
    else if (geste.current?.type === 'pincer') return; // on attend que tous les doigts soient levés
    const b = brouillon.current;
    if (b && b.pointeur === e.pointerId) {
      if (annule) abandonnerBrouillon();
      else finirBrouillon();
    }
    const t = tapTexte.current;
    if (t && t.pointeur === e.pointerId) {
      tapTexte.current = null;
      if (!annule && distance(t.client, pointZone(e)) < 12) ouvrirTexte(t.point);
    }
  }

  function surMolette(e: { deltaY: number; clientX: number; clientY: number }) {
    if (!image) return;
    const f = Math.exp(-e.deltaY * 0.0015);
    const p = pointZone(e);
    setVueManuelle((v) => zoomer(v ?? ajustee, f, p, ajustee));
  }

  function zoomBouton(f: number) {
    const centre = { x: taille.l / 2, y: taille.h / 2 };
    setVueManuelle((v) => zoomer(v ?? ajustee, f, centre, ajustee));
  }

  function validerTexte(ev?: FormEvent) {
    ev?.preventDefault();
    if (!texte) return;
    const contenu = texte.contenu.trim();
    const { cible } = texte;
    if (cible) {
      const change =
        contenu !== cible.contenu ||
        texte.taille !== cible.taille ||
        texte.couleur !== cible.couleur ||
        texte.position.x !== cible.position.x ||
        texte.position.y !== cible.position.y;
      if (change)
        setEtat((e) =>
          ajouter(e, {
            ...cible,
            id: nouvelId(),
            contenu,
            taille: texte.taille,
            couleur: texte.couleur,
            position: texte.position,
            remplace: cible.id,
          }),
        );
    } else if (contenu !== '') {
      setEtat((e) =>
        ajouter(e, {
          type: 'texte',
          id: nouvelId(),
          couleur: texte.couleur,
          position: texte.position,
          contenu,
          taille: texte.taille,
        }),
      );
    }
    setTexte(null);
  }

  function supprimerTexte() {
    const cible = texte?.cible;
    if (cible) setEtat((e) => ajouter(e, { ...cible, id: nouvelId(), contenu: '', remplace: cible.id }));
    setTexte(null);
  }

  function demanderFermeture() {
    if (enregistrement) return;
    if (modifie) setConfirmer(true);
    else onFermer();
  }

  async function enregistrer() {
    if (!image || enregistrement) return;
    setEnregistrement(true);
    setErreur(null);
    const operations = etat.operations;
    try {
      const plate = await aplatir(image, operations);
      const dessin = creerFichierDessin({
        original,
        largeur: image.largeur,
        hauteur: image.hauteur,
        operations,
      });
      await onEnregistrer({ image: plate, dessin });
      setSignatureEnregistree(signature(operations));
    } catch (e) {
      setErreur(
        `L’enregistrement a échoué${e instanceof Error && e.message ? ` : ${e.message}` : '.'} Réessayez.`,
      );
    } finally {
      setEnregistrement(false);
    }
  }

  // Raccourcis clavier (souris + clavier) : Ctrl+Z, Ctrl+Maj+Z / Ctrl+Y, Échap.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (texte) setTexte(null);
        else if (confirmer) setConfirmer(false);
        return;
      }
      const cible = e.target as HTMLElement | null;
      if (cible?.tagName === 'INPUT' || texte || confirmer || enregistrement) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        setEtat(annuler);
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        setEtat(retablir);
      }
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [texte, confirmer, enregistrement]);

  const bouton =
    'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-teal-500 disabled:opacity-40 dark:text-slate-100 dark:ring-slate-700 dark:hover:bg-slate-800';
  const boutonActif =
    'aria-pressed:bg-teal-600 aria-pressed:text-white aria-pressed:ring-teal-600 dark:aria-pressed:bg-teal-500 dark:aria-pressed:text-slate-950';
  const groupe = 'flex shrink-0 items-center gap-1 overflow-x-auto px-2 py-1';
  const curseur = outil === 'main' ? 'cursor-grab' : outil === 'texte' ? 'cursor-text' : 'cursor-crosshair';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Dessin sur l’image ${titre}`}
      className="fixed inset-0 z-50 flex flex-col overscroll-none bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Barre du haut : fermer, titre, annuler/rétablir, enregistrer. */}
      <div
        role="toolbar"
        aria-label="Commandes du dessin"
        className="flex shrink-0 items-center gap-1 px-2 py-1"
      >
        <button type="button" className={bouton} onClick={demanderFermeture} aria-label="Fermer">
          <Svg>
            <path d="M6 6l12 12M18 6L6 18" />
          </Svg>
        </button>
        <p className="min-w-0 flex-1 truncate px-1 text-sm font-medium" title={titre}>
          {titre}
        </p>
        <button
          type="button"
          className={bouton}
          onClick={() => setEtat(annuler)}
          disabled={!peutAnnuler(etat) || enregistrement}
          aria-label="Annuler"
          title="Annuler"
        >
          <Svg>
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
          </Svg>
        </button>
        <button
          type="button"
          className={bouton}
          onClick={() => setEtat(retablir)}
          disabled={!peutRetablir(etat) || enregistrement}
          aria-label="Rétablir"
          title="Rétablir"
        >
          <Svg>
            <path d="M15 14l5-5-5-5" />
            <path d="M20 9H10a6 6 0 0 0 0 12h3" />
          </Svg>
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-teal-500 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          onClick={() => void enregistrer()}
          disabled={!image || enregistrement || texte !== null}
        >
          {enregistrement ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>

      {erreur && (
        <p
          role="alert"
          className="mx-2 mb-1 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900"
        >
          {erreur}
        </p>
      )}

      <div className="relative min-h-0 flex-1">
        {/* Zone de dessin : tous les gestes vont au dessin, ni défilement ni « tirer pour actualiser ». */}
        <div
          ref={zoneRef}
          role="application"
          aria-label={`Zone de dessin sur ${titre}`}
          aria-roledescription="zone de dessin"
          className={`absolute inset-0 touch-none overflow-hidden overscroll-none bg-slate-300 select-none dark:bg-black ${curseur}`}
          onPointerDown={surPointeurBas}
          onPointerMove={surPointeurBouge}
          onPointerUp={(e) => surPointeurHaut(e, false)}
          onPointerCancel={(e) => surPointeurHaut(e, true)}
          onWheel={surMolette}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas
            ref={toileImage}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <canvas
            ref={toileDessin}
            role="img"
            aria-label={`Image ${titre} avec le dessin`}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          {texte && image && <CadreTexte texte={texte} vue={vue} />}
          {!image && !erreurImage && (
            <p role="status" className="absolute inset-0 flex items-center justify-center text-sm">
              Chargement de l’image…
            </p>
          )}
          {erreurImage && (
            <div className="absolute inset-0 flex items-center justify-center p-4">
              <p
                role="alert"
                className="max-w-xs rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900"
              >
                {erreurImage}
              </p>
            </div>
          )}
        </div>

        {texte && (
          <form
            onSubmit={validerTexte}
            aria-label={texte.cible ? 'Modifier le texte' : 'Ajouter un texte'}
            className="absolute inset-x-2 top-2 z-10 flex flex-col gap-2 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
          >
            <input
              type="text"
              autoFocus
              maxLength={200}
              value={texte.contenu}
              onChange={(e) => setTexte({ ...texte, contenu: e.target.value })}
              aria-label={texte.cible ? 'Texte modifié' : 'Texte à ajouter'}
              placeholder="Votre texte"
              className="min-h-11 w-full rounded-xl bg-slate-50 px-3 text-base text-slate-900 ring-1 ring-slate-300 focus:outline-2 focus:outline-teal-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={bouton}
                aria-label="Texte plus petit"
                onClick={() =>
                  setTexte({
                    ...texte,
                    taille: Math.max(Math.round(TEXTE_MIN * facteur), Math.round(texte.taille / 1.2)),
                  })
                }
              >
                A−
              </button>
              <input
                type="range"
                aria-label="Taille du texte"
                min={Math.round(TEXTE_MIN * facteur)}
                max={Math.round(TEXTE_MAX * facteur)}
                value={texte.taille}
                onChange={(e) => setTexte({ ...texte, taille: Number(e.target.value) })}
                className="min-w-0 flex-1 accent-teal-600"
              />
              <button
                type="button"
                className={`${bouton} text-lg`}
                aria-label="Texte plus grand"
                onClick={() =>
                  setTexte({
                    ...texte,
                    taille: Math.min(Math.round(TEXTE_MAX * facteur), Math.round(texte.taille * 1.2)),
                  })
                }
              >
                A+
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Couleur du texte">
              {COULEURS.map((c) => (
                <button
                  key={c.valeur}
                  type="button"
                  aria-label={`Texte ${c.nom}`}
                  aria-pressed={texte.couleur === c.valeur}
                  onClick={() => setTexte({ ...texte, couleur: c.valeur })}
                  className={`size-8 rounded-full ring-2 ${
                    texte.couleur === c.valeur
                      ? 'ring-teal-500 ring-offset-2'
                      : 'ring-slate-300 dark:ring-slate-600'
                  }`}
                  style={{ backgroundColor: c.valeur }}
                />
              ))}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Touchez l’image pour placer le texte, ou faites-le glisser ; deux doigts pour zoomer.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              {texte.cible && (
                <button
                  type="button"
                  className={`${bouton} text-red-700 dark:text-red-300`}
                  onClick={supprimerTexte}
                >
                  Supprimer
                </button>
              )}
              <button type="button" className={bouton} onClick={() => setTexte(null)}>
                Annuler la saisie
              </button>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950"
              >
                Valider
              </button>
            </div>
          </form>
        )}

        {confirmer && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="dessin-confirmer-titre"
              className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
            >
              <p id="dessin-confirmer-titre" className="font-semibold">
                Fermer sans enregistrer ?
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Le dessin a été modifié depuis le dernier enregistrement. Les modifications seront perdues.
              </p>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" className={bouton} autoFocus onClick={() => setConfirmer(false)}>
                  Continuer le dessin
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-xl bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800"
                  onClick={onFermer}
                >
                  Fermer sans enregistrer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Barre d'outils : trois rangées en portrait, une seule rangée défilante si l'écran est bas. */}
      <div className="flex shrink-0 flex-col py-1 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:overflow-x-auto">
        <div role="toolbar" aria-label="Outils de dessin" className={groupe}>
          {OUTILS.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`${bouton} ${boutonActif}`}
              aria-pressed={outil === o.id}
              aria-label={o.nom}
              title={o.nom}
              onClick={() => {
                setOutil(o.id);
                abandonnerBrouillon();
              }}
            >
              {o.icone}
            </button>
          ))}
        </div>
        <div role="toolbar" aria-label="Couleur" className={groupe}>
          {COULEURS.map((c) => (
            <button
              key={c.valeur}
              type="button"
              aria-label={`Couleur ${c.nom}`}
              title={c.nom}
              aria-pressed={couleur === c.valeur}
              onClick={() => setCouleur(c.valeur)}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-teal-500 aria-pressed:ring-2 aria-pressed:ring-teal-500"
            >
              <span
                className="block h-7 w-7 rounded-full ring-1 ring-slate-400 dark:ring-slate-500"
                style={{ backgroundColor: c.valeur }}
              />
            </button>
          ))}
        </div>
        <div className={groupe}>
          <div role="toolbar" aria-label="Épaisseur" className="flex shrink-0 gap-1">
            {EPAISSEURS.map((ep, i) => (
              <button
                key={ep.nom}
                type="button"
                className={`${bouton} ${boutonActif}`}
                aria-pressed={niveau === i}
                aria-label={ep.nom}
                title={ep.nom}
                onClick={() => setNiveau(i)}
              >
                <span
                  aria-hidden="true"
                  className="block rounded-full bg-current"
                  style={{ width: ep.rond, height: ep.rond }}
                />
              </button>
            ))}
          </div>
          <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-slate-300 dark:bg-slate-700" />
          <button
            type="button"
            className={bouton}
            onClick={() => zoomBouton(1 / 1.4)}
            disabled={!image}
            aria-label="Zoom arrière"
          >
            −
          </button>
          <button
            type="button"
            className={bouton}
            onClick={() => setVueManuelle(null)}
            disabled={!image}
            title="Voir l’image entière"
          >
            Ajuster
          </button>
          <button
            type="button"
            className={bouton}
            onClick={() => zoomBouton(1.4)}
            disabled={!image}
            aria-label="Zoom avant"
          >
            +
          </button>
          <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-slate-300 dark:bg-slate-700" />
          <button
            type="button"
            className={bouton}
            onClick={() => setEtat((e) => toutEffacer(e))}
            disabled={operationsVisibles(etat.operations).length === 0 || enregistrement}
            aria-label="Tout effacer"
            title="Tout effacer (annulable)"
          >
            <Svg>
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
            </Svg>
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        Un doigt : dessiner. Deux doigts : zoomer et déplacer.
      </p>
    </div>
  );
}
