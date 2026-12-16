# Plan : assistant IA de l'agriculteur (image + voix wolof)

Date : 2026-12-10

## Résumé

L'agriculteur doit pouvoir « parler » à l'application en wolof et lui montrer ses produits en photo, sans avoir à lire ni écrire. L'assistant comprend la photo (quel produit, quelle qualité), comprend la voix (« dama bëgg jaay 50 kilo tamaate, 400 dërëm kilo bi »), propose l'action correspondante, la redit à voix haute en wolof et attend une confirmation par un gros bouton ou par la voix.

## État de départ (constaté avant la phase 0, corrigé depuis : voir l'état de chaque phase)

| Élément | Fichier | Problème |
|---|---|---|
| Transcription | `backend/app/routers/speech.py` | Whisper d'OpenAI **ne prend pas en charge le wolof** (aucun code `wo` dans sa liste de langues). `language="wo"` échoue : la route renvoie 502. Whisper n'est d'ailleurs pas installé dans `.venv`. |
| Vision | `backend/app/routers/vision.py` | Modèle `gemini-1.5-flash` arrêté par Google (fin septembre 2025). Toute erreur renvoie la réponse démo « Tomate » : en production, l'identification renvoie donc toujours « Tomate » sans prévenir. Pas de limite de taille, pas d'authentification. |
| Extraction | `backend/app/routers/product_voice.py` | Même modèle arrêté → 502 dès qu'une clé est configurée. |
| SDK | `backend/requirements.txt` | `google-generativeai` est remplacé par `google-genai`. |
| Voix de sortie | `NewProductForm.tsx`, `guide/page.tsx` | `speechSynthesis` en `fr-FR` : l'agriculteur wolophone entend du français. |
| Hébergement | `render.yaml` | Offre gratuite (512 Mo de RAM) : impossible d'y faire tourner un modèle vocal local. |

## Architecture cible

```
Téléphone (PWA)                     Backend FastAPI                         Fournisseurs
───────────────                     ───────────────                         ────────────
📷 photo compressée ───────────────► /api/ai/vision ──────────────────────► Gemini (modèle configurable)
🎤 audio ≤ 30 s (webm/ogg) ────────► /api/ai/assistant
                                       1. transcription (asr.py) ─────────► fournisseur ASR wolof (choisi en phase 1)
                                       2. intention + champs (intent.py) ─► Gemini, sortie JSON validée par Pydantic
                                       3. réponse : {intention, champs, phrase_a_dire, demo}
🔊 lecture en wolof ◄──────────────── clips préenregistrés + nombres composés (phase 4)
✅ confirmation (bouton/voix) ──────► écriture via les fonctions SQL sécurisées existantes
```

Intentions de départ : `publier_produit`, `modifier_stock`, `voir_commandes`, `accepter_commande`, `refuser_commande`, `voir_argent`, `aide`, `inconnu`. Rien n'est écrit en base sans confirmation explicite de l'agriculteur.

## Étapes

### Phase 0 : fondations (aucun choix à faire, à lancer tout de suite)

1. **Migrer vers `google-genai`** (`backend/requirements.txt`, nouveau `backend/app/ai/gemini.py`)
   - Client unique, modèle lu depuis `GEMINI_MODEL` (valeur par défaut choisie après `client.models.list()`), timeout, sortie JSON structurée.
   - Risque : faible.
2. **Corriger `vision.py`**
   - Limite 8 Mo, vérification de signature JPEG/PNG/WebP, décodage dans le `try`, `asyncio.to_thread` pour PIL et Gemini.
   - Sans clé : `demo: true`. Fournisseur en panne : 502 clair. Plus jamais de fausse « Tomate ».
   - Risque : faible.
3. **Protéger les routes IA** (`backend/app/auth.py`)
   - Vérifier le JWT Supabase (`Authorization: Bearer`), rôle `agriculteur` ou `livreur`, limite de débit par utilisateur (ex. : 30 appels/heure).
   - Frontend : `frontend/src/lib/api.ts` envoie le jeton de session.
   - Risque : moyen (à tester avec un vrai compte).
4. **Tests** (`backend/tests/test_vision.py`, `test_ai_auth.py`) avec Gemini simulé.

### Phase 1 : choisir la reconnaissance vocale wolof (décision fondée sur des mesures)

1. **Constituer un jeu de test** : 50 à 100 enregistrements réels d'agriculteurs (avec leur accord), phrases typiques de vente, mélange wolof-français, bruit de marché ou de champ. Transcription de référence par un locuteur natif.
2. **Comparer trois options** avec un script `backend/scripts/benchmark_asr.py` : taux d'erreur par mot (WER), exactitude des nombres et prix, latence en 3G, coût pour 1 000 messages.

| Option | Avantages | Inconvénients |
|---|---|---|
| Gemini (audio en entrée) | Une seule API, pas de serveur à gérer, comprend aussi l'intention en un appel | Qualité en wolof inconnue, à mesurer |
| [CAYTU/whosper-large-v2](https://huggingface.co/CAYTU/whosper-large-v2) (Whisper large affiné wolof, Apache-2.0) | Conçu pour le mélange wolof-français | Nécessite un GPU (Hugging Face Inference Endpoint ou équivalent), coût fixe |
| [sokho2/mms-300m-wolof](https://huggingface.co/sokho2/mms-300m-wolof) (MMS affiné wolof) | Petit modèle, meilleurs chiffres annoncés (WER 13,6 % sur son propre jeu de test) | Chiffres non vérifiés, jeu d'entraînement non précisé ; à héberger hors de Render gratuit |

3. **Décision** consignée dans ce document, puis implémentation dans `backend/app/ai/asr.py` avec une interface commune (`transcribe(audio, langue) -> Transcription`) pour pouvoir changer de fournisseur sans toucher aux routes.
4. Retirer Whisper et `language="wo"` de `speech.py`.

#### Mode d'emploi du banc d'essai (outil prêt)

État : le code est prêt (`backend/app/ai/asr.py`, `backend/scripts/benchmark_asr.py`, testé). Il manque les enregistrements.

1. **Collecte** (avec accord écrit ou enregistré de chaque personne) : 50 à 100 messages vocaux de 5 à 20 secondes, de préférence enregistrés comme sur l'application (téléphone tenu à la main, dehors). Notes vocales WhatsApp acceptées (`.ogg`/`.opus`). Varier : hommes et femmes, régions (Niayes, bassin arachidier, Casamance, vallée du fleuve), âges, bruit de fond. Contenu : ventes réelles (« Am naa 20 sac soble, 300 dërëm kilo bi »), stocks, questions sur les commandes, mélanges wolof-français.
2. **Référence** : un locuteur natif écrit exactement ce qui est dit, nombres en chiffres, dans `backend/asr_dataset/references.csv` (modèle : `backend/scripts/asr_references.example.csv`). Le dossier `backend/asr_dataset/` est ignoré par git : les voix ne quittent pas votre machine, sauf vers les fournisseurs testés.
3. **Fournisseurs** : `GOOGLE_GEMINI_API_KEY` pour Gemini ; pour un modèle Hugging Face, créer un Inference Endpoint (ex. `CAYTU/whosper-large-v2`) et renseigner `HF_ASR_ENDPOINT_URL` et `HF_API_TOKEN` dans `backend/.env`.
4. **Lancer** depuis `backend/` :
   `.venv/Scripts/python -m scripts.benchmark_asr --dataset asr_dataset --providers gemini,huggingface`
   Résultats : `backend/asr_results/resume.md` (tableau) et `details.csv` (ligne par ligne).
5. **Décider** : critère prioritaire « Nombres exacts » (prix et quantités), puis WER, puis latence et coût. Seuil proposé : au moins 95 % de nombres exacts. Mettre `ASR_PROVIDER_WO` sur le gagnant dans `.env` et dans Render, et consigner les chiffres ici.

Le format WebM (enregistrement par défaut de Chrome) n'est pas dans la liste officielle des formats audio de Gemini : le banc d'essai doit inclure quelques audios enregistrés depuis l'application pour le vérifier.

### Phase 2 : assistant vocal

État (2026-12-10) : livré.
- Backend : `backend/app/routers/assistant.py`, routes `POST /api/ai/assistant/texte` et `POST /api/ai/assistant/voix` (agriculteurs uniquement). Le serveur renvoie des données structurées (intention, produit, champs manquants, confiance, besoin de confirmation) ; confiance < 0,6 → `inconnu`. Mode démo par mots-clés fr + wo sans clé Gemini.
- Frontend : `components/voice/` (`useVoiceCapture`, `VoiceButton`, `ConfirmBar`, `speak`) partagé avec le livreur, `components/farmer/FarmerAssistant.tsx` sur l'accueil. Les phrases redites viennent de `i18n.ts` (relisibles par un locuteur natif), jamais du modèle. En wolof, aucune voix française ne lit du wolof : texte affiché en gros tant que les clips de la phase 4 n'existent pas.
- Publier : les champs compris sont transmis à l'écran « nouveau produit » (`lib/productPrefill.ts`), où l'agriculteur vérifie avant de publier. Commandes, argent, aide : navigation directe. Accepter ou refuser une commande : l'assistant ouvre les commandes, la décision reste un bouton.
- Limite actuelle : en wolof, l'assistant n'entend rien tant que `ASR_PROVIDER_WO` vaut `none` (phase 1).

Conception initiale :

1. **Route `POST /api/ai/assistant`** (`backend/app/routers/assistant.py`)
   - Entrée : audio + contexte (écran courant, langue). Sortie : modèle Pydantic `AssistantReply` (intention, champs, phrase à dire, confiance, `demo`).
   - Confiance faible → l'assistant redemande au lieu de deviner.
2. **Composants partagés** (`frontend/src/components/voice/`)
   - `VoiceButton` (appui maintenu, 30 s max, onde visible), `SpeakBack` (lecture wolof), `ConfirmBar` (gros boutons ✅ / ❌).
   - Extraire la logique audio de `NewProductForm.tsx` (581 lignes) vers ces composants.
3. **Brancher les intentions** sur les écrans existants : nouveau produit, commandes, portefeuille, guide.
4. **Tests** : intentions simulées, champs manquants, confiance faible, refus sans confirmation.

### Phase 3 : vision enrichie

État (2026-12-10) : livré, sauf la réponse vocale enchaînée en wolof (dépend des phases 1 et 4).
- `POST /api/vision/identify` renvoie aussi `est_produit_agricole`, `qualite` (bonne / moyenne / faible), `maturite` (vert / mûr / trop mûr) et `defauts` (liste fermée : taches, meurtrissures, moisissure, insectes, flétri, abîmé). Toute valeur hors liste est ignorée ; une photo hors sujet a confiance 0 et aucune qualité. Le modèle n'a pas le droit de donner un prix.
- `GET /api/v1/prix-indicatif?nom=&categorie=&region=` (`backend/app/routers/market.py`, utilisateur connecté) : médiane et quartiles des prix/kg publiés sur Bana-Bana ces 90 derniers jours, même catégorie, nom proche, **une annonce par vendeur** (la plus récente) pour qu'un seul agriculteur ne fixe pas le prix ; produits épuisés compris (leur prix a été réellement proposé) ; région d'abord si elle compte au moins 3 vendeurs, sinon national ; moins de 3 vendeurs → `disponible: false`, aucune suggestion. Limite : `products.region` n'est pas encore rempli à la publication, donc le calcul est national pour l'instant.
- Le nom enregistré en base est le nom de référence en français (photo comme tuiles) ; le libellé wolof n'est qu'affiché, pour que les annonces des agriculteurs wolophones et francophones se comparent.
- Écran « nouveau produit » : qualité et défauts en pastilles traduites, prix indicatif avec bouton « Prendre ce prix », équivalent en dërëm sous le prix en wolof, boutons ± pour prix et quantité (plus de clavier obligatoire). Après « Oui » sur la photo, la question « C'est {nom}. Combien de kilos ? » est dite en français ; en wolof elle reste affichée tant qu'il n'y a ni voix wolof ni clips (phase 4).
- Corrections issues de la revue UX de la phase 2 : plus de voix française pour du wolof (bouton « Lire l'écran », guide), micro masqué en wolof tant que la transcription wolof n'est pas active, erreurs réseau distinctes (hors ligne, lent, délai de 25 s), audio Opus mono 24 kb/s, appuis trop courts ignorés, accepter / refuser une commande ouvre la liste sans faux ✅.

Conception initiale :

- Identification + catégorie + nom wolof + indication de qualité (maturité, défauts visibles) + rejet des photos qui ne montrent pas un produit agricole.
- Enchaînement naturel : photo → l'assistant dit « Tamaate la. Ñaata kilo nga am ? » → l'agriculteur répond à la voix.
- Proposition d'un prix indicatif à partir des prix déjà publiés sur la plateforme (pas d'invention par le modèle).

### Phase 4 : voix de sortie en wolof

État (2026-12-10) : mécanisme livré, **clips à enregistrer** (aucun pour l'instant : l'interface se comporte comme avant).
- Une phrase dite (`lib/spoken.ts`) = son texte affiché + une suite de clips : morceaux fixes des textes de `i18n.ts` (`msg.<clé>.<n>`, le texte entre les `{variables}`), nombres composés comme en wolof (`lib/spokenCore.ts` : 160 → « téeméer ak juróom benn fukk »), prix dits en dërëm quand le compte tombe juste (`unit.derem`, sinon `unit.franc`), produits courants (`produit.<nom>`).
- `say()` (`components/voice/speak.ts`) joue la suite de clips **seulement si tous existent** ; sinon synthèse vocale de l'appareil si elle parle la langue, sinon rien (texte affiché). Un nom de produit inconnu n'a pas de clip : la phrase n'est pas dite plutôt que dite à moitié.
- Branché sur : réponses de l'assistant, question après la photo (« Tamaate la. Ñaata kilo nga am ? »), étapes du guide (le bouton 🔊 réapparaît en wolof dès que les clips de l'étape existent).
- Tests : `npm test` (node --test, sans dépendance) sur les nombres, les prix, le découpage des textes.

Mode d'emploi pour enregistrer les clips :
1. Le locuteur ouvre `/voix-wolof` (outil interne, rien n'est envoyé sur Internet) sur un ordinateur ou un téléphone avec un bon micro, dans un endroit calme.
2. Pour chaque texte : 🎙 Enregistrer, lire, ⏹ Arrêter, réécouter, refaire si besoin. Les morceaux s'enchaînent avec des nombres ou des noms : ton neutre au début et à la fin. Toute faute de wolof repérée se corrige d'abord dans `i18n.ts` (et l'identifiant du clip ne change pas).
3. « Tout télécharger » puis convertir en mp3 mono (lu partout, y compris sur iPhone, et mis en cache hors ligne par la PWA) :
   `for f in *.webm *.ogg *.m4a; do [ -e "$f" ] && ffmpeg -i "$f" -ac 1 -b:a 32k "${f%.*}.mp3"; done`
4. Copier les mp3 dans `frontend/public/audio/wo/`, lancer `npm run audio:manifest`, vérifier sur un téléphone, commiter.
5. Si un texte de `i18n.ts` change, réenregistrer ses clips (l'outil liste les manquants ; un clip périmé doit être supprimé à la main).

Reste à faire : enregistrer les clips (environ 100 depuis le passage à la liste des phrases dites ; voir /voix-wolof), dire aussi les erreurs et le prix indicatif, préchargement hors ligne des clips les plus courants, puis évaluer la synthèse wolof pour les phrases libres.

Conception initiale :

- **Clips préenregistrés** par un locuteur natif pour toutes les phrases fixes (`frontend/public/audio/wo/<clé>.mp3`, clés alignées sur `i18n.ts`), plus les nombres pour composer prix et quantités. Fiable, gratuit, fonctionne hors ligne (mise en cache PWA).
- **Synthèse vocale wolof** pour les phrases libres, plus tard : évaluer [galsenai/xTTS-v2-wolof](https://huggingface.co/galsenai/xTTS-v2-wolof) (accès soumis à conditions, licence à vérifier) et [bilalfaye/speecht5_tts-wolof](https://huggingface.co/bilalfaye/speecht5_tts-wolof) (MIT).
- Repli : texte affiché en gros + pictogramme, jamais une voix française présentée comme wolof.

### Phase 5 : interface livreur

- Réutiliser `components/voice/` et les gros boutons pictogrammes.
- Migration Supabase : type de véhicule (`voiture`, `camion`, `tiak_tiak`) et capacité, choisis par image à l'inscription ; l'acheteur choisit le type de livraison selon le poids.
- Commandes vocales livreur : `accepter_livraison`, `je_suis_arrive`, `saisir_code` (OTP dicté).

**État (10 décembre 2026)** : fait, non testé sur une vraie base ni sur téléphone.
- Migration `20261210150000_driver_vehicles.sql` : véhicule et charge du livreur, véhicule requis par livraison (déduit du poids), contrôle de charge dans `accept_delivery`, positions GPS copiées à l'acceptation seulement.
- Écran livreur en wolof : statuts à pictogrammes, gros boutons, itinéraire, code client par clavier géant ou dicté (jamais le clavier du téléphone), erreurs traduites et dites.
- Assistant `/api/ai/livreur/assistant/{texte,voix}` : intentions `accepter_livraison`, `colis_recupere`, `je_suis_arrive`, `saisir_code`, `voir_missions`, `aide`. Accepter ou partir se confirme par « Oui » ; le code dicté s'affiche dans le clavier et n'est envoyé qu'au « Valider ».
- Reste : l'acheteur ne choisit pas encore le véhicule (il est déduit du poids) et les frais ne dépendent pas du véhicule ; seuils de poids à valider ; textes et chiffres wolof à faire relire, puis clips à enregistrer.

### Phase 6 : test terrain

- 5 à 10 agriculteurs et 2 à 3 livreurs, sur leurs propres téléphones, en 3G. Mesurer : tâche réussie sans aide, temps, erreurs de transcription sur les prix.
- Relecture de toutes les traductions et de tous les clips wolof par des locuteurs natifs.

**Préparation (10 décembre 2026)** : protocole, consentement, fiche et requêtes d'analyse dans `docs/TEST_TERRAIN.md` ; mesures pseudonymes (`field_test_events`, activées par `NEXT_PUBLIC_FIELD_TEST=1`, seulement pour les participants inscrits) ; côté livreur, écoute d'une mission (🔊), appel de l'agriculteur et du client (`mission_contacts`), missions en temps réel.

## Risques et parades

| Risque | Parade |
|---|---|
| Mauvaise compréhension d'un prix ou d'une quantité → vente au mauvais prix | Toujours redire à voix haute et afficher en gros chiffres ; confirmation obligatoire ; bornes de prix plausibles par produit |
| Coût IA qui explose | Authentification, limite de débit, audios ≤ 30 s, images ≤ 800 px, suivi du coût par appel |
| Qualité wolof insuffisante | Décision en phase 1 sur données réelles ; interface fonctionnelle sans voix (pictogrammes, boutons +/−) |
| Données vocales personnelles | Consentement explicite pour le jeu de test, pas de conservation des audios en production sauf accord |
| Réseau coupé | Enregistrement conservé localement et renvoyé ; parcours manuel toujours possible |

## Critères de réussite

- [ ] Un agriculteur non lettré publie un produit (photo + voix) sans aide en moins de 2 minutes.
- [ ] Les prix et quantités dictés en wolof sont corrects dans au moins 95 % des cas après confirmation.
- [ ] Aucune route IA ne renvoie de fausse réussite ; toutes sont authentifiées et limitées.
- [ ] Le livreur utilise les mêmes composants vocaux et choisit son véhicule par image.
