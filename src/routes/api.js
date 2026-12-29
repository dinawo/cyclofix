const crypto = require('node:crypto');
const express = require('express');
const config = require('../config');
const users = require('../services/users');
const resetCodes = require('../services/resetCodes');
const { comptoirLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.use(comptoirLimiter);
router.use(express.json({ limit: '10kb' }));

// Q18 : sans la bonne clé du comptoir (en-tête X-Cle-Comptoir), l'outil refuse.
function requireComptoirKey(req, res, next) {
  const given = req.get('X-Cle-Comptoir') || '';
  // On compare les empreintes pour une comparaison à durée constante, quelle que soit la longueur.
  const digest = (value) => crypto.createHash('sha256').update(value).digest();
  if (!crypto.timingSafeEqual(digest(given), digest(config.comptoirApiKey))) {
    return res.status(401).json({ erreur: 'Clé du comptoir absente ou incorrecte.' });
  }
  next();
}

// L'outil de Karim : l'email du client donne le code en cours et son heure de fin.
router.post('/comptoir/code-reinitialisation', requireComptoirKey, async (req, res) => {
  const email = users.normalizeEmail(req.body && req.body.email);
  // PostgreSQL refuse le caractère nul dans un texte : un tel email est traité comme absent.
  if (!email || email.includes('\0')) {
    return res.status(400).json({ erreur: 'Indiquez l’email du client dans le champ « email ».' });
  }

  const found = await resetCodes.findActiveByEmail(email);
  if (!found) {
    return res.status(404).json({
      erreur:
        'Aucun code valable pour cet email. Le client doit d’abord cliquer sur « Mot de passe oublié » sur le site.',
    });
  }

  res.set('Cache-Control', 'no-store');
  res.json({
    email,
    code: found.code,
    expireA: found.expires_at.toISOString(),
    expireAHeureDeParis: new Intl.DateTimeFormat('fr-FR', {
      timeStyle: 'short',
      timeZone: 'Europe/Paris',
    }).format(found.expires_at),
  });
});

router.use((req, res) => res.status(404).json({ erreur: 'Adresse inconnue.' }));

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed' || err.status === 400) {
    return res.status(400).json({ erreur: 'Le corps de la requête doit être du JSON valide.' });
  }
  // Corps trop gros, encodage inconnu... : la faute n'est pas côté serveur.
  if (err.status > 400 && err.status < 500) {
    return res.status(err.status).json({ erreur: 'Le serveur n’a pas pu lire cette demande.' });
  }
  console.error(err);
  res.status(500).json({ erreur: 'Erreur du serveur.' });
});

module.exports = router;
