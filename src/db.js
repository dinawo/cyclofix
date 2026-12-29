const { Pool } = require('pg');
const config = require('./config');

// Un seul pool de connexions PostgreSQL pour toute l'application.
const pool = new Pool({ connectionString: config.databaseUrl });

// Si PostgreSQL redémarre, les connexions en attente sont coupées. Sans cette écoute, le serveur s'arrêterait
// et tout le site avec lui ; ici on le note, et une nouvelle connexion s'ouvre à la requête suivante.
pool.on('error', (err) => console.error('Connexion à la base perdue :', err.message));

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
