const express = require('express');
const users = require('../services/users');
const passwords = require('../services/passwords');
const sessions = require('../services/sessions');
const messages = require('../messages');
const config = require('../config');
const { requireGuest, safeReturnTo } = require('../middleware/auth');
const { loginLimiter, signupLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');

// --- Inscription ---

router.get('/inscription', requireGuest, (req, res) => {
  res.render('inscription', { title: 'Créer un compte', values: {}, errors: {} });
});

router.post('/inscription', requireGuest, signupLimiter, async (req, res) => {
  const values = {
    firstName: text(req.body.firstName),
    lastName: text(req.body.lastName),
    email: users.normalizeEmail(req.body.email),
  };
  const { password, passwordConfirm } = req.body;
  const errors = {};

  if (!values.firstName) errors.firstName = 'Indiquez votre prénom.';
  else if (values.firstName.length > 100) errors.firstName = 'Prénom trop long (100 caractères au plus).';
  if (!values.lastName) errors.lastName = 'Indiquez votre nom.';
  else if (values.lastName.length > 100) errors.lastName = 'Nom trop long (100 caractères au plus).';
  if (!values.email) errors.email = 'Indiquez votre email.';
  else if (values.email.length > 254 || !EMAIL_FORMAT.test(values.email)) {
    errors.email = 'Cet email n’a pas la bonne forme (exemple : paul.martin@exemple.fr).';
  }
  const passwordError = passwords.validate(password);
  if (passwordError) errors.password = passwordError;
  else if (password !== passwordConfirm) {
    errors.passwordConfirm = 'Les deux mots de passe ne sont pas identiques.';
  }

  // Q2 : on réaffiche le formulaire avec ce qui a été saisi, sauf les mots de passe.
  const showErrors = (status) =>
    res.status(status).render('inscription', { title: 'Créer un compte', values, errors });

  if (Object.keys(errors).length > 0) return showErrors(422);

  const user = await users.create({ ...values, passwordHash: await passwords.hash(password) });
  if (!user) {
    // Q4 : seul endroit du site où l'on dit qu'un email a déjà un compte.
    errors.email = 'Un compte existe déjà avec cet email.';
    return showErrors(409);
  }

  // Q5 : le client arrive directement sur son espace, connecté.
  await sessions.logIn(req, user.id);
  res.redirect('/mon-compte');
});

// --- Connexion ---

router.get('/connexion', requireGuest, (req, res) => {
  res.render('connexion', {
    title: 'Se connecter',
    email: '',
    error: null,
    notice: messages.fromQuery(req),
  });
});

router.post('/connexion', requireGuest, loginLimiter, async (req, res) => {
  const email = users.normalizeEmail(req.body.email);
  const { password } = req.body;

  // Q7 : même message et même durée, que l'email ait un compte ou non.
  // Pour un email inconnu, on vérifie le mot de passe contre une empreinte factice.
  const user = await users.findByEmail(email);
  const passwordHash = user ? user.password_hash : await passwords.dummyHash();
  const passwordOk = await passwords.verify(passwordHash, password);

  if (!user || !passwordOk) {
    return res.status(401).render('connexion', {
      title: 'Se connecter',
      email,
      error: 'Email ou mot de passe incorrect.',
      notice: null,
    });
  }

  // Q8 : on revient à la page demandée avant la connexion, s'il y en avait une.
  const returnTo = safeReturnTo(req.session.returnTo);
  await sessions.logIn(req, user.id);
  res.redirect(returnTo || '/mon-compte');
});

// --- Déconnexion ---

router.post('/deconnexion', async (req, res) => {
  // Q12 : la session est supprimée de la base, le cookie est effacé.
  await sessions.destroy(req);
  res.clearCookie(config.sessionCookieName);
  res.redirect('/connexion?message=deconnecte');
});

module.exports = router;
