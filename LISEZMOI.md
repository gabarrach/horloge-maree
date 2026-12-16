# Horloge à marée pour iPhone

Page web autonome qui transforme un iPhone (ici un iPhone 13) en horloge à marée.
Tout est calculé dans le téléphone : aucune connexion Internet n'est nécessaire une fois la page installée.

## Ce qu'elle affiche
- un cadran à aiguille : pleine mer en haut, basse mer en bas, côté droit descendant, côté gauche montant, graduations en heures avant ou après la pleine mer ;
- la hauteur d'eau actuelle (mètres au-dessus du zéro des cartes) et un niveau d'eau qui monte et descend dans le cadran ;
- l'heure, la date, le coefficient (calculé à Brest, méthode SHOM simplifiée) ;
- les deux prochaines pleine et basse mer, avec heure, hauteur et compte à rebours ;
- la courbe de marée de la journée ;
- le logo Korsair Software en haut à gauche, dans la variante adaptée au design (couleur le jour, blanc et or en originel, rouge atténué la nuit).

## Voir la marée à une autre date
- Toucher la date ouvre un menu déroulant des 366 prochains jours, chacun avec le plus fort coefficient de la journée, pour repérer les grandes marées.
- Toucher l'heure ouvre un menu par quart d'heure ; « Maintenant » garde l'heure courante sur le jour choisi.
- Tout l'affichage suit : cadran, hauteur, coefficient, prochaines marées, courbe. L'heure et la date passent en couleur d'accent ; le bouton « Maintenant » revient au direct, ce qui se fait aussi seul après 15 min sans toucher l'écran. Le design (jour ou nuit) suit toujours le soleil réel.

## Designs : originel, jour et nuit
- **Automatique** : design jour du lever au coucher du soleil, design nuit le reste du temps. Le lever et le coucher sont calculés dans l'iPhone, sans réseau, pour la position GPS ou le port.
- **Interrupteur à 3 positions** en haut de l'écran (vagues = originel, soleil = jour, lune = nuit) pour forcer un design. Le forçage dure jusqu'au prochain lever ou coucher du soleil, puis l'automatique reprend ; à côté, « → 17:12 » indique sa fin, « auto » l'absence de forçage. Choisir le design que l'automatique afficherait de toute façon annule le forçage.
- **Originel** : le thème sombre d'origine.
- **Jour** : pour le plein soleil. Fond blanc, texte noir épais, traits et aiguille élargis, hauteur détourée pour rester lisible sur l'eau.
- **Nuit** : pour ne pas éblouir. Noir pur (pixels OLED éteints), rouge sombre à intensité réduite, aucune animation.

Une page web ne peut pas régler la luminosité de l'écran. Pour en profiter pleinement, laisser la luminosité automatique activée (Réglages › Accessibilité › Affichage et taille du texte › Luminosité automatique) : l'iPhone pousse l'écran au maximum au soleil et le baisse la nuit.

## Ports
40 ports équipés d'un marégraphe REFMAR, de La Rochelle au Havre (Deauville → balise A de l'estuaire de Seine, à 9 km).

- 33 ports par ajustement harmonique direct sur un an de mesures horaires, dont Nantes, Le Pellerin, Cordemais et Pont du Brault en rivière, où le débit dégrade un peu la précision.
- 7 « ports rattachés » dont le capteur est à sec à basse mer : Ars-en-Ré et L'Aiguillon (sur La Rochelle), Le Pouliguen et Kercabellec (sur Saint-Nazaire), Le Pouldu (sur Groix), Morlaix (sur Roscoff), Cancale (sur Saint-Malo). On y cale, sur les mesures de mi-marée à pleine mer, un décalage horaire et un facteur de marnage par rapport au port de référence. Les basses mers affichées y sont extrapolées : le port est alors à sec.

Absents faute de données SHOM exploitables : Granville, Saint-Vaast, Camaret, Douarnenez, Vannes, Larmor-Baden (aucune mesure), Port-Launay et Cabourg (zéro différent du zéro hydrographique).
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

## Précision (contrôlée hors période d'ajustement)
- heures des pleines mers : 4 à 8 min d'écart moyen sur la côte bretonne et atlantique, 15 à 20 min dans la Loire et au Havre, jusqu'à 40 min à Honfleur (pleine mer plate, la « tenue du plein ») ;
- hauteurs : 8 à 20 cm d'écart-type, 30 cm à Nantes, surtout dus au vent, à la pression et au débit des fleuves, que le calcul ne prévoit pas.

Ne pas utiliser pour la navigation.

## Fichiers
- `tide-core.js` : moteur harmonique (41 constituantes, corrections nodales de Schureman), extrêmes, coefficient ;
- `ports.js` : constantes harmoniques des 40 ports (36 Ko) ;
- `logo-korsair.png`, `logo-korsair-negatif.png` : logo compact du design system Korsair, 96 px de haut ;
- `app.js`, `index.html` : affichage, GPS, designs originel, jour et nuit, interrupteur et bascule au lever et au coucher du soleil, décalage anti-marquage OLED ;
- `sw.js`, `manifest.webmanifest`, `icone-*.png` : installation et fonctionnement hors ligne ;
- `outils/ajuster.mjs` : recalcule `ports.js` à partir des mesures horaires REFMAR ;
- `outils/icone.py` : dessine les icônes.

Après toute modification, changer `VERSION` dans `sw.js`. Avec du réseau, l'iPhone prend la nouvelle version dès le lancement suivant ; sans réseau, il garde la sienne.

## Recalculer les constantes
Télécharger un an de mesures horaires par port, un mois par requête :
`https://services.data.shom.fr/maregraphie/observation/json/<id>?sources=4&dtStart=2025-01-01T00:00:00Z&dtEnd=2025-02-01T00:00:00Z&interval=60`
dans des fichiers `<id>_<mois>.json`, puis lancer `node outils/ajuster.mjs <dossier> [autres dossiers]`. L'année importe peu : 2025 pour la plupart des ports, 2023 pour Le Croisic, Le Pouliguen et Kercabellec, 2016 pour Saint-Gildas.

Données : SHOM, réseau REFMAR (mesures 2016 à 2025).
