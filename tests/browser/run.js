// Runs every browser test and fails if any of them does: node tests/browser/run.js
const { spawnSync } = require('child_process');
const path = require('path');
const suites = ['money', 'student', 'quick', 'plan', 'setup', 'recap', 'offline', 'lock', 'lang', 'hard', 'layout', 'tabs', 'scanner', 'backup', 'sync', 'interactions', 'explore', 'offline-shell'];
const failed = suites.filter(name => {
    console.log(`\n=== ${name}`);
    return spawnSync(process.execPath, [path.join(__dirname, `${name}.js`)], { stdio: 'inherit', timeout: 300000 }).status !== 0;
});
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : '\nAll browser suites passed.');
process.exitCode = failed.length ? 1 : 0;
