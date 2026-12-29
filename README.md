# Cyclo’Fix · Espace client (étape 1 : les comptes)

Application web de l’atelier Cyclo’Fix (Belfort). Cette première étape couvre les comptes clients :
créer un compte, se connecter, rester connecté deux heures, se déconnecter, changer son mot de passe
et retrouver l’accès quand on l’a oublié, avec l’aide de Karim au comptoir.

Les pages sont fabriquées par le serveur (Bun, Express, EJS). Les comptes, les connexions en cours
et les codes « mot de passe oublié » sont rangés dans PostgreSQL.

## Sommaire

1. [Installer et lancer](#1-installer-et-lancer)
2. [La configuration](#2-la-configuration)
3. [Les comptes d’exemple](#3-les-comptes-dexemple)
4. [Les pages](#4-les-pages)
5. [Mot de passe oublié : le mode d’emploi de Karim](#5-mot-de-passe-oublié--le-mode-demploi-de-karim)
6. [Comment le code est rangé](#6-comment-le-code-est-rangé)
7. [La base de données](#7-la-base-de-données)
8. [Sécurité : ce qui est en place](#8-sécurité--ce-qui-est-en-place)
9. [Mes choix, quand les documents ne disaient rien](#9-mes-choix-quand-les-documents-ne-disaient-rien)
10. [Les tests](#10-les-tests)
11. [Mise en ligne chez l’hébergeur](#11-mise-en-ligne-chez-lhébergeur)
12. [Pour l’équipe suivante](#12-pour-léquipe-suivante)

## 1. Installer et lancer

### Ce qu’il faut sur l’ordinateur

| Outil | Version | Où le trouver |
|---|---|---|
| Bun | 1.3 ou plus récent | https://bun.com/docs/installation |
| PostgreSQL | 14 ou plus récent | https://www.postgresql.org/download/ |
| Git | n’importe laquelle | https://git-scm.com |

Bun exécute l’application et installe ses bibliothèques : il n’y a besoin ni de Node.js ni de npm.

Pour vérifier, ouvrez un terminal (« Terminal » sur Mac, « PowerShell » sur Windows) et tapez :

```bash
bun --version
psql --version
```

Chaque commande doit répondre par un numéro de version.

### Les étapes

Toutes les commandes se tapent dans le terminal, l’une après l’autre.

**1. Récupérer le code et entrer dans le dossier**

```bash
git clone https://github.com/dinawo/cyclofix.git
cd cyclofix
```

**2. Installer les bibliothèques**

```bash
bun install
```

**3. Créer la base de données**

```bash
createdb cyclofix
```

Si la commande `createdb` est inconnue (souvent le cas sur Windows), utilisez à la place :

```bash
psql -U postgres -c "CREATE DATABASE cyclofix"
```

**4. Créer le fichier de configuration**

Copiez le fichier d’exemple :

```bash
cp .env.example .env
```

(sur Windows : `copy .env.example .env`)

Ouvrez ensuite `.env` avec un éditeur de texte et remplissez trois lignes :

- `DATABASE_URL` : l’adresse de la base. Sur Mac, la valeur d’exemple fonctionne en général telle quelle.
  Sur Windows, PostgreSQL demande un mot de passe à l’installation : écrivez
  `postgres://postgres:VOTRE_MOT_DE_PASSE@localhost:5432/cyclofix`.
- `SESSION_SECRET` : tapez `bun run secret` dans le terminal et collez la longue suite de caractères obtenue.
- `COMPTOIR_API_KEY` : relancez `bun run secret` et collez cette seconde valeur. C’est la clé de Karim.

**5. Créer les tables**

```bash
bun run db:init
```

Réponse attendue : `Tables prêtes : users, password_reset_codes, session.`

**6. Ajouter les deux comptes d’exemple** (facultatif, pour essayer)

```bash
bun run db:seed
```

**7. Lancer l’application**

```bash
bun start
```

Réponse attendue : `Cyclo’Fix est lancé : http://localhost:3000`. Ouvrez cette adresse dans un navigateur.
Pour arrêter l’application : `Ctrl` + `C` dans le terminal.

### Si ça ne démarre pas

| Message | Cause probable | Quoi faire |
|---|---|---|
| `Configuration : la variable … est absente ou trop courte` | le fichier `.env` manque ou une ligne est vide | refaire l’étape 4 |
| `Configuration : la variable … a encore sa valeur d’exemple` | le secret ou la clé du comptoir n’a pas été remplacé dans `.env` | lancer `bun run secret` et coller le résultat |
| `Impossible d’utiliser la base de données` | PostgreSQL est arrêté, l’adresse est fausse ou les tables manquent | vérifier `DATABASE_URL`, puis refaire l’étape 5 |
| `Impossible d’ouvrir le port 3000` | le port 3000 est déjà pris | mettre `PORT=3001` dans `.env` |

## 2. La configuration

Tout se règle dans le fichier `.env`, qui n’est jamais envoyé sur GitHub. Le fichier
[`.env.example`](.env.example) en donne le modèle, sans vrai secret.

| Variable | Obligatoire | Rôle |
|---|---|---|
| `DATABASE_URL` | oui | adresse de la base PostgreSQL |
| `SESSION_SECRET` | oui, 32 caractères au moins | signe le cookie de connexion |
| `COMPTOIR_API_KEY` | oui, 16 caractères au moins | clé du comptoir, demandée par l’outil de Karim |
| `PORT` | non (3000) | port du serveur |
| `NODE_ENV` | non (`development`) | `production` chez l’hébergeur : le cookie ne voyage alors qu’en HTTPS |
| `TRUST_PROXY` | non | `1` si l’hébergeur place un proxy HTTPS devant l’application |

Sans l’une des trois variables obligatoires, l’application refuse de démarrer et dit laquelle manque.
Elle refuse aussi les valeurs d’exemple de `.env.example` : elles sont publiques, donc connues de tous.

## 3. Les comptes d’exemple

Créés par `bun run db:seed` :

| Prénom et nom | Email | Mot de passe |
|---|---|---|
| Paul Martin | `paul.martin@example.fr` | `velo-de-course-2026` |
| Julie Bernard | `julie.bernard@example.fr` | `sonnette-rouge-42` |

Ces mots de passe sont publics : ne lancez pas `bun run db:seed` sur le site en ligne.

## 4. Les pages

| Adresse | Page |
|---|---|
| `/` | accueil |
| `/inscription` | créer un compte |
| `/connexion` | se connecter |
| `/mon-compte` | espace client : prénom, nom, email, date de création du compte |
| `/mon-compte/mot-de-passe` | changer son mot de passe |
| `/mot-de-passe-oublie` | demander un code |
| `/mot-de-passe-oublie/code` | taper le code et le nouveau mot de passe |
| `/api-docs` | documentation Swagger de toutes les adresses du serveur |

Le menu du haut affiche « Se connecter » et « Créer un compte » pour un visiteur, « Mon compte » et
« Se déconnecter » pour un client connecté.

## 5. Mot de passe oublié : le mode d’emploi de Karim

1. Le client clique sur « Mot de passe oublié » et donne son email. Le site crée un code à 6 chiffres,
   valable 15 minutes, sans l’afficher.
2. Le client appelle l’atelier au 03 84 00 00 00.
3. Karim ouvre `/api-docs` sur le site, clique sur **Authorize**, colle la clé du comptoir et valide.
4. Dans le groupe **Comptoir**, il ouvre la ligne `POST /api/comptoir/code-reinitialisation`, clique sur
   **Try it out**, remplace l’email d’exemple par celui du client, puis clique sur **Execute**.
5. La réponse donne le `code` et son heure de fin (`expireAHeureDeParis`). Karim lit le code au client.
6. Le client tape le code et son nouveau mot de passe (deux fois), puis se connecte.

Sans la bonne clé, l’outil répond « Clé du comptoir absente ou incorrecte. » L’outil ne fait que lire :
il ne crée pas de code et ne change aucun mot de passe.

Avant de lire un code, Karim doit s’assurer qu’il parle bien au client (par exemple en lui demandant
le vélo déposé ou sa dernière réparation) : c’est cet appel qui prouve que le compte est à lui.

La même demande en ligne de commande :

```bash
curl -X POST http://localhost:3000/api/comptoir/code-reinitialisation \
  -H "X-Cle-Comptoir: LA_CLE_DU_COMPTOIR" \
  -H "Content-Type: application/json" \
  -d '{"email": "paul.martin@example.fr"}'
```

## 6. Comment le code est rangé

```
cyclofix/
├── src/
│   ├── server.js          démarre le serveur (vérifie d’abord la base)
│   ├── app.js             assemble l’application : sécurité, sessions, routes, erreurs
│   ├── config.js          lit la configuration (.env) et les durées (2 h, 15 min)
│   ├── db.js              connexion à PostgreSQL
│   ├── messages.js        textes affichés après une redirection (« Vous êtes déconnecté. »)
│   ├── openapi.js         description des adresses, affichée par Swagger
│   ├── routes/            une adresse = une fonction ; pas de SQL ici
│   │   ├── auth.js            inscription, connexion, déconnexion
│   │   ├── account.js         espace client, changement de mot de passe
│   │   ├── passwordReset.js   mot de passe oublié (deux étapes)
│   │   └── api.js             outil du comptoir
│   ├── services/          les règles et les requêtes SQL
│   │   ├── users.js           comptes
│   │   ├── passwords.js       règles et empreintes des mots de passe
│   │   ├── sessions.js        ouvrir, fermer, fermer toutes les connexions d’un compte
│   │   └── resetCodes.js      codes à 6 chiffres
│   └── middleware/        ce qui s’exécute avant les routes
│       ├── auth.js            qui est connecté, pages réservées
│       ├── csrf.js            jeton des formulaires
│       └── rateLimit.js       limite du nombre de tentatives
├── views/                 pages EJS (partials/ : haut et bas de page)
├── public/style.css       feuille de style
├── sql/schema.sql         création des tables
├── scripts/               init-db.js (tables), seed.js (comptes d’exemple)
└── tests/                 tests automatiques
```

Le trajet d’une requête : `app.js` → `middleware/` → une fonction de `routes/` → `services/` → la base,
puis une page de `views/` en réponse.

Commandes utiles :

| Commande | Effet |
|---|---|
| `bun start` | lance l’application |
| `bun run dev` | la lance et la relance à chaque fichier modifié |
| `bun run db:init` | crée les tables manquantes |
| `bun run db:seed` | ajoute les comptes d’exemple |
| `bun run secret` | fabrique une valeur aléatoire pour `.env` |
| `bun test` | lance les tests |

## 7. La base de données

Trois tables, créées par [`sql/schema.sql`](sql/schema.sql) :

- `users` : les comptes (prénom, nom, email en minuscules et unique, empreinte du mot de passe, date de création) ;
- `session` : les connexions en cours, avec leur date de fin ;
- `password_reset_codes` : le code en cours de chaque compte, son heure de fin et le nombre d’essais faux.

Comme tout est dans PostgreSQL, un redémarrage du serveur ne déconnecte personne. Si c’est PostgreSQL qui
redémarre, l’application reste lancée et se reconnecte d’elle-même.

## 8. Sécurité : ce qui est en place

| Demande de la cliente | Réponse dans le code |
|---|---|
| Mots de passe illisibles, même pour l’atelier | seule une empreinte Argon2id est rangée (`services/passwords.js`) |
| Ne pas révéler qui est client | même message et même durée à la connexion, que l’email existe ou non (vérification sur une empreinte factice) ; même réponse à la demande de code ; même refus pour un code faux, expiré, déjà utilisé ou un email inconnu |
| Majuscules dans l’email | l’email est mis en minuscules partout, et la base refuse deux fois le même |
| Deux heures de connexion | cookie de deux heures et contrôle côté serveur de l’heure de connexion |
| Déconnexion définitive | la session est supprimée de la base : un cookie recopié ne vaut plus rien ; les pages d’un client connecté ne sont pas gardées en cache par le navigateur |
| Changement de mot de passe | les autres connexions du compte sont supprimées, celle en cours est conservée |
| Mot de passe changé par code | toutes les connexions du compte sont supprimées, pas de connexion automatique |
| Outil de Karim réservé | clé lue dans la configuration, comparée à durée constante |

En plus : cookie de session inaccessible à JavaScript (`HttpOnly`, `SameSite=Lax`, `Secure` en production),
identifiant de session renouvelé à chaque connexion, jeton anti-CSRF sur tous les formulaires, en-têtes de
sécurité posés par Helmet, requêtes SQL paramétrées, limite du nombre de tentatives par adresse IP.

## 9. Mes choix, quand les documents ne disaient rien

Le plus simple et le plus sûr à chaque fois.

- **Deux heures, comptées depuis la connexion.** La durée ne se prolonge pas quand le client navigue :
  à la médiathèque, une session oubliée s’éteint à coup sûr au bout de deux heures.
- **Longueur des mots de passe : 128 caractères au plus.** Aucune autre règle que celles de la cliente
  (10 caractères, un chiffre) ; les espaces sont acceptés et le mot de passe n’est pas modifié.
- **Cinq essais faux détruisent un code.** Un code à 6 chiffres se devinerait sinon en l’essayant en boucle.
  Le client redemande alors un code. Ce refus ressemble aux autres : « Code incorrect ou expiré ».
- **Le nouveau mot de passe est vérifié avant le code.** Un mot de passe trop court ne coûte pas un essai
  et ne consomme pas le code.
- **Redemander un code remplace toujours l’ancien** (Q17), même si la demande vient de quelqu’un d’autre
  que le client. Une personne qui connaît l’email d’un client peut donc le gêner en redemandant des codes ;
  la limite de tentatives par adresse IP freine cet abus. Limite connue, à revoir à l’arrivée des emails.
- **Le code est rangé lisible dans la base**, puisque Karim doit le lire. Il vit 15 minutes, ne sert qu’une
  fois et il est supprimé dès qu’il a servi, qu’il a expiré ou qu’il a été trop essayé.
- **L’outil de Karim répond « aucun code valable »** pour un email sans compte comme pour un compte sans code :
  même avec la clé, il ne dit pas qui est client.
- **L’email du client part dans le corps de la demande** de l’outil du comptoir (`POST`), pas dans l’adresse :
  les adresses restent dans les journaux des serveurs.
- **Limite de tentatives** : 10 connexions ratées par adresse IP en 15 minutes, et des limites du même ordre
  sur l’inscription, la demande de code, la saisie du code et le changement de mot de passe. Ces compteurs
  sont en mémoire : ils repartent de zéro au redémarrage, ce qui suffit pour un seul serveur.
- **Pas de blocage de compte** après des échecs de connexion : n’importe qui pourrait bloquer le compte d’un
  client en tapant son email.
- **Après l’inscription et la connexion, le client arrive sur `/mon-compte`**, sauf s’il avait demandé une
  autre page du site avant de se connecter (Q8). Une adresse extérieure au site n’est jamais suivie.
- **Un client déjà connecté** qui ouvre `/connexion` ou `/inscription` est renvoyé sur son espace.
- **Format de l’email** : contrôle léger (quelque chose, `@`, un domaine avec un point). Sans envoi d’email,
  on ne peut pas vérifier que l’adresse existe.
- **Prénom et nom** : 100 caractères au plus chacun, espaces de début et de fin retirés.
- **Date de création** affichée en toutes lettres, à l’heure de Paris (« 4 décembre 2026 »).
- **EJS** plutôt que Handlebars : les vues restent du HTML avec un peu de JavaScript, sans autre syntaxe à apprendre.
- **Bun** plutôt que Node.js et npm : un seul outil à installer pour lancer l’application, ses bibliothèques et ses tests.
- **Aucun JavaScript dans le navigateur** : tout passe par des formulaires HTML.
- **Swagger décrit aussi les pages et les formulaires**, pour l’équipe suivante. Seul l’outil du comptoir
  s’essaie depuis `/api-docs` : les formulaires demandent un jeton lié à la session du navigateur.
- **Les adresses sont en français**, comme le site.

## 10. Les tests

Les tests automatiques rejouent les réponses du questionnaire (inscription, connexion, deux heures,
déconnexion, changement de mot de passe, codes, outil du comptoir) sur une base à part, vidée à chaque test.

```bash
createdb cyclofix_test
bun test
```

Si votre PostgreSQL demande un mot de passe, donnez l’adresse de la base de test :

```bash
TEST_DATABASE_URL=postgres://postgres:VOTRE_MOT_DE_PASSE@localhost:5432/cyclofix_test bun test
```

## 11. Mise en ligne chez l’hébergeur

- `NODE_ENV=production` et un site servi en HTTPS : le cookie de connexion n’est alors envoyé qu’en HTTPS.
- `TRUST_PROXY=1` si l’hébergeur place un proxy devant l’application (cas habituel), sinon le cookie n’est
  pas posé et la limite de tentatives voit tout le monde sous la même adresse.
- `DATABASE_URL` : l’adresse PostgreSQL fournie par l’hébergeur ; puis `bun run db:init` une fois.
- Des valeurs neuves pour `SESSION_SECRET` et `COMPTOIR_API_KEY` (`bun run secret`), différentes de celles
  des ordinateurs de test. La clé du comptoir n’est donnée qu’à Karim.
- Pas de `bun run db:seed`.

## 12. Pour l’équipe suivante

- **Suivi des réparations, rendez-vous** : ajoutez un fichier dans `src/routes/`, un service dans
  `src/services/`, une vue dans `views/`, et branchez la route dans `src/app.js`. Le middleware `requireAuth`
  (`src/middleware/auth.js`) réserve une page aux clients connectés ; le client est alors dans `req.user`.
- **Formulaires** : chaque formulaire `POST` doit contenir
  `<input type="hidden" name="_csrf" value="<%= csrfToken() %>">`, sinon il est refusé.
- **Nouvelles tables** : ajoutez-les à `sql/schema.sql` avec `CREATE TABLE IF NOT EXISTS`, puis `bun run db:init`.
- **Quand les emails arriveront** : un seul endroit change. Dans `src/services/resetCodes.js`, la fonction
  `createFor` fabrique le code : il suffira de l’envoyer par email à cet endroit. Les pages, la durée de
  15 minutes et l’usage unique restent les mêmes. L’outil du comptoir (`src/routes/api.js`) pourra alors
  être retiré.
- **Documentation** : toute nouvelle adresse se décrit dans `src/openapi.js`.
