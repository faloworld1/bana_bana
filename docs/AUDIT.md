# Audit Bana-Bana

Date : 2026-11-07

## 1. Structure réelle et écarts

Le dépôt audité est `C:\Users\Dell\bana-bana`. Son état Git était propre avant cet audit (`main`, synchronisé avec `origin/main`).

```text
bana-bana/
├── backend/       FastAPI : configuration et routes vision, voix, santé
├── frontend/      Next.js 14 / React / Tailwind / PWA
├── supabase/      schémas SQL, RLS, stockage, triggers et Realtime
├── README.md
└── DEPLOYMENT.md
```

Le dépôt n’a pas de dossier `docs/` avant ce rapport ni de consignes `.github/` locales. Le kit lu séparément dans `Downloads/bana-bana-vscode-agent-kit` décrit une autre architecture : NestJS/Prisma, `src/`, client Vite vanilla (`client/src/main.js`), API sur le port 3000 et déploiement Render. Le dépôt réel utilise FastAPI/Python, Next.js et Supabase. Plusieurs prompts du kit (notamment ceux qui nomment `client/src/main.js`, Jest/Prisma et les transactions Prisma) ne s’appliquent donc pas directement.

À l’état initial de l’audit, le flux n’incluait pas le paiement/escrow ni l’OTP de livraison. Les rôles présents sont `agriculteur`, `acheteur` et `livreur`; aucun rôle admin n’apparaît dans le schéma.

## 2. Bugs et risques prioritaires

Les constats ci-dessous décrivent l’état initial du dépôt avant les corrections locales qui suivent.

| Priorité | Constat | Emplacement |
|---|---|---|
| P0 | Les utilisateurs peuvent lire tous les profils, y compris les numéros de téléphone. La politique de mise à jour de leur propre profil ne limite pas les colonnes : un utilisateur peut changer son rôle et s’attribuer les permissions d’un autre rôle. Le contrôle de rôle dans `RequireAuth` est côté interface et ne remplace pas une autorisation en base. | [`supabase/schema.sql`](../supabase/schema.sql#L161), [`RequireAuth.tsx`](../frontend/src/components/RequireAuth.tsx#L18) |
| P0 | Les politiques permettent aux acheteurs et vendeurs de modifier directement les commandes sans contrôler les transitions ni protéger les montants. Le client calcule et insère `prix_total`. Les règles de livraison autorisent la modification d’une livraison disponible sans vérifier le rôle du demandeur; les actions « démarrer » et « terminer » ne filtrent pas par livreur propriétaire. Le trigger stock ramène la quantité à zéro au lieu de refuser une commande supérieure au stock. Cela compromet les statuts, le stock et les montants. | [`supabase/schema.sql`](../supabase/schema.sql#L182), [`triggers.sql`](../supabase/triggers.sql#L63), [`page.tsx`](../frontend/src/app/acheteur/produit/%5Bid%5D/page.tsx#L39), [`page.tsx`](../frontend/src/app/livreur/page.tsx#L39) |
| P1 | Les routes de vision et de transcription acceptent des fichiers sans limite de taille. Le type MIME vient du client. L’API n’applique ni authentification ni limitation de débit, ce qui expose les ressources CPU et la clé/coûts Gemini à l’abus. La route voix renvoie le détail d’exceptions au client. La route vision convertit toute erreur en réponse de démonstration réussie, masquant les pannes; le décodage d’image survient avant son bloc `try`. | [`vision.py`](../backend/app/routers/vision.py#L29), [`speech.py`](../backend/app/routers/speech.py#L24) |
| P1 | Le contrôle `npm audit` du frontend échoue avec **26 vulnérabilités : 4 faibles, 10 modérées, 11 élevées, 1 critique**. Le rapport identifie notamment `next` comme critique. Le correctif proposé pour Next exige `--force` et un saut vers Next 16.4.5; les mises à jour n’ont pas été appliquées, car ce changement majeur exige une migration et des tests. | [`package.json`](../frontend/package.json#L1), [`package-lock.json`](../frontend/package-lock.json) |
| P1 | Deux schémas SQL divergents existent. `supabase/README.md` demande `schema.sql`, tandis que `DEPLOYMENT.md` demande `bana_bana_schema.sql` en premier. Le second est un schéma simplifié qui ne reprend pas les règles RLS et contraintes du premier; suivre le mauvais guide peut déployer une base insuffisamment protégée. | [`supabase/README.md`](../supabase/README.md#L10), [`DEPLOYMENT.md`](../DEPLOYMENT.md#L10), [`bana_bana_schema.sql`](../supabase/bana_bana_schema.sql#L1) |
| P2 | La policy d’insertion des évaluations vérifie uniquement que l’acheteur est l’utilisateur courant, sans valider que la commande est livrée ni que le vendeur correspond au produit. L’interface ignore l’erreur d’insertion et affiche tout de même un succès. | [`schema.sql`](../supabase/schema.sql#L222), [`RatingForm.tsx`](../frontend/src/components/buyer/RatingForm.tsx#L24) |
| P2 | Les erreurs de lecture du profil sont ignorées. Si le profil est absent ou inaccessible, `RequireAuth` ne redirige pas lorsque `profile` est nul et n’affiche finalement aucun contenu. Plusieurs mutations frontend ignorent aussi les erreurs Supabase. | [`AuthContext.tsx`](../frontend/src/contexts/AuthContext.tsx#L41), [`RequireAuth.tsx`](../frontend/src/components/RequireAuth.tsx#L18), [`FarmerOrders.tsx`](../frontend/src/components/farmer/FarmerOrders.tsx#L34) |
| P2 | `schema.sql` autorise la lecture publique des produits et profils via des policies `USING (true)`. Les profils contiennent des coordonnées téléphoniques; vérifier que cette exposition est voulue et limiter les champs accessibles. Le bucket photo est public et sa policy d’upload vérifie seulement l’authentification, pas le rôle agriculteur. | [`schema.sql`](../supabase/schema.sql#L161), [`storage.sql`](../supabase/storage.sql#L16) |

### Secrets

Le scan des fichiers suivis n’a trouvé aucune valeur correspondant aux formats de clés vérifiés. Les fichiers locaux `backend/.env`, `backend/.env.local` et `frontend/.env.local` ne sont pas suivis par Git et sont ignorés. Les exemples ne contiennent que des noms de variables sans valeurs. `SUPABASE_SERVICE_KEY` n’est pas utilisé par les routes FastAPI actuelles et a été retiré de leur configuration. Cet examen ne constitue pas une analyse exhaustive de tout l’historique Git.

## 3. Résultat npm audit

Commande exécutée dans `frontend/` : `npm audit`. Résultat : **26 vulnérabilités** (4 low, 10 moderate, 11 high, 1 critical), code de sortie non nul. `npm audit fix`/`--force` n’a pas été exécuté.

## 4. Validation

- `npm run build` dans `frontend/` : réussi après les changements. Cinq avertissements `react-hooks/exhaustive-deps` subsistent.
- `python -m compileall -q app` dans `backend/` : réussi avec l’environnement Python 3.12 isolé.
- Vérifications smoke : `/api/v1/health` et `/api/health` répondent `200`; la validation accepte l’origine CORS par défaut, normalise une URL valide et rejette les URL invalides.
- Vérifications smoke de l’étape langue : extraction démo d’une phrase française (nom, quantité et prix), rejet d’une phrase trop longue, et route de transcription wolof avec un modèle simulé.
- `python -m unittest discover -s tests -v` dans `backend/` : cinq tests de commande/paiement démo réussis, avec fournisseur Google et Supabase simulés; `python -m compileall -q app tests` réussit.
- Durcissement de la transcription : audios bornés à 10 Mo, types et signatures vérifiés, extension temporaire choisie côté serveur, transcription déplacée hors de la boucle async et détails internes exclus des erreurs HTTP. Cinq tests dédiés passent.
- Le build Next.js réussit avec cinq avertissements `react-hooks/exhaustive-deps` préexistants. L’appel Gemini réel, Whisper installé et l’enregistrement/lecture audio dans un navigateur restent à vérifier.
- Les tests ne valident pas encore de vraie base Supabase ni de vrais services Google Maps, Wave ou Orange Money.

## 5. État après le durcissement local

- Les profils exposent désormais uniquement des champs publics; téléphone et changement de rôle ne sont plus accessibles par les droits client.
- Les commandes et livraisons passent par des fonctions transactionnelles avec vérification du rôle, de la propriété, du stock et des transitions.
- Le code OTP est généré à la confirmation, lisible par l’acheteur seulement, exigé à la fin de livraison et bloqué 15 minutes après cinq erreurs.
- `render.yaml` déploie le backend FastAPI depuis `backend/`, et les routes de santé `/api/v1/health` et `/api/health` sont disponibles.
- La configuration FastAPI valide `FRONTEND_URL`; les exemples `.env` sont sans valeurs, les fichiers de secrets et `uploads/` sont ignorés par Git.
- Les statuts de livraison disposent d’étiquettes et de styles typés; le livreur accepte, démarre puis clôture avec le code OTP.
- L’espace agriculteur propose cinq grandes actions, la saisie guidée par photo ou voix, une grille de produits et la lecture vocale. Son portefeuille de démonstration montre les crédits internes après livraison OTP.
- Le français et le wolof sont sélectionnables et persistés; un tutoriel vocal de quatre étapes et l’extraction texte `POST /api/voice/parse-product` complètent la saisie. Les traductions wolof doivent être relues par un locuteur natif; la synthèse vocale utilise une voix française de repli.
- Le flux de démonstration calcule la distance routière Google Maps à partir de positions GPS volontaires, sans envoyer les adresses texte. Le tarif retenu est `500 CFA + 100 CFA/km + 100 CFA/kg`; la commission de 5 % porte sur les produits seuls.
- Le paiement de démonstration marque un séquestre et crédite, après validation OTP, les soldes internes agriculteur/livreur ainsi que la commission plateforme. Les montants sont arrondis au franc CFA; aucun argent ne circule et aucun retrait n’est disponible.
- `PAYMENT_MODE=disabled` dans Render empêche la création de nouvelles commandes tant que les comptes marchands et l’intégration réelle Wave/Orange Money ne sont pas prêts. Les versements automatiques choisis restent à implémenter.
- Les migrations `20261107190000_secure_marketplace_writes.sql` et `20261107191000_demo_escrow_and_delivery_quotes.sql` n’ont pas été appliquées à un projet Supabase réel; elles doivent être exécutées dans cet ordre avant de déployer les nouvelles interfaces. La clé Google Maps et les clés serveur Supabase doivent être configurées uniquement dans l’environnement backend.
- La route de transcription accepte désormais des fichiers limités et vérifiés. La route vision n’a pas été modifiée : sa limite d’upload et son traitement des erreurs fournisseur restent à traiter. Les limites de débit des routes IA, les vulnérabilités npm, les erreurs de profil et les tests frontend/E2E restent également à traiter.

## 6. Plan de travail proposé

1. **Valider les migrations sur une base de test** : appliquer les deux migrations, vérifier les policies RLS, l’accès privé aux positions GPS et l’atomicité du crédit ledger à la clôture OTP.
2. **Finir le durcissement de l’API FastAPI** : appliquer validation/taille maximale à la route vision, ajouter une limite de débit adaptée à l’hébergement et vérifier les erreurs fournisseur sans réponses de succès factices.
3. **Traiter les dépendances** : mettre à jour Next.js et les paquets vulnérables dans une version compatible, sans mise à niveau majeure forcée; refaire `npm audit`, build et tests.
4. **Fiabiliser les écrans** : afficher les erreurs Supabase, valider les évaluations et gérer proprement les profils manquants.
5. **Réconcilier la documentation** : choisir un schéma SQL canonique et aligner le kit de prompts avec Next.js/FastAPI/Supabase.
6. **Finaliser le paiement réel** : obtenir les accès sandbox/comptes marchands Wave et Orange Money, choisir les modalités de règlement automatique, appliquer et tester les migrations Supabase, puis intégrer et valider les callbacks de paiement avant d’activer le flux en production.
