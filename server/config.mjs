import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'

const { values } = parseArgs({ options: { workspace: { type: 'string' } } })
const args = ['--experimental-strip-types', fileURLToPath(new URL('./index.mjs', import.meta.url))]
if (values.workspace) args.push('--workspace', resolve(values.workspace))
console.log(
  JSON.stringify(
    { mcpServers: { 'lite-langgrapher': { command: realpathSync(process.execPath), args } } },
    null,
    2,
  ),
)
