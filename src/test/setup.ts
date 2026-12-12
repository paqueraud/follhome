import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Sans « globals » Vitest, Testing Library ne nettoie pas seul entre deux tests.
afterEach(() => cleanup());

// Délai des findBy… / waitFor : large, car la machine est chargée quand tous les tests tournent.
configure({ asyncUtilTimeout: 10_000 });
