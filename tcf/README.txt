TCF Canada — Application d'entraînement hors ligne
====================================================

DÉMARRAGE RAPIDE
----------------
1. Ouvrez index.html dans un navigateur récent.
   L'application fonctionne aussi en file:// dans Chromium.

2. Si les images ou les audios ne se chargent pas, utilisez un serveur local :

       cd tcf
       python3 -m http.server 8765

   Puis ouvrez http://127.0.0.1:8765

STRUCTURE
---------
  index.html     — Accueil et sélection des tests
  quiz.html      — Sélection du mode, quiz et résultats
  styles.css     — Design et responsive
  app.js         — Grille des tests, statistiques, progression
  quiz.js        — Moteur du quiz, chronomètre, score, révision
  data.js        — Les 80 tests intégrés (source de vérité)
  media/         — 3 203 images et fichiers audio locaux (~2,1 Go)
  ../README.md   — Documentation complète (anglais)
  ../LICENSE     — Licence MIT du code
  ../NOTICE.md   — Droits sur le contenu (questions, images, audio)

CONTENU
-------
  • 40 tests de compréhension écrite (A1 → C2), 60 minutes
  • 40 tests de compréhension orale  (A1 → C2), 35 minutes
  • 39 questions par test, score pondéré sur 699 points
  • Modes Examen et Entraînement
  • Progression enregistrée dans localStorage après chaque test terminé
  • Raccourcis clavier : ←/→ pour naviguer, 1–4 pour répondre

REMARQUES
---------
  • output.json et gen_data.ps1 ne font pas partie de l'archive.
  • Les URL distantes dans data.js servent uniquement de provenance ;
    l'application utilise les fichiers de media/.
  • Cette application est non officielle et n'est pas affiliée à
    France Éducation international.
