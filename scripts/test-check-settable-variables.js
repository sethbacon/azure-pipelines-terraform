#!/usr/bin/env node
'use strict'

// Self-test for check-settable-variables.js: each case is a small repository with one
// task, and the real tree has to pass.

const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const script = path.join(__dirname, 'check-settable-variables.js')

function run(task, source) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'settable-variables-'))
  try {
    const dir = path.join(root, 'Tasks', 'Family', 'TaskV1')
    fs.mkdirSync(path.join(dir, 'src', 'nested'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'task.json'), JSON.stringify(task))
    fs.writeFileSync(path.join(dir, 'src', 'nested', 'index.ts'), source)
    const result = spawnSync(process.execPath, [script, root], { encoding: 'utf8' })
    return { status: result.status, output: result.stdout + result.stderr }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

const withList = (allowed, outputs = []) => ({
  outputVariables: outputs.map((name) => ({ name })),
  restrictions: { settableVariables: { allowed } },
})

const cases = [
  ['a covered literal passes', withList(['a']), "tasks.setVariable('a', x);", 0],
  ['a name in another case passes, as the agent compares it', withList(['PATH']), "tasks.setVariable('Path', x);", 0],
  ['a missing literal fails', withList(['a']), "tasks.setVariable('a', x);\ntasks.setVariable('b', x);", 1, /sets 'b'/],
  ['a missing literal in double quotes fails', withList(['a']), 'tasks.setVariable("b", x);', 1, /sets 'b'/],
  ['a name on the next line is read', withList(['a']), "tasks.setVariable(\n  'b',\n  x);", 1, /sets 'b'/],
  ['a template covered by a wildcard passes', withList(['OUT_*']), 'tasks.setVariable(`OUT_${key}`, x);', 0],
  ['a template needs a wildcard, not a longer name', withList(['OUT_a']), 'tasks.setVariable(`OUT_${key}`, x);', 1, /sets 'OUT_\*'/],
  ['a template outside the wildcard fails', withList(['OUT_*']), 'tasks.setVariable(`IN_${key}`, x);', 1, /sets 'IN_\*'/],
  ['a name held in a variable fails until it is listed', withList(['a']), 'tasks.setVariable(name, x);', 1, /cannot read/],
  ['a documented output the list misses fails', withList(['a'], ['a', 'b']), "tasks.setVariable('a', x);", 1, /output variable 'b'/],
  ['an empty list allows nothing', withList([]), "tasks.setVariable('a', x);", 1, /sets 'a'/],
  ['a commented-out call is not a call', withList(['a']), "tasks.setVariable('a', x);\n// tasks.setVariable('b', x);\n/* tasks.setVariable('c', x); */", 0],
  ['finding no call at all fails', withList(['a']), 'export {};', 1, /verified nothing/],
]

let failed = 0
for (const [name, task, source, status, message] of cases) {
  const result = run(task, source)
  try {
    assert.strictEqual(result.status, status, result.output)
    if (message) assert.match(result.output, message)
    console.log(`PASS: ${name}`)
  } catch (error) {
    failed++
    console.error(`FAIL: ${name}\n${error.message}`)
  }
}

const real = spawnSync(process.execPath, [script], { encoding: 'utf8' })
if (real.status !== 0) {
  failed++
  console.error(`FAIL: the real tree passes\n${real.stdout}${real.stderr}`)
} else {
  console.log('PASS: the real tree passes')
}

process.exit(failed === 0 ? 0 : 1)
