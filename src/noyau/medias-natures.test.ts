import { describe, expect, it } from 'vitest';
import {
  estPanorama,
  jourDuMedia,
  mimePour,
  nature,
  nomAnnotee,
  nomDessin,
  validerFichier,
} from './medias.ts';

describe('natures de fichiers', () => {
  it('reconnaît photos, vidéos, sons, maquettes et dessins', () => {
    expect(nature({ nom: 'a.jpg', mime: 'image/jpeg' })).toBe('photo');
    expect(nature({ nom: 'a.MOV', mime: '' })).toBe('video');
    expect(nature({ nom: 'Mémo.webm', mime: 'audio/webm' })).toBe('audio');
    expect(nature({ nom: 'Visite.webm', mime: 'video/webm' })).toBe('video');
    expect(nature({ nom: 'm.glb', mime: 'model/gltf-binary' })).toBe('modele3d');
    expect(nature({ nom: 'x – annotée.dessin', mime: 'application/json' })).toBe('dessin');
  });

  it('retient le type du navigateur s’il est de la même famille', () => {
    expect(mimePour('Mémo.webm', 'audio/webm;codecs=opus')).toBe('audio/webm');
    expect(mimePour('v.mov', '')).toBe('video/quicktime');
    expect(mimePour('d.dessin', 'text/plain')).toBe('application/json');
    expect(mimePour('n.m4a', 'application/octet-stream')).toBe('audio/mp4');
  });

  it('repère les panoramas par le nom ou les proportions', () => {
    expect(estPanorama({ nom: 'Panorama 2026-12-21.jpg', mime: 'image/jpeg' })).toBe(true);
    expect(estPanorama({ nom: 'PANO_20261221_101010.jpg', mime: 'image/jpeg' })).toBe(true);
    expect(estPanorama({ nom: 'a.jpg', mime: 'image/jpeg', largeur: 8000, hauteur: 2000 })).toBe(true);
    expect(estPanorama({ nom: 'a.jpg', mime: 'image/jpeg', largeur: 4000, hauteur: 3000 })).toBe(false);
    expect(estPanorama({ nom: 'Panorama.mp4', mime: 'video/mp4' })).toBe(false);
  });

  it('date une prise de vue d’après son nom, sinon d’après son dépôt', () => {
    expect(
      jourDuMedia({ nom: 'Visite 2026-12-21 14-05-12 – photo.jpg', modifieLe: '2027-01-02T00:00:00Z' }),
    ).toBe('2026-12-21');
    expect(jourDuMedia({ nom: 'IMG_20261221_140512.jpg', modifieLe: '2027-01-02T00:00:00Z' })).toBe(
      '2026-12-21',
    );
    expect(jourDuMedia({ nom: 'image.jpg', modifieLe: '2027-01-02T08:00:00Z' })).toBe('2027-01-02');
    expect(jourDuMedia({ nom: 'IMG_20261399_1.jpg', modifieLe: '2027-01-02T08:00:00Z' })).toBe('2027-01-02');
  });

  it('nomme l’image annotée et son dessin', () => {
    expect(nomAnnotee('Cuisine.HEIC')).toBe('Cuisine – annotée.jpg');
    expect(nomAnnotee('Cuisine – annotée (2).jpg')).toBe('Cuisine – annotée.jpg');
    expect(nomDessin('Cuisine – annotée.jpg')).toBe('Cuisine – annotée.dessin');
  });

  it('accepte vidéos et sons dans la visite seulement', () => {
    expect(validerFichier('visite', 'v.mp4', 10, 'video/mp4').ok).toBe(true);
    expect(validerFichier('visite', 'm.m4a', 10, 'audio/mp4').ok).toBe(true);
    expect(validerFichier('photos-avant', 'v.mp4', 10)).toEqual({ ok: false, erreur: 'extension_refusee' });
    expect(validerFichier('photos-travaux', 'a – annotée.dessin', 10).ok).toBe(true);
    expect(validerFichier('3d', 'a.dessin', 10).ok).toBe(false);
  });
});
