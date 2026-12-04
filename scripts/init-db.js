// Crée les tables décrites dans sql/schema.sql. Sans danger si elles existent déjà.
const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/db');

async function main() {
  const schema = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
  await db.query(schema);
  console.log('Tables prêtes : users, password_reset_codes, session.');
}

main()
  .catch((err) => {
    console.error('Échec de la création des tables :', err.message);
    console.error('Vérifiez que PostgreSQL est lancé, que la base existe et que DATABASE_URL est juste.');
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
