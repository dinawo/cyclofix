const express = require('express');
const users = require('../services/users');
const passwords = require('../services/passwords');
const sessions = require('../services/sessions');
const messages = require('../messages');
const { requireAuth } = require('../middleware/auth');
const { passwordChangeLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' });

// Q6 : l'espace client.
router.get('/mon-compte', requireAuth, (req, res) => {
  res.render('mon-compte', {
    title: 'Mon compte',
    createdAt: dateFormat.format(req.user.created_at),
    notice: messages.fromQuery(req),
  });
});

router.get('/mon-compte/mot-de-passe', requireAuth, (req, res) => {
  res.render('changer-mot-de-passe', { title: 'Changer mon mot de passe', errors: {} });
});

// Q13 : mot de passe actuel, puis le nouveau, deux fois.
router.post('/mon-compte/mot-de-passe', requireAuth, passwordChangeLimiter, async (req, res) => {
  const { currentPassword, newPassword, newPasswordConfirm } = req.body;
  const errors = {};

  if (!(await passwords.verify(req.user.password_hash, currentPassword))) {
    errors.currentPassword = 'Mot de passe actuel incorrect.';
  }
  const passwordError = passwords.validate(newPassword);
  if (passwordError) errors.newPassword = passwordError;
  else if (newPassword !== newPasswordConfirm) {
    errors.newPasswordConfirm = 'Les deux mots de passe ne sont pas identiques.';
  }

  if (Object.keys(errors).length > 0) {
    return res
      .status(errors.currentPassword ? 401 : 422)
      .render('changer-mot-de-passe', { title: 'Changer mon mot de passe', errors });
  }

  await users.updatePassword(req.user.id, await passwords.hash(newPassword));
  // Q14 : toutes les autres connexions du compte sont fermées, celle-ci reste ouverte.
  await sessions.destroyAllForUser(req.user.id, { exceptSid: req.sessionID });
  res.redirect('/mon-compte?message=mot-de-passe-modifie');
});

module.exports = router;
