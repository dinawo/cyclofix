// Toute la configuration vient de l'environnement (fichier .env en local).
// Aucun secret n'est écrit dans le code.
require('dotenv').config({ quiet: true });

function required(name, minLength = 1) {
  const value = process.env[name];
  if (!value || value.length < minLength) {
    throw new Error(
      `Configuration : la variable ${name} est absente ou trop courte ` +
        `(${minLength} caractères au minimum). Voir le fichier .env.example.`
    );
  }
  // Les valeurs de .env.example sont publiques : les garder laisserait tout le monde lire les codes.
  if (value.startsWith('remplacez-moi')) {
    throw new Error(
      `Configuration : la variable ${name} a encore sa valeur d’exemple. ` +
        'Lancez « npm run secret » et collez le résultat dans le fichier .env.'
    );
  }
  return value;
}

const env = process.env.NODE_ENV || 'development';

module.exports = {
  env,
  isProduction: env === 'production',
  isTest: env === 'test',
  port: Number(process.env.PORT) || 3000,
  databaseUrl: required('DATABASE_URL'),
  sessionSecret: required('SESSION_SECRET', 32),
  comptoirApiKey: required('COMPTOIR_API_KEY', 16),
  trustProxy: process.env.TRUST_PROXY === '1',

  // Règles métier fixées par le questionnaire.
  sessionDurationMs: 2 * 60 * 60 * 1000, // Q9 : connecté deux heures
  resetCodeDurationMs: 15 * 60 * 1000, // Q17 : code valable 15 minutes
  resetCodeMaxAttempts: 5, // choix de l'équipe, voir le README
  sessionCookieName: 'cyclofix.sid',
  phone: '03 84 00 00 00',
};
