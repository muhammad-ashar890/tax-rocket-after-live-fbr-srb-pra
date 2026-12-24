/** Prepare only the disposable PRA regression database. Prisma CLI uses DIRECT_URL too. */
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const raw = process.env.PRA_TEST_DATABASE_URL;
if (!raw) throw Error('Set PRA_TEST_DATABASE_URL for the isolated regression database.');
const db = new URL(raw);
if (db.protocol !== 'postgresql:' || db.hostname !== '127.0.0.1' || db.port !== '55432' ||
    db.pathname !== '/pra_regression' || db.search || db.hash) {
  throw Error('Only the isolated 127.0.0.1:55432/pra_regression database without overrides is supported.');
}
const fs = require('node:fs');
const schema = fs.readFileSync(path.resolve(__dirname, '../prisma/schema.prisma'), 'utf8');
const isolated = schema.replace(/env\("(?:DIRECT_URL|DATABASE_URL)"\)/g, 'env("PRA_TEST_DATABASE_URL")');
if (isolated.match(/env\("PRA_TEST_DATABASE_URL"\)/g)?.length !== 2) throw Error('Review Prisma datasource configuration.');
const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pra-schema-'));
const file = path.join(tmp, 'schema.prisma');
try {
  fs.writeFileSync(file, isolated);
  const result = spawnSync(process.execPath, [
    path.resolve(__dirname, '../node_modules/prisma/build/index.js'), 'db', 'push', '--skip-generate', '--schema', file
  ], {
    cwd: tmp,
    env: {...process.env, DATABASE_URL: db.href, DIRECT_URL: db.href, PRA_TEST_DATABASE_URL: db.href},
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  fs.unlinkSync(file);
  fs.rmdirSync(tmp);
}
