// Description OpenAPI de toutes les adresses du serveur, affichée par Swagger sur /api-docs (Q21).
const config = require('./config');

const html = (description) => ({ description, content: { 'text/html': { schema: { type: 'string' } } } });
const redirect = (description) => ({
  description,
  headers: { Location: { schema: { type: 'string' }, description: 'Adresse de la page suivante' } },
});
const csrfField = {
  type: 'string',
  description: 'Jeton anti-CSRF, lu dans le champ caché du formulaire de la page.',
};
const form = (properties, required) => ({
  required: true,
  content: {
    'application/x-www-form-urlencoded': {
      schema: { type: 'object', required: ['_csrf', ...required], properties: { _csrf: csrfField, ...properties } },
    },
  },
});
const password = (description) => ({ type: 'string', format: 'password', description });
const newPasswordRule = 'Au moins 10 caractères, dont au moins un chiffre (128 au plus).';
const csrfError = html('Jeton anti-CSRF absent ou faux : page « Formulaire expiré ».');
const tooMany = html('Trop de tentatives depuis cette adresse IP en 15 minutes.');
const messageParam = (values) => ({
  name: 'message',
  in: 'query',
  required: false,
  schema: { type: 'string', enum: values },
  description: 'Clé du message de confirmation à afficher.',
});
const erreurJson = (description, exemple) => ({
  description,
  content: {
    'application/json': { schema: { $ref: '#/components/schemas/Erreur' }, example: { erreur: exemple } },
  },
});

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'Cyclo’Fix · Espace client',
    version: '1.0.0',
    description: [
      'Toutes les adresses du serveur Cyclo’Fix.',
      '',
      '**Karim, pour lire le code d’un client :** cliquez sur « Authorize », collez la clé du comptoir, ' +
        'puis ouvrez « Comptoir », « Try it out », tapez l’email du client et cliquez sur « Execute ».',
      '',
      'Les adresses des groupes « Pages », « Compte » et « Mot de passe oublié » renvoient des pages HTML ' +
        'et servent au navigateur des clients. Leurs formulaires portent un jeton anti-CSRF (champ `_csrf`) ' +
        'lié à la session : ils sont décrits ici pour l’équipe suivante, mais ne s’essaient pas depuis cette page.',
    ].join('\n'),
  },
  tags: [
    { name: 'Comptoir', description: 'Outil de Karim, protégé par la clé du comptoir' },
    { name: 'Pages', description: 'Accueil' },
    { name: 'Compte', description: 'Inscription, connexion, déconnexion, espace client' },
    { name: 'Mot de passe oublié', description: 'Demander un code, puis le saisir' },
  ],
  components: {
    securitySchemes: {
      cleComptoir: {
        type: 'apiKey',
        in: 'header',
        name: 'X-Cle-Comptoir',
        description: 'Clé du comptoir (variable COMPTOIR_API_KEY de la configuration du serveur).',
      },
      session: {
        type: 'apiKey',
        in: 'cookie',
        name: config.sessionCookieName,
        description: 'Cookie de session posé à la connexion, valable deux heures.',
      },
    },
    schemas: {
      Erreur: {
        type: 'object',
        required: ['erreur'],
        properties: { erreur: { type: 'string', description: 'Explication en français' } },
      },
      CodeReinitialisation: {
        type: 'object',
        required: ['email', 'code', 'expireA', 'expireAHeureDeParis'],
        properties: {
          email: { type: 'string', format: 'email', example: 'paul.martin@example.fr' },
          code: { type: 'string', pattern: '^[0-9]{6}$', example: '048213', description: 'Code à lire au client' },
          expireA: {
            type: 'string',
            format: 'date-time',
            example: '2026-12-18T10:15:00.000Z',
            description: 'Heure de fin du code (UTC)',
          },
          expireAHeureDeParis: { type: 'string', example: '11:15', description: 'La même heure, à Belfort' },
        },
      },
    },
  },
  paths: {
    '/api/comptoir/code-reinitialisation': {
      post: {
        tags: ['Comptoir'],
        summary: 'Lire le code « mot de passe oublié » d’un client',
        description:
          'Le client a d’abord demandé un code sur le site, puis il appelle l’atelier. ' +
          'Cette adresse donne le code en cours pour son email et son heure de fin. ' +
          'Elle ne crée pas de code et ne change aucun mot de passe.',
        security: [{ cleComptoir: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: { email: { type: 'string', format: 'email', example: 'paul.martin@example.fr' } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Le code en cours',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/CodeReinitialisation' } } },
          },
          400: erreurJson('Email absent ou corps illisible', 'Indiquez l’email du client dans le champ « email ».'),
          401: erreurJson('Clé absente ou incorrecte', 'Clé du comptoir absente ou incorrecte.'),
          404: erreurJson(
            'Pas de code valable pour cet email (aucun compte, aucun code demandé, code expiré ou déjà utilisé)',
            'Aucun code valable pour cet email. Le client doit d’abord cliquer sur « Mot de passe oublié » sur le site.'
          ),
          413: erreurJson('Corps de plus de 10 ko', 'Le serveur n’a pas pu lire cette demande.'),
          429: erreurJson('Trop de demandes en 15 minutes', 'Trop de tentatives. Patientez un quart d’heure avant de réessayer.'),
        },
      },
    },

    '/': {
      get: { tags: ['Pages'], summary: 'Page d’accueil', responses: { 200: html('Page d’accueil') } },
    },

    '/inscription': {
      get: {
        tags: ['Compte'],
        summary: 'Formulaire de création de compte',
        responses: { 200: html('Le formulaire'), 302: redirect('Déjà connecté : vers /mon-compte') },
      },
      post: {
        tags: ['Compte'],
        summary: 'Créer un compte',
        description: 'Crée le compte et connecte le client. L’email est rangé en minuscules.',
        requestBody: form(
          {
            firstName: { type: 'string', maxLength: 100, description: 'Prénom' },
            lastName: { type: 'string', maxLength: 100, description: 'Nom' },
            email: { type: 'string', format: 'email', maxLength: 254 },
            password: password(newPasswordRule),
            passwordConfirm: password('Le même mot de passe, une seconde fois'),
          },
          ['firstName', 'lastName', 'email', 'password', 'passwordConfirm']
        ),
        responses: {
          302: redirect('Compte créé, client connecté : vers /mon-compte'),
          403: csrfError,
          409: html('« Un compte existe déjà avec cet email. » Le formulaire revient prérempli.'),
          422: html('Champ manquant ou invalide : le formulaire revient prérempli (sauf les mots de passe), avec les erreurs.'),
          429: tooMany,
        },
      },
    },

    '/connexion': {
      get: {
        tags: ['Compte'],
        summary: 'Formulaire de connexion',
        parameters: [messageParam(['deconnecte', 'mot-de-passe-change'])],
        responses: { 200: html('Le formulaire'), 302: redirect('Déjà connecté : vers /mon-compte') },
      },
      post: {
        tags: ['Compte'],
        summary: 'Se connecter',
        description:
          'Ouvre une session de deux heures, rangée dans PostgreSQL. ' +
          'La réponse est la même, et met le même temps, que l’email ait un compte ou non.',
        requestBody: form(
          { email: { type: 'string', format: 'email' }, password: password('Mot de passe du compte') },
          ['email', 'password']
        ),
        responses: {
          302: redirect('Connecté : vers la page demandée avant la connexion, sinon /mon-compte'),
          401: html('« Email ou mot de passe incorrect. »'),
          403: csrfError,
          429: tooMany,
        },
      },
    },

    '/deconnexion': {
      post: {
        tags: ['Compte'],
        summary: 'Se déconnecter',
        description: 'Supprime la session dans la base et efface le cookie.',
        security: [{ session: [] }],
        requestBody: form({}, []),
        responses: { 302: redirect('Vers /connexion?message=deconnecte'), 403: csrfError },
      },
    },

    '/mon-compte': {
      get: {
        tags: ['Compte'],
        summary: 'Espace client',
        description: 'Prénom, nom, email et date de création du compte.',
        security: [{ session: [] }],
        parameters: [messageParam(['mot-de-passe-modifie'])],
        responses: { 200: html('L’espace client'), 302: redirect('Non connecté : vers /connexion') },
      },
    },

    '/mon-compte/mot-de-passe': {
      get: {
        tags: ['Compte'],
        summary: 'Formulaire de changement de mot de passe',
        security: [{ session: [] }],
        responses: { 200: html('Le formulaire'), 302: redirect('Non connecté : vers /connexion') },
      },
      post: {
        tags: ['Compte'],
        summary: 'Changer son mot de passe',
        description: 'Ferme toutes les autres sessions du compte ; la session en cours reste ouverte.',
        security: [{ session: [] }],
        requestBody: form(
          {
            currentPassword: password('Mot de passe actuel'),
            newPassword: password(newPasswordRule),
            newPasswordConfirm: password('Le nouveau mot de passe, une seconde fois'),
          },
          ['currentPassword', 'newPassword', 'newPasswordConfirm']
        ),
        responses: {
          302: redirect('Changé : vers /mon-compte?message=mot-de-passe-modifie. Non connecté : vers /connexion'),
          401: html('« Mot de passe actuel incorrect. »'),
          403: csrfError,
          422: html('Nouveau mot de passe invalide ou confirmation différente'),
          429: tooMany,
        },
      },
    },

    '/mot-de-passe-oublie': {
      get: {
        tags: ['Mot de passe oublié'],
        summary: 'Formulaire de demande de code',
        responses: { 200: html('Le formulaire') },
      },
      post: {
        tags: ['Mot de passe oublié'],
        summary: 'Demander un code',
        description:
          'Si l’email a un compte, fabrique un code de 6 chiffres valable 15 minutes, qui remplace l’ancien. ' +
          'La réponse est la même dans tous les cas. Le code n’est jamais affiché : Karim le lit avec l’outil du comptoir.',
        requestBody: form({ email: { type: 'string', format: 'email' } }, ['email']),
        responses: {
          302: redirect('Vers /mot-de-passe-oublie/code?message=code-cree, que le compte existe ou non'),
          403: csrfError,
          422: html('Email non renseigné'),
          429: tooMany,
        },
      },
    },

    '/mot-de-passe-oublie/code': {
      get: {
        tags: ['Mot de passe oublié'],
        summary: 'Formulaire de saisie du code',
        parameters: [messageParam(['code-cree'])],
        responses: { 200: html('Le formulaire') },
      },
      post: {
        tags: ['Mot de passe oublié'],
        summary: 'Changer son mot de passe avec le code',
        description:
          'Le code ne sert qu’une fois. Après 5 essais faux, il est détruit. ' +
          'En cas de succès, toutes les sessions du compte sont fermées et le client n’est pas connecté.',
        requestBody: form(
          {
            email: { type: 'string', format: 'email' },
            code: { type: 'string', pattern: '^[0-9]{6}$', description: 'Code lu par Karim' },
            newPassword: password(newPasswordRule),
            newPasswordConfirm: password('Le nouveau mot de passe, une seconde fois'),
          },
          ['email', 'code', 'newPassword', 'newPasswordConfirm']
        ),
        responses: {
          302: redirect('Changé : vers /connexion?message=mot-de-passe-change'),
          400: html('« Code incorrect ou expiré » : code faux, trop vieux, déjà utilisé ou email inconnu, sans distinction'),
          403: csrfError,
          422: html('Nouveau mot de passe invalide ou confirmation différente'),
          429: tooMany,
        },
      },
    },
  },
};
