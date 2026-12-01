// Starts (and if needed initialises) the local embedded PostgreSQL cluster.
const EmbeddedPostgres = require('embedded-postgres').default;

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: './data/db',
    user: 'postgres',
    password: 'gymsaas',
    port: 5433,
    persistent: true,
    autoRehydrateSymlinks: true,
  });
  const fs = require('fs');
  if (!fs.existsSync('./data/db/PG_VERSION')) {
    console.log('initialising cluster (first run downloads postgres binaries)...');
    await pg.initialise();
  }
  await pg.start();
  const client = pg.getPgClient();
  await client.connect();
  const dbs = await client.query("SELECT datname FROM pg_database WHERE datname='gymsaas'");
  if (dbs.rowCount === 0) await pg.createDatabase('gymsaas');
  const v = await client.query('SELECT version()');
  console.log('DB UP:', v.rows[0].version);
  await client.end();
  // leave server running in background: detach
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
