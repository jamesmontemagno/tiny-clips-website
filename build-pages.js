import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const site = join(import.meta.dirname, '_site');
const publish = mkdtempSync(join(tmpdir(), 'tiny-clips-web-'));
try {
  execFileSync('dotnet', ['publish', 'mobile/web', '-c', 'Release', '-p:CompressionEnabled=false', '-o', publish], {
    cwd: join(import.meta.dirname, 'tiny-clips-mac'),
    stdio: 'inherit',
  });
  rmSync(site, { recursive: true, force: true });
  cpSync(join(import.meta.dirname, 'site'), site, { recursive: true });
  cpSync(join(publish, 'wwwroot'), join(site, 'web'), {
    recursive: true,
    // Shiny ships a sign-in callback, but the editor has no authentication flow.
    filter: (path) => basename(path) !== 'maui-auth-callback.html',
  });
  const home = join(site, 'index.html');
  const html = readFileSync(home, 'utf8');
  const slot = '<!-- web-editor-link -->';
  if (!html.includes(slot)) throw new Error('Missing web editor link slot in the homepage');
  writeFileSync(
    home,
    html.replace(
      slot,
      '<p class="hero-web"><a class="hero-alt-link" href="./web/">Try the web editor</a> to paste and mark up a screenshot without uploading it. Saved drafts update automatically in this browser.</p>'
    )
  );
} finally {
  rmSync(publish, { recursive: true });
}
