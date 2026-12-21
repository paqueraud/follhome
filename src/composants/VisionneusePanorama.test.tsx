import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VisionneusePanorama from './VisionneusePanorama.tsx';

// jsdom n'a ni WebGL, ni chargement d'image, ni ResizeObserver : on les simule.
const RAD = Math.PI / 180;

interface Emplacement {
  nom: string;
}

function fauxWebGL() {
  const cible: Record<string, unknown> = {
    MAX_TEXTURE_SIZE: 0x0d33,
    getParameter: vi.fn(() => 4096),
    getShaderParameter: vi.fn(() => true),
    getProgramParameter: vi.fn(() => true),
    isContextLost: vi.fn(() => false),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((_p: unknown, nom: string): Emplacement => ({ nom })),
    createShader: vi.fn(() => ({})),
    createProgram: vi.fn(() => ({})),
    createBuffer: vi.fn(() => ({})),
    createTexture: vi.fn(() => ({})),
    uniform1f: vi.fn(),
    drawArrays: vi.fn(),
  };
  return new Proxy(cible, {
    get(c, cle: string) {
      if (!(cle in c)) c[cle] = /^[A-Z_0-9]+$/.test(cle) ? 1 : vi.fn();
      return c[cle];
    },
  }) as unknown as WebGLRenderingContext & {
    drawArrays: ReturnType<typeof vi.fn>;
    uniform1f: ReturnType<typeof vi.fn>;
  };
}

class FauxResizeObserver {
  constructor(private readonly rappel: ResizeObserverCallback) {}
  observe() {
    this.rappel([], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
}

class FausseImage {
  naturalWidth = 2000;
  naturalHeight = 1000;
  width = 2000;
  height = 1000;
  decoding = 'auto';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_v: string) {
    setTimeout(() => this.onload?.(), 0);
  }
}

// Images d'animation mises en file, déroulées à la demande.
let file = new Map<number, FrameRequestCallback>();
let prochain = 1;
function vider() {
  act(() => {
    for (let i = 0; i < 1000 && file.size; i++) {
      const lot = [...file.values()];
      file = new Map();
      for (const rappel of lot) rappel(performance.now());
    }
  });
}

let gl: ReturnType<typeof fauxWebGL>;

/** Dernière valeur envoyée à un uniform float. */
function dernierUniform(nom: string): number | undefined {
  const appels = gl.uniform1f.mock.calls.filter((a) => (a[0] as Emplacement).nom === nom);
  return appels.at(-1)?.[1] as number | undefined;
}

async function rendre(props: Partial<Parameters<typeof VisionneusePanorama>[0]> = {}) {
  render(<VisionneusePanorama source="blob:panorama" titre="Salon" plein={false} {...props} />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  vider();
  return screen.getByRole('img', { name: 'Panorama : Salon' }).parentElement as HTMLElement;
}

describe('VisionneusePanorama', () => {
  beforeEach(() => {
    gl = fauxWebGL();
    file = new Map();
    localStorage.clear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
      type === 'webgl' ? gl : null) as unknown as HTMLCanvasElement['getContext']);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.stubGlobal('ResizeObserver', FauxResizeObserver);
    vi.stubGlobal('Image', FausseImage);
    vi.stubGlobal('requestAnimationFrame', (rappel: FrameRequestCallback) => {
      file.set(prochain, rappel);
      return prochain++;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => file.delete(id));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('lance le rendu WebGL, avec l’indication de geste', async () => {
    await rendre();
    expect(gl.drawArrays).toHaveBeenCalled();
    expect(dernierUniform('uCylindre')).toBe(0); // image 2:1 → sphère
    expect(screen.getByText('Glissez pour regarder autour')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recentrer/ })).toBeInTheDocument();
  });

  it('affiche l’image à plat quand WebGL est indisponible', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    await rendre();
    expect(screen.getByText(/WebGL indisponible/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Panorama à plat : Salon' })).toHaveAttribute(
      'src',
      'blob:panorama',
    );
    expect(screen.queryByRole('button', { name: /Recentrer/ })).not.toBeInTheDocument();
  });

  it('change de géométrie dans les réglages et la mémorise', async () => {
    await rendre({ cleReglage: 'panorama:salon' });
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Panorama de téléphone' }));
    vider();
    expect(JSON.parse(localStorage.getItem('panorama:salon') ?? 'null')).toEqual({
      geometrie: 'cylindre',
      champH: 146,
    });
    expect(dernierUniform('uCylindre')).toBe(1);
    expect(screen.getByText('146°')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '200' } });
    expect(JSON.parse(localStorage.getItem('panorama:salon') ?? 'null')).toEqual({
      geometrie: 'cylindre',
      champH: 200,
    });
  });

  it('reprend le réglage mémorisé', async () => {
    localStorage.setItem('panorama:salon', JSON.stringify({ geometrie: 'cylindre', champH: 300 }));
    await rendre({ cleReglage: 'panorama:salon' });
    expect(dernierUniform('uCylindre')).toBe(1);
    expect(dernierUniform('uChampH')).toBeCloseTo(300 * RAD, 10);
  });

  it('bascule sur l’image à plat depuis les réglages', async () => {
    await rendre();
    fireEvent.click(screen.getByRole('button', { name: /Réglages/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Image à plat' }));
    expect(screen.getByRole('img', { name: 'Panorama à plat : Salon' })).toBeInTheDocument();
  });

  it('tourne la vue en glissant, puis recentre', async () => {
    const zone = await rendre();
    const appels = gl.drawArrays.mock.calls.length;
    fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 150 });
    fireEvent.pointerMove(zone, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 150 });
    vider();
    // 100 px vers la gauche, FOV 75° sur 300 px : 25° vers la droite.
    expect(gl.drawArrays.mock.calls.length).toBeGreaterThan(appels);
    expect(dernierUniform('uLacet')).toBeCloseTo(25 * RAD, 6);
    expect(screen.queryByText('Glissez pour regarder autour')).not.toBeInTheDocument();
    fireEvent.pointerUp(zone, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 150 });

    fireEvent.click(screen.getByRole('button', { name: /Recentrer/ }));
    vider();
    expect(dernierUniform('uLacet')).toBeCloseTo(0, 10);
    expect(dernierUniform('uTangage')).toBeCloseTo(0, 10);
  });

  it('suit l’image quand le cadre est pivoté', async () => {
    const zone = await rendre({ pivote: true });
    fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 250 });
    // Vers le haut de l'écran = vers la gauche de l'image.
    fireEvent.pointerMove(zone, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 150 });
    vider();
    expect(dernierUniform('uLacet')).toBeCloseTo(25 * RAD, 6);
    expect(dernierUniform('uTangage')).toBeCloseTo(0, 10);
  });

  it('zoome au clavier et tourne avec les flèches', async () => {
    await rendre();
    const toile = screen.getByRole('img', { name: 'Panorama : Salon' });
    fireEvent.keyDown(toile, { key: 'ArrowRight' });
    vider();
    expect(dernierUniform('uLacet')).toBeCloseTo(7.5 * RAD, 6);
    fireEvent.keyDown(toile, { key: '+' });
    vider();
    expect(dernierUniform('uTanDemiFov')).toBeCloseTo(Math.tan(((75 * 0.9) / 2) * RAD), 6);
  });
});
