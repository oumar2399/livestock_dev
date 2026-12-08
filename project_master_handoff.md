# 🐄 Livestock Monitoring IoT — Document maître de référence

**Master Research — Kobe Institute of Computing (KIC), Graduate School of Information Technology**  
**Territoire cible : Côte d’Ivoire — élevage bovin extensif / semi-mobile**  
**Dernière mise à jour : 2026-10-25**

---

## 0. Objet du document

Ce document est la **source de référence fonctionnelle, scientifique et décisionnelle** du projet.

Il répond à cinq questions :

1. **Qu’est-ce qui existe réellement aujourd’hui ?**
2. **Qu’est-ce qui a été validé, et dans quel périmètre ?**
3. **Quelles limites restent ouvertes ?**
4. **Quelles évolutions sont proposées, pourquoi, et sur quelles sources reposent-elles ?**
5. **Comment distinguer la contribution scientifique, l’architecture technique et la perspective business ?**

Le document `project_architecture.md` complète celui-ci et décrit principalement **comment les composants s’articulent et comment les données circulent**.

---

## 0.1 Convention de statut

| Marqueur | Signification |
|---|---|
| ✅ **CURRENT / VERIFIED** | Existe dans le code, le schéma ou a été vérifié dans le périmètre indiqué |
| 🟢 **DECISION** | Choix explicitement retenu pour le projet |
| 🟡 **IMPLEMENTED / VALIDATION PENDING** | Implémenté mais une validation matérielle, terrain ou opérationnelle reste requise |
| 💡 **PROPOSAL** | Proposition d’évolution ; ce n’est ni une décision finale ni une implémentation existante |
| 📌 **BASIS** | Raison et base factuelle de la proposition |
| ⚖️ **TRADE-OFF** | Coût, risque ou compromis de la proposition |
| 🧪 **TO VALIDATE** | Vérification nécessaire avant de considérer l’élément comme validé |
| ⚠️ **LIMITATION** | Limitation connue du système ou de l’étude |
| 📚 **HISTORICAL** | Ancien état conservé uniquement pour traçabilité |

### Règle documentaire

Une **proposition** ne doit jamais être reformulée plus loin comme un fait accompli sans qu’une décision puis une validation correspondante aient été ajoutées au document.

---

## 0.2 Hiérarchie des preuves

Les affirmations du projet n’ont pas toutes la même force. Le document utilise la hiérarchie suivante :

1. **[PROJECT EVIDENCE]** — code, migration, résultat de test, log matériel, base PostgreSQL ou artifact ML réellement inspecté.
2. **[REGULATORY / STANDARD]** — ARTCI, LoRa Alliance ou autre organisme normatif.
3. **[SCIENTIFIC LITERATURE]** — article scientifique, revue systématique, dataset publié.
4. **[STAKEHOLDER INPUT]** — entretiens exploratoires avec propriétaires / bergers ; utiles pour comprendre le besoin, mais pas équivalents à une enquête représentative.
5. **[DESIGN INFERENCE]** — conclusion d’architecture tirée de contraintes connues.
6. **[BUSINESS HYPOTHESIS]** — hypothèse de marché à tester ; ne doit jamais être présentée comme un modèle économique validé.

---

# 1. Snapshot actuel du projet

## 1.1 Résumé exécutif

### ✅ CURRENT / VERIFIED

Le prototype actuel est structuré autour de :

```text
M5Stack M5GO / ESP32
        │
        │ IMU 10 Hz / fenêtre 15 s / 150 échantillons
        │ GPS UART
        │ calcul local de 12 features
        ▼
Binaire v2 — 45 octets
        │
        │ Wi‑Fi / HTTP de prototype
        ▼
FastAPI / Python
        │
        ├── inférence comportementale
        ├── geofencing
        ├── localisation / historique
        ├── alertes / notifications
        ├── rapports
        └── workflow vétérinaire
        ▼
PostgreSQL + TimescaleDB + PostGIS
        ▲
        │ REST / JWT
        ▼
React Native / Expo
```

Le système actuel constitue un **prototype de recherche et d’ingénierie**, pas un produit terrain qualifié.

### 🔵 TARGET FIELD DIRECTION

La direction envisagée pour le terrain ivoirien est :

```text
Device bovin
   ↓
LoRaWAN EU868 / bande ivoirienne 868–870 MHz
   ↓
Gateway
   ↓
ChirpStack
   ↓
Adaptateur LoRaWAN authentifié
   ↓
Services FastAPI existants
   ↓
PostgreSQL / PostGIS / TimescaleDB
```

Cette architecture LoRaWAN est **proposée et documentée**, mais **pas encore implémentée ni validée sur le terrain**.

---

## 1.2 État de validation global

### ✅ CURRENT / AUTHORITATIVE

État retenu pour la documentation courante :

- **846 tests backend réussis, 0 échec, 0 ignoré**, `alembic check` propre — commit `80894b1`, arbre propre ; commande `DATABASE_URL=<garde> PYTHONDONTWRITEBYTECODE=1 venv/Scripts/python.exe scripts/run_isolated_tests.py tests -q -p no:cacheprovider -rfEs --tb=short` (depuis `backend/`, base jetable) ; 2026-10-25 06:01 +0900 ;
- **167 tests mobile réussis, 0 échec, 0 annulé, 0 ignoré** — commit `80894b1`, arbre propre ; commande `node --test tests/*.test.cjs` (depuis `mobile-app`) ; 2026-10-25 ;
- TypeScript vérifié sans erreur (`npx tsc --noEmit`, code de sortie 0, commit `80894b1`, 2026-10-25) ;
- schéma / migrations Alembic **réconciliés** depuis B1 (`bc03c42`), `alembic check` propre.

Les anciens nombres de tests (`43`, `54`, `57`, `61`, `73`, `76`, `761` backend et `161` mobile du 2026-10-11, etc.) restent uniquement des **résultats historiques de lots ou de campagnes intermédiaires**. Ils ne doivent pas être utilisés comme total courant. Les totaux ML partiels de l’étape B (69, commit `91fb8d8`) et de l’étape 3 (122, commit `481f09c`) sont détaillés dans `docs/work_status_2026-10-11.md`.

### 🟢 DECISION — règle de précédence documentaire

En cas de contradiction entre deux états datés du projet :

> **la version la plus récente prend le dessus**, sauf si une section ultérieure indique explicitement qu’elle rétablit un comportement antérieur.

Cette règle s’applique aux états de code, migrations, fonctionnalités, tests, configuration et roadmap.

Les états historiques peuvent être conservés uniquement s’ils sont clairement marqués `📚 HISTORICAL`.

---

# 2. Contexte de recherche et besoin terrain

## 2.1 Territoire et population cible

- Côte d’Ivoire.
- Élevage bovin extensif et semi-mobile.
- Races / populations cibles du projet : N’Dama, Baoulé, zébus ouest-africains et croisements selon disponibilité terrain.
- Le système vise des situations où les animaux peuvent se déplacer sur de grandes zones et où la surveillance dépend fortement de la présence humaine.

### Sources

- **[STAKEHOLDER INPUT]** Première présentation du projet, `25143_BAMBA_presentation.pdf`, slides consacrées aux interviews, au Problem Tree et au Tankyu Chart.
- **[EXTERNAL CONTEXT]** FAO, International Year of Rangelands and Pastoralists — Côte d’Ivoire / pastoral mobility :  
  https://www.fao.org/rangelands-pastoralists-2026/events/detail/ivory-coast-day-for-pastoralism-and-pastoral-mobility-as-part-of-the-international-year-of-rangelands-and-pastoralists-%28iyrp-2026%29/en

---

## 2.2 Entretiens exploratoires existants

Le travail exploratoire initial a inclus :

- 2 bergers professionnels ;
- 3 propriétaires délégants ;
- échanges à distance en Côte d’Ivoire.

Les retours ont fait ressortir notamment :

- difficulté de surveiller individuellement un grand troupeau ;
- risque de perte / éloignement d’animaux ;
- besoin de visibilité distante pour les propriétaires ;
- dépendance importante à l’observation du berger ;
- manque de données structurées pour le suivi.

### Limite méthodologique

Le questionnaire historique exact n’est plus disponible.

Ces entretiens doivent donc être présentés comme **exploratoires**, pas comme une enquête représentative ni comme une preuve quantitative de marché.

---

## 2.3 Question de recherche principale

> **How can IoT and Machine Learning technologies be integrated to support remote and individual cattle monitoring in extensive livestock farming?**

Cette question porte sur **l’intégration, la robustesse, la qualité des données et la généralisation**, pas uniquement sur le développement d’une application.

---

# 3. Stack et état technique actuel

## 3.1 Edge / hardware

### ✅ CURRENT / VERIFIED

- M5Stack M5GO (ESP32).
- IMU MPU6886.
- GPS externe sur UART.
- MicroPython.
- Wi‑Fi pour le prototype actuel.
- Firmware autonome de référence : `m5stack/main.py`.
- Configuration privée : `m5stack/device_config.py`.
- Versions : MicroPython 1.12.0 (M5Stack ESP32 firmware, build 02357a94d, 2026-02-06), read with os.uname() on 2026-10-05.

### Profil nominal

- 10 Hz ;
- 150 échantillons ;
- fenêtre de 15 secondes ;
- plage accéléromètre explicitement retenue : ±4g ;
- calcul embarqué Welford `ddof=0` ;
- 12 features : `mean`, `std`, `min`, `max` sur X/Y/Z.

### 🟢 DECISION — ±4g

**Pourquoi :**
- ±2g a saturé lors des essais de mouvement ;
- ±4g n’a pas montré de saturation dans les essais réalisés ;
- ±8g apportait davantage de marge mais sans bénéfice démontré suffisant pour justifier la perte de finesse potentielle.

**Base :**
- [PROJECT EVIDENCE] banc capteur B.2 documenté dans le handoff ;
- résultats limités au banc, pas à un animal en mouvement réel.

**Limite :**
l’absence de saturation sur le banc ne garantit pas l’absence de saturation en élevage réel.

### 🟢 DECISION — Plateforme de preuve de concept et collier terrain (2026-10-10)

- Le M5Stack est la **plateforme de preuve de concept** de la thèse, pas le collier terrain.
- Collier terrain (💡 plus tard, non construit) : **ESP32 + LoRa + GPS, sans écran**, IMU de la **même famille InvenSense** que la MPU6886.
- Une IMU d’une autre famille impose de **réentraîner et revalider** le modèle (plage, filtre, bruit et axes différents).
- RFID : **pas maintenant**. Plus tard, un champ « identifiant officiel » (official ID) sur la fiche animal.

### 🟡 Parc de devices (2026-10-10)

- **M5 actuel (M5GO) = device de référence** (développement, validé).
- Devices de test : **M5Stack Core2 v1.0** (MPU6886, AXP192) et **M5StickC (modèle [to verify])**.
- Même IMU, hôtes différents : c’est un test **« même capteur, device différent »**, pas un test sur devices identiques.
- Tests sur **alimentation USB** ; batterie rapportée comme inconnue (255) sur ces cartes pour l’instant.
- 💡 Plan firmware : **un cœur commun**, plus un **petit fichier de carte par modèle**.

---

## 3.2 Firmware et cycle de mesure

### ✅ CURRENT / VERIFIED

Le flux nominal est :

```text
1. Capturer l’IMU à 10 Hz pendant 15 s
2. Lire rapidement les bytes UART GPS pendant la capture
3. Calculer les 12 features
4. Parser le GPS après la fenêtre IMU
5. Conserver l’instant de fin de fenêtre comme référence temporelle
6. Encoder le paquet v2
7. Envoyer par HTTP
8. Attendre / recommencer
```

Le parsing GPS a été découplé de la boucle IMU pour ne plus perturber l’échantillonnage.

La fenêtre n’est pas envoyée si un échantillon dépasse ±4 g, arrive avec plus de 20 ms de retard, si la fin de fenêtre est en retard, ou si l’UTC n’est pas strictement croissant.

Batterie illisible : envoyée comme 255 = inconnue, stockée NULL côté backend ; LCD `BAT ?` ; l’app mobile affiche « Unknown » (B5).

Cycle mesuré : **21,2 s** en moyenne (max 24,0 s) sur 2 h d’endurance le 2026-10-06 (`docs/validation_endurance_2026-10-06.md`).

### Important

Cette durée est une observation du prototype actuel.  
Elle **ne doit pas devenir automatiquement la future cadence LoRaWAN**.

---


## 3.3 Carte du dépôt de référence

Structure logique à conserver pour la reprise du projet :

```text
livestock-monitoring/
├── project_overview.md
├── project_master_handoff.md
├── project_architecture.md
├── docs/
│   └── validation / plans / protocoles
├── backend/
│   ├── app/
│   │   ├── api/v1/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── db/
│   ├── alembic/
│   ├── ml/
│   │   ├── data/
│   │   └── models/
│   ├── scripts/
│   └── tests/
├── mobile-app/
│   ├── App.tsx
│   └── src/
└── m5stack/
    ├── main.py
    ├── device_config.py
    ├── b4_runtime.py
    ├── b4_protocol.py
    ├── untimed_store.py
    └── tests/
```

Le chemin de référence du firmware autonome reste `m5stack/main.py`. Les anciens prototypes 5 s / JSON sont historiques et ne doivent pas être confondus avec la baseline 15 s actuelle.

---

## 3.4 État de schéma documenté

### ✅ CURRENT / AUTHORITATIVE

Le schéma, les modèles SQLAlchemy et l’historique Alembic sont **réconciliés** depuis B1 (commit `bc03c42`) ; `alembic check` propre. Head actuel : `b4c5d6e7f8a9`.

Migrations de référence :

| Migration | Rôle documenté |
|---|---|
| `3d9f1b2c4a6e` | provisioning / transport device |
| `4e0a2c3d5b7f` | révocation, provenance, pertes / recalculs |
| `5f1b3d4e6c8a` | `untimed_telemetry` |
| `6a2c4e5f7b8d` | provenance / `farm_id` alertes |
| `7b3d5f6a8c9e` | `animal_tracking_periods` |
| `8c4e6a1b2d3f` | notifications |
| `9d5f7b2c3e4a` | workflow vétérinaire |
| `a3b4c5d6e7f8` | journal vétérinaire `status_change` (B3) |
| `b4c5d6e7f8a9` | batterie `untimed_telemetry` nullable (B4) |

Les anciennes mentions indiquant que `7b3d5f6a8c9e` restait à appliquer sont désormais **obsolètes**.

---

# 4. Contrats de télémétrie actuels

## 4.1 Binaire v2 — flux nominal

### ✅ CURRENT / VERIFIED

- Taille : **45 octets**.
- Profil : 10 Hz / 150 échantillons / 15 s.
- Heure UTC fiable requise.
- GPS peut être absent si l’horloge reste fiable.
- Authentification HTTP : `X-Device-Secret`.
- Le backend décode puis passe par le service d’ingestion commun.
- C’est le **format réellement utilisé par le flux nominal actuel**.

---

## 4.2 Binaire v3 — archive sans heure UTC fiable

### 🟡 IMPLEMENTED / PHYSICAL VALIDATION PENDING

- Taille : **58 octets**.
- Usage précis : conserver une fenêtre de mesure valide lorsque le device ne dispose pas d’une heure UTC suffisamment fiable.
- Ajoute notamment une identité de session, une séquence et du temps relatif.
- Stockage backend séparé dans `untimed_telemetry`.
- Une archive v3 ne devient jamais automatiquement une télémétrie datée normale.

### État réel actuel

- le backend possède le code v3, désactivé par défaut (`BINARY_V3_ENABLED=false`) ;
- le firmware nominal a `UNTIMED_ARCHIVE_ENABLED=False` (désactivé par défaut) ;
- le device n’utilise donc **pas automatiquement 58 B aujourd’hui** ;
- la persistance sous coupure physique reste à valider.

### Raison scientifique

Le serveur ne doit pas inventer une heure de mesure à partir de l’heure de réception.

---

# 5. Machine Learning — état réel et portée scientifique

## 5.1 Dataset de référence

### ✅ CURRENT

Dataset : **Japanese Black Beef Cow Behavior Classification Dataset**, Zenodo v2.0.0.

Caractéristiques vérifiées dans la source originale :

- 6 vaches Japanese Black ;
- accéléromètre tri-axial Kionix KX122-1037 ;
- ±2g ;
- capteur fixé au cou ;
- 25 Hz à l’origine ;
- 13 comportements annotés ;
- 567 minutes parsées en 197 minutes labellisées de haute qualité ;
- vote majoritaire de 3 annotateurs.

Source :
https://zenodo.org/records/5849025  
DOI : `10.5281/zenodo.5849025`

---

## 5.2 Modèle actif

### ✅ CURRENT / VERIFIED IN PROJECT SCOPE

Artifact :
`backend/ml/models/behavior_classifier_v3_staged.pkl`

- classes : `Active` / `Resting` ;
- fenêtre : 15 s ;
- 150 échantillons à 10 Hz ;
- pureté : 0.80 ;
- Random Forest, 200 arbres ;
- validation LOAO sur les 6 animaux.

Résultats documentés :

- balanced accuracy mean/fold : **0.9386 ± 0.0467** ;
- balanced accuracy pooled/overall : **0.9519** ;
- 509 fenêtres.

### Portée correcte

Ces chiffres démontrent une performance de validation **sur le dataset japonais et entre les six animaux de ce dataset**.

Ils ne démontrent pas :

- une précision sur N’Dama ;
- une précision sur Baoulé ;
- une précision en climat tropical ;
- une précision sur un collier réellement porté par les bovins cibles ;
- une capacité de diagnostic médical.

---

## 5.3 Modèle historique

Artifact :
`behavior_classifier.pkl`

- fenêtre 5 s ;
- classes Active / Resting ;
- balanced accuracy de référence 0.9212 (LOAO, métadonnées de l’artefact) ;
- conservé pour comparaison scientifique ;
- non chargé par le serveur actuel.

---

## 5.4 Jalon 4 classes

Un résultat expérimental à 4 classes (`lying`, `standing`, `walking`, `running`) est documenté à environ **0.817 ± 0.044**.

### Statut

⚠️ **Résultat expérimental antérieur, non déployé.**

Il ne doit pas être présenté comme le modèle courant.

---

## 5.5 Évaluation inter-datasets (étape 3)

### ✅ CURRENT — évaluation pré-enregistrée réalisée, modèle actif inchangé

Trois datasets publics — Japanese Black (Ito, Japon), Versluijs (Norvège), Morales-Vargas (Chili) — passent par la même harmonisation (écrêtage à [−2,048 ; 2,032] g, quantification à 0,016 g) et le même fenêtrage (15 s, fenêtre valide avec ≥ 142 échantillons sur 150, coupure aux trous > 1 s). Évaluation : leave-one-animal-out dans chaque dataset (T1) et leave-one-dataset-out (T2), forêt de M0 avec 200 arbres par fold, graines 42–46. Protocole figé `docs/ml/protocol_step3.md` (`7f082aa`) + Amendement 1 (`98a26ee`), exécution le 2026-10-24 (31 min), résultats `backend/ml/results/step3_v1/` (commit `80894b1`), carte S3-v1 dans `docs/ml/model_registry.md`.

Résultat : la **sortie 2 classes (active / repos) se transfère avec une perte modérée et est la seule à se transférer** — balanced accuracy pooled T1 0,91–0,96, T2 0,82–0,89 (configuration de référence) ; la **sortie 3 classes (déplacement / pâturage / repos) ne se transfère pas** — T2 0,43–0,59. Règle de décision pré-enregistrée : l’alignement sur la gravité donne une **amélioration du transfert** dans les deux schémas ; les features MSA (B) **aucun effet cohérent**. Le chiffre LOAO de M0 (folds à 100 arbres, autres fenêtres et labels) n’est pas comparable.

### 🟢 DECISION

- protocole figé avant toute exécution ; modifiable uniquement par amendement daté ;
- même harmonisation et même fenêtrage pour tous les datasets ;
- résultats agrégés versionnés ; prédictions par fenêtre uniquement dans `backend/ml/results_private/` (ignoré par git) ;
- M0 reste déployé tant qu’un modèle 2 classes déployable n’a pas été choisi.

### ⚠️ LIMITATION

- aucune donnée labellisée de races ouest-africaines ;
- filtre passe-bas du device non émulable sur Versluijs et Morales-Vargas ;
- l’alignement ne corrige que l’inclinaison et n’est évalué que hors ligne : son déploiement exige une **modification du firmware** (le device envoie des features de fenêtre, pas les échantillons) ;
- résultats Morales-Vargas non publiables avant l’accord de ses auteurs.

### 🔜 Suite

1. étape 4 (§5.6) : dry run, puis exécution complète ;
2. M2 choisi par la règle de l’étape 4 (`docs/ml/protocol_step4.md` §7) et sa carte dans le registre ;
3. rejeu des fenêtres d’endurance du 2026-10-06 (T3, descriptif uniquement) ;
4. décision de déployer M2 ou non (M0 reste déployé d’ici là) ;
5. décision sur l’alignement côté firmware.

## 5.6 Normalisation et lissage temporel (étape 4)

### 🟡 EN COURS — protocole figé et code commité, aucune exécution

Étape 4 sur Ito et Versluijs uniquement (Morales-Vargas exclu : événements annotés, pas de journées continues, licence en attente). Deux corrections côté serveur, sans changement de firmware, testées sur des fenêtres « grille device » (fenêtres fixes de 15 s comme sur le collier, y compris celles qui chevauchent un changement de comportement) :

- **normalisation par jour d’enregistrement** : z-score des 12 features par animal et par jour, sans utiliser les labels ;
- **lissage HMM** à un paramètre (probabilité de rester dans la même classe, estimée sur les données d’entraînement de chaque fold), décodage Viterbi ; forward–backward en analyse de sensibilité.

Mêmes niveaux d’évaluation que l’étape 3 (T1 LOAO, T2 dans les deux directions), règle de décision fixée à l’avance : une option n’est retenue que si son gain en T2 est positif dans les deux directions et si son intervalle exclut 0 dans les deux. La configuration retenue devient le candidat **M2** (2 classes, redéfini le 2026-10-26 : entraîné sur Ito + Versluijs). Secondaires descriptifs : erreur de budget temps journalier, correction EM des proportions (RQ6).

Protocole `docs/ml/protocol_step4.md` figé à `3bf1c91`, Amendement 1 à `6a8da11` ; code `backend/ml/step4/` et tests commités à `028861c`. Total de tests de l’étape 4 non enregistré [to verify]. Pas encore de dossier `backend/ml/results/step4_v1/`.

Les chiffres de l’étape 4 ne sont pas directement comparables à ceux de l’étape 3 (autres fenêtres).

---

# 6. Ablation ML et décisions méthodologiques

## 6.1 Fenêtre retenue

### 🟢 DECISION — 15 s / pureté 0.80

L’ablation a testé :

- fenêtres : 15, 30, 60 s ;
- pureté : 0.70, 0.80, 0.90.

Les fenêtres longues ont progressivement éliminé les exemples `Active`, jusqu’à produire plusieurs folds LOAO sans les deux classes.

### Raisons du choix 15 s

1. les 6 folds restent interprétables ;
2. 0.80 conserve davantage d’exemples minoritaires que 0.90 ;
3. 0.80 donne la meilleure balanced accuracy pooled des trois seuils 15 s dans les résultats documentés ;
4. l’écart mean/fold entre 0.70 / 0.80 / 0.90 reste petit relativement à la variance inter-animal.

### Limite

Avec seulement 6 animaux, il ne faut pas transformer de petits écarts numériques en preuve de supériorité statistique forte.

---

## 6.2 Généralisation

### Source scientifique importante

Riaboff et al., 2022 soulignent notamment que :

- la généralisation des modèles est un obstacle au déploiement ;
- les comportements rares / transitoires sont plus difficiles ;
- des datasets plus variés améliorent la généralisation.

Référence corrigée :

L. Riaboff et al., *Predicting livestock behaviour using accelerometers: A systematic review of processing techniques for ruminant behaviour prediction from raw accelerometer data*, Computers and Electronics in Agriculture 192 (2022), 106610.  
DOI : https://doi.org/10.1016/j.compag.2021.106610

Une seconde revue utile :

A. K. Santos et al., *Monitoring and classification of cattle behavior: a survey*, Smart Agricultural Technology 3 (2023), 100091.  
DOI : https://doi.org/10.1016/j.atech.2022.100091

---

# 7. Backend, données et sécurité

## 7.1 Stack

- FastAPI ;
- Python 3.11 ;
- Uvicorn ;
- SQLAlchemy 2 synchrone ;
- APScheduler dans le même processus, désactivé par défaut (`SCHEDULER_ENABLED=false`) ;
- PostgreSQL ;
- PostGIS ;
- TimescaleDB ;
- JWT pour les utilisateurs.

### Principe

Un seul backend et une seule base.  
Pas de microservices ajoutés artificiellement.

---

## 7.2 Télémétrie

Table `Telemetry` :

- clé composite `(time, animal_id)` ;
- `TIMESTAMP WITH TIME ZONE` ;
- géographie PostGIS ;
- hypertable TimescaleDB ;
- `predicted_behavior` distinct de `activity_state` ;
- provenance temporelle conservée via `received_at`, `time_source`, version protocole et flags de qualité ;
- JSON comme binaire : horodatage refusé s’il dépasse la réception de plus de 300 s (422 « Timestamp exceeds the allowed clock skew »). Une ligne datée dans le futur rendait chaque fix suivant « hors ordre » et bloquait le geofencing du collier.

---

## 7.3 Isolation multi-ferme

### ✅ CURRENT

`FarmMembership` porte :

- `owner`
- `farmer`
- `vet`

Le rôle plateforme `admin` est séparé.

Les JWT n’embarquent pas les fermes accessibles ; les permissions sont relues depuis la base.

Le rôle éventuellement choisi à l’inscription est ignoré (rôle par défaut uniquement).

Côté mobile (B5), l’écran vétérinaire et les helpers `isVet`, `isOwner`, `isFarmer`, `canEdit`, `canViewHealth` utilisent le rôle dans la ferme sélectionnée (même source que Profil / Drawer) ; seul `admin` reste un rôle plateforme.

Phase 3 (test d’acceptation du 2026-10-07) :

- rôles par ferme : **owner** = tous les droits de la ferme, y compris les membres ; **farmer** = droits opérationnels (troupeau, colliers, zones, alertes, feedback, notes d’observation pour le vétérinaire), sans gestion des membres ; **vet** = lecture + écriture vétérinaire complète, sans traitement d’alertes ni feedback (sa conclusion est le statut du dossier) ;
- fermes créées par l’admin seulement, qui invite ensuite le propriétaire ; inscription publique fermée par défaut (`PUBLIC_REGISTRATION_ENABLED`) ; premier admin par `scripts/create_admin.py` ;
- écran Users : boutons « Change role » et « Revoke » par membre, « You » sur sa propre ligne.

Phase 4 (expérience utilisateur, test d’acceptation du 2026-10-07) — groupes A–C commités (`8a54fb7`, `001d99a`), groupe D (traduction restante) relu, ses 7 problèmes corrigés le 2026-10-09, commité depuis (arbre propre à `8025bc0`, 2026-10-11) :

- popups et dialogues unifiés, Save en haut à droite et en bas, champs au-dessus du clavier, sélecteurs avec recherche, liste du troupeau compacte, suppression d’un point de zone, tableaux de rapports dimensionnés selon leur contenu, « App & Server » en lecture seule (architecture §12.1d) ;
- feedback de prédiction : `correction` = code `active/resting/grazing/walking/lying/running` ; anciennes valeurs stockées acceptées ; toute autre valeur → 422 ; pas de migration ;
- textes affichés en anglais, gardes anti-français sur l’appli (`guard-french.test.cjs`) et les messages du backend (`test_guard_french.py`) ;
- détail, décisions, revue : `docs/acceptance_results_2026-10-07.md` ; liste des textes traduits et re-test manuel : `docs/phase4_strings_and_recheck_2026-10-09.md` ;
- re-test manuel des phases 2–4 dans l’app : **fait** (signalé par le propriétaire le 2026-10-11) ; quelques améliorations UX mineures notées, non urgentes.

Correctifs Phase 2 (test d’acceptation du 2026-10-07) :

- la dernière ferme choisie est mémorisée **par utilisateur** et restaurée seulement si elle figure encore dans ses fermes ; elle n’est plus effacée à la connexion ;
- l’admin sans ferme mémorisée démarre **sans ferme sélectionnée** (jamais une ferme réelle arbitraire) ; les onglets Accueil, Troupeau, Carte et Alertes demandent alors de choisir une ferme ;
- l’écran Users affiche la ferme cible et demande « Invite <email> as <role> into <farm>? » avant d’envoyer ;
- personne ne change son propre rôle dans une ferme : 403 « You cannot change your own role. » (admin plateforme non concerné) ;
- les messages d’accès du serveur sont en anglais (« Farm not found », « Access to this farm denied », « Permission denied: <permission> », « Animal not found ») et s’affichent dans des dialogues titrés (« Not allowed », « Not found », « Could not save »…).

### Pourquoi

Cela évite qu’un token valide pendant 24 h conserve des autorisations déjà révoquées.

---

## 7.4 Sécurité du transport actuel

### ⚠️ LIMITATION

Le transport prototype est HTTP sur réseau Wi‑Fi contrôlé.

`X-Device-Secret` protège l’identité applicative mais **ne chiffre pas le transport**.

### Conséquence

Ce modèle n’est pas qualifié pour un déploiement public / terrain tel quel.

---

# 8. Modules applicatifs actuels

## 8.1 Fraîcheur et honnêteté des données

### ✅ CURRENT

Trois dimensions séparées :

1. fraîcheur télémétrique ;
2. qualité / disponibilité GPS ;
3. statut matériel du collier.

Les anciennes formulations trompeuses de type “Live” ont été supprimées.

Colliers (Phase 3) : ajout dans l’appli par owner / farmer (secret montré une seule fois, QR code) ; indicateurs hors ligne > 30 min, batterie ≤ 25 %, pas de fix > 60 min, batterie illisible > 60 min — indicateurs seulement, « lost » reste une décision humaine ; seuil hors ligne à revoir pour LoRaWAN (architecture §12.1c).

Statut de l’animal et statut du collier sont deux champs distincts et étiquetés partout (« Animal: Active », « Collar in maintenance », « Behaviour: Resting ») ; le statut du collier vient de la liste des devices de la ferme (repli : `device_status` de la télémétrie).

La température IMU est présentée comme température de boîtier, pas comme température corporelle de l’animal.

---

## 8.2 Geofencing

### ✅ CURRENT

- PostGIS `ST_Covers` ;
- pasture / danger ;
- index GiST ;
- filtrage GPS ;
- deux fixes récents pour confirmer une sortie de pâturage ;
- danger immédiat, résolu uniquement par un humain ;
- auto-résolution de la sortie de pâturage au retour ;
- replay HTTP neutralisé ;
- collier `lost` / `maintenance` exclu.

La consolidation la plus récente ajoute :

- fix GPS âgé de 0 à 300 s inclus ;
- fix retenu seulement avec ≥ 4 satellites et une vitesse ≤ 25 km/h ;
- deux points du même collier espacés de plus de 0 et au plus 120 s pour confirmer une sortie ;
- rejet des arrivées hors ordre ;
- savepoint PostGIS pour qu’une erreur spatiale ne devienne pas une fausse alerte ;
- alerte danger ouverte : métadonnées `last_detected_inside_at`, `left_zone_at`, `reentry_count` ;
- une notification par fix : si le même fix est en zone danger et hors pâturage, l’alerte de sortie est conservée avec `notification_suppressed` et seule l’alerte danger est notifiée ;
- mobile (B5) : la carte d’alerte danger affiche « Last detected inside » et, si `left_zone_at` est renseigné, « No longer detected inside ».

---

## 8.3 Localisation et historique GPS

### ✅ CURRENT

- positions courantes par ferme ;
- position courante par animal ;
- historique borné ;
- segmentation des trous d’observation > 30 min ;
- distinction animal / équipement perdu ;
- points situés dans une période de perte retirés du tracé ;
- qualification `reliable` (tous les points ≥ 4 satellites) ou `degraded` ;
- télémétrie attribuée à l’animal qui porte le collier au moment de la réception ;
- affichage mobile multi-segments (plus de style pointillé `uncertain` depuis B5) ;
- marqueur de carte selon le statut du collier : maintenance (gris, clé), perdu (bord rouge pointillé, « ? »), retiré (estompé) ; un collier perdu apparaît comme marqueur séparé « Collar <id> — lost » à sa dernière position (position du collier, pas de l’animal) ;
- une fiche d’animal supprimé n’est plus interrogée : pas de nouvel essai sur 4xx, arrêt du rafraîchissement sur 403/404, retour à la liste sans empiler un nouvel écran, onglet Troupeau remis sur la liste au changement de ferme et en le quittant.

---

## 8.4 Notifications

### 🟡 OUTBOX BACKEND UNIQUEMENT

- `PushDevice`
- `NotificationPreference`
- `NotificationDelivery`
- Outbox pattern ; intent écrit dans la transaction de l’alerte, réconciliation des intents manquants sur 24 h
- idempotence `(alert_id, user_id, channel, event_type)` : livraison par utilisateur, pas par device
- `SKIP LOCKED`
- revalidation des permissions
- retry avec backoff
- désactivation des tokens invalides
- dispatch réservé à `admin` (`POST /notifications/dispatch`).

Non implémenté : enregistrement du token push par l’app mobile, dispatch automatique, quiet hours.

### 🧪 TO VALIDATE

Réception réelle de notifications sur téléphone dans le parcours terrain complet.

---

## 8.5 Offline

### 🟡 MODULE PRÉSENT, NON INTÉGRÉ

Le cache (`offlineCache.ts`) et la bannière (`OfflineBanner.tsx`) existent mais ne sont utilisés par aucun écran ; pas de détection réseau dans l’app. Conception prévue du mode hors-ligne **lecture seule** :

- allowlist stricte ;
- aucune mutation ;
- isolation par user / farm / session ;
- cache purgé au logout et au changement de ferme ;
- bannière explicite d’ancienneté des données.

B5 : le changement de ferme vide le cache de requêtes et le cache offline.

---

## 8.6 Workflow vétérinaire

### ✅ SOFTWARE IMPLEMENTED

- `VeterinaryCase`
- `VeterinaryEntry`
- journal append-only
- cohérence farm / animal / alert
- écriture réservée au vétérinaire / admin
- timeline unifiée
- changement de statut journalisé (entrée `status_change`)
- suppression d’un animal ayant un historique → 409 `animal_has_history`
- mobile (B5) : en-tête « STATUS CHANGE » pour ces entrées ; timeline backend en anglais (« Veterinary note: … », « Status change »).

### Principe clinique

Le backend ne génère ni diagnostic ni traitement.

---

## 8.7 Rapports et qualité des données

### ✅ CURRENT

- provenance `animal_tracking_periods` ;
- filtre de provenance commun : historique, `latest`, timeline, exports recherche ;
- télémétrie antérieure à la période de la ferme masquée (conservée en base et dans les exports admin) ;
- résumés du jour de transfert dans aucune des deux fermes dans les exports et rapports ;
- **après un transfert (Phase 3)**, dans l’appli, la ferme qui reçoit voit l’historique de santé (alertes santé / anomalie, dossiers vétérinaires en lecture seule, résumés journaliers), pas les positions passées ni les alertes geofence / batterie / hors ligne de l’ancienne ferme (règle détaillée : architecture §10) ;
- transfert fait par l’admin dans l’appli : collier déplacé avec l’animal, alertes ouvertes de l’ancienne ferme résolues comme `animal_transferred` ;
- filtre ferme des exports = ferme au moment de la mesure ;
- qualité par période prouvée ;
- overview owner ;
- CSV protégés ;
- budgets de requête explicites ;
- refus plutôt que bilan partiel caché.

### ⚠️ LIMITATION

`ANOMALY_MIN_COVERAGE_SECONDS` reste à fixer explicitement avant d’utiliser certaines conclusions d’anomalie sur les nouvelles journées qualifiées. Tant qu’il n’est pas défini, chaque jour ayant une heure de réception est exclu (cible et baseline) : la chaîne d’anomalie est inactive sur les nouvelles données.

---

# 9. Validation matérielle — ce qui est réellement démontré

## 9.1 Capteur / Welford

- captures 15 s / 150 échantillons ;
- ±4g ;
- cohérence Welford / batch testée ;
- pas de saturation observée dans les runs rapportés.

## 9.2 Transport v2

Tests matériels rapportés :

- paquet 45 B conforme à l’oracle ;
- HTTP 201 nominal ;
- replay idempotent ;
- PostGIS POINT ;
- rejet 401 ;
- insertion et inférence backend.

## 9.3 Résilience

Tests rapportés :

- hôte injoignable ;
- timeout blackhole ;
- retries bornés ;
- reconnexion Wi‑Fi ;
- perte d’ACK ;
- idempotence SQL ;
- stabilité RAM sur la séquence testée ;
- cold reboot.

Ces tests portaient sur l’**ancien client HTTP** ; la résilience aux coupures réseau du client réécrit le 21 septembre **reste à tester**.

## 9.4 Validation extérieure du 19 septembre

Le M5GO a été exécuté sur batterie à Kobe avec :

- IMU réel ;
- GPS réel ;
- binaire v2 ;
- Wi‑Fi ;
- backend ;
- inférence ;
- persistance PostgreSQL / PostGIS.

### Ce que cette validation prouve

✅ intégration technique de bout en bout.

### Ce qu’elle ne prouve pas

❌ précision comportementale sur bovin cible ;  
❌ autonomie longue durée ;  
❌ couverture radio rurale ;  
❌ fonctionnement multi-device ;  
❌ efficacité clinique.

## 9.4b Endurance 2 h du 2026-10-06

Device `M5-TEST3-BENCH`, firmware avec filtre passe-bas (`A_DLPF_CFG=6`) et client HTTP réécrit le 21 septembre ; intérieur, Wi‑Fi, immobile, **alimentation USB** (`docs/validation_endurance_2026-10-06.md`).

- 354/354 paquets reçus, 0 perte, 0 drop ;
- cycle moyen **21,2 s**, max 24,0 s, aucun trou > 45 s ;
- délai fin de fenêtre → réception : moyenne 5,8 s, max 8,8 s ;
- RAM 40 Ko libres en fin de run, watchdog OK.

### Ce que cette validation prouve

✅ client HTTP réécrit **qualifié sur le device** ; chaîne complète stable pendant 2 h.

### Ce qu’elle ne prouve pas

❌ autonomie batterie (USB) ;  
❌ résilience du nouveau client aux coupures réseau (non testée) ;  
❌ conditions terrain ; plusieurs devices.

---

# 9.5 État fonctionnel autoritaire

Pour éviter toute ambiguïté avec les sections historiques :

- ✅ **Geofencing automatique** : implémenté.
- ✅ **Workflow vétérinaire** : implémenté.
- 🟡 **Lot C notifications** : outbox backend uniquement (pas d’enregistrement du token mobile, pas de dispatch automatique, pas de quiet hours).
- 🟡 **Lot D offline read-only** : module présent, non intégré.
- ✅ **Lot E vétérinaire** : implémenté.
- ✅ **Lot B localisation / historique** : implémenté.
- ✅ **Roadmap applicative correspondante** : les lots mentionnés ci-dessus sont faits ; les anciennes phrases indiquant qu’ils sont “prochains”, “futurs” ou “non codés” sont obsolètes.
- ✅ **Idempotence création ferme** : version récente PostgreSQL durable.
- ✅ **Alembic / schéma** : réconcilié depuis B1 (`bc03c42`).
- ✅ **Tests mobile courants** : **161** (commit `8025bc0`, `node --test tests/*.test.cjs`, 2026-10-11 10:58–10:59 +0900 ; totaux complets : §1.2).

---

# 10. Limitations actuelles à conserver explicitement

1. **Pas de validation biologique sur bovins cibles.**
2. **Domain shift Japon → Côte d’Ivoire.**
3. **Un nombre limité de devices physiques empêche une validation multi-device réelle.**
4. **LoRaWAN non implémenté.**
5. **Autonomie longue durée non établie** (l’endurance de 2 h du 2026-10-06 était sur USB).
6. **Persistance v3 sous coupure physique non validée.**
7. **HTTP prototype non chiffré.**
8. **`TARGET_TIMEZONE = Asia/Tokyo` doit passer à `Africa/Abidjan` avant terrain** (constante du code, pas une variable d’environnement).
9. **Seuils d’anomalie non calibrés sur données vétérinaires réelles** (seuil Z 3.5 de la littérature ; changement minimum de 5 points provisoire ; palier `critical` à Z ≥ 4.5 heuristique).
10. **`ANOMALY_MIN_COVERAGE_SECONDS` doit être décidé avant conclusions d’anomalie sur données nouvellement qualifiées** ; non défini, il exclut tous les jours ayant une heure de réception.
11. **Pas de preuve actuelle de généralisation du modèle aux races ouest-africaines** ; entre trois datasets publics, seule la sortie 2 classes se transfère (§5.5).
12. **Pas de preuve de willingness-to-pay ni de business model validé.**
13. **Pas de mise en mémoire côté collier des fenêtres v2 non envoyées.**
14. **Les tables applicatives (alertes, notifications, vétérinaire, utilisateurs…) stockent des horodatages UTC naïfs** ; télémétrie et provenance utilisent `timestamptz`.
15. **La dernière batterie connue peut être ancienne** (pas d’horodatage sur la ligne device).
16. **La sortie 3 classes (pâturage / déplacement / repos) ne se transfère pas entre datasets** (T2 0,43–0,59, §5.5).
17. **L’alignement sur la gravité n’est évalué que hors ligne** : son déploiement exige une modification du firmware.

---

# 11. Positionnement scientifique

## 11.1 Ce que la thèse peut raisonnablement revendiquer aujourd’hui

Le projet peut défendre :

- une architecture IoT intégrée pour monitoring individuel bovin ;
- une chaîne edge → backend → base → mobile ;
- un protocole de classification comportementale évalué en LOAO sur un dataset public ;
- une réflexion explicite sur la généralisabilité ;
- une gestion rigoureuse de provenance, temps, données manquantes et qualité ;
- une architecture de décision-support neutre médicalement ;
- une méthodologie de validation technique reproductible.

---

## 11.2 Ce qu’elle ne doit pas revendiquer

- “Le modèle est validé pour les bovins ivoiriens.”
- “Le système détecte automatiquement les maladies.”
- “Les anomalies signifient maladie.”
- “LoRaWAN est validé en Côte d’Ivoire.”
- “Le business model est validé.”
- “Un dataset ouest-africain a été constitué” si aucune collecte correspondante n’est effectivement réalisée.

**Limite à énoncer clairement (2026-10-10) :** le modèle est *évalué sur des domaines non vus* (autres animaux, autres datasets) ; *sa performance sur les races ouest-africaines n’est pas encore démontrée*.

---

## 11.3 Gap scientifique — formulation prudente

> **La revue conduite dans le cadre du projet n’a pas identifié à ce jour de dataset IMU public correspondant aux populations bovines ouest-africaines ciblées et au contexte d’élevage extensif ivoirien.**

Cette phrase est volontairement différente de :

> “Il n’existe aucun dataset africain.”

La seconde formulation serait trop absolue.

---

# 12. Propositions scientifiques

## P-SCI-01 — Traiter le modèle japonais comme baseline de transfert

**Statut :** 💡 PROPOSAL

### Pourquoi

Le modèle actuel est techniquement utilisable comme référence, mais la littérature souligne que la généralisation inter-animal / inter-contexte est un obstacle important.

### 📌 Basis

- [PROJECT EVIDENCE] dataset actuel = six Japanese Black ;
- [SCIENTIFIC LITERATURE] Riaboff et al. 2022 : manque de généralisation comme obstacle au déploiement ;
- [DATASET] Zenodo : capteur, race, lieu et protocole différents du terrain cible.

### Proposition

Dans le mémoire, formuler le modèle comme :

> **baseline methodology and transferable starting point**

et non :

> **validated model for Côte d’Ivoire**.

### 🧪 Validation requise

- idéalement données de bovins cibles ;
- sinon documenter explicitement l’absence de validation cible.

---

## P-SCI-02 — Préparer une collecte locale annotée si l’accès terrain devient possible

**Statut :** 💡 PROPOSAL CONDITIONNELLE

### Pourquoi

La principale inconnue scientifique reste la transférabilité.

### 📌 Basis

- absence de données cibles dans le projet actuel ;
- littérature sur la généralisation ;
- infrastructure de feedback déjà présente.

### Proposition

Si un partenariat terrain devient possible :

1. définir protocole éthique et consentement ;
2. utiliser placement capteur reproductible ;
3. synchroniser IMU / GPS / observation vidéo ou humaine ;
4. définir une taxonomie de comportements réaliste ;
5. conserver animal ID, race, âge, contexte, heure, météo si disponible ;
6. séparer train/test par animal.

### ⚖️ Trade-off

Très forte valeur scientifique, mais coût terrain important.

### 🧪 Validation

Pas de revendication de dataset tant qu’une collecte réelle n’a pas commencé.

---

## P-SCI-03 — Calibrer les seuils d’anomalie par feedback terrain

**Statut :** 💡 PROPOSAL

### Pourquoi

Les seuils `Z_THRESHOLD`, `MIN_HISTORY_DAYS`, `MAX_WINDOW_DAYS` sont actuellement des conventions de conception, pas des seuils cliniques validés.

### 📌 Basis

- [PROJECT EVIDENCE] module de feedback + workflow vétérinaire ;
- neutralité diagnostique déjà imposée.

### Proposition

Accumuler :

- alertes ;
- verdict humain ;
- contexte ;
- délai ;
- issue vétérinaire.

Puis réévaluer empiriquement faux positifs / faux négatifs.

### 🧪 Validation

Ne pas faire de ré-entraînement automatique à partir de feedback non vérifié.

---

## P-SCI-04 — Faire de la qualité / provenance des données un axe d’évaluation

**Statut :** 💡 PROPOSAL

### Pourquoi

En élevage extensif, la valeur d’un modèle dépend aussi du fait que les mesures soient réellement observées, datées et attribuables au bon animal.

### 📌 Basis

Le système possède déjà :

- `received_at` ;
- `time_source` ;
- périodes de perte ;
- `AnimalTrackingPeriod` ;
- trous GPS ;
- v3 sans UTC fiable ;
- statuts `available / no_data / not_computable / partial`.

### Proposition

Évaluer séparément :

- performance ML sur données éligibles ;
- couverture temporelle ;
- pertes ;
- retards ;
- disponibilité GPS ;
- proportion de données non datables.

### Intérêt scientifique

Cela évite de présenter une bonne accuracy ML comme une preuve de bon monitoring continu.

---

## P-SCI-05 — Séparer validation technique et validation biologique

**Statut :** 🟢 DECISION RECOMMANDÉE

Deux axes doivent rester distincts :

### Axe A — Technical system evaluation

- transport ;
- idempotence ;
- perte réseau ;
- recovery ;
- batterie ;
- GPS ;
- latence ;
- qualité des données ;
- multi-device ;
- charge backend.

### Axe B — Biological / behavioral validity

- vérité terrain ;
- confusion matrix ;
- LOAO / animal-independent validation ;
- domain shift ;
- sens des anomalies ;
- validation vétérinaire.

**Raison :** un système techniquement fiable peut être biologiquement faux, et inversement.

---

## P-SCI-06 — Plan étape 2 : modèle

**Statut :** ✅ réalisé en évaluation (étape 2 : cartes R1–R16 de `docs/ml/model_registry.md` ; points 4 et 5 traités par l’étape 3, §5.5) — le modèle actif (§5.2) est inchangé. Plan initial (2026-10-10) conservé ci-dessous.

### Plan

1. Baseline **LOAO avec 200 arbres** (aujourd’hui les modèles de fold ont 100 arbres : `docs/work_status_2026-10-04.md` §4, M6).
2. **Prétraitement aligné sur le device** : filtre passe-bas ~5 Hz puis échantillonnage ponctuel à 10 Hz (aujourd’hui : moyenne par bin de 100 ms à l’entraînement vs points sur le device, M5c).
3. **Métriques par classe et par animal**, pas seulement la moyenne.
4. **Features indépendantes de l’orientation**, évaluées en ablation (orientation du collier non définie, M5b).
5. **Entraînement multi-dataset** (voir P-SCI-07).

### 📌 Basis

- [PROJECT EVIDENCE] `docs/audit_conformance_2026-10.md` (M5b, M5c) ;
- [SCIENTIFIC LITERATURE] `docs/research/review_2026_10_10.md` (prétraitement, orientation, protocole d’évaluation).

---

## P-SCI-07 — Stratégie données et évaluation

**Statut :** niveaux 1 et 2 ✅ réalisés (étape 3, §5.5, 2026-10-24) sur Japanese Black, Versluijs et Morales-Vargas ; MmCows non utilisé ; niveau 3 à faire sous forme de rejeu des fenêtres d’endurance du 2026-10-06 (T3, descriptif). Aucune donnée africaine disponible pour l’instant. Plan initial (2026-10-10) conservé ci-dessous.

### Données

- Entraîner **et** tester sur plusieurs datasets publics : Japanese Black (Ito et al.), Versluijs et al. 2023, Morales-Vargas et al. 2025, MmCows (références : §22 S3).
- Demander leurs données aux auteurs des études **Nellore brésilien** (*Sci. Rep.* 2022) et **Brahman-cross** (*Sensors* 2024).
- Plus tard, données labellisées propres en Côte d’Ivoire = **jeu de test final** (voir P-SCI-02).

### Évaluation — trois niveaux

1. **Leave-one-animal-out** dans chaque dataset.
2. **Leave-one-dataset-out** entre datasets.
3. **Test sur notre device** : possible enregistrement court labellisé sur de vrais bovins au Japon, **à discuter avec le superviseur**.

### Limite de revendication

Évalué sur des domaines non vus ; performance sur les races ouest-africaines non encore démontrée (voir §11.2).

---

# 13. LoRaWAN — faits confirmés et frontière réglementaire

## 13.1 Faits confirmés

### ✅ REGULATORY / STANDARD

1. La décision ARTCI n°2017-0360 concerne la bande **868–870 MHz** pour les réseaux et services IoT en Côte d’Ivoire.
2. La documentation ARTCI récente continue de décrire **868–870 MHz** comme bande IoT soumise à restrictions techniques.
3. Le tableau pays de **LoRaWAN Regional Parameters RP002-1.0.5** associe explicitement :

```text
Côte d’Ivoire (CI)
Band/Channels: 868–870 MHz
Channel Plan: EU868
```

### Sources principales

- ARTCI, décision n°2017-0360 :  
  https://www.artci.ci/images/stories/pdf/decisions_conseil_reg/decision_2017_0360_conseil_regulation.pdf
- ARTCI, documents réglementaires / stratégie spectre :  
  https://www.artci.ci/
- LoRa Alliance, RP002-1.0.5 :  
  https://resources.lora-alliance.org/technical-specifications/rp002-1-0-5-lorawan-regional-parameters

---

## 13.2 Ce que “EU868” ne signifie pas

⚠️ Cela ne signifie pas :

> “Toute la réglementation européenne 863–870 MHz peut être copiée telle quelle en Côte d’Ivoire.”

La LoRa Alliance fournit un **channel plan technique**.  
L’ARTCI reste l’autorité nationale pour :

- fréquences effectivement autorisées ;
- puissance ;
- rapport cyclique / règles d’accès ;
- homologation ;
- autorisation d’exploitation selon le type de réseau.

---

## 13.3 Canaux

Les trois canaux EU868 par défaut utilisés pour le join :

- 868.1 MHz
- 868.3 MHz
- 868.5 MHz

sont à l’intérieur de la bande ivoirienne 868–870 MHz.

### 💡 PROPOSAL

Les utiliser comme **base initiale de laboratoire / intégration**, mais ne pas figer le channel mask final de production avant :

1. vérification du profil ivoirien exact auprès de l’ARTCI ;
2. choix de la gateway / LNS ;
3. validation de la configuration ChirpStack.

### Source secondaire utile

ThingPark documente des profils spécifiques Côte d’Ivoire 868 MHz à 8 et 10 canaux. C’est une référence opérationnelle utile, **pas une source juridique** :

https://docs.thingpark.com/thingpark-enterprise/latest/fr/docs/user-guide/base-stations/base-station-attributes/rf-regions

---


## 13.4 Puissance et duty cycle — ce qui est confirmé et ce qui reste à vérifier

### ✅ Confirmé par les sources ARTCI accessibles

Les documents ARTCI confirment que l’usage de 868–870 MHz pour l’IoT est soumis à des **restrictions techniques**, notamment de puissance et de rapport cyclique.

### ⚠️ Non canonisé ici comme règle juridique finale

Cette révision **ne grave pas** dans le document une règle universelle « 14 dBm + 1 % partout », car :

- la bande 868–870 peut être subdivisée en sous-bandes avec des conditions différentes ;
- le texte officiel ivoirien reste la référence ;
- une valeur européenne générique ne doit pas être transplantée automatiquement.

### 💡 PROPOSAL — Budget radio conservateur pour le design

Tant que le tableau technique ARTCI applicable n’a pas été relu directement avant déploiement :

- utiliser **≤ 14 dBm / 25 mW** comme cible conservatrice pour l’end-device ;
- utiliser un **budget d’airtime de 1 % ou plus strict** comme contrainte de conception, pas comme déclaration juridique universelle.

### 📌 Basis

- ARTCI : 868–870 MHz et restrictions de puissance / rapport cyclique ;
- une source secondaire de conformité réglementaire rapporte 25 mW pour les terminaux IoT et 500 mW pour les stations de base en Côte d’Ivoire ;
- les sous-bandes EU863-870 courantes ont des limites de duty-cycle variables, ce qui justifie de ne pas résumer toute la réglementation à « 1 % partout ».

### Sources secondaires à ne pas confondre avec le régulateur

- CSI Associates — Ivory Coast type approvals :  
  https://www.csiassoc.com/ivory-coast.html
- The Things Network — EU863-870 technical overview :  
  https://www.thethingsnetwork.org/docs/lorawan/regional-parameters/eu868/

### 🧪 TO VALIDATE

Avant achat / déploiement terrain :

1. relire le tableau technique complet de la décision ARTCI applicable ;
2. confirmer puissance terminal / gateway ;
3. confirmer duty-cycle ou mécanisme d’accès applicable par sous-bande ;
4. confirmer homologation et régime administratif du réseau privé envisagé.

---

# 14. Contraintes payload LoRaWAN

## 14.1 Situation actuelle

| Format | Taille | Usage actuel | État |
|---|---:|---|---|
| v2 | **45 B** | télémétrie normale avec UTC fiable | ✅ actif |
| v3 | **58 B** | fenêtre sans UTC fiable | 🟡 code présent, émission device désactivée |

Dans RP002-1.0.5, le maximum d’application EU863-870 aux DR0–DR2 est **51 B en l’absence de FOpts**, et peut être plus faible si `FOpts` est utilisé.

### Conséquence

- v2 45 B : marge limitée mais compatible avec 51 B ;
- v3 58 B : incompatible avec ce budget aux DR0–DR2 s’il était envoyé tel quel.

---

# 15. Propositions LoRaWAN

## P-RAD-01 — Ajouter une couche d’adaptation ChirpStack

**Statut :** 💡 PROPOSAL

### Pourquoi

L’endpoint HTTP actuel n’est pas un webhook LoRaWAN.

### Proposition

```text
Device
  ↓ LoRaWAN
Gateway
  ↓
ChirpStack
  ↓ webhook / integration authenticated
LoRaWAN Adapter
  ↓ normalized internal object
Existing ingestion services
```

### 📌 Basis

- architecture actuelle déjà séparée en services métier ;
- le backend peut réutiliser ses validations après normalisation ;
- LoRaWAN dispose de sa propre identité réseau.

### 🧪 À valider

- format webhook ;
- authentification ChirpStack → backend ;
- mapping DevEUI → Device ;
- replay / duplication ;
- métriques radio.

---

## P-RAD-02 — Créer un profil radio compact au lieu de forcer v3/58 B sur LoRaWAN

**Statut :** 💡 PROPOSAL

### Pourquoi

58 B dépasse le budget 51 B des DR0–DR2.

### 📌 Basis

- [PROJECT EVIDENCE] v2 = 45 B, v3 = 58 B ;
- [STANDARD] RP002-1.0.5 § maximum payload EU863-870 ;
- [DESIGN INFERENCE] certaines informations peuvent être reconstruites après réception.

### Proposition

Ne pas modifier silencieusement les contrats HTTP existants.

Créer plus tard un **profil radio LoRaWAN distinct**, dont le nom/version reste à décider, avec objectif :

> **≤ 51 B lorsque cela est possible sans perdre les informations d’acquisition essentielles.**

### Ce que le serveur peut enrichir

- identité interne du device via DevEUI ;
- `farm_id` ;
- `animal_id` ;
- `received_at` ;
- gateway ;
- RSSI ;
- SNR ;
- autres metadata ChirpStack.

### Ce qui doit rester device-side si nécessaire

- session / boot identity ;
- sequence ;
- temps relatif d’acquisition ;
- état d’incertitude de l’horloge ;
- mesures / features ;
- GPS mesuré ;
- batterie mesurée.

### ⚖️ Trade-off

Plus compact = meilleure compatibilité radio, mais protocole plus complexe.

### 🧪 À valider

- contrat byte-by-byte ;
- collision session/sequence ;
- idempotence ;
- compatibilité avec perte d’UTC ;
- tests DR0–DR5 ;
- FOpts / MAC commands ;
- fragmentation uniquement si nécessaire.

---

## P-RAD-03 — Découpler fréquence de mesure et fréquence d’émission

**Statut :** 💡 PROPOSAL FORTEMENT RECOMMANDÉE

### Principe

```text
IMU 10 Hz
  ↓
fenêtre 15 s
  ↓
features locales
  ↓
queue / agrégation locale
  ↓
politique de transmission
  ↓
uplink LoRaWAN
```

### Pourquoi

Une fenêtre ML n’a pas besoin d’être un uplink.

### 📌 Basis

- duty-cycle / airtime ;
- consommation ;
- portée ;
- capacité réseau ;
- cycle actuel Wi‑Fi ≠ cycle LoRaWAN.

### Bénéfice attendu

- meilleure autonomie ;
- moins de congestion ;
- comportement compatible avec faibles data rates ;
- possibilité d’envoyer immédiatement seulement les événements critiques.

### 🧪 À valider

Comparer plusieurs politiques :

- périodique ;
- batch ;
- événementielle ;
- hybride.

---

## P-RAD-04 — Séparer sécurité HTTP et sécurité LoRaWAN

**Statut :** 💡 PROPOSAL / ARCHITECTURE RULE

### Actuel

```text
Device → HTTP + X-Device-Secret → FastAPI
```

### Cible

```text
Device
→ LoRaWAN session security
→ Gateway
→ ChirpStack
→ integration authentifiée
→ FastAPI
```

### Pourquoi

Le secret HTTP actuel ne doit pas être inséré dans chaque payload radio.

### 📌 Basis

LoRaWAN dispose de mécanismes de sécurité et d’activation définis dans TS001.

Source :
https://resources.lora-alliance.org/home/ts001-1-0-4-lorawan-l2-1-0-4-specification

### 🧪 À valider

- OTAA ;
- rotation / reprovisioning ;
- stockage sécurisé des clés ;
- révocation ;
- intégration ChirpStack.

---

## P-RAD-05 — Matériel radio séparé Japon / Côte d’Ivoire

**Statut :** 💡 PROPOSAL / PROCUREMENT RULE

### Pourquoi

Le Japon et la Côte d’Ivoire n’utilisent pas le même plan radio.

### Règle proposée

- tests radio au Japon : matériel / plan légal au Japon ;
- déploiement Côte d’Ivoire : matériel réellement compatible 868 MHz / EU868 et exigences ARTCI ;
- ne pas acheter un module 920/923 MHz en supposant qu’il sera automatiquement réutilisable en Côte d’Ivoire.

### 🧪 À valider avant achat

- RF front-end ;
- antenne ;
- certification / homologation ;
- bandes réellement supportées ;
- firmware régional.

---

# 16. Business — ce qui est connu et ce qui ne l’est pas

## 16.1 Évidence existante

### [STAKEHOLDER INPUT]

La première présentation / Tankyu Chart identifiait :

- propriétaires qui souhaitent voir le troupeau à distance ;
- difficulté de suivi des troupeaux moyens / grands ;
- manque de données statistiques ;
- communication owner / herder parfois limitée ;
- intérêt pour suivi, statistiques, alertes.

Le Tankyu envisageait déjà :

- abonnement mensuel ;
- packages selon taille du troupeau / fonctionnalités ;
- location ou vente des devices ;
- support et partenaires locaux.

### Limite

Aucun de ces éléments ne constitue une validation de prix, de willingness-to-pay ou de marge.

---


## 16.2 Proposition de valeur par acteur — hypothèses à valider

| Acteur | Valeur opérationnelle envisagée | Ce qui reste à valider |
|---|---|---|
| **Owner** | visibilité distante, localisation, historique, incidents, rapports | fréquence réelle d’usage, willingness-to-pay |
| **Herder** | retrouver / prioriser les animaux, geofence, alertes utiles, moins de surveillance aveugle | charge cognitive, ergonomie, téléphone / recharge |
| **Veterinarian** | historique comportemental et clinique, triage, suivi | utilité clinique réelle, qualité minimale nécessaire |
| **Cooperative / group** | mutualisation possible des gateways, support et coûts | gouvernance, partage des coûts, responsabilité maintenance |

Cette table exprime une **proposition de valeur**, pas une preuve commerciale.

---

# 17. Hypothèses business proposées

## P-BIZ-01 — Abonnement service + vente ou location des devices

**Statut :** 💡 BUSINESS HYPOTHESIS

### Pourquoi

Le système combine :

- matériel physique ;
- maintenance ;
- infrastructure serveur ;
- notifications ;
- historique ;
- comptes multi-utilisateurs ;
- support.

### 📌 Basis

- Tankyu initial ;
- architecture du produit ;
- besoin de visibilité distante relevé dans les interviews.

### Hypothèse

Deux options à comparer :

1. **vente du collier + abonnement logiciel**
2. **location du collier + abonnement tout compris**

### ⚖️ Trade-off

**Vente**
- CAPEX plus élevé pour le client ;
- moins de capital immobilisé côté fournisseur.

**Location**
- entrée plus accessible ;
- mais maintenance, casse et renouvellement à supporter par le fournisseur.

### 🧪 À valider

- willingness-to-pay ;
- fréquence de remplacement ;
- coût de maintenance ;
- préférence achat/location ;
- prix acceptable.

---

## P-BIZ-02 — Facturation par troupeau plutôt que nécessairement par animal

**Statut :** 💡 BUSINESS HYPOTHESIS

### Pourquoi

Une facturation strictement par animal peut devenir trop chère pour de grands troupeaux.

### Proposition

Tester trois modèles :

- forfait troupeau ;
- forfait par tranches de taille ;
- prix de base + coût marginal par collier.

### 📌 Basis

- Tankyu historique “packages based on herd size” ;
- besoin de contrôler le coût.

### 🧪 À valider

Entretiens structurés avec propriétaires de plusieurs tailles de troupeau.

---

## P-BIZ-03 — Gateway partagée

**Statut :** 💡 BUSINESS HYPOTHESIS

### Pourquoi

Une gateway par propriétaire peut être inefficace si plusieurs exploitations sont proches ou si le coût est élevé.

### Scénarios

1. gateway propriétaire ;
2. gateway coopérative ;
3. gateway exploitée par le fournisseur de service ;
4. infrastructure tierce lorsque disponible.

### 📌 Basis

[DESIGN INFERENCE] une gateway LoRaWAN sert plusieurs devices ; le modèle de propriété influence directement CAPEX, maintenance et couverture.

### 🧪 À valider

- densité des exploitations ;
- portée réelle ;
- backhaul disponible ;
- responsabilité maintenance ;
- coût d’installation.

---

## P-BIZ-04 — Vétérinaire comme bénéficiaire, pas forcément comme payeur initial

**Statut :** 💡 BUSINESS HYPOTHESIS

### Pourquoi

Le vétérinaire bénéficie de l’historique et du triage, mais cela ne prouve pas qu’il souhaite acheter l’infrastructure.

### Proposition

Séparer :

- **user**
- **beneficiary**
- **payer**

et tester ces rôles explicitement.

### 🧪 À valider

Entretiens distincts owner / herder / vet / cooperative.

---

# 18. Comment valider le volet business

Le volet business doit être traité comme un **travail de validation d’hypothèses**, pas comme une démonstration scientifique déjà accomplie.

## Questions minimales à poser

### Owners

- combien d’animaux ?
- combien de pertes / incidents suivis ?
- valeur du suivi distant ?
- prix acceptable ?
- abonnement ou achat ?
- qui entretient le collier ?
- intérêt pour geofence / rapports / alertes ?

### Herders

- quelles alertes sont réellement utiles ?
- téléphone disponible ?
- fréquence d’utilisation ?
- capacité à recharger / maintenir ?
- quelles informations sont trop complexes ?

### Veterinarians

- quelles données historiques aident réellement ?
- quel niveau de confiance / qualité est nécessaire ?
- quelles informations ne doivent jamais être générées automatiquement ?

### Cooperatives / organisations

- possibilité de gateway partagée ;
- support ;
- financement groupé ;
- gestion des identités / membres.

---

## 18.1 Variables économiques à mesurer avant de parler de viabilité

- coût du device ;
- coût du boîtier / collier ;
- batterie et remplacement ;
- gateway ;
- backhaul gateway ;
- serveur ;
- notifications ;
- installation ;
- déplacement support ;
- casse / perte ;
- durée de vie du matériel ;
- taux de remplacement ;
- support client ;
- marge cible.

Sans ces données, aucun prix proposé ne doit être présenté comme économiquement viable.

---

# 19. Frontière thèse / produit

## Cœur de thèse

- IoT sensing ;
- comportement ;
- qualité des données ;
- localisation ;
- robustesse ;
- généralisation ;
- décision-support ;
- architecture adaptée au contexte.

## Produit / business

- abonnement ;
- packaging ;
- support ;
- location ;
- marketplace ;
- service commercial.

## Hors scope immédiat de la thèse

- marketplace complet ;
- vidéo intelligente ;
- chatbot RAG ;
- assistant vocal ;
- paiement ;
- vente d’animaux.

Ces éléments peuvent exister dans la roadmap produit sans devenir des objectifs du mémoire.

---

# 20. Priorités proposées à partir de maintenant

## P-ROAD-01 — Geler l’expansion fonctionnelle

**Statut :** 💡 PROPOSAL FORTEMENT RECOMMANDÉE

### Pourquoi

Le projet possède déjà :

- onboarding ;
- RBAC ;
- localisation ;
- geofencing ;
- notifications ;
- offline ;
- vétérinaire ;
- rapports ;
- timeline ;
- ML ;
- anomalies.

Le risque principal est maintenant la dispersion.

### Proposition

Aucune nouvelle grosse feature avant :

1. nettoyage documentaire ;
2. reprise de validation globale ;
3. protocole d’évaluation scientifique ;
4. tests d’endurance (2 h sur banc faits le 2026-10-06 ; restent batterie et coupures réseau) ;
5. préparation LoRaWAN ;
6. rédaction progressive de la thèse.

---

## P-ROAD-02 — Ordre recommandé

### Priorité 1 — Cohérence / reproductibilité

- vérifier Alembic ;
- rerun suite globale ;
- archiver logs ;
- figer versions ;
- nettoyer historique.

### Priorité 2 — Validation système

- longue durée : ✅ 2 h sur banc, USB (2026-10-06, §9.4b) ;
- batterie (autonomie) ;
- interruptions réseau avec le nouveau client HTTP ;
- GPS ;
- v3 sous coupure si réactivé ;
- multi-device si matériel disponible.

### Priorité 3 — Science

- formaliser métriques ;
- protocole domain shift : ✅ étape 3 pré-enregistrée réalisée (2026-10-24, §5.5) ;
- étape 4 (normalisation, lissage HMM ; §5.6) : dry run puis exécution complète ;
- M2 choisi par la règle de l’étape 4, carte dans le registre ;
- rejeu device (T3) des fenêtres d’endurance du 2026-10-06 ;
- décision de déployer M2 ou non (M0 reste déployé d’ici là) ;
- séparation technique / biologique ;
- méthode de qualité des données ;
- limites.

### Priorité 4 — LoRaWAN

- contrat radio compact ;
- ChirpStack adapter ;
- matériel compatible région ;
- bench radio légal ;
- airtime / autonomie ;
- multi-device.

### Priorité 5 — Business validation

- entretiens structurés ;
- willingness-to-pay ;
- gateway ownership ;
- modèle de support.

---

# 21. Décisions ouvertes

| Sujet | État | Décision nécessaire |
|---|---|---|
| `ANOMALY_MIN_COVERAGE_SECONDS` | ⚠️ ouvert (non défini → chaîne d’anomalie inactive sur les nouvelles données) | fixer avec justification |
| scheduler | ⚠️ désactivé par défaut | l’activer ou non |
| v3 flash | 🟡 code présent | valider sous coupure physique avant activation |
| LoRaWAN payload | 💡 proposé | concevoir contrat radio |
| ChirpStack adapter | 💡 proposé | définir webhook + sécurité |
| cadence uplink | 💡 proposée | comparer périodique / batch / event |
| matériel CI | ouvert | 868 MHz + conformité ARTCI |
| multi-device | limité : Core2 v1.0 et M5StickC (modèle [to verify]) = même IMU, hôtes différents (§3.1) | test « même capteur, device différent » ; plan firmware cœur commun + fichier de carte |
| dataset cible | conditionnel | terrain / partenariat ; d’ici là, multi-dataset public + 3 niveaux d’évaluation (P-SCI-07 ; niveaux 1 et 2 réalisés, §5.5) |
| modèle 2 classes déployable | ouvert (étape 3 réalisée ; étape 4 commitée, non exécutée ; M0 toujours déployé) | M2 = configuration choisie par la règle de l’étape 4 (§5.6) ; décider de remplacer M0 ou non après le rejeu device (T3) |
| alignement gravité sur le device | ouvert (amélioration du transfert hors ligne, §5.5) | décider d’une modification du firmware ou non |
| enregistrement sur notre device | proposé | court enregistrement labellisé sur bovins au Japon, à discuter avec le superviseur |
| business model | hypothèse | entretiens et coût réel |
| timezone terrain | ouvert | basculer vers `Africa/Abidjan` avant déploiement |

---

# 22. Registre des sources

## S1 — Projet / preuves internes

- `project_master_handoff(5).md` — état source du 22 septembre 2026.
- `project_architecture(3).md` — architecture source du 22 septembre 2026.
- `25143_BAMBA_presentation.pdf` — interviews exploratoires, Problem Tree, Tankyu et hypothèses business initiales.
- `docs/validation_*` lorsque présents dans le dépôt.
- artifacts ML sérialisés et métriques intégrées.
- migrations Alembic et tests du dépôt.

## S2 — Réglementation / standards LoRaWAN

### ARTCI

**Décision n°2017-0360 — bande 868–870 MHz / IoT**  
https://www.artci.ci/images/stories/pdf/decisions_conseil_reg/decision_2017_0360_conseil_regulation.pdf

**ARTCI — Régime des réseaux et services**  
https://www.artci.ci/index.php/services/recrutement/artci-days/root/services/autorisations/5-regime-des-reseaux-et-services.html

### LoRa Alliance

**RP002-1.0.5 LoRaWAN Regional Parameters**  
https://resources.lora-alliance.org/technical-specifications/rp002-1-0-5-lorawan-regional-parameters

Le tableau pays RP002-1.0.5 associe Côte d’Ivoire à `868–870 MHz / EU868`.

**TS001-1.0.4 LoRaWAN L2 Specification**  
https://resources.lora-alliance.org/home/ts001-1-0-4-lorawan-l2-1-0-4-specification

### Référence opérationnelle secondaire

ThingPark — profils RF, dont profils Côte d’Ivoire 868 MHz :  
https://docs.thingpark.com/thingpark-enterprise/latest/fr/docs/user-guide/base-stations/base-station-attributes/rf-regions

Cette source aide à la configuration, mais ne remplace pas l’ARTCI.

---

## S3 — Dataset et littérature scientifique

### Dataset

Ito et al., **Japanese Black Beef Cow Behavior Classification Dataset**, Zenodo v2.0.0.  
https://zenodo.org/records/5849025  
DOI `10.5281/zenodo.5849025`

### Revue systématique

Riaboff et al., 2022, *Predicting livestock behaviour using accelerometers: A systematic review of processing techniques for ruminant behaviour prediction from raw accelerometer data*.  
https://doi.org/10.1016/j.compag.2021.106610

### Survey

Santos et al., 2023, *Monitoring and classification of cattle behavior: a survey*.  
https://doi.org/10.1016/j.atech.2022.100091

### Revue de littérature du projet (octobre 2026)

`docs/research/review_2026_10_10.md` — études capteurs en Afrique, datasets publics, protocoles d’évaluation.

### Datasets prévus (P-SCI-07) — références reprises de la revue

- Versluijs E. et al. (2023), *Front. Anim. Sci.* 4:1083272, doi:10.3389/fanim.2023.1083272 ; données DataverseNO doi:10.18710/ND4CLL.
- Morales-Vargas D. et al. (2025), *Front. Vet. Sci.* 12:1630083, doi:10.3389/fvets.2025.1630083.
- Vu H. et al. (2024), *MmCows: A Multimodal Dataset for Dairy Cattle Monitoring*, NeurIPS 2024 Datasets & Benchmarks ; github.com/neis-lab/mmcows.
- Nellore (Brésil), *Sci. Rep.* 2022, doi:10.1038/s41598-022-06650-5 — données à demander aux auteurs.
- Brahman-cross, *Sensors* 2024, 24:3171, doi:10.3390/s24103171 — données à demander aux auteurs.

---

# 23. Règles à préserver pour la suite

1. **Ne jamais confondre prototype fonctionnel et validation terrain.**
2. **Ne jamais transformer une proposition en fait sans preuve.**
3. **Chaque décision importante doit indiquer pourquoi elle a été prise.**
4. **Chaque chiffre scientifique doit indiquer sa population et son protocole.**
5. **Aucune déduction clinique automatique à partir d’une simple anomalie comportementale.**
6. **Aucune heure de mesure inventée quand le device n’a pas d’UTC fiable.**
7. **Aucune donnée historique attribuée à une ferme sans provenance prouvée.**
8. **Sampling frequency ≠ transmission frequency.**
9. **EU868 ≠ copie intégrale de la réglementation européenne : ARTCI reste l’autorité nationale.**
10. **Le business model reste une hypothèse tant que willingness-to-pay et coûts terrain ne sont pas mesurés.**
11. **Le modèle Japanese Black reste une baseline tant qu’il n’est pas évalué sur la population cible.**
12. **À partir de maintenant, privilégier validation, documentation et science plutôt que multiplication de features.**
13. **En cas de contradiction documentaire, retenir l’état daté le plus récent, sauf indication explicite de rollback/rétablissement.**

---

*Livestock Monitoring IoT — Master Handoff de référence*  
*Révision : 2026-12-08*
