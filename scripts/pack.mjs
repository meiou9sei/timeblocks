// Work Mac: `npm run pack` -> makes ../timeblocks.zip to carry to the other Mac.
// - fixes the lockfile's private-mirror links first (so the other Mac can install)
// - leaves out node_modules, dist and .git
import { execSync } from 'node:child_process'
import { basename, dirname, resolve } from 'node:path'
import { statSync } from 'node:fs'

const root = resolve(new URL('..', import.meta.url).pathname)
const parent = dirname(root), name = basename(root)
execSync('node scripts/fix-lockfile.mjs', { cwd: root, stdio: 'inherit' })
execSync(`rm -f timeblocks.zip && zip -rq timeblocks.zip "${name}" -x "*/node_modules/*" "*/dist/*" "*/.git/*" "*.DS_Store"`, { cwd: parent, stdio: 'inherit' })
const kb = Math.round(statSync(resolve(parent, 'timeblocks.zip')).size / 1024)
console.log(`\nCreated ${resolve(parent, 'timeblocks.zip')} (${kb} KB)`)
console.log(`Send it to the other Mac, then there:\n  unzip -o timeblocks.zip -d ~/Code && cd ~/Code/${name} && npm run release -- "what changed"`)
