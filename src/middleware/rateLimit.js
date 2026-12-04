const { rateLimit } = require('express-rate-limit');
const config = require('../config');

const MESSAGE = 'Trop de tentatives. Patientez un quart d’heure avant de réessayer.';

// Limite le nombre de tentatives par adresse IP sur 15 minutes, pour freiner
// ceux qui essaient des mots de passe ou des codes au hasard.
function limiter({ max, json = false, failuresOnly = false }) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: failuresOnly,
    skip: () => config.isTest,
    handler: (req, res) => {
      res.status(429);
      if (json) return res.json({ erreur: MESSAGE });
      res.render('erreur', { title: 'Trop de tentatives', message: MESSAGE });
    },
  });
}

module.exports = {
  loginLimiter: limiter({ max: 10, failuresOnly: true }),
  signupLimiter: limiter({ max: 20 }),
  passwordChangeLimiter: limiter({ max: 10, failuresOnly: true }),
  resetRequestLimiter: limiter({ max: 10 }),
  resetConfirmLimiter: limiter({ max: 10, failuresOnly: true }),
  comptoirLimiter: limiter({ max: 60, json: true }),
};
