import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerGlbDemo } from '../../fixtures/medias-demo.ts';
import Visionneuse3D from './Visionneuse3D.tsx';

// <model-viewer> demande WebGL : sous jsdom, la bibliothèque est remplacée par un module vide.
vi.mock('@google/model-viewer', () => ({}));

describe('Visionneuse3D', () => {
  const creer = vi.fn(() => 'blob:demo');
  const revoquer = vi.fn();

  beforeEach(() => {
    creer.mockClear();
    revoquer.mockClear();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: creer, revokeObjectURL: revoquer }));
  });
  afterEach(() => vi.unstubAllGlobals());

  function rendre() {
    const blob = new Blob([creerGlbDemo()], { type: 'model/gltf-binary' });
    const rendu = render(<Visionneuse3D source={blob} titre="Maison de démonstration" />);
    const mv = rendu.container.querySelector('model-viewer');
    if (!mv) throw new Error('élément model-viewer absent');
    return { ...rendu, mv };
  }

  it('se rend avec un Blob GLB, ses commandes et son aide', () => {
    const { mv } = rendre();
    expect(creer).toHaveBeenCalledTimes(1);
    expect(mv.getAttribute('src')).toBe('blob:demo');
    expect(mv.hasAttribute('camera-controls')).toBe(true);
    expect(mv.getAttribute('touch-action')).toBe('none');
    expect(screen.getByRole('button', { name: /Recentrer/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rotation auto/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /Plein écran/ })).toBeInTheDocument();
    expect(screen.getByText(/Un doigt : tourner · Deux doigts : zoomer et déplacer/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 %');
  });

  it('affiche la progression, puis masque l’indicateur une fois chargé', () => {
    const { mv } = rendre();
    act(() => {
      mv.dispatchEvent(new CustomEvent('progress', { detail: { totalProgress: 0.42 } }));
    });
    expect(screen.getByRole('status')).toHaveTextContent('42 %');
    act(() => {
      mv.dispatchEvent(new Event('load'));
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('signale clairement un fichier illisible', () => {
    const { mv } = rendre();
    act(() => {
      mv.dispatchEvent(new CustomEvent('error', { detail: { type: 'loadfailure' } }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/illisible/);
  });

  it('bascule la rotation automatique et le plein écran de repli', () => {
    const { mv } = rendre();
    const rotation = screen.getByRole('button', { name: /Rotation auto/ });
    fireEvent.click(rotation);
    expect(rotation).toHaveAttribute('aria-pressed', 'true');
    expect(mv.hasAttribute('auto-rotate')).toBe(true);
    fireEvent.click(rotation);
    expect(mv.hasAttribute('auto-rotate')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Recentrer/ }));
  });

  it('passe en plein écran simulé sans API plein écran, et en sort', async () => {
    rendre();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plein écran' }));
    });
    const quitter = await screen.findByRole('button', { name: /Quitter le plein écran/ });
    expect(screen.getByRole('group', { name: /Maquette 3D/ })).toHaveClass('fixed');
    fireEvent.click(quitter);
    expect(screen.getByRole('group', { name: /Maquette 3D/ })).not.toHaveClass('fixed');
  });

  it('révoque l’URL temporaire au démontage', () => {
    const { unmount } = rendre();
    unmount();
    expect(revoquer).toHaveBeenCalledWith('blob:demo');
  });
});

describe('gestes dans la visionneuse', () => {
  it('bloque le geste du navigateur (actualisation) pendant un glissement sur la maquette', () => {
    const { container } = render(<Visionneuse3D source={new Blob([creerGlbDemo()])} titre="Maison" />);
    const zone = container.querySelector('model-viewer')!.parentElement!;
    const evt = new Event('touchmove', { bubbles: true, cancelable: true });
    zone.dispatchEvent(evt);
    expect(evt.defaultPrevented).toBe(true);
    expect(zone.className).toContain('touch-none');
  });
});
