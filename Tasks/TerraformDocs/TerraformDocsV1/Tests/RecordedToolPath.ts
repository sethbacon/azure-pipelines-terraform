import ma = require('azure-pipelines-task-lib/mock-answer');
import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');
import os = require('os');
import fs = require('fs');

// Another terraform-docs is first on PATH; only the recorded one has an answer (#1393).
const tp = path.join(__dirname, '..', 'src', 'index.js');
const tr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(tp);

const recorded = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tdocs-recorded-')), 'terraform-docs');
fs.writeFileSync(recorded, '');
process.env.TERRAFORMDOCSLOCATION = recorded;
process.on('exit', () => fs.rmSync(path.dirname(recorded), { recursive: true, force: true }));

tr.setInput('formatter', 'markdown-table');
tr.setInput('modulePath', '.');

const a: ma.TaskLibAnswers = {
  which: { 'terraform-docs': '/elsewhere/terraform-docs' },
  checkPath: { '/elsewhere/terraform-docs': true },
  exec: {
    [`${recorded} markdown table -- .`]: { code: 0, stdout: 'ok' }
  }
};

tr.setAnswers(a);
tr.run();
