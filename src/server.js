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
    console.error('Vérifiez DATABASE_URL dans le fichier .env, puis lancez « bun run db:init ».');
    process.exit(1);
  }

  // Empreinte factice prête avant la première connexion : même durée de réponse dès le départ (Q7).
  await passwords.dummyHash();

  const server = app.listen(config.port, (err) => {
    // Express 5 appelle aussi cette fonction quand le port n'a pas pu être ouvert.
    if (err) {
      console.error(`Impossible d’ouvrir le port ${config.port} :`, err.message);
      console.error('S’il est déjà pris, changez PORT dans le fichier .env (par exemple PORT=3001).');
      process.exit(1);
    }
    console.log(`Cyclo’Fix est lancé : http://localhost:${config.port}`);
    console.log(`Documentation de l’API : http://localhost:${config.port}/api-docs`);
  });

  const stop = () => server.close(() => db.pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

start();
