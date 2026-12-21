// Publica una versión nueva de LoL Recorder en GitHub Releases.
//   npm run release            -> sube el último número (0.1.2 -> 0.1.3)
//   npm run release -- minor   -> 0.1.2 -> 0.2.0
// Pasos: verifica que no haya cambios sin commitear, sube la versión en package.json,
// arma el instalador, hace commit + tag vX.Y.Z + push y publica la release con el instalador
// y latest.yml (lo que lee el actualizador de la app). Usa la sesión de `gh`.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const run = (cmd, opts = {}) => execSync(cmd, { cwd: root, stdio: 'inherit', ...opts });
const out = (cmd) => execSync(cmd, { cwd: root, encoding: 'utf8' }).trim();

const bump = process.argv[2] || 'patch';
if (!['patch', 'minor', 'major'].includes(bump)) {
  console.error('Uso: npm run release [-- patch|minor|major]');
  process.exit(1);
}

if (out('git status --porcelain')) {
  console.error('Hay cambios sin commitear. Commitealos antes de publicar, así la versión coincide con el código.');
  process.exit(1);
}
if (out('git rev-parse --abbrev-ref HEAD') !== 'main') {
  console.error('Las versiones se publican desde main.');
  process.exit(1);
}

try {
  execSync('gh auth status', { stdio: 'ignore' });
} catch {
  console.error('No hay sesión de GitHub. Corré `gh auth login` primero.');
  process.exit(1);
}

run(`npm version ${bump} --no-git-tag-version`);
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const tag = `v${version}`;
console.log(`\nArmando LoL Recorder ${tag}\n`);

// 1. Armar el instalador sin publicar. Si falla, la versión vuelve a como estaba.
try {
  run('node scripts/prepare-ffmpeg.js');
  run('npx electron-builder --win nsis --publish never');
} catch {
  run('git checkout -- package.json package-lock.json');
  console.error('\nNo se publicó nada. Se restauró la versión anterior.');
  process.exit(1);
}

// 2. Guardar la versión en git: commit + tag + push (la release necesita el tag en GitHub)
run('git add package.json package-lock.json');
run(`git commit -m "Versión ${version}"`);
run(`git tag ${tag}`);
run('git push');
run(`git push origin ${tag}`);

// 3. Publicar. latest.yml es lo que leen las apps instaladas para saber que hay versión nueva.
const files = ['LoLRecorder-Setup.exe', 'LoLRecorder-Setup.exe.blockmap', 'latest.yml'].map((f) => `"dist/${f}"`).join(' ');
try {
  run(`gh release create ${tag} ${files} --title "LoL Recorder ${version}" --generate-notes --latest`);
} catch {
  console.error(`\nEl tag ${tag} ya está en GitHub pero la release no se creó. Reintentá con:`);
  console.error(`  gh release create ${tag} ${files} --title "LoL Recorder ${version}" --generate-notes --latest`);
  process.exit(1);
}
console.log(`\nListo: https://github.com/nicolasvillacorta/lol-recorder/releases/tag/v${version}`);
console.log('Las apps instaladas la van a ver en los próximos minutos.');
