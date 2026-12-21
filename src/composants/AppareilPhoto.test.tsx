import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppareilPhoto } from './AppareilPhoto.tsx';
import { objectifsProposes, paliersZoom, sorteObjectif } from './objectifs.ts';

describe('objectifs', () => {
  it('reconnaît les objectifs de l’iPhone, en anglais et en français', () => {
    expect(sorteObjectif('Back Ultra Wide Camera')).toBe('ultra');
    expect(sorteObjectif('Caméra ultra grand-angle arrière')).toBe('ultra');
    expect(sorteObjectif('Back Camera')).toBe('principal');
    expect(sorteObjectif('Back Telephoto Camera')).toBe('tele');
    expect(sorteObjectif('Caméra téléobjectif arrière')).toBe('tele');
    expect(sorteObjectif('Back Dual Wide Camera')).toBe('multiple');
    expect(sorteObjectif('Front Camera')).toBe('avant');
    expect(sorteObjectif('camera2 2, facing back')).toBe('arriere');
    expect(sorteObjectif('camera2 1, facing front')).toBe('avant');
  });

  it('propose 0,5× → 1× → Télé → Selfie, sans les caméras « multiples »', () => {
    const o = objectifsProposes([
      { deviceId: 'f', label: 'Front Camera' },
      { deviceId: 't', label: 'Back Telephoto Camera' },
      { deviceId: 'd', label: 'Back Dual Wide Camera' },
      { deviceId: 'p', label: 'Back Camera' },
      { deviceId: 'u', label: 'Back Ultra Wide Camera' },
    ]);
    expect(o.map((x) => [x.id, x.libelle])).toEqual([
      ['u', '0,5×'],
      ['p', '1×'],
      ['t', 'Télé'],
      ['f', 'Selfie'],
    ]);
  });

  it('numérote les objectifs Android et ignore ceux sans nom', () => {
    const o = objectifsProposes([
      { deviceId: 'a', label: 'camera2 0, facing back' },
      { deviceId: 'b', label: 'camera2 1, facing front' },
      { deviceId: 'c', label: 'camera2 2, facing back' },
      { deviceId: 'x', label: '' },
    ]);
    expect(o.map((x) => x.libelle)).toEqual(['Objectif 1', 'Objectif 2', 'Selfie']);
  });

  it('paliers de zoom, dont 0,5× quand le capteur le permet', () => {
    expect(paliersZoom({ min: 0.5, max: 10 })).toEqual([0.5, 1, 2, 3, 5]);
    expect(paliersZoom({ min: 1, max: 1 })).toEqual([]);
    expect(paliersZoom(undefined)).toEqual([]);
  });
});

describe('appareil photo de l’application', () => {
  let ouverts: (string | undefined)[];
  let zoomApplique: unknown[];
  beforeEach(() => {
    localStorage.clear();
    ouverts = [];
    zoomApplique = [];
    const piste = (deviceId: string) => ({
      stop: vi.fn(),
      getSettings: () => ({ deviceId, zoom: 1 }),
      getCapabilities: () => (deviceId === 'p' ? { zoom: { min: 0.5, max: 4 } } : {}),
      applyConstraints: vi.fn(async (c: unknown) => {
        zoomApplique.push(c);
      }),
    });
    const flux = (id: string) => {
      const p = piste(id);
      return { getTracks: () => [p], getVideoTracks: () => [p] };
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async (c: { video: { deviceId?: { exact: string } } }) => {
          const id = c.video.deviceId?.exact;
          ouverts.push(id);
          return flux(id ?? 'p');
        }),
        enumerateDevices: vi.fn(async () => [
          { kind: 'videoinput', deviceId: 'p', label: 'Back Camera' },
          { kind: 'videoinput', deviceId: 'u', label: 'Back Ultra Wide Camera' },
          { kind: 'audioinput', deviceId: 'm', label: 'Micro' },
        ]),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (rappel) {
      rappel(new Blob(['jpeg'], { type: 'image/jpeg' }));
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
  });

  it('choisit l’ultra grand-angle, le retient, et prend plusieurs photos', async () => {
    const onPhoto = vi.fn();
    const onFermer = vi.fn();
    render(<AppareilPhoto onPhoto={onPhoto} onFermer={onFermer} onAppareilSysteme={vi.fn()} />);
    const ultra = await screen.findByRole('button', { name: '0,5×' });
    expect(screen.getByRole('button', { name: '1×' })).toHaveAttribute('aria-pressed', 'true');
    // Objectif ultra grand-angle séparé : pas de boutons de zoom en double.
    expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull();

    fireEvent.click(ultra);
    await waitFor(() => expect(ouverts.at(-1)).toBe('u'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '0,5×' })).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(localStorage.getItem('follhome.objectif-photo')).toBe('u');

    const declencheur = screen.getByRole('button', { name: 'Prendre la photo' });
    await waitFor(() => expect(declencheur).toBeEnabled());
    await act(async () => fireEvent.click(declencheur));
    await waitFor(() => expect(declencheur).toBeEnabled());
    await act(async () => fireEvent.click(declencheur));
    await waitFor(() => expect(onPhoto).toHaveBeenCalledTimes(2));
    const f = onPhoto.mock.calls[0]![0] as File;
    expect(f.type).toBe('image/jpeg');
    fireEvent.click(screen.getByRole('button', { name: 'Terminé (2)' }));
    expect(onFermer).toHaveBeenCalled();
  });

  it('Android : un seul objectif arrière, l’ultra grand-angle par le zoom', async () => {
    (navigator.mediaDevices.enumerateDevices as ReturnType<typeof vi.fn>).mockResolvedValue([
      { kind: 'videoinput', deviceId: 'p', label: 'camera2 0, facing back' },
      { kind: 'videoinput', deviceId: 'f', label: 'camera2 1, facing front' },
    ]);
    render(<AppareilPhoto onPhoto={vi.fn()} onFermer={vi.fn()} onAppareilSysteme={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Zoom 0,5×' }));
    await waitFor(() => expect(zoomApplique).toEqual([{ advanced: [{ zoom: 0.5 }] }]));
    expect(screen.getByRole('button', { name: 'Zoom 0,5×' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('explique un refus de la caméra', async () => {
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValue(
      Object.assign(new Error('non'), { name: 'NotAllowedError' }),
    );
    render(<AppareilPhoto onPhoto={vi.fn()} onFermer={vi.fn()} onAppareilSysteme={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Appareil photo refusé');
  });
});
