const db = require('../db');

const COLUMNS = 'id, first_name, last_name, email, password_hash, created_at';

// Q1 : Paul.Martin@... et paul.martin@... sont le même compte.
function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

async function findByEmail(email) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE email = $1`, [
    normalizeEmail(email),
  ]);
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

// Renvoie le compte créé, ou null si l'email a déjà un compte.
async function create({ firstName, lastName, email, passwordHash }) {
  try {
    const { rows } = await db.query(
      `INSERT INTO users (first_name, last_name, email, password_hash)
       VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [firstName, lastName, normalizeEmail(email), passwordHash]
    );
    return rows[0];
  } catch (err) {
    if (err.code === '23505') return null; // contrainte UNIQUE sur l'email
    throw err;
  }
}

async function updatePassword(id, passwordHash, client = db) {
  await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, id]);
}

module.exports = { normalizeEmail, findByEmail, findById, create, updatePassword };
