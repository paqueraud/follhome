// Visionneuse de maquettes 3D (fichiers GLB), avec outil de coupe et outil de mesure.
// À charger en différé uniquement : React.lazy(() => import('./Visionneuse3D.tsx')).
// Le moteur (three.js) n'est importé qu'au montage, dans un useEffect : il part ainsi dans
// un morceau séparé et peut être simulé sous jsdom.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as EvenementPointeur } from 'react';
import { usePleinEcran } from './pleinEcran.ts';
import {
  borner,
  chargerAnnotations,
  composantes,
  distance,
  enregistrerAnnotations,
  formaterLongueur,
  coord,
  libelleSection,
  NOMS_AXES,
  nouvelId,
  positionInitiale,
  type Annotations,
  type Axe,
  type Bornes,
  type Cote,
  type Point3,
  type PointVise,
  type Section,
} from './visionneuse3d/geometrie.ts';
import type { Moteur3D } from './visionneuse3d/moteur.ts';

type Etat =
  { phase: 'chargement'; pourcentage: number } | { phase: 'pret' } | { phase: 'erreur'; message: string };

type Outil = 'aucun' | 'coupe' | 'mesure';

interface Glisse {
  cote: string;
  extremite: 'a' | 'b';
  x: number;
  y: number;
  type: PointVise['type'] | null;
}

/** Le viseur se place au-dessus du doigt pour rester visible pendant qu'on déplace une extrémité. */
const DECALAGE_VISEUR = 72;
const PAS_COUPE = 0.01;

// Identifiant stable par Blob, pour réinitialiser l'état quand la source change.
const identifiants = new WeakMap<Blob, number>();
let compteur = 0;
function cleSource(source: Blob | string): string {
  if (typeof source === 'string') return `u:${source}`;
  let id = identifiants.get(source);
  if (id === undefined) {
    id = ++compteur;
    identifiants.set(source, id);
  }
  return `b:${id}`;
}

export default function Visionneuse3D({
  source,
  titre,
  cle,
}: {
  source: Blob | string;
  titre: string;
  /** Identifiant de la maquette, sous lequel ses sections et ses cotes sont gardées sur l'appareil. */
  cle?: string | undefined;
}) {
  return <Visionneuse key={cleSource(source)} source={source} titre={titre} cle={cle ?? titre} />;
}

const bouton =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-white/90 px-3 text-sm font-medium text-slate-800 shadow-sm ring-1 ring-slate-300 backdrop-blur hover:bg-white focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-50 aria-pressed:bg-teal-700 aria-pressed:text-white aria-pressed:ring-teal-700 dark:bg-slate-800/90 dark:text-slate-100 dark:ring-slate-600 dark:hover:bg-slate-700 dark:aria-pressed:bg-teal-600';
const boutonDanger =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-red-700 px-3 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-red-600';
const panneau =
  'flex max-h-[45vh] flex-col gap-2 overflow-y-auto rounded-xl bg-white/95 p-2 text-sm ring-1 ring-slate-200 dark:bg-slate-900/95 dark:ring-slate-700';

function Visionneuse({ source, titre, cle }: { source: Blob | string; titre: string; cle: string }) {
  const cadre = useRef<HTMLDivElement>(null);
  const zoneGestes = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const moteur = useRef<Moteur3D | null>(null);
  const [etat, setEtat] = useState<Etat>({ phase: 'chargement', pourcentage: 0 });
  const [bornes, setBornes] = useState<Bornes | null>(null);
  const [rotation, setRotation] = useState(false);
  const [outil, setOutil] = useState<Outil>('aucun');
  const [annotations, setAnnotations] = useState<Annotations>(() => chargerAnnotations(cle));
  const [edition, setEdition] = useState<string | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<PointVise | null>(null);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [confirmerTout, setConfirmerTout] = useState(false);
  const pe = usePleinEcran(cadre, { pivoter: false });

  // Surcouche des cotes : éléments placés à chaque image, sans repasser par React.
  const dernier = useRef({ annotations, enCours });
  useLayoutEffect(() => {
    dernier.current = { annotations, enCours };
  });

  const placer = useCallback(() => {
    const m = moteur.current;
    if (!m) return;
    const els = new Map<string, HTMLElement | SVGElement>();
    zoneGestes.current?.querySelectorAll<HTMLElement | SVGElement>('[data-surcouche]').forEach((el) => {
      els.set(el.getAttribute('data-surcouche')!, el);
    });
    const montrer = (id: string, p: Point3 | null) => {
      const el = els.get(id) as HTMLElement | undefined;
      if (!el) return null;
      const ecran = p ? m.projeter(p) : null;
      if (!ecran?.devant) {
        el.style.visibility = 'hidden';
        return null;
      }
      el.style.visibility = 'visible';
      el.style.transform = `translate(${ecran.x}px, ${ecran.y}px)`;
      return ecran;
    };
    const { annotations: a, enCours: point } = dernier.current;
    for (const c of a.cotes) {
      const pa = montrer(`${c.id}:a`, c.a);
      const pb = montrer(`${c.id}:b`, c.b);
      const milieu: Point3 = [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2, (c.a[2] + c.b[2]) / 2];
      montrer(`${c.id}:etiquette`, pa && pb ? milieu : null);
      const ligne = els.get(`${c.id}:ligne`);
      if (ligne) {
        ligne.style.visibility = pa && pb ? 'visible' : 'hidden';
        if (pa && pb) {
          ligne.setAttribute('x1', String(pa.x));
          ligne.setAttribute('y1', String(pa.y));
          ligne.setAttribute('x2', String(pb.x));
          ligne.setAttribute('y2', String(pb.y));
        }
      }
    }
    montrer('en-cours', point?.point ?? null);
  }, []);

  // Rappel des touches : lit l'état le plus récent.
  const surTouche = useRef<(x: number, y: number) => void>(() => {});

  // Safari (iPhone) ignore parfois touch-action : on bloque aussi le geste par défaut du navigateur.
  useEffect(() => {
    const zone = zoneGestes.current;
    if (!zone) return;
    const bloquer = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    zone.addEventListener('touchmove', bloquer, { passive: false });
    return () => zone.removeEventListener('touchmove', bloquer);
  }, []);

  // Chargement du moteur, puis de la maquette.
  useEffect(() => {
    let actif = true;
    let instance: Moteur3D | null = null;
    const echec = (message: string) => {
      if (actif) setEtat({ phase: 'erreur', message });
    };
    import('./visionneuse3d/moteur.ts')
      .then(async ({ Moteur3D }) => {
        if (!actif || !scene.current) return;
        try {
          instance = new Moteur3D(scene.current, {
            surRendu: placer,
            surTouche: (x, y) => surTouche.current(x, y),
          });
        } catch {
          echec('Ce téléphone ne permet pas d’afficher la 3D (WebGL indisponible).');
          return;
        }
        moteur.current = instance;
        try {
          await instance.charger(source, (part) => {
            if (!actif) return;
            setEtat((p) =>
              p.phase === 'chargement'
                ? { phase: 'chargement', pourcentage: Math.max(p.pourcentage, Math.round(part * 100)) }
                : p,
            );
          });
          if (!actif) return;
          setBornes(instance.bornes());
          setEtat({ phase: 'pret' });
        } catch {
          echec(
            'Ce fichier est illisible : vérifiez qu’il s’agit bien d’une maquette au format GLB (glTF binaire).',
          );
        }
      })
      .catch(() =>
        echec('La visionneuse 3D n’a pas pu être chargée. Vérifiez la connexion puis rouvrez la maquette.'),
      );
    return () => {
      actif = false;
      moteur.current = null;
      instance?.liberer();
    };
  }, [source, placer]);

  // Enregistrement sur l'appareil.
  useEffect(() => {
    enregistrerAnnotations(cle, annotations);
  }, [cle, annotations]);

  // Sections appliquées au moteur ; la section réglée n'est montrée que dans l'outil Coupe.
  const sectionEditee = annotations.sections.find((s) => s.id === edition) ?? null;
  useEffect(() => {
    moteur.current?.definirSections(annotations.sections, outil === 'coupe' ? sectionEditee : null);
  }, [annotations.sections, sectionEditee, outil, etat.phase]);

  useEffect(() => {
    moteur.current?.rotationAuto(rotation);
  }, [rotation, etat.phase]);

  useEffect(() => {
    if (outil === 'mesure' && etat.phase === 'pret') moteur.current?.preparerAimantation();
  }, [outil, etat.phase]);

  // Après chaque changement de cotes, la surcouche se replace.
  useLayoutEffect(() => {
    placer();
    moteur.current?.rafraichir();
  });

  const majSections = (f: (s: Section[]) => Section[]) =>
    setAnnotations((a) => ({ ...a, sections: f(a.sections) }));
  const majCotes = (f: (c: Cote[]) => Cote[]) => setAnnotations((a) => ({ ...a, cotes: f(a.cotes) }));

  const extremites = (sauf?: { cote: string; extremite: 'a' | 'b' }): Point3[] =>
    annotations.cotes.flatMap((c) => {
      const pts: Point3[] = [];
      if (!(sauf?.cote === c.id && sauf.extremite === 'a')) pts.push(c.a);
      if (!(sauf?.cote === c.id && sauf.extremite === 'b')) pts.push(c.b);
      return pts;
    });

  const toucher = (x: number, y: number) => {
    if (outil !== 'mesure') return;
    const m = moteur.current;
    if (!m) return;
    const vise = m.viser(x, y, enCours ? [...extremites(), enCours.point] : extremites());
    if (!vise) return;
    if (!enCours) {
      setEnCours(vise);
      setSelection(null);
      return;
    }
    if (distance(enCours.point, vise.point) < 1e-4) return;
    const cote: Cote = { id: nouvelId(), a: enCours.point, b: vise.point };
    majCotes((c) => [...c, cote]);
    setEnCours(null);
    setSelection(cote.id);
  };

  useLayoutEffect(() => {
    surTouche.current = toucher;
  });

  // --- Déplacement d'une extrémité --------------------------------------------------------
  const viseeDepuis = (e: EvenementPointeur) => {
    const r = scene.current?.getBoundingClientRect();
    if (!r) return null;
    return { x: e.clientX - r.left, y: e.clientY - r.top - DECALAGE_VISEUR };
  };

  const debutGlisse = (e: EvenementPointeur<HTMLElement>, cote: string, extremite: 'a' | 'b') => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const v = viseeDepuis(e);
    setSelection(cote);
    if (v) setGlisse({ cote, extremite, ...v, type: null });
  };

  const pendantGlisse = (e: EvenementPointeur<HTMLElement>) => {
    if (!glisse) return;
    const v = viseeDepuis(e);
    const m = moteur.current;
    if (!v || !m) return;
    const vise = m.viser(v.x, v.y, extremites(glisse));
    setGlisse({ ...glisse, ...v, type: vise?.type ?? null });
    if (vise)
      majCotes((cs) => cs.map((c) => (c.id === glisse.cote ? { ...c, [glisse.extremite]: vise.point } : c)));
  };

  const finGlisse = () => setGlisse(null);

  // --- Coupe --------------------------------------------------------------------------------
  const nouvelleCoupe = (axe: Axe = 'y') => {
    if (!bornes) return;
    const s: Section = {
      id: nouvelId(),
      axe,
      position: positionInitiale(axe, bornes),
      inverse: false,
      active: true,
    };
    majSections((ss) => [...ss, s]);
    setEdition(s.id);
  };

  const regler = (id: string, modif: Partial<Section>) =>
    majSections((ss) =>
      ss.map((s) => {
        if (s.id !== id) return s;
        const suivante = { ...s, ...modif };
        if (bornes) {
          if (modif.axe && modif.axe !== s.axe) suivante.position = positionInitiale(modif.axe, bornes);
          suivante.position = borner(
            suivante.position,
            coord(bornes.min, suivante.axe),
            coord(bornes.max, suivante.axe),
          );
        }
        return suivante;
      }),
    );

  const recentrer = useCallback(() => moteur.current?.recentrer(), []);

  const choisirOutil = (o: Outil) => {
    setOutil((actuel) => (actuel === o ? 'aucun' : o));
    setEnCours(null);
    setConfirmerTout(false);
    setGlisse(null);
  };

  const pleinEcran = pe.actif;
  const hauteur = pleinEcran ? 'h-full' : 'h-[65vh] min-h-72 max-h-[44rem]';
  const indisponible = etat.phase !== 'pret';
  const coteChoisie = annotations.cotes.find((c) => c.id === selection) ?? null;
  const nCotes = annotations.cotes.length;

  const aide =
    outil === 'mesure'
      ? glisse
        ? 'Le viseur est au-dessus du doigt : amenez-le sur le bon point, puis levez le doigt.'
        : enCours
          ? 'Touchez le second point de la cote.'
          : coteChoisie
            ? 'Faites glisser une poignée ronde pour corriger une extrémité, ou touchez deux nouveaux points.'
            : 'Touchez deux points pour créer une cote : ils s’aimantent aux sommets et aux arêtes.'
      : 'Un doigt : tourner · Deux doigts : zoomer et déplacer';

  return (
    <figure
      ref={cadre}
      role="group"
      aria-label={`Maquette 3D : ${titre}`}
      className={`relative m-0 flex flex-col overflow-hidden bg-gradient-to-b from-slate-100 to-slate-300 dark:from-slate-800 dark:to-slate-950 ${
        pleinEcran ? pe.classes : 'rounded-2xl ring-1 ring-slate-200 dark:ring-slate-800'
      }`}
      style={pe.style}
    >
      {/* Tous les gestes dans la zone vont à la maquette : ni défilement, ni « tirer pour actualiser ». */}
      <div
        ref={zoneGestes}
        className={`relative w-full touch-none overscroll-none select-none ${hauteur} ${pleinEcran ? 'min-h-0 flex-1' : ''}`}
      >
        <div ref={scene} data-testid="scene-3d" className="absolute inset-0" />

        {/* Cotes : lignes, extrémités et étiquettes, placées par le moteur à chaque image. */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {annotations.cotes.map((c) => (
            <line
              key={c.id}
              data-surcouche={`${c.id}:ligne`}
              stroke={c.id === selection ? '#f59e0b' : '#0f766e'}
              strokeWidth={c.id === selection ? 3 : 2}
              strokeLinecap="round"
              style={{ visibility: 'hidden', filter: 'drop-shadow(0 0 1.5px white)' }}
            />
          ))}
        </svg>
        {annotations.cotes.map((c, n) => {
          const choisie = c.id === selection && outil === 'mesure';
          return (
            <div key={c.id}>
              {(['a', 'b'] as const).map((ext) => (
                <div
                  key={ext}
                  data-surcouche={`${c.id}:${ext}`}
                  className="absolute top-0 left-0"
                  style={{ visibility: 'hidden' }}
                >
                  {choisie ? (
                    <button
                      type="button"
                      aria-label={`Déplacer l’extrémité ${ext === 'a' ? '1' : '2'} de la cote ${n + 1}`}
                      className="absolute -top-5 -left-5 h-10 w-10 touch-none rounded-full border-[3px] border-amber-500 bg-white/40 shadow"
                      onPointerDown={(e) => debutGlisse(e, c.id, ext)}
                      onPointerMove={pendantGlisse}
                      onPointerUp={finGlisse}
                      onPointerCancel={finGlisse}
                    />
                  ) : (
                    <span className="pointer-events-none absolute -top-1 -left-1 h-2 w-2 rounded-full bg-teal-700 ring-2 ring-white" />
                  )}
                </div>
              ))}
              <div
                data-surcouche={`${c.id}:etiquette`}
                className="absolute top-0 left-0"
                style={{ visibility: 'hidden' }}
              >
                <button
                  type="button"
                  aria-label={`Cote ${n + 1} : ${formaterLongueur(distance(c.a, c.b))}`}
                  aria-pressed={c.id === selection}
                  onClick={() => {
                    setSelection(c.id);
                    setOutil('mesure');
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap shadow ring-1 ${
                    c.id === selection
                      ? 'bg-amber-400 text-slate-900 ring-amber-600'
                      : 'bg-white/95 text-teal-900 ring-teal-700 dark:bg-slate-900/95 dark:text-teal-200'
                  }`}
                >
                  {formaterLongueur(distance(c.a, c.b))}
                </button>
              </div>
            </div>
          );
        })}
        <div
          data-surcouche="en-cours"
          className="pointer-events-none absolute top-0 left-0"
          style={{ visibility: 'hidden' }}
        >
          <span className="absolute -top-2 -left-2 h-4 w-4 rounded-full border-2 border-white bg-amber-500 shadow" />
        </div>
        {glisse && (
          <div
            className="pointer-events-none absolute top-0 left-0"
            style={{ transform: `translate(${glisse.x}px, ${glisse.y}px)` }}
            aria-hidden="true"
          >
            <span className="absolute -top-px -left-6 h-0.5 w-12 bg-amber-500" />
            <span className="absolute -top-6 -left-px h-12 w-0.5 bg-amber-500" />
            <span
              className={`absolute -top-3 -left-3 h-6 w-6 border-2 ${
                glisse.type === 'sommet'
                  ? 'border-emerald-500'
                  : glisse.type === 'arete'
                    ? 'rounded-full border-sky-500'
                    : 'rounded-full border-white'
              }`}
            />
          </div>
        )}

        {etat.phase === 'chargement' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <div
              role="status"
              aria-live="polite"
              className="w-56 rounded-xl bg-white/90 p-3 text-center text-sm shadow ring-1 ring-slate-200 dark:bg-slate-900/90 dark:ring-slate-700"
            >
              <p>Chargement de la maquette… {etat.pourcentage} %</p>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                role="progressbar"
                aria-label="Progression du chargement"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={etat.pourcentage}
              >
                <div
                  className="h-full bg-teal-600 transition-[width]"
                  style={{ width: `${etat.pourcentage}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {etat.phase === 'erreur' && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <p
              role="alert"
              className="max-w-xs rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900"
            >
              {etat.message}
            </p>
          </div>
        )}
      </div>

      <figcaption className="flex flex-col gap-2 p-2">
        <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Commandes de la maquette">
          <button type="button" className={bouton} onClick={recentrer} disabled={indisponible}>
            <span aria-hidden="true">⟲</span> Recentrer
          </button>
          <button
            type="button"
            className={bouton}
            aria-pressed={rotation}
            onClick={() => setRotation((r) => !r)}
            disabled={indisponible}
          >
            <span aria-hidden="true">↻</span> Rotation auto
          </button>
          <button
            type="button"
            className={bouton}
            aria-pressed={outil === 'coupe'}
            onClick={() => choisirOutil('coupe')}
            disabled={indisponible}
          >
            <span aria-hidden="true">✂</span> Coupe
          </button>
          <button
            type="button"
            className={bouton}
            aria-pressed={outil === 'mesure'}
            onClick={() => choisirOutil('mesure')}
            disabled={indisponible}
          >
            <span aria-hidden="true">📏</span> Mesure
          </button>
          <button
            type="button"
            className={bouton}
            aria-pressed={pleinEcran}
            onClick={() => void pe.basculer()}
          >
            <span aria-hidden="true">⛶</span> {pleinEcran ? 'Quitter le plein écran' : 'Plein écran'}
          </button>
        </div>

        {outil === 'coupe' && bornes && (
          <section className={panneau} aria-label="Coupes">
            {annotations.sections.length === 0 && (
              <p className="text-slate-600 dark:text-slate-400">
                Aucune coupe enregistrée. Une coupe horizontale masque tout ce qui est au-dessus de la hauteur
                choisie.
              </p>
            )}
            {annotations.sections.length > 0 && (
              <ul className="flex flex-col gap-1" aria-label="Coupes enregistrées">
                {annotations.sections.map((s) => (
                  <li
                    key={s.id}
                    className={`flex items-center gap-2 rounded-lg px-1 ${s.id === edition ? 'bg-teal-50 dark:bg-teal-950' : ''}`}
                  >
                    <label className="flex min-h-11 flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-teal-700"
                        checked={s.active}
                        onChange={(e) => regler(s.id, { active: e.target.checked })}
                      />
                      <span>{libelleSection(s, bornes)}</span>
                    </label>
                    <button
                      type="button"
                      className={bouton}
                      aria-pressed={s.id === edition}
                      onClick={() => setEdition((id) => (id === s.id ? null : s.id))}
                      aria-label={`Régler la coupe ${libelleSection(s, bornes)}`}
                    >
                      Régler
                    </button>
                    <button
                      type="button"
                      className={bouton}
                      aria-label={`Supprimer la coupe ${libelleSection(s, bornes)}`}
                      onClick={() => {
                        majSections((ss) => ss.filter((x) => x.id !== s.id));
                        if (edition === s.id) setEdition(null);
                      }}
                    >
                      🗑
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {sectionEditee && (
              <ReglageCoupe
                section={sectionEditee}
                bornes={bornes}
                regler={(modif) => regler(sectionEditee.id, modif)}
                terminer={() => setEdition(null)}
              />
            )}

            {!sectionEditee && (
              <button type="button" className={bouton} onClick={() => nouvelleCoupe('y')}>
                ＋ Nouvelle coupe
              </button>
            )}
          </section>
        )}

        {outil === 'mesure' && (enCours || coteChoisie || nCotes > 0) && (
          <section className={panneau} aria-label="Cotes">
            {enCours && (
              <button type="button" className={bouton} onClick={() => setEnCours(null)}>
                Annuler le premier point
              </button>
            )}
            {coteChoisie && (
              <div className="flex flex-col gap-2 rounded-lg bg-amber-50 p-2 dark:bg-amber-950">
                <p>
                  <strong>{formaterLongueur(distance(coteChoisie.a, coteChoisie.b))}</strong>
                  <span className="text-slate-600 dark:text-slate-400">
                    {' '}
                    · horizontale {formaterLongueur(composantes(coteChoisie.a, coteChoisie.b).horizontale)} ·
                    verticale {formaterLongueur(composantes(coteChoisie.a, coteChoisie.b).verticale)}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={boutonDanger}
                    onClick={() => {
                      majCotes((cs) => cs.filter((c) => c.id !== coteChoisie.id));
                      setSelection(null);
                    }}
                  >
                    Effacer cette cote
                  </button>
                  <button type="button" className={bouton} onClick={() => setSelection(null)}>
                    Terminé
                  </button>
                </div>
              </div>
            )}
            {nCotes > 0 && (
              <ul className="flex flex-wrap gap-1" aria-label="Cotes enregistrées">
                {annotations.cotes.map((c, n) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className={bouton}
                      aria-pressed={c.id === selection}
                      onClick={() => setSelection((id) => (id === c.id ? null : c.id))}
                    >
                      {n + 1}. {formaterLongueur(distance(c.a, c.b))}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {nCotes > 0 &&
              (confirmerTout ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span>Effacer {nCotes > 1 ? `les ${nCotes} cotes` : 'la cote'} de cette maquette ?</span>
                  <button
                    type="button"
                    className={boutonDanger}
                    onClick={() => {
                      majCotes(() => []);
                      setSelection(null);
                      setConfirmerTout(false);
                    }}
                  >
                    Oui, tout effacer
                  </button>
                  <button type="button" className={bouton} onClick={() => setConfirmerTout(false)}>
                    Non
                  </button>
                </div>
              ) : (
                <button type="button" className={bouton} onClick={() => setConfirmerTout(true)}>
                  Effacer toutes les cotes
                </button>
              ))}
          </section>
        )}

        {pe.tourner && (
          <p className="px-1 text-xs font-medium text-teal-900 dark:text-teal-200">
            Tournez le téléphone pour voir la maquette en paysage.
          </p>
        )}
        <p className="px-1 text-xs text-slate-600 dark:text-slate-400" aria-live="polite">
          {aide}
        </p>
      </figcaption>
    </figure>
  );
}

function ReglageCoupe({
  section,
  bornes,
  regler,
  terminer,
}: {
  section: Section;
  bornes: Bornes;
  regler: (modif: Partial<Section>) => void;
  terminer: () => void;
}) {
  const min = coord(bornes.min, section.axe);
  const max = coord(bornes.max, section.axe);
  const nom = section.axe === 'y' ? 'Hauteur' : 'Position';
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-teal-50 p-2 dark:bg-teal-950">
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Orientation de la coupe">
        {(['y', 'x', 'z'] as const).map((axe) => (
          <button
            key={axe}
            type="button"
            role="radio"
            aria-checked={section.axe === axe}
            className={`${bouton} aria-checked:bg-teal-700 aria-checked:text-white`}
            onClick={() => regler({ axe })}
          >
            {NOMS_AXES[axe]}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1">
        <span>
          {nom} : <strong>{formaterLongueur(section.position - min)}</strong>
          <span className="text-slate-600 dark:text-slate-400">
            {' '}
            {section.axe === 'y' ? 'depuis le bas de la maquette' : 'depuis le bord de la maquette'}
          </span>
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={bouton}
            aria-label={`${nom} : moins 1 cm`}
            onClick={() => regler({ position: section.position - PAS_COUPE })}
          >
            −
          </button>
          <input
            type="range"
            className="h-11 flex-1 accent-teal-700"
            aria-label={`${nom} de la coupe`}
            min={min}
            max={max}
            step={PAS_COUPE}
            value={section.position}
            onChange={(e) => regler({ position: Number(e.target.value) })}
          />
          <button
            type="button"
            className={bouton}
            aria-label={`${nom} : plus 1 cm`}
            onClick={() => regler({ position: section.position + PAS_COUPE })}
          >
            +
          </button>
        </div>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={bouton}
          aria-pressed={section.inverse}
          onClick={() => regler({ inverse: !section.inverse })}
        >
          ⇅ Garder l’autre côté
        </button>
        <button type="button" className={bouton} onClick={terminer}>
          Terminé
        </button>
      </div>
    </div>
  );
}
