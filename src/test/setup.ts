import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Sans « globals » Vitest, Testing Library ne nettoie pas seul entre deux tests.
afterEach(() => cleanup());
