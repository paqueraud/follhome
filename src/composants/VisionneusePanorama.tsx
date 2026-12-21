// Visionneuse de panoramas immersive : on est au centre de l'image et on regarde autour en glissant le
// doigt. Rendu WebGL 1 brut (aucune bibliothèque) : un quadrilatère plein écran dont le fragment shader
// calcule, pour chaque pixel, la direction du rayon puis le point de l'image vu dans cette direction
// (formules de src/noyau/panorama.ts, testées en Node).
// À charger en différé : React.lazy(() => import('./VisionneusePanorama.tsx')).
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent as EvenementClavier, PointerEvent as EvenementPointeur } from 'react';
import {
  CHAMP_H_MAX,
  FOV_INITIAL,
  bornerVue,
  champHTelephone,
  lireReglage,
  normaliserAngle,
  regardAppareil,
  reglageParDefaut,
  type Geometrie,
  type ReglagePanorama,
  type Vue,
} from '../noyau/panorama.ts';

export interface PropsVisionneusePanorama {
  /** URL (blob:) de l'image. */
  source: string;
  /** Nom du média, pour les libellés accessibles. */
  titre: string;
  /** Dimensions si connues (sinon lues à l'image chargée). */
  largeur?: number;
  hauteur?: number;
  /** Dans un cadre plein écran : occupe toute la place. */
  plein: boolean;
  /** Cadre pivoté d'un quart de tour par CSS (rotate-90) : le glisser suit l'image et non l'écran. */
  pivote?: boolean;
  /** Clé localStorage pour mémoriser le réglage choisi pour ce média. */
  cleReglage?: string;
}

// ---------------------------------------------------------------------------------------------------
// Rendu WebGL

const SOMMETS = `
attribute vec2 aPos;
varying vec2 vPos;
void main() {
  vPos = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// Même calcul que directionRayon puis versTexture (src/noyau/panorama.ts).
const FRAGMENTS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uImage;
uniform float uRapportEcran;
uniform float uTanDemiFov;
uniform float uLacet;
uniform float uTangage;
uniform float uCylindre;
uniform float uChampH;
uniform float uRapportImage;
uniform float uBoucle;
varying vec2 vPos;
const float PI = 3.14159265358979;
void main() {
  vec3 d = vec3(vPos.x * uTanDemiFov * uRapportEcran, vPos.y * uTanDemiFov, 1.0);
  float ct = cos(uTangage);
  float st = sin(uTangage);
  d = vec3(d.x, d.y * ct + d.z * st, -d.y * st + d.z * ct);
  float cl = cos(uLacet);
  float sl = sin(uLacet);
  d = vec3(d.x * cl + d.z * sl, d.y, -d.x * sl + d.z * cl);
  float lon = atan(d.x, d.z);
  float rho = length(d.xz);
  float u;
  float v;
  if (uCylindre < 0.5) {
    u = fract(0.5 + lon / (2.0 * PI));
    v = 0.5 - atan(d.y, rho) / PI;
  } else {
    u = 0.5 + lon / uChampH;
    if (uBoucle > 0.5) u = fract(u);
    v = 0.5 - d.y / max(rho, 1e-6) * uRapportImage / uChampH;
  }
  if (u < 0.0 || u > 1.0 || v < 0.0 || v > 1.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  } else {
    gl_FragColor = texture2D(uImage, vec2(u, v));
  }
}`;

/** Taille maximale de texture utilisée, même si la carte graphique accepte plus (mémoire des téléphones). */
const TEXTURE_PLAFOND = 8192;

interface ParamsRendu {
  vue: Vue;
  reglage: ReglagePanorama;
  rapportImage: number;
}

interface Rendu {
  dessiner(p: ParamsRendu): void;
  liberer(): void;
}

function compiler(gl: WebGLRenderingContext, type: number, code: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, code);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/** Image réduite par un canvas 2D si elle dépasse la taille de texture permise (rapport conservé). */
function preparerTexture(image: HTMLImageElement, max: number): TexImageSource {
  const l = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  if (l <= max && h <= max) return image;
  const echelle = max / Math.max(l, h);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(l * echelle));
  c.height = Math.max(1, Math.floor(h * echelle));
  const ctx = c.getContext('2d');
  if (!ctx) return image;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, c.width, c.height);
  return c;
}

/** Prépare le rendu ; null si WebGL est indisponible ou échoue. */
function creerRendu(canvas: HTMLCanvasElement, image: HTMLImageElement): Rendu | null {
  let gl: WebGLRenderingContext | null;
  try {
    const options: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, stencil: false };
    gl =
      canvas.getContext('webgl', options) ??
      (canvas.getContext('experimental-webgl', options) as WebGLRenderingContext | null);
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const g = gl;

  const vs = compiler(g, g.VERTEX_SHADER, SOMMETS);
  const fs = compiler(g, g.FRAGMENT_SHADER, FRAGMENTS);
  const programme = g.createProgram();
  const tampon = g.createBuffer();
  const texture = g.createTexture();
  const liberer = () => {
    if (g.isContextLost()) return;
    g.deleteTexture(texture);
    g.deleteBuffer(tampon);
    g.deleteProgram(programme);
    g.deleteShader(vs);
    g.deleteShader(fs);
  };
  if (!vs || !fs || !programme || !tampon || !texture) {
    liberer();
    return null;
  }
  g.attachShader(programme, vs);
  g.attachShader(programme, fs);
  g.linkProgram(programme);
  if (!g.getProgramParameter(programme, g.LINK_STATUS)) {
    liberer();
    return null;
  }
  g.useProgram(programme);

  g.bindBuffer(g.ARRAY_BUFFER, tampon);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  const aPos = g.getAttribLocation(programme, 'aPos');
  g.enableVertexAttribArray(aPos);
  g.vertexAttribPointer(aPos, 2, g.FLOAT, false, 0, 0);

  // Texture de taille quelconque (NPOT) : bords bloqués, filtrage linéaire, pas de mipmap.
  // Le bouclage horizontal à 360° est fait dans le shader (fract).
  const maxTexture = Number(g.getParameter(g.MAX_TEXTURE_SIZE)) || 4096;
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, texture);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  try {
    g.texImage2D(
      g.TEXTURE_2D,
      0,
      g.RGB,
      g.RGB,
      g.UNSIGNED_BYTE,
      preparerTexture(image, Math.min(maxTexture, TEXTURE_PLAFOND)),
    );
  } catch {
    liberer();
    return null;
  }

  const u = (nom: string) => g.getUniformLocation(programme, nom);
  const uImage = u('uImage');
  const uRapportEcran = u('uRapportEcran');
  const uTanDemiFov = u('uTanDemiFov');
  const uLacet = u('uLacet');
  const uTangage = u('uTangage');
  const uCylindre = u('uCylindre');
  const uChampH = u('uChampH');
  const uRapportImage = u('uRapportImage');
  const uBoucle = u('uBoucle');
  const RAD = Math.PI / 180;

  return {
    dessiner({ vue, reglage, rapportImage }) {
      if (g.isContextLost()) return;
      const l = canvas.width;
      const h = canvas.height;
      g.viewport(0, 0, l, h);
      g.uniform1i(uImage, 0);
      g.uniform1f(uRapportEcran, l / Math.max(1, h));
      g.uniform1f(uTanDemiFov, Math.tan((vue.fov / 2) * RAD));
      g.uniform1f(uLacet, vue.lacet * RAD);
      g.uniform1f(uTangage, vue.tangage * RAD);
      g.uniform1f(uCylindre, reglage.geometrie === 'cylindre' ? 1 : 0);
      g.uniform1f(uChampH, reglage.champH * RAD);
      g.uniform1f(uRapportImage, rapportImage);
      g.uniform1f(uBoucle, reglage.champH >= CHAMP_H_MAX ? 1 : 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    },
    liberer,
  };
}

// ---------------------------------------------------------------------------------------------------
// Composant

const VUE_INITIALE: Vue = { lacet: 0, tangage: 0, fov: FOV_INITIAL };
const RAD = Math.PI / 180;
/** Décroissance de l'inertie (ms) et vitesse en dessous de laquelle elle s'arrête (degrés/ms). */
const INERTIE_MS = 325;
const INERTIE_MIN = 0.003;
const VITESSE_MAX = 1.5;

type Geste =
  | { type: 'aucun' }
  | { type: 'glisser'; x: number; y: number; t: number; debut: number; parcours: number }
  | { type: 'pincer'; distance: number; tanDemiFov: number };

/** Partie non standard de DeviceOrientationEvent (Safari iOS 13 et suivants). */
type ConstructeurOrientation = { requestPermission?: () => Promise<'granted' | 'denied'> };

function lireMemoire(cle: string | undefined): ReglagePanorama | null {
  if (!cle) return null;
  try {
    return lireReglage(localStorage.getItem(cle));
  } catch {
    return null;
  }
}

export default function VisionneusePanorama(props: PropsVisionneusePanorama) {
  return <Visionneuse key={props.source} {...props} />;
}

function Visionneuse({
  source,
  titre,
  largeur,
  hauteur,
  plein,
  pivote = false,
  cleReglage,
}: PropsVisionneusePanorama) {
  const zone = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rendu = useRef<Rendu | null>(null);
  const vue = useRef<Vue>(VUE_INITIALE);
  const params = useRef<{ reglage: ReglagePanorama; rapportImage: number }>({
    reglage: { geometrie: 'sphere', champH: 360 },
    rapportImage: 2,
  });
  const taille = useRef({ l: 1, h: 1 });
  const imageRendu = useRef(0);
  const imageInertie = useRef(0);
  const vitesse = useRef({ lacet: 0, tangage: 0, t: 0 });
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const geste = useRef<Geste>({ type: 'aucun' });
  const dernierTap = useRef({ t: -Infinity, x: 0, y: 0 });

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [erreurImage, setErreurImage] = useState(false);
  const [secours, setSecours] = useState(false);
  const [plat, setPlat] = useState(false);
  const [reglageChoisi, setReglageChoisi] = useState<ReglagePanorama | null>(() => lireMemoire(cleReglage));
  const [panneau, setPanneau] = useState(false);
  const [indication, setIndication] = useState(true);
  const [gyro, setGyro] = useState(false);
  const [messageGyro, setMessageGyro] = useState<string | null>(null);
  const idAide = useId();
  const idReglages = useId();

  const dims =
    largeur && hauteur
      ? { l: largeur, h: hauteur }
      : image
        ? { l: image.naturalWidth || image.width, h: image.naturalHeight || image.height }
        : null;
  const rapportImage = dims && dims.l > 0 && dims.h > 0 ? dims.l / dims.h : 2;
  const reglage = reglageChoisi ?? (dims ? reglageParDefaut(dims.l, dims.h) : null);
  const vuePlate = plat || secours;
  const gyroDispo = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;

  // --- Rendu à la demande -------------------------------------------------------------------------

  const dessiner = useCallback(() => {
    rendu.current?.dessiner({ vue: vue.current, ...params.current });
  }, []);

  const demanderRendu = useCallback(() => {
    if (imageRendu.current) return;
    imageRendu.current = requestAnimationFrame(() => {
      imageRendu.current = 0;
      dessiner();
    });
  }, [dessiner]);

  /** Applique une nouvelle vue (bornée) et redessine. */
  const regarder = useCallback(
    (v: Vue) => {
      const { reglage: r, rapportImage: ri } = params.current;
      vue.current = bornerVue(v, r, taille.current.l / taille.current.h, ri);
      demanderRendu();
    },
    [demanderRendu],
  );

  const arreterInertie = useCallback(() => {
    if (imageInertie.current) cancelAnimationFrame(imageInertie.current);
    imageInertie.current = 0;
  }, []);

  const recentrer = useCallback(() => {
    arreterInertie();
    regarder(VUE_INITIALE);
  }, [arreterInertie, regarder]);

  // Réglage ou dimensions changés : nouvelle géométrie, vue rebornée.
  useEffect(() => {
    params.current = { reglage: reglage ?? { geometrie: 'sphere', champH: 360 }, rapportImage };
    regarder(vue.current);
  }, [reglage, rapportImage, regarder]);

  // Chargement de l'image, puis préparation du rendu WebGL (le canvas est toujours monté).
  useEffect(() => {
    let actif = true;
    const img = new Image();
    const toile = canvas.current;
    const initialiser = () => {
      if (!toile) return false;
      rendu.current?.liberer();
      rendu.current = creerRendu(toile, img);
      return rendu.current !== null;
    };
    img.decoding = 'async';
    img.onload = () => {
      if (!actif) return;
      if (!initialiser()) setSecours(true);
      setImage(img);
      demanderRendu();
    };
    img.onerror = () => {
      if (actif) setErreurImage(true);
    };
    img.src = source;

    // Contexte perdu (mémoire, mise en veille) : on attend qu'il revienne pour tout recréer.
    const perdu = (e: Event) => {
      e.preventDefault();
      rendu.current = null;
    };
    const retrouve = () => {
      if (actif && initialiser()) demanderRendu();
    };
    toile?.addEventListener('webglcontextlost', perdu);
    toile?.addEventListener('webglcontextrestored', retrouve);
    return () => {
      actif = false;
      img.onload = null;
      img.onerror = null;
      toile?.removeEventListener('webglcontextlost', perdu);
      toile?.removeEventListener('webglcontextrestored', retrouve);
      rendu.current?.liberer();
      rendu.current = null;
      if (imageRendu.current) cancelAnimationFrame(imageRendu.current);
      imageRendu.current = 0;
      arreterInertie();
    };
  }, [source, demanderRendu, arreterInertie]);

  // Taille du canvas : celle de la zone (avant rotation CSS), en pixels physiques (densité plafonnée à 2).
  useEffect(() => {
    const z = zone.current;
    const toile = canvas.current;
    if (!z || !toile) return;
    const ajuster = () => {
      const l = Math.max(1, z.clientWidth);
      const h = Math.max(1, z.clientHeight);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      taille.current = { l, h };
      toile.width = Math.max(1, Math.round(l * dpr));
      toile.height = Math.max(1, Math.round(h * dpr));
      regarder(vue.current);
    };
    ajuster();
    // Navigateurs anciens sans ResizeObserver : on suit le redimensionnement de la fenêtre.
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', ajuster);
      return () => window.removeEventListener('resize', ajuster);
    }
    const obs = new ResizeObserver(ajuster);
    obs.observe(z);
    return () => obs.disconnect();
  }, [regarder]);

  // Gestes du navigateur bloqués dans la zone (Safari ignore parfois touch-action) ; molette = zoom.
  useEffect(() => {
    const z = zone.current;
    if (!z) return;
    const bloquer = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    const molette = (e: WheelEvent) => {
      e.preventDefault();
      const pas = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      const v = vue.current;
      regarder({ ...v, fov: v.fov * Math.exp(pas * 0.0015) });
    };
    z.addEventListener('touchmove', bloquer, { passive: false });
    z.addEventListener('wheel', molette, { passive: false });
    return () => {
      z.removeEventListener('touchmove', bloquer);
      z.removeEventListener('wheel', molette);
    };
  }, [regarder]);

  // Gyroscope : chaque variation du regard du téléphone s'ajoute à la vue (le glisser reste possible).
  useEffect(() => {
    if (!gyro) return;
    let precedent: { cap: number; elevation: number } | null = null;
    const surOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const r = regardAppareil(e.alpha, e.beta, e.gamma);
      if (precedent) {
        const v = vue.current;
        regarder({
          ...v,
          lacet: v.lacet + normaliserAngle(r.cap - precedent.cap),
          tangage: v.tangage + r.elevation - precedent.elevation,
        });
      }
      precedent = r;
    };
    window.addEventListener('deviceorientation', surOrientation);
    return () => window.removeEventListener('deviceorientation', surOrientation);
  }, [gyro, regarder]);

  // --- Gestes ---------------------------------------------------------------------------------------

  /** Déplacement à l'écran → déplacement dans le repère de l'image (cadre éventuellement pivoté). */
  const versImage = (dx: number, dy: number): [number, number] => (pivote ? [dy, -dx] : [dx, dy]);

  const lancerInertie = () => {
    let { lacet: vl, tangage: vt } = vitesse.current;
    if (Math.hypot(vl, vt) < INERTIE_MIN) return;
    let avant = performance.now();
    const pas = (maintenant: number) => {
      const dt = Math.min(50, Math.max(8, maintenant - avant));
      avant = maintenant;
      const v = vue.current;
      regarder({ ...v, lacet: v.lacet + vl * dt, tangage: v.tangage + vt * dt });
      const amorti = Math.exp(-dt / INERTIE_MS);
      vl *= amorti;
      vt *= amorti;
      imageInertie.current = Math.hypot(vl, vt) < INERTIE_MIN ? 0 : requestAnimationFrame(pas);
    };
    imageInertie.current = requestAnimationFrame(pas);
  };

  const commencerGlisser = (x: number, y: number) => {
    const t = performance.now();
    geste.current = { type: 'glisser', x, y, t, debut: t, parcours: 0 };
    vitesse.current = { lacet: 0, tangage: 0, t };
  };

  const commencerPincer = () => {
    const [a, b] = [...pointeurs.current.values()];
    if (!a || !b) return;
    geste.current = {
      type: 'pincer',
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      tanDemiFov: Math.tan((vue.current.fov / 2) * RAD),
    };
  };

  const surPointeurBas = (e: EvenementPointeur<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    arreterInertie();
    setIndication(false);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture indisponible (anciens navigateurs, jsdom) : sans conséquence.
    }
    if (pointeurs.current.size === 1) commencerGlisser(e.clientX, e.clientY);
    else if (pointeurs.current.size === 2) commencerPincer();
  };

  const surPointeurDeplace = (e: EvenementPointeur<HTMLDivElement>) => {
    if (!pointeurs.current.has(e.pointerId)) return;
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = geste.current;
    if (g.type === 'glisser') {
      const t = performance.now();
      const [dx, dy] = versImage(e.clientX - g.x, e.clientY - g.y);
      // Sensibilité proportionnelle au champ : le point sous le doigt suit à peu près le doigt.
      const degParPixel = vue.current.fov / taille.current.h;
      const dLacet = -dx * degParPixel;
      const dTangage = dy * degParPixel;
      const dt = t - g.t;
      if (dt > 0) {
        // Lissage, et vitesse plafonnée (événements très rapprochés).
        const lisse = (ancien: number, nouveau: number) =>
          Math.max(-VITESSE_MAX, Math.min(VITESSE_MAX, 0.3 * ancien + 0.7 * nouveau));
        vitesse.current = {
          lacet: lisse(vitesse.current.lacet, dLacet / dt),
          tangage: lisse(vitesse.current.tangage, dTangage / dt),
          t,
        };
      }
      geste.current = { ...g, x: e.clientX, y: e.clientY, t, parcours: g.parcours + Math.hypot(dx, dy) };
      const v = vue.current;
      regarder({ ...v, lacet: v.lacet + dLacet, tangage: v.tangage + dTangage });
    } else if (g.type === 'pincer') {
      const [a, b] = [...pointeurs.current.values()];
      if (!a || !b) return;
      const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const fov = (2 * Math.atan((g.tanDemiFov * g.distance) / d)) / RAD;
      regarder({ ...vue.current, fov });
    }
  };

  const surPointeurHaut = (e: EvenementPointeur<HTMLDivElement>) => {
    if (!pointeurs.current.delete(e.pointerId)) return;
    const g = geste.current;
    const restant = [...pointeurs.current.values()][0];
    if (restant) {
      // Fin du pincement : on reprend le glisser avec le doigt restant, sans saut.
      if (pointeurs.current.size === 1) commencerGlisser(restant.x, restant.y);
      return;
    }
    geste.current = { type: 'aucun' };
    if (g.type !== 'glisser' || e.type === 'pointercancel') return;
    const maintenant = performance.now();
    if (g.parcours < 10 && maintenant - g.debut < 300) {
      // Tape : deux tapes rapprochées = recentrer.
      const precedent = dernierTap.current;
      if (
        maintenant - precedent.t < 350 &&
        Math.hypot(e.clientX - precedent.x, e.clientY - precedent.y) < 40
      ) {
        dernierTap.current = { t: -Infinity, x: 0, y: 0 };
        recentrer();
      } else {
        dernierTap.current = { t: maintenant, x: e.clientX, y: e.clientY };
      }
      return;
    }
    // Doigt immobile avant de lever : pas d'élan.
    if (maintenant - vitesse.current.t < 80) lancerInertie();
  };

  const surTouche = (e: EvenementClavier<HTMLCanvasElement>) => {
    const v = vue.current;
    const pas = v.fov / 10;
    const actions: Record<string, Vue> = {
      ArrowLeft: { ...v, lacet: v.lacet - pas },
      ArrowRight: { ...v, lacet: v.lacet + pas },
      ArrowUp: { ...v, tangage: v.tangage + pas },
      ArrowDown: { ...v, tangage: v.tangage - pas },
      '+': { ...v, fov: v.fov * 0.9 },
      '=': { ...v, fov: v.fov * 0.9 },
      '-': { ...v, fov: v.fov / 0.9 },
    };
    const suivante = actions[e.key];
    if (!suivante) return;
    e.preventDefault();
    arreterInertie();
    setIndication(false);
    regarder(suivante);
  };

  // --- Réglages -------------------------------------------------------------------------------------

  const reglageAffiche = reglage ?? { geometrie: 'sphere', champH: 360 };

  const changerReglage = (r: ReglagePanorama) => {
    setReglageChoisi(r);
    if (!cleReglage) return;
    try {
      localStorage.setItem(cleReglage, JSON.stringify(r));
    } catch {
      // Stockage plein ou interdit (navigation privée) : réglage gardé pour cette session seulement.
    }
  };

  const changerGeometrie = (geometrie: Geometrie) => {
    if (geometrie === reglageAffiche.geometrie) return;
    changerReglage(
      geometrie === 'sphere'
        ? { geometrie, champH: 360 }
        : { geometrie, champH: champHTelephone(rapportImage) },
    );
  };

  const basculerGyro = async () => {
    if (gyro) {
      setGyro(false);
      return;
    }
    setMessageGyro(null);
    const Constructeur = (window as unknown as { DeviceOrientationEvent?: ConstructeurOrientation })
      .DeviceOrientationEvent;
    try {
      if (typeof Constructeur?.requestPermission === 'function') {
        const reponse = await Constructeur.requestPermission();
        if (reponse !== 'granted') {
          setMessageGyro('Accès aux mouvements du téléphone refusé.');
          return;
        }
      }
      setGyro(true);
    } catch {
      setMessageGyro('Les mouvements du téléphone ne sont pas accessibles.');
    }
  };

  const bouton =
    'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-black/55 px-3 text-sm font-medium text-white backdrop-blur hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white aria-pressed:bg-teal-700/90';
  const pret = image !== null && !erreurImage;

  return (
    <div
      className={`relative overflow-hidden bg-black text-white ${
        plein ? 'h-full w-full' : 'h-[60vh] min-h-72 w-full rounded-xl'
      }`}
    >
      {/* Tous les gestes dans la zone vont au panorama : ni défilement, ni « tirer pour actualiser ». */}
      <div
        ref={zone}
        className={`absolute inset-0 touch-none overscroll-none select-none ${vuePlate ? 'hidden' : ''}`}
        onPointerDown={surPointeurBas}
        onPointerMove={surPointeurDeplace}
        onPointerUp={surPointeurHaut}
        onPointerCancel={surPointeurHaut}
        onContextMenu={(e) => e.preventDefault()}
      >
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Panorama : ${titre}`}
          aria-describedby={idAide}
          tabIndex={0}
          onKeyDown={surTouche}
          className="block h-full w-full cursor-grab outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset active:cursor-grabbing"
        />
        <p id={idAide} className="sr-only">
          Glissez pour regarder autour, pincez pour zoomer, touchez deux fois pour recentrer. Au clavier :
          flèches pour tourner, plus et moins pour zoomer.
        </p>
        {pret && indication && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-fit -translate-y-1/2 rounded-full bg-black/60 px-4 py-2 text-sm font-medium">
            <span aria-hidden="true">↔ </span>Glissez pour regarder autour
          </p>
        )}
      </div>

      {!image && !erreurImage && (
        <p role="status" className="absolute inset-0 flex items-center justify-center text-sm">
          Chargement du panorama…
        </p>
      )}

      {erreurImage && (
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <p
            role="alert"
            className="max-w-xs rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900"
          >
            Cette image est illisible.
          </p>
        </div>
      )}

      {pret && vuePlate && (
        <div className="absolute inset-0 flex flex-col">
          {secours && (
            <p className="bg-slate-900 px-3 py-2 text-xs text-slate-200">
              La vue immersive n’est pas disponible sur cet appareil (WebGL indisponible) : le panorama est
              affiché à plat, faites-le défiler de côté.
            </p>
          )}
          <div className="min-h-0 flex-1 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain">
            <img src={source} alt={`Panorama à plat : ${titre}`} className="h-full w-auto max-w-none" />
          </div>
        </div>
      )}

      {pret && (
        <div className="absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] flex-col items-start gap-2">
          {panneau && (
            <div
              id={idReglages}
              role="group"
              aria-label="Réglages du panorama"
              className="w-72 max-w-full space-y-3 rounded-xl bg-black/75 p-3 text-sm backdrop-blur"
            >
              {!secours && (
                <fieldset className="space-y-1" disabled={plat}>
                  <legend className="mb-1 font-medium">Type d’image</legend>
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="radio"
                      name={`geometrie-${idReglages}`}
                      checked={reglageAffiche.geometrie === 'sphere'}
                      onChange={() => changerGeometrie('sphere')}
                      className="size-5 accent-teal-500"
                    />
                    Sphère 360°
                  </label>
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="radio"
                      name={`geometrie-${idReglages}`}
                      checked={reglageAffiche.geometrie === 'cylindre'}
                      onChange={() => changerGeometrie('cylindre')}
                      className="size-5 accent-teal-500"
                    />
                    Panorama de téléphone
                  </label>
                  {reglageAffiche.geometrie === 'cylindre' && (
                    <label className="block pt-1">
                      <span className="flex justify-between">
                        <span>Champ horizontal</span>
                        <span>{reglageAffiche.champH}°</span>
                      </span>
                      <input
                        type="range"
                        min={Math.min(90, reglageAffiche.champH)}
                        max={360}
                        step={5}
                        value={reglageAffiche.champH}
                        onChange={(e) =>
                          changerReglage({ geometrie: 'cylindre', champH: Number(e.target.value) })
                        }
                        className="mt-1 h-11 w-full accent-teal-500"
                      />
                    </label>
                  )}
                </fieldset>
              )}
              {!secours && (
                <button
                  type="button"
                  className={bouton}
                  aria-pressed={plat}
                  onClick={() => {
                    setPlat((p) => !p);
                    setGyro(false);
                  }}
                >
                  Image à plat
                </button>
              )}
              {secours && <p>Vue immersive indisponible sur cet appareil.</p>}
            </div>
          )}
          {messageGyro && (
            <p role="status" className="rounded-lg bg-black/70 px-2 py-1 text-xs">
              {messageGyro}
            </p>
          )}
          <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Commandes du panorama">
            {!vuePlate && (
              <button type="button" className={bouton} onClick={recentrer}>
                <span aria-hidden="true">⟲</span> Recentrer
              </button>
            )}
            {!vuePlate && gyroDispo && (
              <button
                type="button"
                className={bouton}
                aria-pressed={gyro}
                onClick={() => void basculerGyro()}
              >
                <span aria-hidden="true">◎</span> Bouger le téléphone
              </button>
            )}
            <button
              type="button"
              className={bouton}
              aria-expanded={panneau}
              aria-controls={idReglages}
              onClick={() => setPanneau((p) => !p)}
            >
              <span aria-hidden="true">⚙</span> Réglages
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
