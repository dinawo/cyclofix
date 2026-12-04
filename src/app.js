const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const swaggerUi = require('swagger-ui-express');

const config = require('./config');
const db = require('./db');
const openapi = require('./openapi');
const csrf = require('./middleware/csrf');
const { loadUser } = require('./middleware/auth');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', 1);

app.locals.phone = config.phone;

// En-têtes de sécurité (CSP, anti-clickjacking, etc.).
// Hors production, le site tourne en HTTP sur localhost : on ne demande pas au navigateur
// de tout basculer en HTTPS, sinon Safari ne charge plus la feuille de style.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: config.isProduction ? {} : { upgradeInsecureRequests: null },
    },
  })
);
app.use(express.static(path.join(__dirname, '..', 'public')));

// Documentation Swagger (Q21) et API du comptoir (Q18) : elles n'utilisent ni session ni cookie.
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'Cyclo’Fix · API' }));
app.use('/api', require('./routes/api'));

// Pages : formulaires HTML classiques.
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

// PostgreSQL refuse le caractère nul dans un texte : on l'écarte ici plutôt que de planter plus loin.
app.use((req, res, next) => {
  const values = Object.values(req.body || {}).flat();
  if (values.some((value) => typeof value === 'string' && value.includes('\0'))) {
    const err = new Error('Caractère nul dans un champ');
    err.status = 400;
    return next(err);
  }
  next();
});

// Q11 : les connexions en cours sont rangées dans PostgreSQL et survivent à un redémarrage.
app.use(
  session({
    store: new PgStore({
      pool: db.pool,
      tableName: 'session',
      pruneSessionInterval: config.isTest ? false : 15 * 60, // ménage des sessions expirées
    }),
    name: config.sessionCookieName,
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: false,
    cookie: {
      httpOnly: true, // illisible depuis JavaScript
      sameSite: 'lax',
      secure: config.isProduction, // HTTPS seulement chez l'hébergeur
      maxAge: config.sessionDurationMs, // Q9 : deux heures
    },
  })
);

app.use(loadUser);
app.use(csrf);

app.get('/', (req, res) => res.render('accueil', { title: 'Accueil' }));
app.use(require('./routes/auth'));
app.use(require('./routes/account'));
app.use(require('./routes/passwordReset'));

app.use((req, res) => {
  res.status(404).render('erreur', {
    title: 'Page introuvable',
    message: 'Cette page n’existe pas.',
  });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return;
  res.locals.currentUser = res.locals.currentUser || null;
  res.locals.csrfToken = res.locals.csrfToken || (() => '');

  // Requête mal formée (corps trop gros, illisible...) : la faute n'est pas côté serveur.
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).render('erreur', {
      title: 'Demande refusée',
      message: 'Le serveur n’a pas pu lire cette demande. Revenez à la page précédente et réessayez.',
    });
  }

  console.error(err);
  res.status(500).render('erreur', {
    title: 'Erreur',
    message: 'Une erreur est survenue de notre côté. Réessayez dans un instant.',
  });
});

module.exports = app;
