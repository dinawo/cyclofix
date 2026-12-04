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
  console.error(err);
  if (res.headersSent) return;
  res.locals.currentUser = res.locals.currentUser || null;
  res.locals.csrfToken = res.locals.csrfToken || (() => '');
  res.status(500).render('erreur', {
    title: 'Erreur',
    message: 'Une erreur est survenue de notre côté. Réessayez dans un instant.',
  });
});

module.exports = app;
