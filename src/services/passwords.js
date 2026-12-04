const argon2 = require('argon2');

const MIN_LENGTH = 10;
const MAX_LENGTH = 128;
const RULE = 'Le mot de passe doit contenir au moins 10 caractères, dont au moins un chiffre.';

// Renvoie un message d'erreur, ou null si le mot de passe respecte les règles (Q3).
function validate(password) {
  if (typeof password !== 'string' || password.length < MIN_LENGTH || !/\d/.test(password)) {
    return RULE;
  }
  if (password.length > MAX_LENGTH) {
    return `Le mot de passe ne peut pas dépasser ${MAX_LENGTH} caractères.`;
  }
  return null;
}

// Les mots de passe ne sont jamais rangés en clair : seulement leur empreinte Argon2id.
function hash(password) {
  return argon2.hash(password, { type: argon2.argon2id });
}

async function verify(passwordHash, password) {
  if (typeof password !== 'string' || password.length > MAX_LENGTH) return false;
  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    return false;
  }
}

// Empreinte factice : quand l'email est inconnu, on vérifie quand même un mot de passe,
// pour que la réponse mette le même temps que pour un vrai compte (Q7).
let dummyHashPromise;
function dummyHash() {
  if (!dummyHashPromise) dummyHashPromise = hash('mot-de-passe-factice-0');
  return dummyHashPromise;
}

module.exports = { validate, hash, verify, dummyHash, RULE };
