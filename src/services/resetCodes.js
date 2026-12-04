const crypto = require('node:crypto');
const db = require('../db');
const config = require('../config');
const users = require('./users');
const sessions = require('./sessions');

function generateCode() {
  // Tirage par le générateur cryptographique, de 000000 à 999999.
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

function sameCode(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// Fabrique un code pour l'email donné, s'il a un compte. Un nouveau code remplace l'ancien (Q17).
// Ne renvoie rien : l'appelant n'a pas à savoir si le compte existe (Q16).
async function createFor(email) {
  const code = generateCode();
  const expiresAt = new Date(Date.now() + config.resetCodeDurationMs);
  await db.query(
    `INSERT INTO password_reset_codes (user_id, code, expires_at)
     SELECT id, $2, $3 FROM users WHERE email = $1
     ON CONFLICT (user_id) DO UPDATE
       SET code = EXCLUDED.code, expires_at = EXCLUDED.expires_at,
           failed_attempts = 0, created_at = now()`,
    [users.normalizeEmail(email), code, expiresAt]
  );
}

// Pour l'outil du comptoir : le code encore valable d'un email, ou null.
async function findActiveByEmail(email) {
  const { rows } = await db.query(
    `SELECT r.code, r.expires_at
     FROM password_reset_codes r JOIN users u ON u.id = r.user_id
     WHERE u.email = $1 AND r.expires_at > now()`,
    [users.normalizeEmail(email)]
  );
  return rows[0] || null;
}

// Change le mot de passe si le code est bon. Renvoie true ou false, sans dire pourquoi
// (code faux, trop vieux, déjà utilisé ou email inconnu : même réponse, Q17).
// Tout se fait dans une transaction, avec la ligne verrouillée : un code ne sert qu'une fois.
async function consume(email, code, newPasswordHash) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT r.user_id, r.code, r.expires_at
       FROM password_reset_codes r JOIN users u ON u.id = r.user_id
       WHERE u.email = $1
       FOR UPDATE OF r`,
      [users.normalizeEmail(email)]
    );
    const row = rows[0];
    let ok = false;

    if (!row) {
      // Rien à faire : pas de compte, ou pas de code en cours.
    } else if (row.expires_at <= new Date()) {
      await deleteCode(client, row.user_id);
    } else if (!sameCode(row.code, code)) {
      // Après trop d'essais faux, le code est détruit : il faut en redemander un.
      const { rows: updated } = await client.query(
        `UPDATE password_reset_codes SET failed_attempts = failed_attempts + 1
         WHERE user_id = $1 RETURNING failed_attempts`,
        [row.user_id]
      );
      if (updated[0].failed_attempts >= config.resetCodeMaxAttempts) {
        await deleteCode(client, row.user_id);
      }
    } else {
      await deleteCode(client, row.user_id);
      await users.updatePassword(row.user_id, newPasswordHash, client);
      await sessions.destroyAllForUser(row.user_id, { client });
      ok = true;
    }

    await client.query('COMMIT');
    return ok;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function deleteCode(client, userId) {
  return client.query('DELETE FROM password_reset_codes WHERE user_id = $1', [userId]);
}

module.exports = { createFor, findActiveByEmail, consume };
