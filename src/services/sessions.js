const db = require('../db');

// Ouvre la session d'un client. L'identifiant de session est renouvelé à la connexion,
// pour qu'un identifiant connu avant la connexion ne serve à rien après.
function logIn(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.loggedInAt = Date.now();
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

// Supprime la session côté serveur : le cookie, même recopié, ne vaut plus rien (Q12).
function destroy(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => (err ? reject(err) : resolve()));
  });
}

// Repart sur une session vide (session trop vieille, compte disparu).
function reset(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

// Ferme toutes les connexions d'un compte, sauf éventuellement celle en cours (Q14, Q19).
async function destroyAllForUser(userId, { exceptSid = null, client = db } = {}) {
  await client.query(
    `DELETE FROM "session"
     WHERE sess->>'userId' = $1 AND ($2::text IS NULL OR sid <> $2)`,
    [String(userId), exceptSid]
  );
}

module.exports = { logIn, destroy, reset, destroyAllForUser };
