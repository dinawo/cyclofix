const config = require('./config');
const db = require('./db');
const app = require('./app');
const passwords = require('./services/passwords');

async function start() {
  // On vérifie tout de suite que la base répond et que les tables existent,
  // pour donner un message clair plutôt qu'une erreur à la première visite.
  try {
    await db.query('SELECT 1 FROM users LIMIT 1');
  } catch (err) {
    console.error('Impossible d’utiliser la base de données :', err.message);
    console.error('Vérifiez DATABASE_URL dans le fichier .env, puis lancez « npm run db:init ».');
    process.exit(1);
  }

  // Empreinte factice prête avant la première connexion : même durée de réponse dès le départ (Q7).
  await passwords.dummyHash();

  const server = app.listen(config.port, () => {
    console.log(`Cyclo’Fix est lancé : http://localhost:${config.port}`);
    console.log(`Documentation de l’API : http://localhost:${config.port}/api-docs`);
  });

  const stop = () => server.close(() => db.pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

start();
