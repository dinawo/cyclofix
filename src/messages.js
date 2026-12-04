const config = require('./config');

// Messages affichés après une redirection : l'adresse ne porte qu'une clé (?message=deconnecte),
// le texte vient d'ici. On n'affiche jamais un texte venu de l'adresse.
const MESSAGES = {
  deconnecte: 'Vous êtes déconnecté.',
  'mot-de-passe-change': 'Mot de passe changé, connectez-vous.',
  'mot-de-passe-modifie': 'Votre mot de passe a été changé. Vos autres appareils ont été déconnectés.',
  'code-cree': `Si un compte existe avec cet email, un code a été créé. Appelez-nous au ${config.phone}.`,
};

function fromQuery(req) {
  const key = req.query.message;
  return typeof key === 'string' && Object.hasOwn(MESSAGES, key) ? MESSAGES[key] : null;
}

module.exports = { MESSAGES, fromQuery };
