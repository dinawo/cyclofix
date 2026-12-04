const express = require('express');
const users = require('../services/users');
const passwords = require('../services/passwords');
const resetCodes = require('../services/resetCodes');
const sessions = require('../services/sessions');
const config = require('../config');
const messages = require('../messages');
const { resetRequestLimiter, resetConfirmLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// --- Étape 1 : demander un code ---

router.get('/mot-de-passe-oublie', (req, res) => {
  res.render('mot-de-passe-oublie', { title: 'Mot de passe oublié', email: '', error: null });
});

router.post('/mot-de-passe-oublie', resetRequestLimiter, async (req, res) => {
  const email = users.normalizeEmail(req.body.email);
  if (!email) {
    return res.status(422).render('mot-de-passe-oublie', {
      title: 'Mot de passe oublié',
      email,
      error: 'Indiquez votre email.',
    });
  }

  // Q16 : même réponse que l'email ait un compte ou non.
  await resetCodes.createFor(email);
  req.session.resetEmail = email; // pour préremplir l'étape 2
  res.redirect('/mot-de-passe-oublie/code?message=code-cree');
});

// --- Étape 2 : taper le code et le nouveau mot de passe ---

router.get('/mot-de-passe-oublie/code', (req, res) => {
  res.render('mot-de-passe-oublie-code', {
    title: 'Saisir le code',
    email: req.session.resetEmail || '',
    errors: {},
    notice: messages.fromQuery(req),
  });
});

router.post('/mot-de-passe-oublie/code', resetConfirmLimiter, async (req, res) => {
  const email = users.normalizeEmail(req.body.email);
  const code = typeof req.body.code === 'string' ? req.body.code.replace(/\s/g, '') : '';
  const { newPassword, newPasswordConfirm } = req.body;
  const errors = {};

  // Le nouveau mot de passe est vérifié avant le code : une faute de frappe ne coûte pas un essai.
  const passwordError = passwords.validate(newPassword);
  if (passwordError) errors.newPassword = passwordError;
  else if (newPassword !== newPasswordConfirm) {
    errors.newPasswordConfirm = 'Les deux mots de passe ne sont pas identiques.';
  }

  const showErrors = (status) =>
    res.status(status).render('mot-de-passe-oublie-code', {
      title: 'Saisir le code',
      email,
      errors,
      notice: null,
    });

  if (Object.keys(errors).length > 0) return showErrors(422);

  const changed = await resetCodes.consume(email, code, await passwords.hash(newPassword));
  if (!changed) {
    // Q17 : code faux, trop vieux ou déjà utilisé, on ne dit pas lequel.
    errors.code = 'Code incorrect ou expiré. Vérifiez l’email et le code, ou demandez un nouveau code.';
    return showErrors(400);
  }

  // Q19 : pas de connexion automatique, retour à la page de connexion.
  // La session de ce navigateur est détruite elle aussi : si le client était connecté ici,
  // elle ne doit pas être réenregistrée après la fermeture de toutes ses connexions.
  await sessions.destroy(req);
  res.clearCookie(config.sessionCookieName);
  res.redirect('/connexion?message=mot-de-passe-change');
});

module.exports = router;
