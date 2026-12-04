// Les tests tournent sur une base à part, vidée avant chaque test.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://localhost:5432/cyclofix_test';
process.env.SESSION_SECRET = 'secret-de-test-secret-de-test-secret-de-test';
process.env.COMPTOIR_API_KEY = 'cle-comptoir-de-test';

const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const db = require('../src/db');
const app = require('../src/app');

const COMPTOIR_KEY = process.env.COMPTOIR_API_KEY;

async function resetDatabase() {
  await db.query(fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8'));
  await db.query('TRUNCATE users, password_reset_codes, "session" RESTART IDENTITY CASCADE');
}

// Un « navigateur » : il garde ses cookies d'une requête à l'autre.
function browser() {
  return request.agent(app);
}

// Lit le jeton anti-CSRF dans le formulaire d'une page.
async function csrfFrom(agent, page) {
  const res = await agent.get(page);
  const match = res.text.match(/name="_csrf" value="([^"]+)"/);
  if (!match) throw new Error(`Pas de jeton CSRF sur ${page} (statut ${res.status})`);
  return match[1];
}

// Envoie un formulaire comme le ferait le navigateur, jeton compris.
async function submit(agent, page, fields, { tokenPage = page } = {}) {
  const _csrf = await csrfFrom(agent, tokenPage);
  return agent.post(page).type('form').send({ _csrf, ...fields });
}

const PAUL = {
  firstName: 'Paul',
  lastName: 'Martin',
  email: 'paul.martin@example.fr',
  password: 'velo-de-course-2026',
};

function signUp(agent, overrides = {}) {
  const account = { ...PAUL, ...overrides };
  return submit(agent, '/inscription', { passwordConfirm: account.password, ...account });
}

function logIn(agent, email = PAUL.email, password = PAUL.password) {
  return submit(agent, '/connexion', { email, password });
}

function comptoirCode(email, key = COMPTOIR_KEY) {
  const req = request(app).post('/api/comptoir/code-reinitialisation').send({ email });
  return key ? req.set('X-Cle-Comptoir', key) : req;
}

module.exports = { app, db, request, resetDatabase, browser, csrfFrom, submit, signUp, logIn, comptoirCode, PAUL };
