// Only ship the browser files. In particular, the Pages _redirects file
// would send API requests away from the combined Worker.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const path of ['index.html', 'css', 'js', 'data']) {
  cpSync(path, 'dist/' + path, { recursive: true });
}
