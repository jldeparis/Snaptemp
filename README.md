# SnapTempo 0.28.0

Application de capture mobile en HTML et JavaScript : photos, selfies, GIF animés, retardateur, galerie d'effets après capture et retouche non destructive. Interface adaptative portrait/paysage. Traitements effectués sur l'appareil, sans transmission des captures au serveur.

## Publication GitHub Pages

Déposer le contenu de ce dossier à la racine de `main`. Dans GitHub, ouvrir **Settings → Pages**, sélectionner **Deploy from a branch**, `main`, `/(root)`, puis **Save**. L'adresse HTTPS est indiquée par GitHub après le déploiement. Le fichier `.nojekyll` désactive le traitement Jekyll. Vérifier la visibilité et les conditions du compte avant de publier : les sites Pages sont généralement publics.

Ouvrir l'adresse HTTPS dans Chrome Android et autoriser la caméra. Aucune installation ni serveur applicatif requis. Les captures non enregistrées restent dans la session.

## Tests

Depuis la racine du dépôt : `for t in tests/*.test.cjs; do node "$t" || exit; done` (Bash).

La version d'origine est issue de la source du site SnapTempo, commit `aacf19ca2efe99dcd2b94e7c13653a083ccd0ac2`. La version 0.5.1 optimise la surface de prévisualisation : aperçu bord à bord, en-tête superposé en portrait, commandes compactes et colonne latérale réduite en paysage. L'intégralité du cadre capturé reste visible sans recadrage. Depuis la version 0.5.2, la durée du retardateur (0, 3, 5 ou 10 secondes) se règle dans les paramètres et reste mémorisée localement. La version 0.5.3 place le sélecteur Photo / Selfie / GIF animé en surimpression sur l'aperçu. En paysage, les commandes de capture sont regroupées dans une colonne latérale étroite. La version 0.5.4 aligne le changement de caméra à droite, à côté des réglages. La version 0.5.5 masque les commandes et le logo pendant le retardateur et la capture, sans déplacer ni redimensionner l'aperçu. Le compte à rebours, le suivi GIF et l'annulation restent disponibles. Les commandes réapparaissent à la fin, y compris après annulation ou erreur. Les traitements de capture sont conservés. Les tests de pixels et de retouche GIF sont automatisés. La qualification de la caméra et du rendu visuel sur Android reste à réaliser après publication.

## Nouveautés 0.6.0

- 36 effets d'image (dont 20 nouveaux), 5 textures et 10 transformations temporelles pour les GIF.
- Galerie par catégories : Couleurs, Artistiques, Photographiques, Déformations et Animations GIF.
- Deux effets d'image cumulables, une texture et une transformation temporelle pour les GIF, avec réglages d'intensité.
- Vignettes GIF réellement animées à partir des images originales, actualisées jusqu'à 4 fois par seconde en mode retouche. Le GIF principal utilise la cadence encodée.
- Boomerang (aller-retour sans répétition des extrémités), écho, traînées, stop motion, zoom, rotation, morphing géométrique, dédoublement, particules, gel d'une partie de l'image.
- Les effets artistiques et photographiques sont des approximations procédurales locales, pas des modèles d'IA. Le flou radial ne détecte pas le sujet ; l'effet double image superpose deux cadrages de la même photo. Le boomerang est actif dès que son intensité est non nulle.
- Rendu non destructif sur les originaux. Aucun téléchargement de modèle, aucun transfert des images. Les performances et l'apparence doivent être évaluées sur le téléphone réel.

## Nouveautés 0.7.0 — Sujet et arrière-plan

Sur une photo ou un selfie, ouvrir la catégorie **Fond / détourage**. Marquer une ou plusieurs zones avec **Sujet**. Si nécessaire, marquer les zones à exclure avec **Fond**. Le masque vert matérialise la sélection. Choisir le traitement et toucher **Voir le résultat** pour prévisualiser le rendu exportable. Il est possible de reprendre la délimitation à tout moment. **Original** réinitialise également les traitements de fond.

- Six traitements : flou du fond, fond noir et blanc, fond sombre, couleur unie personnalisable, fond studio dégradé et détourage PNG transparent.
- Segmentation assistée par deux cartes de distance géodésique à partir des marques, avec affinité colorimétrique et coût de franchissement des contours. Le masque est calculé sur une image de travail de 256 px maximum puis interpolé à la résolution de la photo.
- Flou de fond pondéré par le masque afin de limiter les contaminations de couleur provenant du sujet.
- Sauvegarde PNG pour le détourage transparent ; JPEG pour les autres traitements. L'original et les marques restent conservés dans la session. Les effets de la version 0.6.0 restent combinables avec les traitements de fond.
- Pas de détecteur sémantique ou de visage : la séparation dépend des marques, des couleurs et des contours. Le changement de fond utilise une couleur ou un dégradé, pas une image importée. GIF et suivi dynamique du sujet non concernés par ce lot.

Les tests vérifient les masques sur des images synthétiques, les transformations RGBA, la sélection guidée et le choix du format d'export via un double de canvas. Ils ne constituent pas une qualification de la segmentation sur des photos naturelles ni du PNG produit par le navigateur Android.

## Nouveautés 0.8.0 — Proposition automatique, suivi GIF, fond image

- **Proposition automatique** dans la vue de délimitation : contraste colorimétrique par rapport aux bordures et priorité au centre. Les marques résultantes restent modifiables. Ce n'est pas une détection sémantique ou un modèle d'IA.
- **Fond / détourage disponible pour les GIF** : délimiter le sujet sur la première image. Les marques sont propagées par comparaison de petits voisinages entre images successives, puis un masque géodésique est recalculé pour chaque image. Le résultat est mis en cache tant que les marques ne changent pas.
- La segmentation temporelle utilise des images de travail de 192 px maximum. Les masques sont interpolés sans réduire la résolution du GIF exporté. Les traitements de fond sont appliqués avant les effets d'image et temporels pour conserver leur cohérence lors d'un boomerang, d'une rotation ou d'un écho.
- **Image de fond** : choisir une photo du téléphone, décodée et redimensionnée localement à 1600 px maximum, ajustée en couverture. Aucun transfert réseau. La sélection est gardée en mémoire avec la capture.
- Le détourage transparent est réservé au PNG des photos et selfies : l'encodeur GIF actuel ne gère pas la transparence.
- Les masques restent des propositions, sensibles aux sujets de couleur proche du fond, aux grands déplacements, au flou et aux occultations. Il n'y a pas de reconnaissance de personnes/visages ni de correction indépendante par image dans cette version.

La qualification comprend l'encodage d'un vrai GIF boomerang avec fonds recomposés, le suivi sur des images synthétiques, le chargement d'image locale via double de navigateur et la préservation des sources. Le suivi des personnes réelles, les performances et le rendu sur Android restent à qualifier.

## Nouveauté 0.9.0 — Karateoke

La page vitrine [Karateoke](karateoke/) présente le concept karaté et karaoké. Un accès est ajouté dans les réglages de SnapTempo, sans occuper la zone de capture. La préparation de session est locale, sans réservation ni envoi de données. Les informations pratiques et les coordonnées réelles restent à renseigner.

## Nouveauté 0.10.0 — Photo de référence

Dans **Réglages → Photo de référence**, charger une image du téléphone. Les contours forts sont extraits localement (lissage gaussien, gradient de Sobel, suppression des non-maxima) et affichés sur un fond entièrement transparent au-dessus de la caméra. Opacité initiale : 50 %, ajustable de 0 à 100 %. Le seuil règle la sélection des contours ; quatre couleurs sont disponibles.

Le bouton **Réf.** permet de masquer ou réafficher le calque sans perdre la référence. L'image est ajustée au cadre visible de la caméra sans déformation, en portrait et en paysage. Le calque guide le cadrage mais n'est jamais inclus dans les médias capturés (photo, selfie ou GIF). L'image reste uniquement en mémoire dans la session ; les réglages numériques et la couleur sont mémorisés localement. Pas de transmission ni de modèle externe. La détection repose sur le contraste, pas sur la reconnaissance du sujet.

## Nouveauté 0.11.0 — Silhouette et alignement

Le mode **Silhouette IA** (par défaut) utilise U²-Net-p, un réseau de détection des objets saillants (Qin et al., *Pattern Recognition*, 106, 107404, 2020). La photo redimensionnée à 320 × 320 est traitée uniquement dans un Web Worker par ONNX Runtime Web 1.17.3, en WebAssembly monothread. Le modèle public de 4,57 Mo (Apache-2.0) est téléchargé HTTPS depuis [ce miroir](https://huggingface.co/edgetools/u2netp/tree/25dee37ab19c5b6ad64ba6578eba63f1ae07720c), avec contrôle SHA-256 ; le moteur et son WASM sont téléchargés depuis jsDelivr. Aucune API de calcul distante, aucune clé, aucune transmission des photos. Les téléchargements initiaux exigent une connexion ; le cache navigateur est dépendant de Chrome. [U²-Net](https://github.com/xuebinqin/U-2-Net), [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT).

Le masque est nettoyé par filtrage spatial, élimination des petites composantes et remplissage des trous : seuls les contours extérieurs sont affichés. Le mode **Silhouette locale** réutilise la segmentation classique par contraste et distance géodésique, disponible sans téléchargement. Il sert également de secours si l'IA ne se charge pas. Les modes Contours détaillés et Photo entière restent disponibles. La simplification et le seuil ajustent le résultat.

Après import, **Aligner** active le déplacement à un doigt, le zoom et la rotation à deux doigts ; **Terminer** verrouille le cadrage et **Recentrer** réinitialise le zoom et la rotation, puis centre la silhouette détectée (ou l’image entière dans les autres modes). Les commandes et le calque sont indépendants du média capturé. Les positions sont conservées lors du changement de taille de l'aperçu. Le modèle peut confondre les objets et le fond, notamment s'ils se ressemblent ; la qualification réelle du chargement, de l'inférence et des gestes sur Android reste nécessaire.

**Qualification du modèle :** `node tests/reference-ai-real.cjs <dossier-assets>` exécute le véritable modèle et le moteur WebAssembly dans un environnement de worker reproduit par Node.js, sur une image synthétique. Le dossier contient les trois fichiers téléchargés depuis les URL définies dans `reference-ai.js` : `u2netp.onnx`, `ort.min.js`, `ort-wasm-simd.wasm`. Le test ne remplace pas une validation dans un navigateur mobile réel.

## Nouveauté 0.12.0 — Espace photo de référence

Le bouton **Réf.** de la caméra ouvre directement un écran dédié, y compris avant activation de la caméra. On peut aussi y accéder depuis les réglages. L'aperçu contient trois vues : Original, Calque (sur damier) et Superposé (sur l'original légèrement assombri). Les réglages du traitement, du seuil, de la simplification, de l'opacité et de la couleur mettent à jour l'aperçu ; les calculs des contours pendant un glissement de curseur sont temporisés de 80 ms. L'image de référence n'est pas recadrée dans l'aperçu.

En portrait, l'aperçu est au-dessus des réglages ; en paysage, il est à gauche. **Utiliser** revient à la caméra avec le calque visible. **Retour** revient sans changer sa visibilité actuelle ; les réglages sont appliqués au fil de l'eau. Sur la caméra, **Masquer/Afficher**, **Aligner** et **Recentrer** sont accessibles lorsque la référence est chargée. Les traitements et la confidentialité de la version 0.11.0 restent inchangés.

## Correction 0.12.1

Retrait du lien Karateoke dans les réglages de SnapTempo. La page indépendante reste accessible par son adresse directe.

## Nouveauté 0.13.0 — Choix de la caméra

Le bouton **Cam** ouvre un panneau de sélection au-dessus de l'aperçu. Après autorisation, la liste des entrées vidéo révélées par Chrome est proposée ; les boutons Avant/Arrière restent disponibles. La sélection agit sur l'identifiant exact du périphérique et mémorise localement les dernières caméras avant et arrière. Un identifiant mémorisé devenu indisponible est remplacé par le choix automatique ; en cas d'échec d'une sélection manuelle, l'application tente de rétablir la caméra précédente.

Le zoom natif est proposé uniquement si la caméra expose une plage de zoom exploitable et sa valeur courante. Il agit sur le flux capturé et non sur une simple mise à l'échelle de l'aperçu. La liste ne garantit pas l'accès à tous les objectifs physiques : Android et Chrome contrôlent les entrées exposées. Aucune donnée caméra ni aucun identifiant ne sont transmis par cette fonctionnalité.

## Correction 0.13.1

Les trois commandes Réf., Caméra et Réglages sont regroupées dans le même en-tête, sans chevauchement avec le logo. Caméra est accessible avant activation ; un accès alternatif est disponible dans les réglages.

## Nouveauté 0.14.0 — Zoom étendu et diagnostic

Dans Caméra, le bouton **Autoriser le zoom étendu** demande au navigateur la capacité de zoom via `getUserMedia({video:{zoom:true,...}})` sur la caméra sélectionnée. L'autorisation est facultative ; si elle échoue, l'application tente de rétablir le flux précédent sans cette contrainte. Les niveaux de zoom proposés correspondent uniquement à la plage déclarée par la caméra (aucune promesse de basculement optique). Le diagnostic affiche les entrées vidéo déclarées, les caméras sélectionnables, les entrées sans identifiant, la résolution et la plage de zoom ; il peut être copié manuellement, sans transmettre de données. Le nombre d'objectifs physiques peut rester supérieur au nombre d'entrées vidéo exposées par Chrome. Les identifiants de périphérique ne figurent pas dans le diagnostic.

## Nouveauté 0.15.0 — PWA et utilisation hors connexion

Ouvrir SnapTempo une première fois dans Chrome via GitHub Pages (HTTPS). Dans **Réglages → Installation et hors connexion**, attendre « Prêt hors connexion » puis utiliser **Installer SnapTempo**, ou le menu Chrome → Installer l'application / Ajouter à l'écran d'accueil. L'icône lance l'application en mode autonome ; le portrait et le paysage restent disponibles. Aucun APK ni serveur supplémentaire.

Le manifeste est relatif au répertoire de publication ; le service worker précharge la page et ses ressources nécessaires (y compris les icônes et les scripts de capture, d'effets et de références). Il vérifie la version du document et n'active le cache qu'après téléchargement complet. Les requêtes d'autres origines, les requêtes non GET, les médias utilisateur et les pages hors de la liste déclarée ne sont jamais mis en cache par cette logique. Le cache est dédié à SnapTempo ; l'activation d'une nouvelle version ne supprime pas les réglages ni les autres caches. Une mise à jour attend la fermeture des anciennes sessions : enregistrer les captures avant de les fermer. Aucune actualisation automatique pendant la capture.

**Test sur Android :** une fois le cache confirmé, activer le mode avion, couper le Wi-Fi, fermer puis relancer SnapTempo à partir de son icône. Activer la caméra, prendre une photo et un GIF, appliquer des effets, charger une référence en silhouette locale et enregistrer les médias. L'autorisation caméra reste nécessaire. Si Android efface les données du site, le cache doit être reconstruit avec Internet.

**Limites :** la silhouette IA reste dépendante des téléchargements externes du moteur et du modèle (version suivante prévue). Hors connexion, la silhouette locale est proposée immédiatement. Les captures non enregistrées restent en mémoire uniquement ; elles ne sont pas persistées par l'installation PWA. Les objectifs disponibles restent ceux exposés par Chrome.

## Nouveauté 0.16.0 — Ergonomie caméra

Le viseur conserve ses dimensions en portrait et en paysage. L'en-tête est réduit aux commandes utiles : retardateur, référence, choix de l'objectif et réglages. Le retardateur passe successivement de 0 à 3, 5 puis 10 secondes à chaque appui ; il reste également configurable dans les réglages. Le bouton Basculer près du déclencheur permet de changer de caméra avant/arrière sans ouvrir le panneau de sélection. Le son est déplacé dans les réglages.

Les niveaux de zoom réellement exposés par le flux sont accessibles directement dans le viseur ; un pincement à deux doigts ajuste le zoom matériel lorsque la caméra le permet, sans modifier la taille du cadre. Lors de l'alignement d'une référence, le pincement reste réservé à celle-ci. Une grille des tiers facultative se superpose uniquement à la zone vidéo et ne figure pas dans les captures. Les commandes et la grille sont masquées pendant la capture.

Le réglage « Reprendre au démarrage (si autorisée) », désactivé par défaut, ne tente un démarrage automatique qu'après activation volontaire de l'option et confirmation d'une autorisation caméra déjà accordée. Le comportement manuel reste inchangé pour les autres utilisateurs. Le service worker est versionné pour cette mise à jour ; les ressources IA distantes sont inchangées.

## Nouveauté 0.17.0 — IA embarquée et confidentialité

Le modèle U²-Net-p et ONNX Runtime Web 1.17.3 (moteur JavaScript et WASM SIMD et non-SIMD) sont hébergés dans `vendor/ai/` du dépôt. Le worker ne charge plus aucune ressource depuis jsDelivr ou Hugging Face : il utilise uniquement les chemins de SnapTempo. Les fichiers d'origine et leurs licences sont conservés sans modification ; les sources et empreintes sont documentées dans `vendor/ai/ASSETS.md`.

Le cache PWA comprend les quatre ressources IA (environ 25,4 Mo). Il vérifie leurs SHA-256 et la version de la page avant activation ; un téléchargement incomplet ou corrompu ne remplace pas le cache précédent. Le réglage Installation et hors connexion confirme « Prêt hors connexion (IA incluse) » lorsque toutes les ressources sont disponibles. Le premier téléchargement et les mises à jour nécessitent Internet. L'IA utilise toujours WebAssembly monothread sur le téléphone. Si l'inférence est indisponible, la silhouette classique continue de fonctionner.

La page de capture applique une politique CSP interdisant les connexions HTTP externes depuis la page, les scripts externes et les objets embarqués. Le worker IA pointe uniquement vers les assets locaux. Cette politique n'est pas une garantie contre les fonctions de synchronisation d'Android ou les partages volontaires ; elle ne s'applique pas aux autres pages indépendantes du site ni à l'intégralité du navigateur. Les photos et GIF restent locaux et les captures non exportées ne sont pas ajoutées au cache.

**Test sur Pixel :** attendre la confirmation du cache complet, couper Wi-Fi et réseau mobile, relancer l'application installée, importer une référence et sélectionner Silhouette IA. Vérifier le résultat sans connexion. `node tests/reference-ai-real.cjs` exécute le modèle et le vrai moteur WASM depuis les ressources embarquées, dans un environnement worker reproduit par Node et sans autoriser d'URL externe.

## Nouveauté 0.18.0 — Galerie et retouches

La galerie dispose de miniatures agrandies, d'un compteur et de trois filtres : Tout, Photos (selfies compris), GIF. La barre de retouche permet le retour direct à la galerie, le passage à la capture précédente ou suivante dans le filtre actif et la comparaison avec l'original. Un balayage horizontal sur l'aperçu reproduit la navigation. Les commandes de navigation sont mises en attente pendant un rendu ou le marquage du sujet.

Le bouton Original/Retouche affiche alternativement le fichier original et la dernière version calculée, sans modifier les pixels ni la configuration d'effet. Les commandes d'export sont désactivées pendant la consultation de l'original pour éviter toute confusion ; la sélection d'un nouvel effet revient au rendu retouché. Une suppression demande confirmation et ne supprime pas les fichiers déjà exportés.

Les effets et animations non neutres peuvent être ajoutés ou retirés des favoris. Les catégories Favoris effets et (pour les GIF) Favoris animations offrent un accès rapide à ces sélections. Seuls leurs identifiants sont enregistrés dans le stockage local du navigateur ; les médias restent dans la mémoire de session comme auparavant. Les photos à conserver doivent être exportées. Le modèle IA et la politique de confidentialité de la version 0.17.0 restent inchangés.

## Nouveauté 0.19.0 — Assistance au cadrage

Après chargement d'une référence, utilisez **Aide** dans les commandes de superposition. Un indicateur donne une correspondance estimée de 0 à 100 % et une indication de repositionnement (gauche, droite, haut, bas, rapprochement ou éloignement). Le rapport est calculé environ toutes les 500 ms à partir des contours, sur une image dont le côté long est limité à 144 pixels. La référence est projetée avec son placement, son échelle et sa rotation ; le flux selfie tient compte du miroir d'aperçu. Une scène pauvre en contours ou ambiguë ne produit pas de recommandation fiable.

Cette méthode est une comparaison géométrique de contours (distance de Chamfer et recherche de translations/échelles) et non une reconnaissance certaine du sujet. Le pourcentage indique la correspondance estimée à la position actuelle, pas une probabilité ni une mesure physique. Les écarts importants, les changements de perspective, la rotation ou les arrière-plans complexes peuvent rendre le résultat ambigu. L'indicateur ne déclenche pas automatiquement la photo.

L'assistance est facultative, sans nouvelle dépendance IA et sans transfert d'image. Elle cesse de traiter les images pendant une capture, un alignement manuel, un dialogue, une mise en arrière-plan ou lorsque la référence est masquée. Les indications ne sont jamais intégrées dans les médias capturés.

## Nouveauté 0.20.0 — Déclenchement automatique sur référence

En mode Photo ou Selfie, chargez et affichez une référence, puis appuyez sur **Auto** pour armer une seule prise. L'assistance s'active et une barre indique la stabilité. Le déclenchement intervient immédiatement lorsque quatre observations fraîches au minimum, sur au moins 1,5 seconde, indiquent un score d'au moins 82 %, un décalage d'au plus 3 % sur chaque axe, une échelle proche (±8 %), une correspondance non ambiguë et de faibles variations de luminance de la scène. Ces seuils sont des heuristiques, non une mesure certifiée de mise au point ou d'identité.

Le mode Auto ne modifie pas le réglage du retardateur : il le contourne uniquement pour la prise automatique afin de conserver le cadrage détecté. Il reste désarmé après la capture, après 30 secondes sans résultat, en cas de changement de contexte (caméra, zoom, référence, mode, dialogue, arrière-plan) ou lorsque l'utilisateur l'annule. Aucune capture automatique en mode GIF ni en démonstration. La prise manuelle conserve son comportement. Le traitement reste entièrement local et fonctionne hors ligne avec le cache PWA disponible.

Les seuils sont à valider sur téléphone et avec des scènes réelles ; la mesure de stabilité échantillonne les images et ne garantit ni l'absence de mouvement entre observations ni la netteté de la photo.

## Correction 0.20.1 — Accès à l'aide

La page de référence propose désormais **Utiliser avec aide au cadrage** pour activer directement la comparaison. Le bouton **Aide au cadrage** (ou **Aide activée**) dispose de son propre groupe de commandes dans le viseur, avec Auto lorsque celui-ci est disponible. La version de l'interface est affichée dans les réglages indépendamment de la version du cache hors connexion.

## Correction 0.20.2 — Flèches de cadrage

Le viseur affiche une grande flèche (huit directions possibles) indiquant où orienter le téléphone, et non dans quel sens déplacer le sujet. Les directions diagonales combinent les écarts horizontal et vertical. Deux flèches divergentes ou convergentes et un libellé invitent respectivement à rapprocher ou éloigner le téléphone. Un repère circulaire vert indique une correspondance proche. Une scène ambiguë ou une référence insuffisante ne génère pas de fausse direction. Le seuil de déclenchement automatique reste inchangé.

## Correction 0.20.3 — Petit repère de position

Un cercle fixe de 30 pixels au centre de l'image et un point mobile de 12 pixels indiquent le décalage mesuré sur la photo de référence. Orientez le téléphone vers le point mobile jusqu'à ce qu'il rejoigne le cercle. Le point et le cercle deviennent verts lorsque les critères géométriques et le score du déclenchement automatique sont atteints (indépendamment du délai de stabilité). Les flèches restent présentes en petit format pour préciser le sens ou la distance. Le repère respecte le cadre réellement affiché, disparaît si la correspondance est ambiguë et ne figure jamais dans les captures. Il ne mesure pas l'inclinaison physique du téléphone.

## Nouveauté 0.21.0 — Disque de guidage en perspective

L'aide au cadrage estime une homographie entre la photo originale projetée dans le viseur et la caméra, avec détection locale de points d'intérêt, descripteurs de patches normalisés multi-orientations et multi-échelles, correspondances mutuelles et estimation robuste RANSAC. Une répartition suffisante des points et un faible résidu sont exigés. Le disque est la projection d'un cercle virtuel par cette homographie ; sa position, sa taille, sa déformation projective et son repère périphérique évoluent avec l'écart de cadrage. Le repère fixe reste circulaire.

Le guidage est un **recalage projectif relatif**, pertinent en particulier si les points correspondent à une surface approximativement plane. Il n'est pas une mesure métrique des six degrés de liberté pour une scène 3D quelconque : sans calibration ni modèle 3D, les composantes physiques de translation et de rotation ne sont pas séparables de manière unique. Sur une scène pauvre en texture ou lorsque le recalage n'est pas confirmé, le repère indique explicitement le repli 2D et n'invente aucune rotation.

Le déclenchement automatique en guidage perspective (activé par défaut) exige, en plus des conditions historiques de correspondance et de stabilité, une transformation projective proche de l'identité. Le réglage **Guidage par disque en perspective** permet de revenir au mode 2D, où seul le critère historique s'applique. Aucun transfert, aucun serveur ni nouvelle dépendance externe ; le moteur est inclus dans le cache hors connexion.

## Nouveauté 0.22.0 — Reconnaissance indépendante de la densité des contours

En mode perspective, la référence est vérifiée à partir de la texture originale, et non du nombre de pixels du contour. Pour les modes IA et Silhouette locale, le masque du sujet élimine l'arrière-plan des régions de référence utilisées pour le recalage et la vérification. Pour Photo et Contours, la scène entière reste intentionnellement utilisable. Une homographie candidate est vérifiée sur des patches texturés distribués sur une grille 8 × 8, au plus un par case, avec corrélation normalisée, couverture spatiale et cohérence géométrique. Le score de cadrage associe la similitude visuelle compensée et l'écart de position projeté ; les nombres de points de contour et de points homologues ne lui donnent aucun bonus. Un minimum de preuves reste nécessaire pour estimer et vérifier une transformation. Le score reste heuristique, non une probabilité.

En 2D, l'échantillonnage et les contributions sont équilibrés par zone ; dupliquer ou surreprésenter des points dans une région ne rend pas le cadrage plus fiable. Le champ de distances doit présenter une structure exploitable et la solution doit se distinguer de ses alternatives. Le système reste conservateur en cas de texture, de perspective ou de segmentation insuffisante. Le déclenchement en mode perspective utilise directement le nouveau score plutôt que le score de contours, toujours avec seuil 82 %, validation géométrique et stabilité. Les seuils restent à qualifier sur images réelles.

## Nouveauté 0.23.0 — Search géométrique directionnel multirésolution

Le moteur 2D reprend le principe du Directional Chamfer Matching, sans reproduire une implémentation propriétaire. Il estime l'orientation axiale locale des contours par covariance du voisinage et exclut les orientations indéterminées aux jonctions. Huit classes d'orientation modulo 180° alimentent des champs de distance directionnels. Le score combine 60 % de proximité géométrique et 40 % de proximité directionnelle, avec une contribution équilibrée entre régions de référence. Ajouter des points de contour ne constitue pas un bonus.

La recherche grossière s'effectue à demi-résolution sur des translations, des échelles et des rotations dans le plan. Jusqu'à douze hypothèses distinctes sont affinées sur l'image de 144 pixels de côté maximal, puis comparées à leurs concurrentes pour détecter les ambiguïtés. La rotation explore initialement ±30° puis affine jusqu'à ±36°. Un résultat fiable indique le sens de rotation du téléphone et l'orientation du repère sur le disque. Le déclenchement 2D exige en plus un roulis résiduel d'au plus 4° ; les seuils historiques de score et de stabilité restent inchangés.

Le recalage projectif vérifié reste prioritaire : le Search 2D n'est exécuté qu'en son absence ou lorsque le mode 2D est sélectionné. Il ne valide pas à lui seul les six degrés de liberté d'une scène 3D. Tout le traitement est embarqué dans la PWA, sans service distant ni nouvelle dépendance. Les essais synthétiques couvrent les combinaisons translation/échelle/rotation, les contours parasites, les cibles dupliquées et le verrou de déclenchement. La robustesse et la cadence sur téléphone réel restent à qualifier.


## Nouveauté 0.24.0 — Contours vidéo en direct

Une fois une référence chargée, **Contours vidéo** affiche un deuxième calque dans le viseur, indépendant du calque de référence. Les contours de la caméra sont roses pour distinguer les deux tracés. Les deux utilisent exactement le même mode de traitement (contours détaillés, silhouette locale ou silhouette IA), le même seuil, la même simplification lorsqu'elle s'applique et la même opacité. En mode Photo entière, le bouton est masqué car aucun contour n'est défini. Le masquage de la référence seule permet de conserver les contours vidéo.

La résolution maximale de traitement est identique à celle du chargement d'une référence (1024 pixels sur le côté long), la segmentation locale utilise le même redimensionnement à 192 pixels, et l'IA le même modèle et la même entrée carrée de 320 pixels. Le traitement vidéo est effectué dans un worker local, avec au plus une image en cours et une nouvelle observation toutes les 125 ms au plus vite. La session IA est réutilisée entre les images. Il ne s'agit pas d'une garantie de 8 images/s : la cadence réelle dépend de la résolution et du temps de traitement, en particulier en IA. Le calque peut donc être décalé dans le temps en cas de mouvement.

Les calques suivent le cadrage affiché et le miroir selfie. Le traitement est arrêté pendant le retardateur, la capture, les changements de contexte, l'alignement manuel et les dialogues, et aucune image n'est envoyée sur le réseau. Les contours ne figurent pas dans les médias enregistrés. Le moteur de recherche et les critères de déclenchement de la version précédente restent inchangés. Cette option est désactivée initialement pour préserver la fluidité du viseur et la batterie.

## Nouveauté 0.25.0 — Disque de déformation même sans texture

Le repère fixe reste affiché lorsque l'assistance est active, même lorsqu'aucune pose n'est reconnue ; le disque mobile n'est pas inventé en l'absence de mesure. Le masquage de la photo de référence ne masque plus l'assistance. L'activation des contours vidéo active également l'aide au cadrage ; le bouton d'aide permet toujours de la désactiver manuellement. Le repère fixe s'affiche dès l'activation, avant la première estimation. Le disque projectif confirmé reste prioritaire et conserve son tracé plein.

En cas d'échec du recalage projectif, une recherche affine bornée affine jusqu'à cinq hypothèses de similitude avec étirement anisotrope, axe d'étirement, rotation, échelle et translation. La déformation est estimée via les champs de distances directionnels pondérés spatialement ; les tangentes sont transformées avec la matrice affine. Une mesure provisoire n'est affichée que si elle améliore suffisamment la correspondance, obtient un score suffisant et se distingue de ses concurrentes, y compris via une recherche globale de translations pour détecter les copies multiples. Les seuils de score affine (0,70), d'amélioration (0,07) et de séparation (0,06) sont des heuristiques à qualifier sur téléphone. Le cercle transformé est dessiné en pointillés pour indiquer qu'il s'agit d'une déformation d'image estimée, non d'une pose 6D validée. Si les deux recherches échouent, le repère fixe seul reste affiché. Le déclenchement automatique en mode perspective exige toujours une homographie vérifiée et proche de l'identité ; la déformation affine ne peut pas l'autoriser. Tests synthétiques : étirement horizontal, vertical, oblique, identité et cibles concurrentes.


## Correction 0.25.1 — Un seul écran caméra

Le mode de traitement « Photo entière » a été retiré du viseur : l'image originale reste consultable dans l'onglet Original de l'éditeur de référence et disponible pour le recalage projectif, mais le calque affiché sur la caméra est toujours transparent hors des contours. Les préférences précédemment enregistrées avec le mode Photo entière sont migrées vers Contours détaillés ; le seuil, l'opacité et les autres réglages sont conservés. Une protection dans le rendu interdit aussi la réapparition d'une photo opaque si un ancien identifiant de mode subsiste. Les contours vidéo et le disque de guidage restent disponibles.

## Nouveauté 0.26.0 — Recalage sur les contours réellement affichés

Le Search utilise le même raster alpha que le calque vidéo rose produit par le worker (mode, seuil et simplification identiques à la référence). Il reste alimenté même lorsque l'utilisateur masque ce calque mais conserve l'aide active. Le calque de référence est projeté avec sa position, sa rotation et son échelle avant réduction. Une réduction par maximum d'alpha conserve les traits fins au lieu de les faire disparaître par moyennage. Une observation n'est calculée qu'une fois pour une géométrie de référence donnée ; les changements de caméra, de zoom, de réglage ou de référence invalident les résultats.

En silhouette, le moteur recherche la géométrie à une tolérance spatiale plus large pour absorber de petites différences de segmentation, puis contrôle la couverture dans les deux sens, avec une contribution équilibrée entre régions. Une forme partiellement occultée peut être reconnue sans que ses points manquants soient ignorés arbitrairement. Le score de cadrage à la position actuelle reste calculé à la tolérance stricte historique ; le déclenchement 2D exige également une couverture stricte d'au moins 82 %. Une observation vidéo de plus d'une seconde ne peut pas déclencher une photo ; elle est signalée comme différée lorsqu'elle sert au guidage. Le recalage projectif indépendant reste disponible, et une correspondance fraîche sur les contours peut rejeter une estimation de texture contradictoire. Le mode perspective exige toujours une homographie vérifiée pour le déclenchement, et le disque affine provisoire reste indicatif. Le traitement ne constitue pas une mesure métrique 6D.

Les tests synthétiques couvrent les contours fins, les silhouettes décalées en présence d'occultations et de régions parasites, la déformation affine, la réutilisation et l'invalidation des observations et le blocage Auto sur une observation périmée. La stabilité réelle de la segmentation IA sur un téléviseur affichant un programme changeant et la cadence sur téléphone restent à qualifier.

## Nouveauté 0.27.0 — Suivi géométrique asynchrone

La recherche sur les contours et la vérification projective sont exécutées dans un Web Worker local. Une demande de chaque type au maximum peut être en cours ; les changements de contexte annulent le worker et ses réponses. Le viseur actualise son état jusqu'à 10 fois par seconde, sans refaire une recherche sur la même observation. La cadence effective dépend du temps de segmentation, du Search et de la disponibilité de la vidéo.

Pour les silhouettes, la distance de Chamfer orientée utilise un résidu quadratique borné et une pondération régionale favorisant les segments cohérents et allongés. La couverture bidirectionnelle reste obligatoire. Le score affiché est une mesure de proximité robuste, distincte du score strict utilisé pour l'Auto. Après une reconnaissance globale, le suivi explore un voisinage de la transformation précédente, avec retour à la recherche globale au plus tard au bout de 1,2 s ou à la perte de support. Le mode Auto demande uniquement des recherches globales pour le recalage de contours et n'utilise jamais une observation ancienne ou prélevée avant son armement. La perspective vérifiée reste nécessaire lorsque le repère de pose est activé. Le repère affine reste provisoire ; ses paramètres ne sont pas une pose métrique 6D.

Les flèches varient de taille selon l'écart de position. Le diagnostic caméra présente les dernières durées de calcul, l'âge des observations et les fréquences de résultats réellement mesurées. Aucun flux n'est transmis à un serveur. Le worker est inclus dans le cache PWA. La fluidité de l'IA et la cadence cible de 5 à 10 estimations/s restent à qualifier sur le téléphone réel.

## Correction 0.27.1

Le diagnostic du cadrage est accessible directement dans les réglages pendant l'utilisation de la caméra. Il conserve les derniers états, erreurs, nombres de demandes et réponses, ainsi que les temps de traitement. Les workers de recalage par contours et de perspective sont indépendants : une erreur de perspective ne doit plus interrompre le Search. Le dernier recalage du contexte courant reste indicatif pendant une extraction lente, avec interdiction de déclencher automatiquement sur une observation périmée. L'attente des contours est distinguée de l'attente d'un recalage. La cause exacte du blocage sur téléphone reste à confirmer.

## Correction 0.27.2

Le diagnostic sur Pixel (0.27.1) montre une erreur de clonage au départ du worker de perspective : le cache de référence contenait la source DOM. Le message envoyé est désormais limité aux descripteurs numériques et aux échantillons de vérification. Un test de régression applique le clonage structuré réel à ce message et vérifie que la source DOM et les métadonnées du cache ne sont pas transmises.

Mesures sur le téléphone avant correction : Search global 161 ms, extraction IA 1383 ms, âge du résultat 1637 ms, cadence 0,7 Hz, score strict 57 %. La cadence est donc principalement limitée par la segmentation IA. Le seuil de fraîcheur et les conditions du déclenchement automatique sont inchangés. Pour comparer la latence sans IA, sélectionner le mode « Silhouette locale » dans les réglages de la référence. La réussite de la perspective sur cette scène réelle reste à vérifier.

## Nouveauté 0.28.0 — Suivi hybride des silhouettes IA

Le mode silhouette IA continue de produire périodiquement une segmentation réelle. Une seconde voie asynchrone suit la géométrie de cette silhouette dans les images intermédiaires, par correspondance de petites fenêtres texturées proches de sa frontière. Les correspondances sont vérifiées dans les deux sens, ambiguïtés et zones uniformes exclues, puis une transformation affine est estimée robustement (consensus spatial et résidu). Le suivi se rapporte toujours à l'image d'ancrage IA, pas à une chaîne de transformations accumulées. Une perte de support, une géométrie invalide, une ancre de plus de quatre secondes ou un résultat tardif suspend le suivi jusqu'à une nouvelle segmentation. Les réponses d'anciens contextes sont ignorées.

Le contour rose est projeté dans le viseur et le Search utilise exactement le raster projeté réduit. Une image suivie porte l'heure de sa propre acquisition ainsi que celle de l'ancre IA. Elle fournit du guidage indicatif, jamais une preuve indépendante autorisant le déclenchement automatique. La perspective vérifiée conserve sa voie indépendante et ses conditions existantes ; une estimation incohérente avec les contours frais reste rejetée. Le diagnostic distingue la cadence IA, le flux optique, le Search et la perspective. Le rafraîchissement cible du suivi est de 5 à 10 Hz ; cette cadence et la qualité sur Pixel restent à mesurer.

La PWA inclut les deux scripts de flux optique dans son cache. Aucun modèle supplémentaire, serveur ou transmission d'image n'est nécessaire.
