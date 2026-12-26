const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { isSourcePath, verifyExample } = require('../scripts/package-source')

test('the source allowlist includes build inputs, shared support and documentation', () => {
  for (const file of [
    '.gitignore', 'LICENSE', 'README.md', 'backend/.env.example', 'backend/package-lock.json', 'backend/db.js',
    'backend/test/reply-quality.test.js', 'backend/scripts/package-source.js', 'frontend/vite.config.mjs',
    'frontend/src/views/About.vue', 'frontend/src/assets/variables.less', 'frontend/public/images/post/coast.webp',
    'frontend/package.json', 'shared/support.mjs', 'shared/capsule.mjs', 'backend/services/capsuleItems.js',
    'docs/reply-review.md', 'docs/tech-overview.html', 'docs/screenshots/write.png',
    'backend/scripts/benchmark.js', 'backend/scripts/browser-smoke.js', 'backend/scripts/isolated-app.js',
    'backend/scripts/verify-backup.js', 'backend/test/backup.test.js', 'docs/performance.md'
  ]) assert.equal(isSourcePath(file), true, file)
})

test('local databases, secrets, archives, build results and debug files stay out even if tracked', () => {
  for (const file of [
    '.env', 'backend/.env', 'backend/.env.local', 'backend/.env.production', 'backend/services/.env.example',
    'backend/services/config.env.js', 'backend/data.sqlite', 'backend/data.sqlite-wal', 'backend/data.sqlite-shm',
    'backend/services/data.sqlite3.js', 'frontend/src/data.db-journal.js', 'frontend/src/data.sqlite-WAL.js',
    'frontend/src/node_modules/pkg/main.js', 'frontend/src/DiSt/app.js', 'frontend/public/backups/snapshot.jpg',
    'frontend/public/uploads/avatar.jpg', 'frontend/public/clip.mp3', 'backend/logs/errors.log',
    'backend/scripts/token.pem.js', 'backend/check_db.js', 'docs/local-preview.html', 'docs/AUDIT-REPORT.md',
    'frontend/src/../../other.js', 'frontend/src/a\\b.js', 'frontend/src/a:b.js', 'frontend/src/.git/config.js',
    'frontend/public/copy.zip.png', 'artifacts/old.zip', 'frontend/src/foo.js\n', 'backend/services/private.json'
  ]) assert.equal(isSourcePath(file), false, file)
})

test('packaging checks the tracked example values and never prints an offending value', () => {
  const example = fs.readFileSync(path.resolve(__dirname, '../.env.example'), 'utf8')
  assert.doesNotThrow(() => verifyExample(example))
  for (const key of ['DEEPSEEK_API_KEY', 'SILICONFLOW_API_KEY', 'ADMIN_PASSWORD', 'JWT_SECRET', 'CUSTOM_KEY',
    'AI_DAILY_USER_LIMIT', 'AI_DAILY_GLOBAL_LIMIT']) {
    assert.throws(() => verifyExample(example + '\n' + key + '=sensitive-test-value'), error =>
      error.message.includes('.env.example') && !error.message.includes('sensitive-test-value'))
  }
})
