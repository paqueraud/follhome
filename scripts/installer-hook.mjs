// Branche les hooks Git du dépôt (.githooks/) à l'installation des dépendances.
// Sans effet hors d'un dépôt Git (par exemple en intégration continue sur une archive).
import { execFileSync } from 'node:child_process';

try {
  execFileSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', '.githooks']);
  console.log('Hooks Git branchés sur .githooks/ (garde-fou de confidentialité avant chaque commit).');
} catch {
  // Pas de dépôt Git : rien à faire.
}
