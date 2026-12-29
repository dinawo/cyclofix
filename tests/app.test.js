const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { spawn, spawnSync } = require('node:child_process');
const {
  app,
  db,
  request,
  resetDatabase,
  browser,
  csrfFrom,
  submit,
  signUp,
  logIn,
  comptoirCode,
  PAUL,
} = require('./helpers');

const ROOT = path.join(__dirname, '..');

beforeEach(resetDatabase);
after(() => db.pool.end());

const NEW_PASSWORD = 'nouvelle-chaine-2027';

async function requestCode(agent, email = PAUL.email) {
  return submit(agent, '/mot-de-passe-oublie', { email });
}

function resetWithCode(agent, fields) {
  return submit(agent, '/mot-de-passe-oublie/code', {
    email: PAUL.email,
    newPassword: NEW_PASSWORD,
    newPasswordConfirm: NEW_PASSWORD,
    ...fields,
  });
}

// --- Inscription ---

test('inscription : le client arrive connecté sur son espace (Q5, Q6)', async () => {
  const agent = browser();
  const res = await signUp(agent);
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/mon-compte');

  const page = await agent.get('/mon-compte');
  assert.equal(page.status, 200);
  assert.match(page.text, /Paul Martin/);
  assert.match(page.text, /paul\.martin@example\.fr/);
  assert.match(page.text, /Client depuis le/);
  assert.match(page.text, /Changer mon mot de passe/);
  assert.match(page.text, /Se déconnecter/);
});

test('inscription : le mot de passe n’est jamais rangé en clair', async () => {
  await signUp(browser());
  const { rows } = await db.query('SELECT password_hash FROM users');
  assert.match(rows[0].password_hash, /^\$argon2id\$/);
  assert.ok(!rows[0].password_hash.includes(PAUL.password));
});

test('inscription : les erreurs s’affichent et la saisie est conservée, sauf le mot de passe (Q2, Q3)', async () => {
  const res = await signUp(browser(), { lastName: '', password: 'tropcourt' });
  assert.equal(res.status, 422);
  assert.match(res.text, /Indiquez votre nom\./);
  assert.match(res.text, /au moins 10 caractères, dont au moins un chiffre/);
  assert.match(res.text, /value="Paul"/);
  assert.match(res.text, /value="paul\.martin@example\.fr"/);
  assert.ok(!res.text.includes('tropcourt'));

  const sansChiffre = await signUp(browser(), { password: 'sans-aucun-chiffre' });
  assert.equal(sansChiffre.status, 422);

  const differents = await submit(browser(), '/inscription', { ...PAUL, passwordConfirm: 'autre-chose-2026' });
  assert.equal(differents.status, 422);
  assert.match(differents.text, /ne sont pas identiques/);

  const { rows } = await db.query('SELECT count(*)::int AS n FROM users');
  assert.equal(rows[0].n, 0);
});

test('inscription : un email, un seul compte, majuscules ou non (Q1, Q4)', async () => {
  await signUp(browser());
  const res = await signUp(browser(), { email: 'Paul.Martin@Example.FR' });
  assert.equal(res.status, 409);
  assert.match(res.text, /Un compte existe déjà avec cet email\./);
});

// --- Connexion ---

test('connexion : l’email accepte les majuscules (Q1)', async () => {
  await signUp(browser());
  const res = await logIn(browser(), '  Paul.MARTIN@example.fr ');
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/mon-compte');
});

test('connexion : même réponse pour un mauvais mot de passe et un email inconnu (Q7)', async () => {
  await signUp(browser());
  const wrongPassword = await logIn(browser(), PAUL.email, 'mauvais-mot-de-passe-1');
  const unknownEmail = await logIn(browser(), 'inconnu@example.fr', 'mauvais-mot-de-passe-1');

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.match(wrongPassword.text, /Email ou mot de passe incorrect\./);
  assert.match(unknownEmail.text, /Email ou mot de passe incorrect\./);
});

test('connexion : sans session, l’espace renvoie à la connexion, puis à la page voulue (Q8)', async () => {
  await signUp(browser());
  const agent = browser();
  const blocked = await agent.get('/mon-compte/mot-de-passe');
  assert.equal(blocked.status, 302);
  assert.equal(blocked.headers.location, '/connexion');

  const res = await logIn(agent);
  assert.equal(res.headers.location, '/mon-compte/mot-de-passe');
});

test('connexion : au bout de deux heures, il faut se reconnecter (Q9)', async () => {
  const agent = browser();
  await signUp(agent);
  const threeHoursAgo = Date.now() - 3 * 60 * 60 * 1000;
  await db.query(
    `UPDATE "session" SET sess = jsonb_set(sess::jsonb, '{loggedInAt}', $1::jsonb)::json`,
    [String(threeHoursAgo)]
  );
  const res = await agent.get('/mon-compte');
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/connexion');
});

test('connexion : les sessions sont dans PostgreSQL (Q11)', async () => {
  await signUp(browser());
  const { rows } = await db.query(`SELECT sess->>'userId' AS user_id FROM "session" WHERE sess->>'userId' IS NOT NULL`);
  assert.equal(rows.length, 1);
});

// --- Déconnexion ---

test('déconnexion : message, et le cookie recopié ne permet plus d’entrer (Q12)', async () => {
  const agent = browser();
  const signup = await signUp(agent);
  const cookie = signup.headers['set-cookie'][0].split(';')[0];

  const stillIn = await request(app).get('/mon-compte').set('Cookie', cookie);
  assert.equal(stillIn.status, 200);

  const res = await submit(agent, '/deconnexion', {}, { tokenPage: '/mon-compte' });
  assert.equal(res.headers.location, '/connexion?message=deconnecte');
  const page = await agent.get(res.headers.location);
  assert.match(page.text, /Vous êtes déconnecté/);

  const replay = await request(app).get('/mon-compte').set('Cookie', cookie);
  assert.equal(replay.status, 302);
  assert.equal(replay.headers.location, '/connexion');
});

// --- Changement de mot de passe ---

test('changement de mot de passe : les autres appareils sont déconnectés, pas celui-ci (Q13, Q14)', async () => {
  const phone = browser();
  const computer = browser();
  await signUp(phone);
  await logIn(computer);
  assert.equal((await computer.get('/mon-compte')).status, 200);

  const res = await submit(phone, '/mon-compte/mot-de-passe', {
    currentPassword: PAUL.password,
    newPassword: NEW_PASSWORD,
    newPasswordConfirm: NEW_PASSWORD,
  });
  assert.equal(res.headers.location, '/mon-compte?message=mot-de-passe-modifie');

  assert.equal((await phone.get('/mon-compte')).status, 200);
  assert.equal((await computer.get('/mon-compte')).status, 302);

  assert.equal((await logIn(browser(), PAUL.email, PAUL.password)).status, 401);
  assert.equal((await logIn(browser(), PAUL.email, NEW_PASSWORD)).status, 302);
});

test('changement de mot de passe : refusé si le mot de passe actuel est faux ou le nouveau trop faible', async () => {
  const agent = browser();
  await signUp(agent);

  const wrongCurrent = await submit(agent, '/mon-compte/mot-de-passe', {
    currentPassword: 'pas-le-bon-mot-de-passe-1',
    newPassword: NEW_PASSWORD,
    newPasswordConfirm: NEW_PASSWORD,
  });
  assert.equal(wrongCurrent.status, 401);
  assert.match(wrongCurrent.text, /Mot de passe actuel incorrect\./);

  const weak = await submit(agent, '/mon-compte/mot-de-passe', {
    currentPassword: PAUL.password,
    newPassword: 'court1',
    newPasswordConfirm: 'court1',
  });
  assert.equal(weak.status, 422);

  assert.equal((await logIn(browser())).status, 302);
});

// --- Mot de passe oublié ---

test('mot de passe oublié : même réponse avec ou sans compte (Q16)', async () => {
  await signUp(browser());
  const known = await requestCode(browser());
  const unknown = await requestCode(browser(), 'inconnu@example.fr');

  assert.equal(known.status, 302);
  assert.equal(unknown.status, 302);
  assert.equal(known.headers.location, unknown.headers.location);

  const agent = browser();
  const page = await agent.get(known.headers.location);
  assert.match(page.text, /Si un compte existe avec cet email, un code a été créé\. Appelez-nous au 03 84 00 00 00\./);

  const { rows } = await db.query('SELECT count(*)::int AS n FROM password_reset_codes');
  assert.equal(rows[0].n, 1);
});

test('outil du comptoir : refuse sans la bonne clé, donne le code avec (Q18)', async () => {
  await signUp(browser());
  await requestCode(browser());

  assert.equal((await comptoirCode(PAUL.email, null)).status, 401);
  assert.equal((await comptoirCode(PAUL.email, 'mauvaise-cle')).status, 401);

  const res = await comptoirCode('Paul.Martin@example.fr');
  assert.equal(res.status, 200);
  assert.match(res.body.code, /^\d{6}$/);
  assert.ok(new Date(res.body.expireA) > new Date());
  assert.ok(new Date(res.body.expireA) <= new Date(Date.now() + 15 * 60 * 1000));

  assert.equal((await comptoirCode('inconnu@example.fr')).status, 404);
  assert.equal((await comptoirCode('')).status, 400);
});

test('mot de passe oublié : le bon code change le mot de passe, ferme les sessions et ne sert qu’une fois (Q15, Q17, Q19)', async () => {
  const oldDevice = browser();
  await signUp(oldDevice);
  const agent = browser();
  await requestCode(agent);
  const { code } = (await comptoirCode(PAUL.email)).body;

  const res = await resetWithCode(agent, { code });
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/connexion?message=mot-de-passe-change');
  const page = await agent.get(res.headers.location);
  assert.match(page.text, /Mot de passe changé, connectez-vous\./);

  // Pas de connexion automatique, et l'ancien appareil est déconnecté.
  assert.equal((await agent.get('/mon-compte')).status, 302);
  assert.equal((await oldDevice.get('/mon-compte')).status, 302);

  assert.equal((await logIn(browser(), PAUL.email, PAUL.password)).status, 401);
  assert.equal((await logIn(browser(), PAUL.email, NEW_PASSWORD)).status, 302);

  // Le code a déjà servi.
  const again = await resetWithCode(browser(), { code, newPassword: 'encore-un-autre-2028', newPasswordConfirm: 'encore-un-autre-2028' });
  assert.equal(again.status, 400);
  assert.equal((await comptoirCode(PAUL.email)).status, 404);
});

test('mot de passe oublié : code faux, expiré ou remplacé, même refus (Q17)', async () => {
  await signUp(browser());
  const message = /Code incorrect ou expiré/;

  // Code faux
  await requestCode(browser());
  const first = (await comptoirCode(PAUL.email)).body.code;
  const wrongCode = first === '000000' ? '000001' : '000000';
  const wrong = await resetWithCode(browser(), { code: wrongCode });
  assert.equal(wrong.status, 400);
  assert.match(wrong.text, message);

  // Email sans compte
  const unknown = await resetWithCode(browser(), { email: 'inconnu@example.fr', code: first });
  assert.equal(unknown.status, 400);
  assert.match(unknown.text, message);

  // Code remplacé par un nouveau
  await requestCode(browser());
  const second = (await comptoirCode(PAUL.email)).body.code;
  if (second !== first) {
    const replaced = await resetWithCode(browser(), { code: first });
    assert.equal(replaced.status, 400);
    assert.match(replaced.text, message);
  }

  // Code trop vieux
  await db.query(`UPDATE password_reset_codes SET expires_at = now() - interval '1 second'`);
  const expired = await resetWithCode(browser(), { code: second });
  assert.equal(expired.status, 400);
  assert.match(expired.text, message);
  assert.equal((await comptoirCode(PAUL.email)).status, 404);

  // Le mot de passe n'a jamais changé.
  assert.equal((await logIn(browser())).status, 302);
});

test('mot de passe oublié : cinq essais faux détruisent le code', async () => {
  await signUp(browser());
  await requestCode(browser());
  const { code } = (await comptoirCode(PAUL.email)).body;
  const wrongCode = code === '000000' ? '000001' : '000000';

  for (let i = 0; i < 5; i += 1) {
    assert.equal((await resetWithCode(browser(), { code: wrongCode })).status, 400);
  }
  assert.equal((await resetWithCode(browser(), { code })).status, 400);
});

test('mot de passe oublié : un nouveau mot de passe trop faible ne consomme pas le code', async () => {
  await signUp(browser());
  await requestCode(browser());
  const { code } = (await comptoirCode(PAUL.email)).body;

  const weak = await resetWithCode(browser(), { code, newPassword: 'court1', newPasswordConfirm: 'court1' });
  assert.equal(weak.status, 422);
  assert.equal((await resetWithCode(browser(), { code })).status, 302);
});

test('mot de passe oublié : un client connecté qui passe par le code est déconnecté aussi (Q19)', async () => {
  const agent = browser();
  await signUp(agent);
  await requestCode(agent);
  const { code } = (await comptoirCode(PAUL.email)).body;

  assert.equal((await resetWithCode(agent, { code })).status, 302);
  assert.equal((await agent.get('/mon-compte')).status, 302);
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM "session" WHERE sess->>'userId' IS NOT NULL`);
  assert.equal(rows[0].n, 0);
});

// --- Divers ---

test('un caractère nul ou un formulaire trop gros donne un refus, pas une panne', async () => {
  const nul = await signUp(browser(), { firstName: 'Pa\0ul' });
  assert.equal(nul.status, 400);
  const big = await signUp(browser(), { firstName: 'a'.repeat(20000) });
  assert.equal(big.status, 413);
});


test('outil du comptoir : une demande mal formée donne un refus en JSON, pas une panne', async () => {
  assert.equal((await comptoirCode('paul\0@example.fr')).status, 400);
  const big = await comptoirCode('a'.repeat(20000));
  assert.equal(big.status, 413);
  assert.ok(big.body.erreur);
});

test('une coupure de PostgreSQL n’arrête pas le site, qui se reconnecte ensuite (Q11)', async (t) => {
  // Le vrai serveur, dans un processus à part : s'il plante, on le voit.
  const port = await freePort();
  const server = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
  });
  t.after(() => server.kill());
  await once(server.stdout, 'data'); // « Cyclo’Fix est lancé »
  const url = `http://localhost:${port}/connexion`;
  assert.equal((await fetch(url)).status, 200);

  // On coupe ses connexions, comme le ferait un redémarrage de PostgreSQL.
  await db.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
     WHERE datname = current_database() AND pid <> pg_backend_pid()`
  );
  await new Promise((resolve) => setTimeout(resolve, 300));

  assert.equal(server.exitCode, null);
  assert.equal((await fetch(url)).status, 200);
});

async function freePort() {
  const probe = http.createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return port;
}

// Lance le vrai serveur dans un processus à part et attend qu'il s'arrête.
function startServer(env) {
  return spawnSync(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 10_000,
  });
}

test('démarrage : refusé avec les valeurs publiques de .env.example', () => {
  const run = startServer({ COMPTOIR_API_KEY: 'remplacez-moi-par-une-autre-valeur-aleatoire' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /COMPTOIR_API_KEY a encore sa valeur d’exemple/);
});

test('démarrage : un port déjà pris donne une erreur claire', async () => {
  const busy = http.createServer().listen(0);
  await once(busy, 'listening');
  const run = startServer({ PORT: String(busy.address().port) });
  busy.close();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Impossible d’ouvrir le port/);
  assert.ok(!run.stdout.includes('est lancé'));
});

test('un formulaire sans jeton anti-CSRF est refusé', async () => {
  await signUp(browser());
  const agent = browser();
  await csrfFrom(agent, '/connexion');
  const res = await agent.post('/connexion').type('form').send({ email: PAUL.email, password: PAUL.password });
  assert.equal(res.status, 403);
});

test('menu : liens différents selon que l’on est connecté ou non (Q20)', async () => {
  const agent = browser();
  const anonymous = await agent.get('/');
  assert.match(anonymous.text, /Se connecter/);
  assert.match(anonymous.text, /Créer un compte/);
  assert.ok(!anonymous.text.includes('Se déconnecter'));

  await signUp(agent);
  const connected = await agent.get('/');
  assert.match(connected.text, /Mon compte/);
  assert.match(connected.text, /Se déconnecter/);
});

test('la documentation Swagger répond sur /api-docs (Q21)', async () => {
  const res = await request(app).get('/api-docs/');
  assert.equal(res.status, 200);
  assert.match(res.text, /swagger-ui/);
});
