const config = require('../config');
const users = require('../services/users');
const sessions = require('../services/sessions');

// Retrouve le client connecté à partir de la session et le met à disposition des routes
// (req.user) et des vues (currentUser).
async function loadUser(req, res, next) {
  res.locals.currentUser = null;
  const { userId, loggedInAt } = req.session;
  if (!userId) return next();

  // Q9 : deux heures après la connexion, il faut se reconnecter, même si le client est resté actif.
  const tooOld = !loggedInAt || Date.now() - loggedInAt > config.sessionDurationMs;
  const user = tooOld ? null : await users.findById(userId);
  if (!user) {
    await sessions.reset(req);
    return next();
  }

  req.user = user;
  res.locals.currentUser = user;
  // Les pages d'un client connecté ne restent pas dans le cache du navigateur
  // (ordinateur de la médiathèque, bouton « page précédente » après déconnexion).
  res.set('Cache-Control', 'no-store');
  next();
}

// Q8 : sans connexion, on va sur la page de connexion, puis on revient à la page voulue.
function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.method === 'GET') req.session.returnTo = req.originalUrl;
  res.redirect('/connexion');
}

// Pages réservées aux visiteurs non connectés (inscription, connexion).
function requireGuest(req, res, next) {
  if (req.user) return res.redirect('/mon-compte');
  next();
}

// N'accepte comme page de retour qu'un chemin de notre propre site.
function safeReturnTo(value) {
  if (typeof value !== 'string') return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  return value;
}

module.exports = { loadUser, requireAuth, requireGuest, safeReturnTo };
