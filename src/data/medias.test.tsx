import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.tsx';
import { categorieGenerique, TAILLE_MORCEAU, type Media, type ReponseMedias } from '../noyau/medias.ts';
import { reinitialiserEcritures } from './ecritures.ts';
import { reinitialiserEnvois } from './envois.ts';
import { chargerFichier, reinitialiserMediasDemo, rubriquesDe, televerser } from './medias.ts';
import { enregistrerReglages, REGLAGES_VIDES, type Reglages } from './reglages.ts';

const URL_TEST = 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec';
const SCRIPT: Reglages = { ...REGLAGES_VIDES, urlScript: URL_TEST, jeton: 'j' };

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[chemin]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  reinitialiserEcritures();
  reinitialiserMediasDemo();
  await reinitialiserEnvois();
});
afterEach(() => vi.unstubAllGlobals());

/** Base64 par paquets : l'étalement d'un tableau de 4 Mio dépasserait la pile. */
function b64(octets: Uint8Array): string {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}

describe('médias avec le script', () => {
  it('télécharge un fichier par morceaux et le réassemble', async () => {
    const taille = TAILLE_MORCEAU + 10;
    const contenu = new Uint8Array(taille).map((_, i) => i % 251);
    const appels: URLSearchParams[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (adresse: string) => {
        const p = new URL(adresse).searchParams;
        appels.push(p);
        const debut = Number(p.get('debut'));
        const fin = Number(p.get('fin'));
        return new Response(JSON.stringify({ ok: true, taille, donnees: b64(contenu.slice(debut, fin)) }));
      }),
    );
    const m: Media = {
      id: 'abcdefghijkl',
      nom: 'maison.glb',
      mime: 'model/gltf-binary',
      taille,
      modifieLe: '2027-01-01T00:00:00Z',
    };
    const parts: number[] = [];
    const blob = await chargerFichier(m, (p) => parts.push(p), SCRIPT);
    expect(appels.map((p) => [p.get('action'), p.get('debut'), p.get('fin')])).toEqual([
      ['morceau', '0', String(TAILLE_MORCEAU)],
      ['morceau', String(TAILLE_MORCEAU), String(taille)],
    ]);
    expect(parts).toEqual([0.5, 1]);
    const relu = new Uint8Array(await blob.arrayBuffer());
    expect(relu.length).toBe(taille);
    expect(relu[TAILLE_MORCEAU + 3]).toBe(contenu[TAILLE_MORCEAU + 3]);
  });

  it('envoie un fichier en deux morceaux et suit la position renvoyée par Drive', async () => {
    const corps: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        const c = JSON.parse(String(o?.body)) as Record<string, unknown>;
        corps.push(c);
        if (c.action === 'televerserDebut')
          return new Response(JSON.stringify({ ok: true, televersement: 't1' }));
        if (c.debut === 0) return new Response(JSON.stringify({ ok: true, recu: TAILLE_MORCEAU }));
        return new Response(
          JSON.stringify({
            ok: true,
            termine: true,
            media: { id: 'nouveau', nom: 'salon.jpg', mime: 'image/jpeg', taille: 1, modifieLe: '' },
          }),
        );
      }),
    );
    const f = new File([new Uint8Array(TAILLE_MORCEAU + 100)], 'salon.jpg', { type: 'image/jpeg' });
    const m = await televerser('photos-avant', f, () => {}, SCRIPT);
    expect(m.id).toBe('nouveau');
    expect(corps[0]).toMatchObject({
      action: 'televerserDebut',
      categorie: 'photos-avant',
      nom: 'salon.jpg',
      mime: 'image/jpeg',
      taille: TAILLE_MORCEAU + 100,
    });
    expect(corps.slice(1).map((c) => [c.action, c.televersement, c.debut])).toEqual([
      ['televerserMorceau', 't1', 0],
      ['televerserMorceau', 't1', TAILLE_MORCEAU],
    ]);
    // Jamais l'URL de session Drive côté application : seulement l'identifiant opaque.
    expect(JSON.stringify(corps)).not.toContain('googleapis');
  });

  it('envoie un PDF dans une rubrique créée dans Drive', async () => {
    const corps: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        const c = JSON.parse(String(o?.body)) as Record<string, unknown>;
        corps.push(c);
        if (c.action === 'televerserDebut')
          return new Response(JSON.stringify({ ok: true, televersement: 't2' }));
        return new Response(
          JSON.stringify({
            ok: true,
            termine: true,
            media: { id: 'pdf1', nom: 'Plan.pdf', mime: 'application/pdf', taille: 4, modifieLe: '' },
          }),
        );
      }),
    );
    const f = new File(['%PDF'], 'Plan.pdf', { type: '' });
    expect((await televerser('photos-plans', f, () => {}, SCRIPT)).id).toBe('pdf1');
    expect(corps[0]).toMatchObject({ categorie: 'photos-plans', nom: 'Plan.pdf', mime: 'application/pdf' });
    // Un PDF reste refusé dans une rubrique de photos.
    await expect(televerser('photos-avant', f, () => {}, SCRIPT)).rejects.toThrow('Format refusé');
  });

  it('reprend les rubriques de la réponse, ou les rubriques connues avec un ancien script', () => {
    const ancien: ReponseMedias = {
      ok: true,
      categories: ['visite', 'photos-avant', 'photos-travaux', '3d'].map((id) => ({ id, fichiers: [] })),
    };
    expect(rubriquesDe(ancien).map((c) => c.nom)).toEqual([
      'Visite',
      'Photos avant',
      'Projets de travaux',
      'Maquettes 3D',
    ]);
    const nouveau: ReponseMedias = {
      ok: true,
      categories: [...ancien.categories, { ...categorieGenerique('photos-plans')!, fichiers: [] }],
    };
    expect(rubriquesDe(nouveau).map((c) => [c.id, c.nom, c.genre])).toContainEqual([
      'photos-plans',
      'Plans',
      'dossier',
    ]);
    expect(rubriquesDe(undefined)).toHaveLength(4);
  });

  it('affiche un bouton par dossier renvoyé par le script', async () => {
    enregistrerReglages(SCRIPT);
    const reponse: ReponseMedias = {
      ok: true,
      categories: [
        ...['visite', 'photos-avant', 'photos-travaux', '3d'].map((id) => ({ id, fichiers: [] })),
        { ...categorieGenerique('photos-plans')!, fichiers: [] },
        { ...categorieGenerique('photos-projections')!, fichiers: [] },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (adresse: string) => {
        const action = new URL(adresse).searchParams.get('action');
        if (action === 'medias') return new Response(JSON.stringify(reponse));
        return new Response(JSON.stringify({ ok: false, erreur: 'action_inconnue' }));
      }),
    );
    afficher('/medias');
    const onglets = await screen.findByRole('tablist', { name: 'Rubriques' });
    await waitFor(() => expect(within(onglets).getAllByRole('tab')).toHaveLength(6));
    expect(within(onglets).getByRole('tab', { name: /Projections/ })).toBeInTheDocument();
    fireEvent.click(within(onglets).getByRole('tab', { name: /Plans/ }));
    expect(await screen.findByText(/Rien pour l’instant dans « Plans »/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Documents' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Galerie' })).toBeInTheDocument();
  });

  it('refuse un format interdit avant tout appel', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    await expect(televerser('3d', new File(['x'], 'plan.gltf'), () => {}, SCRIPT)).rejects.toThrow(
      'Format refusé',
    );
    expect(f).not.toHaveBeenCalled();
  });
});

describe('écran Photos et 3D (démonstration)', () => {
  it('affiche les rubriques, les vignettes, et ajoute une photo', async () => {
    afficher('/medias?c=photos-avant');
    await screen.findByRole('heading', { name: 'Photos et 3D' });
    const onglets = screen.getByRole('tablist', { name: 'Rubriques' });
    // Quatre rubriques connues et une rubrique créée dans Drive (« photos-plans »).
    await waitFor(() => expect(within(onglets).getAllByRole('tab')).toHaveLength(5));
    const liensAvant = () =>
      screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/medias/photos-avant/'));
    await waitFor(() => expect(liensAvant().length).toBeGreaterThan(0));
    const avant = liensAvant();
    const fichier = new File([new Uint8Array(100)], 'veranda.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('choisir-fichiers'), { target: { files: [fichier] } });
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('link')
          .filter((a) => a.getAttribute('href')?.startsWith('/medias/photos-avant/')),
      ).toHaveLength(avant.length + 1),
    );
  });

  it('liste la maquette 3D et ouvre sa fiche', async () => {
    enregistrerReglages(REGLAGES_VIDES);
    afficher('/medias?c=3d');
    const lien = await screen.findByRole('link', { name: /Maison de démonstration\.glb/ });
    fireEvent.click(lien);
    expect(await screen.findByText('1 / 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mettre à la corbeille…' })).toBeInTheDocument();
  });
  it('ouvre une photo en plein écran paysage, change de photo, puis revient', async () => {
    // Téléphone tenu en portrait, sans API plein écran (cas de l'iPhone) : le cadre est pivoté.
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('portrait'), media: q }));
    afficher('/medias?c=photos-avant');
    await waitFor(() =>
      expect(
        screen.getAllByRole('link').some((a) => a.getAttribute('href')?.startsWith('/medias/photos-avant/')),
      ).toBe(true),
    );
    const premier = screen
      .getAllByRole('link')
      .find((a) => a.getAttribute('href')?.startsWith('/medias/photos-avant/'))!;
    fireEvent.click(premier);
    const total = (await screen.findByText(/^1 \/ \d+$/)).textContent!.split(' / ')[1];
    fireEvent.click(screen.getByRole('button', { name: /^Plein écran/ }));
    const cadre = await screen.findByRole('group', { name: /^Photo :/ });
    await waitFor(() => expect(cadre).toHaveClass('fixed', 'rotate-90'));
    await waitFor(() => expect(document.body.style.overflow).toBe('hidden'));

    // Glisser vers la gauche de l'image (vers le haut de l'écran, cadre pivoté) : photo suivante.
    fireEvent.touchStart(cadre, { touches: [{ clientX: 100, clientY: 400 }] });
    fireEvent.touchEnd(cadre, { changedTouches: [{ clientX: 100, clientY: 200 }] });
    expect(await within(cadre).findByText(`2 / ${total}`)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /^Photo :/ })).toHaveClass('fixed');

    fireEvent.click(screen.getByRole('button', { name: /Quitter le plein écran/ }));
    await waitFor(() => expect(screen.getByRole('group', { name: /^Photo :/ })).not.toHaveClass('fixed'));
    expect(document.body.style.overflow).toBe('');
  });

  it('rubrique créée dans Drive : liste un PDF, en ajoute un, et l’affiche avec « Ouvrir »', async () => {
    const creer = vi.fn(() => 'blob:follhome-test');
    Object.assign(URL, { createObjectURL: creer, revokeObjectURL: () => {} });
    try {
      afficher('/medias');
      const onglets = await screen.findByRole('tablist', { name: 'Rubriques' });
      fireEvent.click(await within(onglets).findByRole('tab', { name: /Plans/ }));
      const pdf = await screen.findByRole('link', { name: 'Plan de démonstration.pdf' });
      expect(pdf.getAttribute('href')).toBe('/medias/photos-plans/demo-plans-pdf');
      expect(within(pdf).getByText('PDF')).toBeInTheDocument();

      const nouveau = new File(['%PDF-1.4'], 'Devis cuisine.pdf', { type: 'application/pdf' });
      fireEvent.change(screen.getByTestId('choisir-fichiers'), { target: { files: [nouveau] } });
      // Gardé sur l'appareil puis « envoyé » (démonstration) : le lien est remplacé entre-temps.
      await waitFor(
        () => expect(screen.getByRole('link', { name: 'Devis cuisine.pdf' })).toBeInTheDocument(),
        {
          timeout: 3000,
        },
      );

      fireEvent.click(screen.getByRole('link', { name: 'Plan de démonstration.pdf' }));
      const ouvrir = await screen.findByRole('link', { name: 'Ouvrir' });
      expect(ouvrir).toHaveAttribute('href', 'blob:follhome-test');
      expect(ouvrir).toHaveAttribute('target', '_blank');
      expect(screen.getByLabelText('Plan de démonstration.pdf', { selector: 'object' })).toHaveAttribute(
        'type',
        'application/pdf',
      );
      expect(screen.getByRole('link', { name: '‹ Plans' })).toHaveAttribute('href', '/medias?c=photos-plans');
    } finally {
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });
});
