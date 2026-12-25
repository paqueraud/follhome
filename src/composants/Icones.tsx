// Icônes en SVG, sans dépendance. Décoratives par défaut (aria-hidden).
import type { ReactNode, SVGProps } from 'react';

type Props = SVGProps<SVGSVGElement> & { titre?: string };

function Base({ titre, children, ...props }: Props & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1.25em"
      height="1.25em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={titre ? undefined : true}
      role={titre ? 'img' : undefined}
      {...props}
    >
      {titre && <title>{titre}</title>}
      {children}
    </svg>
  );
}

export const IconeAccueil = (p: Props) => (
  <Base {...p}>
    <path d="M3 11l9-8 9 8" />
    <path d="M5 10v10h14V10" />
  </Base>
);
export const IconeCalendrier = (p: Props) => (
  <Base {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Base>
);
export const IconeDrapeau = (p: Props) => (
  <Base {...p}>
    <path d="M5 21V4" />
    <path d="M5 4h11l-2 4 2 4H5" />
  </Base>
);
export const IconeListe = (p: Props) => (
  <Base {...p}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" />
  </Base>
);
export const IconePlus = (p: Props) => (
  <Base {...p}>
    <circle cx="5" cy="12" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="19" cy="12" r="1.5" />
  </Base>
);
export const IconeBouclier = (p: Props) => (
  <Base {...p}>
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
  </Base>
);
export const IconeEuro = (p: Props) => (
  <Base {...p}>
    <path d="M17 6a7 7 0 1 0 0 12" />
    <path d="M4 10h9M4 14h9" />
  </Base>
);
export const IconeOutils = (p: Props) => (
  <Base {...p}>
    <path d="M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 0-2-2z" />
  </Base>
);
export const IconeAmpoule = (p: Props) => (
  <Base {...p}>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" />
  </Base>
);
export const IconeLoupe = (p: Props) => (
  <Base {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </Base>
);
export const IconeReglages = (p: Props) => (
  <Base {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" />
  </Base>
);
export const IconeAlerte = (p: Props) => (
  <Base {...p}>
    <path d="M12 3l10 18H2z" />
    <path d="M12 10v4M12 17.5v.5" />
  </Base>
);
export const IconeHorloge = (p: Props) => (
  <Base {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Base>
);
export const IconeCoche = (p: Props) => (
  <Base {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12l3 3 5-6" />
  </Base>
);
export const IconeChevron = (p: Props) => (
  <Base {...p}>
    <path d="M9 6l6 6-6 6" />
  </Base>
);
export const IconePoint = (p: Props) => (
  <Base {...p}>
    <circle cx="12" cy="12" r="4" fill="currentColor" />
  </Base>
);
export const IconeFrise = (p: Props) => (
  <Base {...p}>
    <path d="M6 3v18" />
    <circle cx="6" cy="6" r="2" fill="currentColor" />
    <circle cx="6" cy="13" r="2" />
    <path d="M11 6h9M11 13h7M11 19h5" />
  </Base>
);
export const IconeAjout = (p: Props) => (
  <Base {...p}>
    <path d="M12 5v14M5 12h14" />
  </Base>
);
export const IconePhoto = (p: Props) => (
  <Base {...p}>
    <rect x="3" y="5" width="18" height="15" rx="2" />
    <circle cx="9" cy="11" r="2" />
    <path d="M21 17l-5-5-8 8" />
  </Base>
);
export const IconeCube = (p: Props) => (
  <Base {...p}>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
    <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
  </Base>
);
/** Document (PDF). */
export const IconeDocument = (p: Props) => (
  <Base {...p}>
    <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
    <path d="M14 3v5h5M8.5 13h7M8.5 17h5" />
  </Base>
);
/** Dossier (rubrique créée dans Google Drive). */
export const IconeDossier = (p: Props) => (
  <Base {...p}>
    <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
  </Base>
);
export const IconeSignature = (p: Props) => (
  <Base {...p}>
    <path d="M14.5 4.5l5 5L9 20H4v-5z" />
    <path d="M12.5 6.5l5 5" />
  </Base>
);
export const IconeBanque = (p: Props) => (
  <Base {...p}>
    <path d="M3 9l9-5 9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20h18" />
  </Base>
);

export const IconeVideo = (p: Props) => (
  <Base {...p}>
    <rect x="2" y="6" width="14" height="12" rx="2" />
    <path d="M16 10l6-3v10l-6-3z" />
  </Base>
);

export const IconeMicro = (p: Props) => (
  <Base {...p}>
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0" />
    <path d="M12 18v4" />
  </Base>
);

export const IconePanorama = (p: Props) => (
  <Base {...p}>
    <path d="M2 6c6.5 2 13.5 2 20 0v12c-6.5-2-13.5-2-20 0z" />
    <path d="M6 15l3-3 3 3 2-2 4 4" />
  </Base>
);

export const IconeCrayon = (p: Props) => (
  <Base {...p}>
    <path d="M4 20l4-1 11-11-3-3L5 16z" />
    <path d="M14 6l3 3" />
  </Base>
);

export const IconeNuage = (p: Props) => (
  <Base {...p}>
    <path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z" />
    <path d="M12 11v6M9.5 14.5L12 17l2.5-2.5" />
  </Base>
);
