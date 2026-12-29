# SnapTempo 0.6.0

Application de capture mobile en HTML et JavaScript : photos, selfies, GIF animés, retardateur, galerie d'effets après capture et retouche non destructive. Interface adaptative portrait/paysage. Traitements effectués sur l'appareil, sans transmission des captures au serveur.

## Publication GitHub Pages

Déposer le contenu de ce dossier à la racine de `main`. Dans GitHub, ouvrir **Settings → Pages**, sélectionner **Deploy from a branch**, `main`, `/(root)`, puis **Save**. L'adresse HTTPS est indiquée par GitHub après le déploiement. Le fichier `.nojekyll` désactive le traitement Jekyll. Vérifier la visibilité et les conditions du compte avant de publier : les sites Pages sont généralement publics.

Ouvrir l'adresse HTTPS dans Chrome Android et autoriser la caméra. Aucune installation ni serveur applicatif requis. Les captures non enregistrées restent dans la session.

## Tests

`node tests/effects.test.cjs`, `node tests/editor.test.cjs` `node tests/timer.test.cjs` `node tests/layout.test.cjs` et `node tests/gallery.test.cjs`.

La version d'origine est issue de la source du site SnapTempo, commit `aacf19ca2efe99dcd2b94e7c13653a083ccd0ac2`. La version 0.5.1 optimise la surface de prévisualisation : aperçu bord à bord, en-tête superposé en portrait, commandes compactes et colonne latérale réduite en paysage. L'intégralité du cadre capturé reste visible sans recadrage. Depuis la version 0.5.2, la durée du retardateur (0, 3, 5 ou 10 secondes) se règle dans les paramètres et reste mémorisée localement. La version 0.5.3 place le sélecteur Photo / Selfie / GIF animé en surimpression sur l'aperçu. En paysage, les commandes de capture sont regroupées dans une colonne latérale étroite. La version 0.5.4 aligne le changement de caméra à droite, à côté des réglages. La version 0.5.5 masque les commandes et le logo pendant le retardateur et la capture, sans déplacer ni redimensionner l'aperçu. Le compte à rebours, le suivi GIF et l'annulation restent disponibles. Les commandes réapparaissent à la fin, y compris après annulation ou erreur. Les traitements de capture sont conservés. Les tests de pixels et de retouche GIF sont automatisés. La qualification de la caméra et du rendu visuel sur Android reste à réaliser après publication.

## Nouveautés 0.6.0

- 36 effets d'image (dont 20 nouveaux), 5 textures et 10 transformations temporelles pour les GIF.
- Galerie par catégories : Couleurs, Artistiques, Photographiques, Déformations et Animations GIF.
- Deux effets d'image cumulables, une texture et une transformation temporelle pour les GIF, avec réglages d'intensité.
- Vignettes GIF réellement animées à partir des images originales, actualisées jusqu'à 4 fois par seconde en mode retouche. Le GIF principal utilise la cadence encodée.
- Boomerang (aller-retour sans répétition des extrémités), écho, traînées, stop motion, zoom, rotation, morphing géométrique, dédoublement, particules, gel d'une partie de l'image.
- Les effets artistiques et photographiques sont des approximations procédurales locales, pas des modèles d'IA. Le flou radial ne détecte pas le sujet ; l'effet double image superpose deux cadrages de la même photo. Le boomerang est actif dès que son intensité est non nulle.
- Rendu non destructif sur les originaux. Aucun téléchargement de modèle, aucun transfert des images. Les performances et l'apparence doivent être évaluées sur le téléphone réel.
