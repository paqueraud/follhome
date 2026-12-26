// Moteur de la visionneuse 3D, fondé sur three.js : affichage d'un GLB, orbite tactile
// (un doigt : tourner ; deux doigts : zoomer et déplacer), plans de coupe et visée aimantée
// pour les cotes. Chargé en différé par Visionneuse3D (morceau séparé, jamais sous jsdom).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  choisirAimant,
  INDICE,
  planDeSection,
  pointVisible,
  RAYON_ARETE,
  RAYON_SOMMET,
  type Bornes,
  type Candidat,
  type Point3,
  type PointVise,
  type Section,
} from './geometrie.ts';

// Décodeur des maquettes compressées (Draco), comme le faisait <model-viewer>.
const DECODEUR_DRACO = 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/';
// Angle au-delà duquel deux faces voisines forment une arête « réelle » (aimantation).
const ANGLE_ARETE = 25;

export interface OptionsMoteur {
  /** Appelé après chaque image : la surcouche (cotes) se replace. */
  surRendu: () => void;
  /** Touche brève d'un seul doigt, en pixels dans le cadre. */
  surTouche: (x: number, y: number) => void;
}

interface Origine {
  side: THREE.Side;
}

export class Moteur3D {
  private readonly rendu: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
  private readonly controles: OrbitControls;
  private readonly observateur: ResizeObserver;
  private readonly lanceur = new THREE.Raycaster();
  private readonly aide: THREE.Group;
  private readonly uniformeCoupe = { value: 0 };
  private modele: THREE.Object3D | null = null;
  private boite = new THREE.Box3();
  private plans: THREE.Plane[] = [];
  private sections: Section[] = [];
  private materiaux = new Map<THREE.Material, Origine>();
  private aretes: Float32Array | null = null;
  private sale = true;
  private libere = false;
  private retirerEcouteurs: () => void;

  constructor(
    private readonly conteneur: HTMLElement,
    private readonly options: OptionsMoteur,
  ) {
    this.rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.rendu.localClippingEnabled = true;
    this.rendu.toneMapping = THREE.NeutralToneMapping;
    const toile = this.rendu.domElement;
    toile.style.display = 'block';
    toile.style.width = '100%';
    toile.style.height = '100%';
    toile.style.touchAction = 'none';
    conteneur.appendChild(toile);

    const pmrem = new THREE.PMREMGenerator(this.rendu);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.controles = new OrbitControls(this.camera, toile);
    this.controles.enableDamping = true;
    this.controles.dampingFactor = 0.12;
    this.controles.screenSpacePanning = true;
    this.controles.autoRotateSpeed = 20 / 6; // 20° par seconde
    this.controles.addEventListener('change', () => {
      this.sale = true;
    });

    this.aide = new THREE.Group();
    this.aide.visible = false;
    this.scene.add(this.aide);

    this.observateur = new ResizeObserver(() => this.redimensionner());
    this.observateur.observe(conteneur);
    this.redimensionner();
    this.retirerEcouteurs = this.ecouterTouches(toile);
    this.rendu.setAnimationLoop(() => this.boucle());
  }

  // --- Cycle de vie ---------------------------------------------------------------------

  async charger(source: Blob | string, surProgression: (part: number) => void): Promise<void> {
    const chargeur = new GLTFLoader();
    const draco = new DRACOLoader().setDecoderPath(DECODEUR_DRACO);
    chargeur.setDRACOLoader(draco);
    chargeur.setMeshoptDecoder(MeshoptDecoder);
    try {
      let gltf;
      if (typeof source === 'string') {
        gltf = await chargeur.loadAsync(source, (e) => {
          if (e.lengthComputable && e.total > 0) surProgression(e.loaded / e.total);
        });
      } else {
        surProgression(0.3);
        const donnees = await source.arrayBuffer();
        surProgression(0.6);
        gltf = await chargeur.parseAsync(donnees, '');
      }
      if (this.libere) return;
      this.modele = gltf.scene;
      this.scene.add(this.modele);
      this.modele.updateMatrixWorld(true);
      this.boite = new THREE.Box3().setFromObject(this.modele, true);
      if (this.boite.isEmpty()) throw new Error('maquette vide');
      this.preparerMateriaux();
      this.appliquerSections();
      this.recentrer();
      surProgression(1);
    } finally {
      draco.dispose();
    }
  }

  liberer(): void {
    this.libere = true;
    this.rendu.setAnimationLoop(null);
    this.retirerEcouteurs();
    this.observateur.disconnect();
    this.controles.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.rendu.dispose();
    this.rendu.forceContextLoss();
    this.rendu.domElement.remove();
  }

  /** Demande une nouvelle image (la surcouche se replace ensuite). */
  rafraichir(): void {
    this.sale = true;
  }

  bornes(): Bornes {
    return { min: this.boite.min.toArray() as Point3, max: this.boite.max.toArray() as Point3 };
  }

  recentrer(): void {
    if (this.boite.isEmpty()) return;
    const centre = this.boite.getCenter(new THREE.Vector3());
    const rayon = Math.max(this.boite.getSize(new THREE.Vector3()).length() / 2, 0.01);
    const demiAngle = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const recul = Math.min(1, this.camera.aspect);
    const dist = (rayon / Math.sin(demiAngle) / recul) * 1.05;
    const decalage = new THREE.Vector3().setFromSphericalCoords(
      dist,
      THREE.MathUtils.degToRad(70),
      THREE.MathUtils.degToRad(30),
    );
    this.camera.position.copy(centre).add(decalage);
    this.camera.near = dist / 200;
    this.camera.far = dist * 50;
    this.camera.updateProjectionMatrix();
    this.controles.target.copy(centre);
    this.controles.maxDistance = dist * 10;
    this.controles.update();
    this.sale = true;
  }

  rotationAuto(oui: boolean): void {
    this.controles.autoRotate = oui;
    this.sale = true;
  }

  // --- Sections ---------------------------------------------------------------------------

  /** Applique les sections actives et montre le plan de la section en cours de réglage. */
  definirSections(sections: Section[], edition: Section | null): void {
    this.sections = sections;
    this.appliquerSections();
    this.majAide(edition);
    this.sale = true;
  }

  private appliquerSections(): void {
    const actives = this.sections.filter((s) => s.active);
    const changeNombre = actives.length !== this.plans.length;
    if (changeNombre) this.plans = actives.map(() => new THREE.Plane());
    actives.forEach((s, i) => {
      const { normale, constante } = planDeSection(s);
      this.plans[i]!.normal.set(...normale);
      this.plans[i]!.constant = constante;
    });
    if (!changeNombre) return;
    const coupe = this.plans.length > 0;
    this.uniformeCoupe.value = coupe ? 1 : 0;
    for (const [mat, origine] of this.materiaux) {
      mat.clippingPlanes = this.plans;
      mat.side = coupe ? THREE.DoubleSide : origine.side;
      mat.needsUpdate = true;
    }
  }

  /** Chaque matériau est coupé par les plans ; ses faces arrière, vues par la coupe, sont pleines. */
  private preparerMateriaux(): void {
    this.modele?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (this.materiaux.has(mat)) continue;
        this.materiaux.set(mat, { side: mat.side });
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uCoupe = this.uniformeCoupe;
          shader.fragmentShader =
            'uniform float uCoupe;\n' +
            shader.fragmentShader.replace(
              '#include <dithering_fragment>',
              '#include <dithering_fragment>\n' +
                'if (uCoupe > 0.5 && !gl_FrontFacing) gl_FragColor = vec4(0.30, 0.35, 0.43, 1.0);',
            );
        };
        mat.customProgramCacheKey = () => 'follhome-coupe';
      }
    });
  }

  private majAide(edition: Section | null): void {
    for (const enfant of [...this.aide.children]) {
      this.aide.remove(enfant);
      const m = enfant as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    if (!edition || this.boite.isEmpty()) {
      this.aide.visible = false;
      return;
    }
    const taille = this.boite.getSize(new THREE.Vector3()).multiplyScalar(1.1);
    const centre = this.boite.getCenter(new THREE.Vector3());
    const [l, h] =
      edition.axe === 'y'
        ? [taille.x, taille.z]
        : edition.axe === 'x'
          ? [taille.z, taille.y]
          : [taille.x, taille.y];
    const forme = new THREE.PlaneGeometry(l, h);
    const plan = new THREE.Mesh(
      forme,
      new THREE.MeshBasicMaterial({
        color: 0x0d9488,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const bord = new THREE.LineSegments(
      new THREE.EdgesGeometry(forme),
      new THREE.LineBasicMaterial({ color: 0x0f766e }),
    );
    this.aide.add(plan, bord);
    this.aide.rotation.set(0, 0, 0);
    if (edition.axe === 'y') this.aide.rotation.x = -Math.PI / 2;
    if (edition.axe === 'x') this.aide.rotation.y = Math.PI / 2;
    this.aide.position.copy(centre);
    this.aide.position.setComponent(INDICE[edition.axe], edition.position);
    this.aide.visible = true;
  }

  // --- Visée aimantée ------------------------------------------------------------------------

  /** Calcule les arêtes vives de la maquette (une fois), pour l'aimantation des cotes. */
  preparerAimantation(): void {
    if (this.aretes || !this.modele) return;
    const segments: number[] = [];
    const a = new THREE.Vector3();
    this.modele.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const aretes = new THREE.EdgesGeometry(m.geometry, ANGLE_ARETE);
      const pos = aretes.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        a.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        segments.push(a.x, a.y, a.z);
      }
      aretes.dispose();
    });
    this.aretes = new Float32Array(segments);
  }

  /**
   * Point de la maquette sous (x, y) en pixels dans le cadre, aimanté au sommet ou à l'arête
   * la plus proche, ou aux extrémités `extras` (autres cotes). Null si rien n'est visé.
   */
  viser(x: number, y: number, extras: Point3[] = []): PointVise | null {
    if (!this.modele) return null;
    this.preparerAimantation();
    const { clientWidth: l, clientHeight: h } = this.conteneur;
    if (!l || !h) return null;
    this.lanceur.setFromCamera(new THREE.Vector2((x / l) * 2 - 1, -(y / h) * 2 + 1), this.camera);
    const rayon = this.lanceur.ray;

    const touche = this.lanceur
      .intersectObject(this.modele, true)
      .find((i) => pointVisible(i.point.toArray() as Point3, this.sections));
    const profondeurMax = touche ? touche.distance * 1.02 + 0.02 : Infinity;
    // Pixels par mètre à une profondeur donnée.
    const echelle = h / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));

    const candidats: Candidat[] = [];
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const surRayon = new THREE.Vector3();
    const surSegment = new THREE.Vector3();

    const essayerSommet = (v: THREE.Vector3) => {
      const t = rayon.closestPointToPoint(v, surRayon).distanceTo(rayon.origin);
      if (t <= 0 || t > profondeurMax) return;
      const ecart = (surRayon.distanceTo(v) * echelle) / t;
      if (ecart > RAYON_SOMMET) return;
      const point = v.toArray() as Point3;
      if (pointVisible(point, this.sections)) candidats.push({ type: 'sommet', point, ecart });
    };

    for (const e of extras) essayerSommet(p.set(...e));

    const s = this.aretes;
    if (s) {
      for (let i = 0; i + 5 < s.length; i += 6) {
        p.set(s[i]!, s[i + 1]!, s[i + 2]!);
        q.set(s[i + 3]!, s[i + 4]!, s[i + 5]!);
        const d2 = rayon.distanceSqToSegment(p, q, surRayon, surSegment);
        const t = surRayon.distanceTo(rayon.origin);
        if (t <= 0 || t > profondeurMax) continue;
        const ecart = (Math.sqrt(d2) * echelle) / t;
        if (ecart > RAYON_SOMMET) continue;
        essayerSommet(p);
        essayerSommet(q);
        if (ecart <= RAYON_ARETE) {
          const point = surSegment.toArray() as Point3;
          if (pointVisible(point, this.sections)) candidats.push({ type: 'arete', point, ecart });
        }
      }
    }
    return choisirAimant(candidats, touche ? (touche.point.toArray() as Point3) : null);
  }

  /** Position à l'écran (pixels dans le cadre) d'un point de la maquette. */
  projeter(point: Point3): { x: number; y: number; devant: boolean } {
    const v = new THREE.Vector3(...point).project(this.camera);
    const { clientWidth: l, clientHeight: h } = this.conteneur;
    return { x: ((v.x + 1) / 2) * l, y: ((1 - v.y) / 2) * h, devant: v.z > -1 && v.z < 1 };
  }

  // --- Interne ------------------------------------------------------------------------------

  private boucle(): void {
    const bouge = this.controles.update();
    if (!bouge && !this.sale) return;
    this.sale = false;
    this.rendu.render(this.scene, this.camera);
    this.options.surRendu();
  }

  private redimensionner(): void {
    const { clientWidth: l, clientHeight: h } = this.conteneur;
    if (!l || !h) return;
    this.rendu.setSize(l, h, false);
    this.camera.aspect = l / h;
    this.camera.updateProjectionMatrix();
    this.sale = true;
  }

  /** Repère les touches brèves d'un seul doigt (ou clics), sans gêner l'orbite. */
  private ecouterTouches(toile: HTMLCanvasElement): () => void {
    const enCours = new Map<number, { x: number; y: number; t: number }>();
    let plusieurs = false;
    const bas = (e: PointerEvent) => {
      enCours.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
      if (enCours.size > 1) plusieurs = true;
    };
    const haut = (e: PointerEvent) => {
      const debut = enCours.get(e.pointerId);
      enCours.delete(e.pointerId);
      const seul = !plusieurs;
      if (enCours.size === 0) plusieurs = false;
      if (!debut || !seul) return;
      const bouge = Math.hypot(e.clientX - debut.x, e.clientY - debut.y);
      if (bouge > 10 || performance.now() - debut.t > 500) return;
      const r = toile.getBoundingClientRect();
      this.options.surTouche(e.clientX - r.left, e.clientY - r.top);
    };
    const annule = (e: PointerEvent) => {
      enCours.delete(e.pointerId);
      if (enCours.size === 0) plusieurs = false;
    };
    toile.addEventListener('pointerdown', bas);
    toile.addEventListener('pointerup', haut);
    toile.addEventListener('pointercancel', annule);
    return () => {
      toile.removeEventListener('pointerdown', bas);
      toile.removeEventListener('pointerup', haut);
      toile.removeEventListener('pointercancel', annule);
    };
  }
}
