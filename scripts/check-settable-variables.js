#!/usr/bin/env node
'use strict'

// A task's `restrictions.settableVariables.allowed` is a list the AGENT enforces: a
// variable the task sets and the list does not name is dropped, with only a warning in
// the build log. The task still succeeds, and the documented output variable is empty.
// #1391 was that: two output variables and one path were missing from their lists.
//
// For every task that has a list, this fails when
//   - a `tasks.setVariable(...)` in its src/ sets a name the list does not cover, or
//   - task.json documents an `outputVariables` entry the list does not cover, or
//   - a call's name cannot be read from the source and is not in DYNAMIC_NAMES.
//
// The list may end an entry in `*`, as the agent accepts it.
//
// Dependency-free (Node stdlib only) and read-only.

const fs = require('node:fs')
const path = require('node:path')
const { discoverTaskDirs } = require('./lib/task-dirs.js')

// Calls whose first argument is a variable. The value lists every name it can hold;
// each is checked like a literal. Key: `<task dir>/src/<file>:<argument>`.
const DYNAMIC_NAMES = {
  'Tasks/PublishKbArticle/PublishKbArticleV1/src/index.ts:variableName': ['kbArticleId', 'kbArticleNumber', 'kbWorkflowState'],
}

const CALL = /\bsetVariable\(\s*(?:'([^'\n]+)'|"([^"\n]+)"|`([^`\n]+)`|([^,)\n]+))/g

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    return entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts') ? [full] : []
  })
}

function withoutComments(source) {
  // Keeps a `//` that follows a colon, as in a URL literal.
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

/** `*` in a name stands for the part of a template literal that is only known at run time. */
function isCovered(name, allowed) {
  return allowed.some((entry) => {
    if (!entry.endsWith('*')) return entry.toLowerCase() === name.toLowerCase()
    return name.toLowerCase().startsWith(entry.slice(0, -1).toLowerCase())
  })
}

function checkTask(root, taskDir, dynamicNames = DYNAMIC_NAMES) {
  const problems = []
  const task = JSON.parse(fs.readFileSync(path.join(root, taskDir, 'task.json'), 'utf8'))
  const allowed = task.restrictions?.settableVariables?.allowed
  if (!Array.isArray(allowed)) return { problems, calls: 0 }

  for (const { name } of task.outputVariables ?? []) {
    if (!isCovered(name, allowed)) problems.push(`${taskDir}/task.json: output variable '${name}' is not in restrictions.settableVariables.allowed`)
  }

  let calls = 0
  for (const file of sourceFiles(path.join(root, taskDir, 'src'))) {
    const relative = path.relative(root, file).split(path.sep).join('/')
    for (const match of withoutComments(fs.readFileSync(file, 'utf8')).matchAll(CALL)) {
      calls++
      const [, single, double, template, expression] = match
      const literal = single ?? double ?? template?.replace(/\$\{[^}]*\}.*$/, '*')
      const names = literal ? [literal] : dynamicNames[`${relative}:${expression.trim()}`]
      if (!names) {
        problems.push(`${relative}: setVariable(${expression.trim()}, ...) has a name this check cannot read; add its possible values to DYNAMIC_NAMES`)
        continue
      }
      for (const name of names) {
        if (!isCovered(name, allowed)) problems.push(`${relative}: sets '${name}', which is not in ${taskDir}/task.json restrictions.settableVariables.allowed; the agent drops it`)
      }
    }
  }
  return { problems, calls }
}

function main(root = path.resolve(__dirname, '..')) {
  const results = discoverTaskDirs(root).map((dir) => checkTask(root, dir))
  const problems = results.flatMap((r) => r.problems)
  const calls = results.reduce((sum, r) => sum + r.calls, 0)
  // Finding no call at all means the pattern no longer matches the code.
  if (calls === 0) problems.push('no setVariable call was found under Tasks/*/*/src; this check verified nothing')
  for (const problem of problems) console.error(`ERROR: ${problem}`)
  if (problems.length === 0) console.log(`check-settable-variables: ${calls} setVariable call(s) in ${results.length} task(s) are covered.`)
  return problems.length === 0 ? 0 : 1
}

module.exports = { checkTask, isCovered, main }

if (require.main === module) process.exit(main(process.argv[2] ? path.resolve(process.argv[2]) : undefined))
