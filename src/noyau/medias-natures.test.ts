import { describe, expect, it } from 'vitest';
import {
  CATEGORIES_MEDIAS,
  categorieGenerique,
  definitionCategorie,
  definitionRecue,
  dossierValide,
  estPanorama,
  libelleDossier,
  jourDuMedia,
  mimePour,
  nature,
  nomAnnotee,
  nomDessin,
  rubriquesDepuisDossiers,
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
    expect(nature({ nom: 'Plan.PDF', mime: '' })).toBe('pdf');
    expect(nature({ nom: 'plan', mime: 'application/pdf' })).toBe('pdf');
  });

  it('retient le type du navigateur s’il est de la même famille', () => {
    expect(mimePour('Mémo.webm', 'audio/webm;codecs=opus')).toBe('audio/webm');
    expect(mimePour('v.mov', '')).toBe('video/quicktime');
    expect(mimePour('d.dessin', 'text/plain')).toBe('application/json');
    expect(mimePour('n.m4a', 'application/octet-stream')).toBe('audio/mp4');
    expect(mimePour('Plan.pdf', '')).toBe('application/pdf');
    expect(mimePour('Plan.pdf', 'application/octet-stream')).toBe('application/pdf');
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

  it('refuse les PDF hors des rubriques génériques', () => {
    expect(validerFichier('photos-avant', 'plan.pdf', 10)).toEqual({
      ok: false,
      erreur: 'extension_refusee',
    });
    expect(validerFichier('visite', 'plan.pdf', 10).ok).toBe(false);
  });
});

describe('rubriques tirées des dossiers de Drive', () => {
  it('nomme une rubrique d’après son dossier', () => {
    expect(libelleDossier('photos-plans')).toBe('Plans');
    expect(libelleDossier('photos-projections')).toBe('Projections');
    expect(libelleDossier('mes_croquis')).toBe('Mes croquis');
    expect(libelleDossier('Devis--artisans')).toBe('Devis artisans');
    expect(libelleDossier('photos')).toBe('Photos');
    expect(libelleDossier('photos-')).toBe('Photos');
    expect(libelleDossier('élévations')).toBe('Élévations');
  });

  it('écarte les noms vides, cachés ou dangereux', () => {
    expect(dossierValide('photos-plans')).toBe(true);
    expect(dossierValide('Mes plans 2027')).toBe(true);
    for (const n of [
      '',
      '   ',
      '.cache',
      ' .cache',
      'a/b',
      'a\\b',
      'a\nb',
      '__proto__',
      'x'.repeat(101),
      3,
      null,
    ]) {
      expect(dossierValide(n)).toBe(false);
    }
  });

  it('fabrique une rubrique générique : photos, vidéos, PDF et dessins, 200 Mo', () => {
    const c = categorieGenerique('photos-plans')!;
    expect(c).toMatchObject({
      id: 'photos-plans',
      nom: 'Plans',
      dossier: 'photos-plans',
      genre: 'dossier',
      tailleMax: 200 * 1024 * 1024,
    });
    expect(categorieGenerique('.cache')).toBeUndefined();
    expect(validerFichier('photos-plans', 'Plan RDC.pdf', 10, '')).toEqual({
      ok: true,
      nom: 'Plan RDC.pdf',
      mime: 'application/pdf',
    });
    expect(validerFichier('photos-plans', 'v.mov', 10).ok).toBe(true);
    expect(validerFichier('photos-plans', 'a.jpg', 10).ok).toBe(true);
    expect(validerFichier('photos-plans', 'a – annotée.dessin', 10).ok).toBe(true);
    expect(validerFichier('photos-plans', 'm.m4a', 10).ok).toBe(false);
    expect(validerFichier('photos-plans', 'm.glb', 10).ok).toBe(false);
    expect(validerFichier('photos-plans', 'a.pdf', 200 * 1024 * 1024 + 1).ok).toBe(false);
    expect(validerFichier('.cache', 'a.pdf', 10)).toEqual({ ok: false, erreur: 'categorie_inconnue' });
    // Une rubrique connue garde sa définition.
    expect(definitionCategorie('3d')).toBe(CATEGORIES_MEDIAS[3]);
  });

  it('range les rubriques : connues d’abord, puis les autres par ordre alphabétique, sans doublon', () => {
    const r = rubriquesDepuisDossiers([
      'photos-projections',
      'visite',
      'mes_croquis',
      '.cache',
      'photos-plans',
      'photos-plans',
      '3d',
    ]);
    expect(r.map((c) => c.id)).toEqual([
      'visite',
      'photos-avant',
      'photos-travaux',
      '3d',
      'mes_croquis',
      'photos-plans',
      'photos-projections',
    ]);
    expect(rubriquesDepuisDossiers([]).map((c) => c.id)).toEqual(CATEGORIES_MEDIAS.map((c) => c.id));
  });

  it('reprend la définition envoyée par le script, ou la définition connue avec un ancien script', () => {
    const recue = { ...categorieGenerique('photos-plans')!, nom: 'Plans d’architecte', fichiers: [] };
    expect(definitionRecue(recue)?.nom).toBe('Plans d’architecte');
    expect(definitionRecue({ id: 'photos-avant', fichiers: [] })).toBe(CATEGORIES_MEDIAS[1]);
    expect(definitionRecue({ id: 'photos-plans', fichiers: [] })?.nom).toBe('Plans');
    expect(definitionRecue({ id: '.cache', fichiers: [] })).toBeUndefined();
    // Définition incomplète : on retombe sur la définition par défaut.
    expect(definitionRecue({ id: '3d', nom: 'X', genre: 'inconnu' as never, fichiers: [] })).toBe(
      CATEGORIES_MEDIAS[3],
    );
  });
});
