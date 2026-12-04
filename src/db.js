const { Pool } = require('pg');
const config = require('./config');

// Un seul pool de connexions PostgreSQL pour toute l'application.
const pool = new Pool({ connectionString: config.databaseUrl });

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
