// Pins and checks the vendored Swagger files (test/contract/swagger).
//   node scripts/contracts.mjs pin [WORKFLOW_DIR [IAM_DIR]]    copy the files and rewrite PIN.json
//   node scripts/contracts.mjs check [WORKFLOW_DIR [IAM_DIR]]  compare the sources with the pin and print what differs
// Defaults: WORKFLOW_SWAGGER_DIR else ../docs/workflow-swagger, and IAM_SWAGGER_DIR else ../docs/IAM_swagger.
// The services publish no version tag for these files, so the pin is the SHA-256 of each one. Read the
// diff before re-pinning.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'

const WORKFLOW = ['workflow-execution-service.yaml', 'workflow-definition-service.yaml', 'workflow-stream-gateway.yaml']
const IAM = ['iam-user-profile.yaml', 'iam-catalog-admin.yaml']
const ROOT = resolve(import.meta.dirname, '..')
const VENDOR = join(ROOT, 'test/contract/swagger')
const [mode = 'check', wfArg, iamArg] = process.argv.slice(2)
const sources = [
  [resolve(wfArg ?? process.env.WORKFLOW_SWAGGER_DIR ?? join(ROOT, '../docs/workflow-swagger')), WORKFLOW],
  [resolve(iamArg ?? process.env.IAM_SWAGGER_DIR ?? join(ROOT, '../docs/IAM_swagger')), IAM],
]
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

for (const [dir] of sources) {
  if (!existsSync(dir)) {
    console.error(`No Swagger folder at ${dir}. Pass the folders as arguments or set WORKFLOW_SWAGGER_DIR and IAM_SWAGGER_DIR.`)
    process.exit(2)
  }
}

const pinFile = join(VENDOR, 'PIN.json')
if (mode === 'pin') {
  const files = {}
  for (const [dir, names] of sources) {
    for (const f of names) {
      copyFileSync(join(dir, f), join(VENDOR, f))
      files[f] = sha(join(VENDOR, f))
    }
  }
  const pin = JSON.parse(readFileSync(pinFile, 'utf8'))
  writeFileSync(pinFile, `${JSON.stringify({ ...pin, pinnedOn: new Date().toISOString().slice(0, 10), files }, null, 2)}\n`)
  console.log(`Pinned ${Object.keys(files).length} files`)
} else {
  const pin = JSON.parse(readFileSync(pinFile, 'utf8'))
  let drift = 0
  for (const [dir, names] of sources) {
    for (const f of names) {
      if (sha(join(dir, f)) !== pin.files[f]) {
        drift++
        console.log(`DIFFERS  ${f}`)
      }
    }
  }
  console.log(drift === 0 ? 'The Swagger files match the pin.' : `${drift} file(s) differ from the pin: read the diff, update the adapters and fixtures, then re-pin.`)
  process.exit(drift === 0 ? 0 : 1)
}
