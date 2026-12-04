// Ajoute deux comptes d'exemple pour essayer l'application (Q23).
// Leurs mots de passe sont écrits dans le README : ne pas lancer ce script chez l'hébergeur.
const db = require('../src/db');
const users = require('../src/services/users');
const passwords = require('../src/services/passwords');

const EXAMPLES = [
  { firstName: 'Paul', lastName: 'Martin', email: 'paul.martin@example.fr', password: 'velo-de-course-2026' },
  { firstName: 'Julie', lastName: 'Bernard', email: 'julie.bernard@example.fr', password: 'sonnette-rouge-42' },
];

async function main() {
  for (const { password, ...account } of EXAMPLES) {
    const created = await users.create({ ...account, passwordHash: await passwords.hash(password) });
    console.log(created ? `Compte créé : ${account.email}` : `Compte déjà présent : ${account.email}`);
  }
}

main()
  .catch((err) => {
    console.error('Échec de la création des comptes d’exemple :', err.message);
    console.error('Avez-vous lancé « npm run db:init » ?');
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
