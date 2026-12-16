# Horloge à marée pour iPhone

Page web autonome qui transforme un iPhone (ici un iPhone 13) en horloge à marée.
Tout est calculé dans le téléphone : aucune connexion Internet n'est nécessaire une fois la page installée.

## Ce qu'elle affiche
- un cadran à aiguille : pleine mer en haut, basse mer en bas, côté droit descendant, côté gauche montant, graduations en heures avant ou après la pleine mer ;
- la hauteur d'eau actuelle (mètres au-dessus du zéro des cartes) et un niveau d'eau qui monte et descend dans le cadran ;
- l'heure, la date, le coefficient (calculé à Brest, méthode SHOM simplifiée) ;
- les deux prochaines pleine et basse mer, avec heure, hauteur et compte à rebours ;
- la courbe de marée de la journée.

## Designs : originel, jour et nuit
- **Automatique** : design jour du lever au coucher du soleil, design nuit le reste du temps. Le lever et le coucher sont calculés dans l'iPhone, sans réseau, pour la position GPS ou le port.
- **Interrupteur à 3 positions** en haut de l'écran (vagues = originel, soleil = jour, lune = nuit) pour forcer un design. Le forçage dure jusqu'au prochain lever ou coucher du soleil, puis l'automatique reprend ; à côté, « → 17:12 » indique sa fin, « auto » l'absence de forçage. Choisir le design que l'automatique afficherait de toute façon annule le forçage.
- **Originel** : le thème sombre d'origine.
- **Jour** : pour le plein soleil. Fond blanc, texte noir épais, traits et aiguille élargis, hauteur détourée pour rester lisible sur l'eau.
- **Nuit** : pour ne pas éblouir. Noir pur (pixels OLED éteints), rouge sombre à intensité réduite, aucune animation.

Une page web ne peut pas régler la luminosité de l'écran. Pour en profiter pleinement, laisser la luminosité automatique activée (Réglages › Accessibilité › Affichage et taille du texte › Luminosité automatique) : l'iPhone pousse l'écran au maximum au soleil et le baisse la nuit.

## Ports
20 ports équipés d'un marégraphe REFMAR, de La Rochelle au Havre (Deauville → Le Havre, à 14 km).
En mode automatique, la page prend le port le plus proche de la position GPS. Sans position, elle part sur Saint-Malo.
Un appui sur le nom du port permet de choisir un port à la main.

## Installation sur l'iPhone
1. Héberger le dossier en HTTPS (GitHub Pages par exemple). Le HTTPS est obligatoire pour le GPS et le fonctionnement hors ligne.
2. Ouvrir l'adresse dans Safari, puis Partager › « Sur l'écran d'accueil ».
3. Lancer l'horloge depuis l'icône « Marée », accepter la localisation.
4. Réglages › Safari › Position › « Autoriser » pour ne plus être sollicité.
5. Réglages › Luminosité et affichage › Verrouillage auto › « Jamais ».
6. Option : Réglages › Accessibilité › Accès guidé, pour bloquer l'iPhone sur l'horloge (triple clic sur le bouton latéral).
7. Batterie › Recharge optimisée activée, ou une prise programmable, pour ménager la batterie branchée en permanence.

Ensuite le mode avion peut rester activé. Réactiver le Wi-Fi quelques secondes de temps en temps resynchronise l'heure de l'iPhone.

## Précision (contrôlée hors période d'ajustement, juin 2024 et décembre 2026)
- heures des pleines et basses mers : 4 à 6 min d'écart moyen à Brest et Saint-Malo, environ 15 min au Havre (tenue du plein) ;
- hauteurs : environ 15 cm, surtout dus au vent et à la pression, que le calcul ne prévoit pas.

Ne pas utiliser pour la navigation.

## Fichiers
- `tide-core.js` : moteur harmonique (41 constituantes, corrections nodales de Schureman), extrêmes, coefficient ;
- `ports.js` : constantes harmoniques des ports (18 Ko) ;
- `app.js`, `index.html` : affichage, GPS, designs originel, jour et nuit, interrupteur et bascule au lever et au coucher du soleil, décalage anti-marquage OLED ;
- `sw.js`, `manifest.webmanifest`, `icone-*.png` : installation et fonctionnement hors ligne ;
- `outils/ajuster.mjs` : recalcule `ports.js` à partir des mesures horaires REFMAR ;
- `outils/icone.py` : dessine les icônes.

Après toute modification, changer `VERSION` dans `sw.js`. Avec du réseau, l'iPhone prend la nouvelle version dès le lancement suivant ; sans réseau, il garde la sienne.

## Recalculer les constantes
Télécharger un an de mesures horaires par port, un mois par requête :
`https://services.data.shom.fr/maregraphie/observation/json/<id>?sources=4&dtStart=2025-01-01T00:00:00Z&dtEnd=2025-02-01T00:00:00Z&interval=60`
dans des fichiers `<id>_<mois>.json`, puis lancer `node outils/ajuster.mjs <dossier>`.

Données : SHOM, réseau REFMAR (mesures 2025).
