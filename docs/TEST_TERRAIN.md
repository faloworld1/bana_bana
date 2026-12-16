# Test terrain (phase 6)

But : vérifier sur de vrais téléphones, en 3G, avec 5 à 10 agriculteurs et 2 à 3 livreurs, les critères de réussite de `PLAN_IA_AGRICULTEUR.md` :

| Critère | Seuil | Mesuré par |
|---|---|---|
| Un agriculteur non lettré publie un produit (photo + voix) sans aide | < 2 min, sans aide | fiche d'observation + `field_test_events` (durée) |
| Prix et quantités dictés justes après confirmation | ≥ 95 % | `field_test_events` (`prix_corrige`, `quantite_corrigee`) + fiche |
| Le livreur fait une livraison complète seul | sans aide | fiche + `field_test_events` (`livrer`, essais du code) |

## 1. Avant le test (bloquant)

- [ ] Migrations appliquées sur la base de test, dans l'ordre : `20261107190000` (base existante), `20261107191000`, `20261210120000`, `20261210150000`, `20261210170000`, `20261210180000`, `20261215130000`, `20261215140000`, `20261216090000` ; livreurs du test validés dans `/equipe`.
- [ ] Une base **de test** distincte de la production, avec quelques acheteurs fictifs (comptes créés par l'équipe) et des produits réels de la zone.
- [ ] Frontend de test construit avec `NEXT_PUBLIC_FIELD_TEST=1` (Vercel : environnement Preview). Jamais en production.
- [ ] Chaque participant inscrit après son accord, sinon ses mesures sont refusées par la base :
  `INSERT INTO public.field_test_participants (user_id) VALUES ('<uuid du compte>');`
- [ ] Backend (Render) : `GOOGLE_GEMINI_API_KEY`, `GEMINI_MODEL`, `ASR_PROVIDER_FR`, `ASR_PROVIDER_WO`, `AI_RATE_LIMIT_PER_HOUR` renseignés dans le tableau de bord Render. `GET /api/speech/capabilities` dit seulement quelles langues ont une transcription (`{fr, wo}`) ; vérifier le reste par une publication d'essai (pas de bandeau « démo »).
- [ ] Wolof en entrée : décision prise avec `backend/scripts/benchmark_asr.py` sur de vrais enregistrements. Si aucun fournisseur n'est assez bon, le test se fait **sans micro en wolof** (boutons et images seulement) : c'est aussi un résultat.
- [ ] Textes wolof de `frontend/src/lib/i18n.ts` relus par un locuteur natif (liste prioritaire dans la PR de la phase 5), puis clips enregistrés avec `/voix-wolof` et `npm run audio:manifest`.
- [ ] En priorité, les phrases des alertes et des écrans d'attente, sans lesquelles un non-lecteur n'a qu'un bip : `farmerNewOrder`, `driverNewMission`, `farmerProductHidden`, `farmerOrderHiddenError`, `driverPendingText`, `driverRefusedText`, `alertsEnableHelp`.
- [ ] `NEXT_PUBLIC_SUPPORT_PHONE` renseigné (numéro de l'équipe pendant le test) : boutons 📞 sur l'écran du livreur refusé et sur une annonce masquée.
- [ ] Seuils de poids des véhicules validés (tiak-tiak ≤ 50 kg, voiture ≤ 500 kg).
- [ ] Chaque téléphone : application installée (PWA « Ajouter à l'écran d'accueil »), micro et position autorisés, langue choisie.
- [ ] Alertes, sur chaque téléphone : toucher 📳 « Activer les alertes » et accepter ; si 🔇 s'affiche, le toucher. Puis une commande d'essai (agriculteur) ou une mission d'essai (livreur) : son, vibration, bandeau et phrase ; recommencer application en arrière-plan (notification, toucher qui ramène à la bonne page). Rappeler aux participants de **laisser Bana-Bana ouvert** : téléphone en veille ou application fermée, aucune alerte n'arrive.

## 2. Consentement

Lu à voix haute dans la langue du participant, avant toute chose. Le texte wolof doit être écrit par un locuteur natif à partir du texte français ci-dessous.

> Nous testons une application pour vendre et livrer des produits agricoles. Nous allons vous demander de faire quelques tâches avec votre téléphone et nous regarderons ce qui est facile ou difficile : c'est l'application qui est testée, pas vous. L'application note, avec votre compte de test, la durée de chaque tâche et si vous avez corrigé un prix ou une quantité ; elle ne garde ni votre voix ni vos paroles, et tout est effacé après le test. Les ventes et livraisons de ce test sont fictives. Vous pouvez arrêter quand vous voulez. Êtes-vous d'accord ?

Noter le oui (ou le refus) sur la fiche. Pas de photo ni d'enregistrement de la personne sans un second accord explicite.

## 3. Tâches

Consigne donnée oralement, une tâche à la fois, sans montrer l'écran. L'observateur n'aide que si la personne est bloquée plus d'une minute, et le note.

**Agriculteur**
1. « Mettez en vente ce que vous avez récolté : prenez une photo et dites la quantité et le prix. » (vrai produit, vrai prix ; observer si le prix est dit en dërëm)
2. « Une commande est arrivée : acceptez-la. » (commande passée avant par l'équipe)
3. « Combien d'argent avez-vous gagné ? »
4. « Il vous en reste moins : changez la quantité. »

**Livreur**
1. « Dites à l'application quel véhicule vous avez. »
2. « Prenez une livraison qui vous convient. » (missions préparées : une trop lourde pour son véhicule, une adaptée)
3. « Appelez l'agriculteur. » (puis aller au ramassage, ou le simuler)
4. « Vous avez le colis : partez. »
5. « Vous êtes chez le client : terminez la livraison. » (le client donne son code à voix haute)

## 4. Fiche d'observation (une ligne par tâche)

| Participant (code, pas de nom) | Rôle | Langue | Lit ? (oui / un peu / non) | Téléphone | Réseau | Tâche | Réussie seul ? | Aide donnée (quoi) | Durée | Voix utilisée ? | Valeur dite / comprise / publiée | Remarques (mots non compris, hésitations) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|

Les valeurs dites et comprises (prix, quantités) se notent **sur la fiche**, jamais dans l'application.

## 5. Analyse des mesures

Dans l'éditeur SQL de Supabase (base de test) :

```sql
-- Publication : durée et corrections des valeurs dictées
SELECT langue,
       COUNT(*) FILTER (WHERE resultat = 'reussi')                         AS publications,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY duree_s)
         FILTER (WHERE resultat = 'reussi')                                AS duree_mediane_s,
       COUNT(*) FILTER (WHERE duree_s < 120 AND resultat = 'reussi')       AS en_moins_de_2_min,
       COUNT(*) FILTER (WHERE prix_dicte)                                  AS prix_dictes,
       COUNT(*) FILTER (WHERE prix_corrige)                                AS prix_corriges,
       COUNT(*) FILTER (WHERE quantite_dictee)                             AS quantites_dictees,
       COUNT(*) FILTER (WHERE quantite_corrigee)                           AS quantites_corrigees
FROM public.field_test_events
WHERE tache = 'publier_produit'
GROUP BY langue;

-- Livraison : durée de remise et essais du code
SELECT langue, resultat, COUNT(*) AS livraisons,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY duree_s) AS duree_mediane_s,
       AVG(essais_code) AS essais_moyens, BOOL_OR(voix) AS voix_utilisee
FROM public.field_test_events
WHERE tache = 'livrer'
GROUP BY langue, resultat;
```

Taux de justesse des prix dictés = `1 − prix_corriges / prix_dictes` (à croiser avec la fiche : une correction peut venir d'un changement d'avis, pas d'une erreur).

Limites (la fiche d'observation fait foi) :
- une publication abandonnée n'est pas enregistrée (seulement les réussites et les échecs d'envoi) ; un envoi raté hors ligne est perdu ;
- la durée de publication part du premier appui sur le micro de l'assistant, ou de l'ouverture du formulaire ;
- côté livreur, recharger la page pendant la remise perd la mesure en cours (le nombre d'essais repart de 0) ;
- une mission prise par un autre livreur ne disparaît pas tout de suite de l'écran (Realtime ne la signale pas) : elle disparaît au retour sur l'application ou au 🔄, et l'accepter affiche « plus disponible » ;
- un livreur garde au plus 3 missions en cours ;
- « sans aide » ne se mesure que par l'observation.

## 6. Après le test

- Exporter la fiche, puis supprimer les comptes et données de test : `DELETE FROM public.field_test_events; DELETE FROM public.field_test_participants;` sur la base de test (la suppression des comptes efface aussi leurs mesures).
- Classer les problèmes : bloquant (tâche impossible sans aide), gênant, confort. Corriger les bloquants avant toute ouverture.
- Mettre à jour les critères de réussite de `PLAN_IA_AGRICULTEUR.md` (cocher ou noter l'écart mesuré).
