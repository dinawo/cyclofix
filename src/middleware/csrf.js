const crypto = require('node:crypto');

// Protection CSRF : chaque formulaire porte un jeton caché, rangé aussi dans la session.
// Un autre site ne peut pas le deviner, donc ne peut pas envoyer un formulaire à la place du client.
function csrf(req, res, next) {
  // Dans les vues : <input type="hidden" name="_csrf" value="<%= csrfToken() %>">
  res.locals.csrfToken = () => {
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    return req.session.csrfToken;
  };

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const expected = req.session.csrfToken;
  const given = req.body && req.body._csrf;
  if (typeof expected === 'string' && typeof given === 'string' && sameToken(expected, given)) {
    return next();
  }

  // Clic sur « Se déconnecter » alors que la session a déjà expiré : le client est bien déconnecté.
  if (req.path === '/deconnexion' && !req.session.userId) {
    return res.redirect('/connexion?message=deconnecte');
  }

  res.status(403).render('erreur', {
    title: 'Formulaire expiré',
    message: 'Ce formulaire a expiré. Revenez à la page précédente, rechargez-la et réessayez.',
  });
}

function sameToken(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

module.exports = csrf;
