---
name: verifier
description: Vérification complète de Bana-Bana avant un commit ou une PR - build et lint du frontend, compilation et tests du backend, recherche de secrets, revue du diff. À utiliser après une fonctionnalité ou une correction, ou quand l'utilisateur demande de tout vérifier.
---

Adapté de la skill `verification-loop` d'everything-claude-code (MIT), pour Bana-Bana.

Lance les phases dans l'ordre. Si une phase bloquante échoue, arrête-toi et rapporte l'erreur.

## 1. Backend (bloquant)

```bash
cd backend
.venv/Scripts/python -m compileall -q app tests
.venv/Scripts/python -m unittest discover -s tests -v
```

## 2. Frontend (bloquant)

```bash
cd frontend
npm run lint
npm run build
```

Les avertissements `react-hooks/exhaustive-deps` déjà connus (voir `docs/AUDIT.md`) ne bloquent pas ; un nouvel avertissement doit être signalé.

## 3. Secrets

```bash
git grep -nE "AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|service_role|eyJhbGci" -- . ':!*.lock' ':!package-lock.json'
git status --short | grep -E "\.env($|\.)" | grep -v example
```

Le moindre résultat est bloquant.

## 4. Dépendances (informatif)

```bash
cd frontend && npm audit --audit-level=high
```

## 5. Diff

`git diff --stat` puis relecture des fichiers modifiés : changements involontaires, erreurs Supabase ignorées, textes sans wolof dans `i18n.ts`.

## Rapport

```
VÉRIFICATION BANA-BANA
Backend tests : OK/ÉCHEC (x/y)
Frontend lint : OK/ÉCHEC
Frontend build: OK/ÉCHEC
Secrets       : OK/ÉCHEC
npm audit     : n vulnérabilités (critique/élevée)
Diff          : n fichiers
Verdict       : PRÊT / PAS PRÊT
À corriger : ...
Non vérifié : (ex. base Supabase réelle, appel Gemini réel, micro dans un vrai téléphone)
```
