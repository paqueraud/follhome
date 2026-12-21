import { describe, expect, it } from 'vitest';
import {
  bornerVue,
  champVertical,
  directionRayon,
  lireReglage,
  normaliserAngle,
  regardAppareil,
  reglageParDefaut,
  versTexture,
  type ReglagePanorama,
} from './panorama.ts';

const RAD = Math.PI / 180;
const SPHERE: ReglagePanorama = { geometrie: 'sphere', champH: 360 };
const cylindre = (champH: number): ReglagePanorama => ({ geometrie: 'cylindre', champH });

/** Direction d'un lacet et d'une élévation donnés (degrés). */
function dir(lacet: number, elevation: number) {
  return {
    x: Math.cos(elevation * RAD) * Math.sin(lacet * RAD),
    y: Math.sin(elevation * RAD),
    z: Math.cos(elevation * RAD) * Math.cos(lacet * RAD),
  };
}

describe('reglageParDefaut', () => {
  it('reconnaît une photo sphérique 2:1', () => {
    expect(reglageParDefaut(4000, 2000)).toEqual(SPHERE);
    expect(reglageParDefaut(3800, 2000)).toEqual(SPHERE);
    expect(reglageParDefaut(4200, 2000)).toEqual(SPHERE);
  });

  it('propose un cylindre pour un panorama de téléphone, H = rapport × 2·tan(32,5°)', () => {
    // 2·tan(32,5°) ≈ 1,274 rad ≈ 73,0°.
    expect(reglageParDefaut(3000, 1000)).toEqual(cylindre(219));
    expect(reglageParDefaut(4000, 1000)).toEqual(cylindre(292));
  });

  it('borne l’angle de 30° à 360°', () => {
    expect(reglageParDefaut(10000, 1000)).toEqual(cylindre(360));
    expect(reglageParDefaut(300, 1000)).toEqual(cylindre(30));
  });
});

describe('champVertical', () => {
  it('vaut 180° en sphère', () => {
    expect(champVertical(SPHERE, 4000, 2000)).toBe(180);
  });

  it('suit tan(V/2) = H / (2·rapport) en cylindre', () => {
    const v = champVertical(cylindre(219), 3000, 1000);
    expect(Math.tan((v / 2) * RAD)).toBeCloseTo((219 * RAD) / 6, 10);
    // Cohérent avec l'hypothèse de 65° utilisée pour le réglage par défaut.
    expect(v).toBeCloseTo(65, 0);
  });
});

describe('versTexture', () => {
  it('envoie le regard initial au centre de l’image', () => {
    for (const r of [SPHERE, cylindre(180), cylindre(360)]) {
      const t = versTexture({ x: 0, y: 0, z: 1 }, r, 3);
      expect(t?.u).toBeCloseTo(0.5, 10);
      expect(t?.v).toBeCloseTo(0.5, 10);
    }
  });

  it('place les bords à ±champH/2, lacet positif vers la droite', () => {
    expect(versTexture(dir(89.999, 0), cylindre(180), 3)?.u).toBeCloseTo(1, 4);
    expect(versTexture(dir(-89.999, 0), cylindre(180), 3)?.u).toBeCloseTo(0, 4);
    expect(versTexture(dir(45, 0), cylindre(180), 3)?.u).toBeCloseTo(0.75, 10);
  });

  it('renvoie null hors de l’image', () => {
    expect(versTexture(dir(100, 0), cylindre(180), 3)).toBeNull();
    expect(versTexture(dir(-100, 0), cylindre(180), 3)).toBeNull();
    // Rapport 3, H = 180° : V = 2·atan(π/6) ≈ 55,3°.
    expect(versTexture(dir(0, 30), cylindre(180), 3)).toBeNull();
    expect(versTexture(dir(0, 25), cylindre(180), 3)).not.toBeNull();
  });

  it('boucle horizontalement à 360°', () => {
    const a = versTexture(dir(179.999, 0), cylindre(360), 6);
    const b = versTexture(dir(-179.999, 0), cylindre(360), 6);
    expect(a?.u).toBeCloseTo(1, 4);
    expect(b?.u).toBeCloseTo(0, 4);
    expect(versTexture(dir(270, 0), SPHERE, 2)?.u).toBeCloseTo(0.25, 10);
  });

  it('est linéaire en élévation pour la sphère, en tangente pour le cylindre', () => {
    expect(versTexture(dir(0, 45), SPHERE, 2)?.v).toBeCloseTo(0.25, 10);
    expect(versTexture(dir(0, -90), SPHERE, 2)?.v).toBeCloseTo(1, 10);
    // Cylindre 360°, rapport 2π : v = 0,5 − tan φ.
    const r = 2 * Math.PI;
    expect(versTexture(dir(0, 20), cylindre(360), r)?.v).toBeCloseTo(0.5 - Math.tan(20 * RAD), 10);
    expect(versTexture(dir(30, -10), cylindre(360), r)?.v).toBeCloseTo(0.5 + Math.tan(10 * RAD), 10);
  });
});

describe('directionRayon', () => {
  it('vise le centre de l’écran selon le lacet et le tangage', () => {
    const d = directionRayon(0, 0, { lacet: 30, tangage: 20, fov: 60 }, 1.5);
    const e = dir(30, 20);
    expect(d.x).toBeCloseTo(e.x, 10);
    expect(d.y).toBeCloseTo(e.y, 10);
    expect(d.z).toBeCloseTo(e.z, 10);
  });

  it('place le haut de l’écran à fov/2 au-dessus', () => {
    const d = directionRayon(0, 1, { lacet: 0, tangage: 0, fov: 60 }, 1);
    expect(Math.atan2(d.y, d.z) / RAD).toBeCloseTo(30, 10);
  });
});

describe('bornerVue', () => {
  it('borne le FOV de 30° à 100°', () => {
    expect(bornerVue({ lacet: 0, tangage: 0, fov: 10 }, SPHERE, 1).fov).toBe(30);
    expect(bornerVue({ lacet: 0, tangage: 0, fov: 150 }, SPHERE, 1).fov).toBe(100);
  });

  it('ne dépasse pas l’angle vertical de l’image', () => {
    // Cylindre 180°, rapport 3 : V ≈ 55,3°.
    const v = champVertical(cylindre(180), 3, 1);
    const b = bornerVue({ lacet: 0, tangage: 40, fov: 90 }, cylindre(180), 0.5, 3);
    expect(b.fov).toBeCloseTo(v, 10);
    expect(b.tangage).toBeCloseTo(0, 10);
  });

  it('borne le tangage aux pôles en sphère', () => {
    expect(bornerVue({ lacet: 0, tangage: 80, fov: 60 }, SPHERE, 1).tangage).toBe(60);
    expect(bornerVue({ lacet: 0, tangage: -80, fov: 60 }, SPHERE, 1).tangage).toBe(-60);
  });

  it('laisse le lacet libre à 360°, ramené dans ]−180 ; 180]', () => {
    expect(bornerVue({ lacet: 370, tangage: 0, fov: 60 }, SPHERE, 1).lacet).toBeCloseTo(10, 10);
    expect(bornerVue({ lacet: -190, tangage: 0, fov: 60 }, cylindre(360), 1, 6).lacet).toBeCloseTo(170, 10);
    expect(normaliserAngle(180)).toBe(180);
    expect(normaliserAngle(-180)).toBe(180);
  });

  it('borne le lacet pour garder les bords de l’écran dans l’image', () => {
    const r = cylindre(180);
    const b = bornerVue({ lacet: 200, tangage: 0, fov: 50 }, r, 1, 3);
    // Bord droit de l'écran (coins compris) au plus au bord droit de l'image.
    const coin = directionRayon(1, 1, b, 1);
    expect(Math.atan2(coin.x, coin.z) / RAD).toBeCloseTo(90, 6);
    expect(versTexture(directionRayon(0.99, 0.99, b, 1), r, 3)).not.toBeNull();
    expect(bornerVue({ lacet: -200, tangage: 0, fov: 50 }, r, 1, 3).lacet).toBeCloseTo(-b.lacet, 10);
  });

  it('fixe le lacet à 0 si l’écran est plus large que l’image', () => {
    expect(bornerVue({ lacet: 20, tangage: 0, fov: 30 }, cylindre(60), 4, 1).lacet).toBe(0);
  });
});

describe('regardAppareil', () => {
  it('vise l’horizon téléphone debout, monte quand on le bascule en arrière', () => {
    const debout = regardAppareil(0, 90, 0);
    expect(debout.elevation).toBeCloseTo(0, 10);
    expect(regardAppareil(0, 120, 0).elevation).toBeCloseTo(30, 10);
  });

  it('tourne à gauche quand alpha augmente', () => {
    const a = regardAppareil(0, 90, 0).cap;
    const b = regardAppareil(20, 90, 0).cap;
    expect(normaliserAngle(b - a)).toBeCloseTo(-20, 10);
  });

  it('ne dépend pas du roulis (portrait ou paysage)', () => {
    // Téléphone en paysage, regard à l'horizon : beta ≈ 0, gamma = −90.
    expect(regardAppareil(0, 0, -90).elevation).toBeCloseTo(0, 10);
  });
});

describe('lireReglage', () => {
  it('accepte un réglage valide et rejette le reste', () => {
    expect(lireReglage('{"geometrie":"sphere","champH":120}')).toEqual(SPHERE);
    expect(lireReglage('{"geometrie":"cylindre","champH":400}')).toEqual(cylindre(360));
    expect(lireReglage('{"geometrie":"plat"}')).toBeNull();
    expect(lireReglage('pas du json')).toBeNull();
    expect(lireReglage(null)).toBeNull();
  });
});
