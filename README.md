# Studiom Admin

Appli d'administration de Studiom (site + Glimmer Maze) : https://studiom-admin.github.io/

- Connexion avec le compte Google administrateur (document `admins/{UID}` dans Firestore).
- Utilise la base Firebase `studiom-web`. La configuration et les textes du site sont lus depuis https://graciaso685-prog.github.io (`firebase-config.js`, `site-texts.js`).
- Les règles de sécurité Firestore sont dans le dépôt `graciaso685-prog/graciaso685-prog.github.io` (`firestore.rules`).
