# 🏗️ Livestock Monitoring IoT — Architecture de référence

**Complément technique au `project_master_handoff.md`**  
**Dernière mise à jour : 2026-10-25**

---

## 0. Rôle de ce document

Ce document décrit **comment le système fonctionne** :

- composants ;
- frontières ;
- flux ;
- contrats ;
- sécurité ;
- stockage ;
- architecture ML ;
- architecture cible LoRaWAN.

Il ne remplace pas le handoff maître pour :

- la justification scientifique complète ;
- les décisions de roadmap ;
- les hypothèses business ;
- la discussion des contributions de thèse.

---

## 0.1 Convention

| Marqueur | Signification |
|---|---|
| ✅ | implémenté / état courant |
| 🟡 | implémenté mais validation supplémentaire requise |
| 💡 | proposition d’architecture |
| ⚠️ | limitation / risque |
| 📚 | historique |
| 🧪 | validation à effectuer |

### Règle de précédence

En cas de contradiction entre deux descriptions datées, **la plus récente est autoritaire**, sauf mention explicite d’un rollback. Une ancienne description ne reste dans ce document que si elle est utile comme historique et doit alors être marquée `📚 HISTORICAL`.

---

# 0.2 État de validation courant

- **761 tests backend réussis, 0 échec, 0 ignoré**, `alembic check` propre — commit `8025bc0` + changement non commité de la frontière du filtre ; commande `venv/Scripts/python.exe scripts/run_isolated_tests.py tests -q -p no:cacheprovider -rfEs --tb=short` (depuis `backend/`, base jetable) ; 2026-10-11 11:01–11:03 +0900 (760 sur le commit propre, 10:58–11:00) ;
- **161 tests mobile réussis, 0 échec** — commit `8025bc0` ; commande `node --test tests/*.test.cjs` (depuis `mobile-app`) ; 2026-10-11 10:58–10:59 +0900 ;
- TypeScript sans erreur (`npx tsc --noEmit`, commit `8025bc0`, 2026-10-11 10:59 +0900) ;
- Alembic / schéma réconcilié depuis B1 (`bc03c42`), `alembic check` propre.

---

# 1. Architecture en une page

## 1.1 Prototype actuel ✅

```text
┌───────────────────────────────────────────────────────────────┐
│ EDGE                                                          │
│ M5Stack M5GO / ESP32                                          │
│ MPU6886 + GPS UART + MicroPython                              │
│ 10 Hz / 15 s / 150 samples                                    │
│ Welford → 12 features                                         │
└───────────────────────────────┬───────────────────────────────┘
                                │
                                │ binary v2 — 45 B
                                │ Wi‑Fi / HTTP
                                │ X-Device-Secret
                                ▼
┌───────────────────────────────────────────────────────────────┐
│ BACKEND — FastAPI / Python                                    │
│                                                               │
│ ingestion ─ ML ─ geofence ─ reports ─ alerts ─ vet           │
│ scheduler ─ notifications ─ location                          │
└───────────────────────────────┬───────────────────────────────┘
                                │ SQLAlchemy
                                ▼
┌───────────────────────────────────────────────────────────────┐
│ DATA                                                          │
│ PostgreSQL                                                    │
│ ├─ TimescaleDB                                                │
│ └─ PostGIS                                                    │
└───────────────────────────────┬───────────────────────────────┘
                                ▲
                                │ REST / JWT
                                ▼
┌───────────────────────────────────────────────────────────────┐
│ MOBILE — React Native / Expo                                  │
│ Zustand + TanStack Query + react-native-maps                  │
└───────────────────────────────────────────────────────────────┘
```

### Caractéristique structurante

Le système reste volontairement simple :

- un backend ;
- une base ;
- pas de microservices ;
- pas de worker externe obligatoire ;
- SQLAlchemy synchrone dans le threadpool FastAPI ;
- lecture du binaire et certains wrappers en async ;
- scheduler APScheduler désactivé par défaut (`SCHEDULER_ENABLED=false`).

---

## 1.2 Architecture terrain cible 💡

```text
┌───────────────────────────────────────────────────────────────┐
│ EDGE DEVICE                                                   │
│ IMU + GPS                                                     │
│ 15 s sensing window                                           │
│ local features                                                │
│ local queue / transmission policy                             │
└───────────────────────────────┬───────────────────────────────┘
                                │
                                │ LoRaWAN
                                │ Côte d’Ivoire: 868–870 MHz
                                │ channel plan: EU868
                                ▼
┌───────────────────────────────────────────────────────────────┐
│ LoRaWAN Gateway                                               │
└───────────────────────────────┬───────────────────────────────┘
                                ▼
┌───────────────────────────────────────────────────────────────┐
│ ChirpStack                                                    │
│ Network / Application integration                             │
└───────────────────────────────┬───────────────────────────────┘
                                ▼
┌───────────────────────────────────────────────────────────────┐
│ LoRaWAN Adapter  💡                                           │
│ - authenticate integration                                    │
│ - map DevEUI → Device                                         │
│ - decode compact payload                                      │
│ - add network metadata                                        │
│ - normalize to internal ingestion contract                    │
└───────────────────────────────┬───────────────────────────────┘
                                ▼
                       Existing FastAPI services
                                │
                                ▼
                 PostgreSQL + TimescaleDB + PostGIS
                                ▲
                                │
                             Mobile
```

### Statut

**Architecture proposée, non construite.**

---

# 2. Edge — acquisition actuelle

## 2.1 Capteurs

### ✅ Current

- MPU6886 ;
- GPS UART ;
- batterie / alimentation M5Stack.

Versions : MicroPython 1.12.0 (M5Stack ESP32 firmware, build 02357a94d, 2026-02-06), read with os.uname() on 2026-10-05.

### IMU

- 10 Hz ;
- 150 samples ;
- 15 s ;
- ±4g ;
- `ddof=0`.

### Features

Par axe X/Y/Z :

- mean ;
- std ;
- min ;
- max.

Total : **12 features**.

### Devices et cartes (2026-10-10)

- Device de référence : M5 actuel (M5GO). Devices de test : M5Stack Core2 v1.0 (MPU6886, AXP192) et M5StickC (modèle [to verify]) ; même IMU, hôtes différents (handoff §3.1).
- Sur ces cartes de test : alimentation USB, batterie envoyée comme inconnue (255).
- 💡 Plan firmware : un cœur commun + un petit fichier de carte par modèle.
- Contrainte modèle : le collier terrain futur (ESP32 + LoRa + GPS, sans écran) garde une IMU de la même famille InvenSense ; une autre famille impose réentraînement et revalidation.

---

## 2.2 Séquencement firmware

```text
START CYCLE
   │
   ├─ collect IMU 10 Hz / 15 s
   │    └─ capture raw GPS UART chunks without NMEA parsing
   │
   ├─ finalize Welford features
   │
   ├─ preserve IMU end timestamp
   │
   ├─ parse useful GPS frames
   │
   ├─ determine clock / fix state
   │
   ├─ encode
   │
   └─ transmit
```

### Pourquoi le GPS est parsé après la fenêtre

Le parsing NMEA dans la boucle temps réel avait perturbé le timing.

La version actuelle lit rapidement le buffer UART pendant l’acquisition puis parse ensuite.

### Fenêtres abandonnées par le firmware

Le firmware n’envoie pas la fenêtre si :

- un échantillon dépasse ±4 g ;
- un échantillon arrive avec plus de 20 ms de retard ;
- la fin de fenêtre est en retard ;
- l’UTC n’est pas strictement croissant par rapport au paquet précédent.

### Portée de validation

L’intégration matérielle a montré des timings IMU stables dans les essais rapportés.

Cela ne constitue pas une validation de comportement bovin.

---

# 3. Contrat v2 — flux nominal

## 3.1 Taille et rôle

### ✅ Current

**45 octets**

Format backend documenté :

```text
<BHIiiBB12h2H
```

Conceptuellement :

```text
version
transport identity
UTC
GPS
satellites
battery
12 features
activity fields
```

Le format exact de référence reste le code `binary_protocol.py`.

- `activity fields` : moyenne et écart-type de |‖a‖ − 1 g| sur la fenêtre (uint16 ×1000).
- `battery` : 255 = inconnue (lecture impossible), stockée NULL ; le device affiche `BAT ?`. La dernière batterie connue peut être ancienne (pas d’horodatage sur la ligne device).

---

## 3.2 Conditions

- UTC fiable obligatoire ;
- GPS facultatif en v2 ;
- absence GPS représentée explicitement ;
- aucune fausse position créée ;
- profil fixe 10 Hz / 150 ;
- secret device exigé côté transport HTTP provisionné.

---

## 3.3 Replays

Même clé + même contenu :

```text
200
```

Nouvelle mesure :

```text
201
```

Même identité + contenu divergent :

```text
409
```

### But

Garantir l’idempotence lors de pertes d’ACK ou retries.

---

# 4. Contrat v3 — fenêtre sans UTC fiable

## 4.1 Finalité

### 🟡 Code présent

Le v3 existe pour une situation précise :

> une fenêtre IMU est valide, mais le device ne possède pas une heure UTC suffisamment fiable.

Taille :

**58 octets**

Il conserve notamment :

- session ;
- sequence ;
- temps relatif ;
- raison d’incertitude ;
- mesures.

---

## 4.2 Stockage

Table séparée :

```text
untimed_telemetry
```

Principes :

- `measured_at = NULL` ;
- pas de promotion automatique vers `Telemetry` ;
- heure serveur ≠ heure de mesure ;
- snapshots de réception ≠ preuve d’affectation à l’instant d’acquisition.

---

## 4.3 État réel

### ✅ Backend

Le backend possède le code pour traiter v3.

### 🟡 Firmware

`UNTIMED_ARCHIVE_ENABLED=False` dans la baseline nominale (désactivé par défaut). Côté backend, `BINARY_V3_ENABLED=false` par défaut.

Donc le device courant **n’envoie pas 58 B comme fallback automatique en exploitation normale**.

---

# 5. Ingestion backend

```text
HTTP /api/v1/telemetry/binary
       │
       ├─ bounded body read
       │
       ├─ minimal header decode
       │
       ├─ resolve provisioned device
       │
       ├─ verify X-Device-Secret
       │
       ├─ decode protocol
       │
       └─ route to ingestion service
```

---

## 5.1 Device connu / inconnu

### Binaire

Un device inconnu n’est pas auto-créé par le binaire.

```text
unknown device → reject before measurement processing
```

### JSON

Le chemin JSON n’accepte que les devices provisionnés, avec les mêmes règles de replay que le binaire, et la même limite d’horloge : horodatage > réception + 300 s → 422 « Timestamp exceeds the allowed clock skew ».

### Device sans animal

Le flux historique principal exige un animal pour créer `Telemetry`.

Selon l’état registre / ferme, la requête est arrêtée sans persistance de télémétrie comportementale.

---

# 6. Pipeline d’ingestion normal

```text
payload
   ↓
device / animal resolution
   ↓
provenance / loss checks
   ↓
physical activity_state
   ↓
ML inference
   ↓
Telemetry persistence
   ↓
geofence evaluation
   ↓
notification intent if alert
```

---

## 6.1 `activity_state` vs `predicted_behavior`

### ✅ Architecture rule

`activity_state`

- état physique / fallback ;
- vocabulaire historique compatible.

`predicted_behavior`

- sortie ML ;
- actuellement Active / Resting ;
- champ extensible.

Ils ne doivent pas être écrasés l’un par l’autre.

---

# 7. Géospatial

## 7.1 PostGIS

### ✅ Current

Utilisé pour :

- points GPS ;
- geofences ;
- `ST_Covers` ;
- index GiST.

---

## 7.2 Geofencing

### Pipeline courant

```text
new eligible location
    │
    ├─ replay ? → stop
    ├─ device lost / maintenance ? → stop
    ├─ GPS too old / bad quality ? → stop
    └─ evaluate geofences
          │
          ├─ danger covered
          │      └─ immediate critical alert
          │
          └─ outside all active pasture
                 └─ require second recent point
                       └─ warning alert
```

### Règles consolidées

- `ST_Covers` plutôt que `ST_Contains` pour accepter la bordure ;
- GPS récent : âge du fix entre 0 et 300 s inclus ;
- minimum 4 satellites ;
- vitesse > 25 km/h exclue ;
- deux fixes du même collier ;
- espacement entre confirmations > 0 et ≤ 120 s ;
- positions hors ordre rejetées ;
- erreur PostGIS isolée par savepoint ;
- retour en pâturage → résolution automatique de sortie ;
- alerte danger résolue uniquement par un humain ; tant qu’elle est ouverte, ses métadonnées suivent `last_detected_inside_at`, `left_zone_at`, `reentry_count` ;
- un fix à la fois en zone danger et hors pâturage : l’alerte de sortie est conservée mais marquée `notification_suppressed` ; seule l’alerte danger est notifiée (une notification par fix).

---

# 8. Localisation / historique

### ✅ Current

Endpoints conceptuels :

```text
/farms/{farm}/locations/latest
/farms/{farm}/locations/{animal}
/farms/{farm}/locations/{animal}/history
```

Le service :

- prouve la provenance par période ;
- sépare position animal / équipement perdu ;
- retire du tracé les points situés dans une période de perte ;
- segmente les trous > 30 min ;
- classe la qualité : `reliable` (tous les points ≥ 4 satellites) ou `degraded` ;
- ne trace pas artificiellement une ligne à travers une période sans observation.

La télémétrie est attribuée à l’animal qui porte le collier au moment de la réception.

---

# 9. Data layer

## 9.1 PostgreSQL central

PostgreSQL est la base principale.

### Extensions

**TimescaleDB**
- télémétrie temporelle.

**PostGIS**
- géospatial.

Elles ne sont pas des bases indépendantes.

---

## 9.2 Modèle logique simplifié

```text
User
 └── FarmMembership ── Farm
          │
          ├── role: owner | farmer | vet
          └── status

Farm
 ├── Animal
 │    ├── Telemetry
 │    ├── DailyBehaviorSummary
 │    ├── Alert
 │    ├── PredictionFeedback
 │    ├── VeterinaryCase
 │    │      └── VeterinaryEntry
 │    └── tracking periods
 │
 ├── Device
 ├── Geofence
 ├── NotificationPreference
 └── Reports / derived views

User
 ├── PushDevice
 └── NotificationDelivery
```

---

# 10. Provenance

### ✅ Architecture rule

L’appartenance actuelle d’un animal à une ferme ne suffit pas pour donner accès à toute son histoire.

Le système utilise des périodes de provenance pour éviter :

```text
transfer animal/device
        ↓
new farm sees old farm's historical data
```

### Règles appliquées (B2)

- un filtre de provenance commun (périodes de suivi) est appliqué à l’historique, à `latest`, à la timeline et aux exports recherche ;
- la télémétrie antérieure à la période de la ferme est masquée, mais conservée en base et dans les exports admin ;
- les résumés du jour de transfert n’apparaissent dans aucune des deux fermes **dans les exports et rapports** ; dans l’appli ils vont désormais à la ferme qui reçoit (Phase 3) ;
- le filtre ferme des exports utilise la ferme au moment de la mesure.

### Règle Phase 3 après un transfert (remplace une partie de B2)

| Donnée | Ferme qui détient l’animal | Ferme précédente |
|---|---|---|
| Télémétrie, positions GPS, tracés | ses propres périodes seulement (inchangé) | ses propres périodes |
| Alertes geofence, batterie, hors ligne | seulement celles levées chez elle (`Alert.farm_id`) | les siennes |
| **Alertes santé / anomalie** (`activity_deviation_*`, `health`) | **toutes**, y compris des fermes précédentes | les siennes |
| **Dossiers et entrées vétérinaires** | **tous** ; ceux d’une autre ferme en **lecture seule** | les siens |
| **Résumés d’activité journaliers** | **tous les jours** (le jour du transfert lui revient) | ses jours prouvés |
| Feedbacks de prédiction / d’alerte | ses propres périodes | ses propres périodes |

Règle centralisée dans `provenance_service.py` (`alert_visible_to_farms`, `vet_case_visible_to_farms`, `summary_visible_to_farm`) et appliquée à `GET /alerts` (qui filtrait jusque-là par la ferme *actuelle* de l’animal), à la timeline et aux dossiers vétérinaires. Les exports CSV et les rapports de ferme gardent la règle stricte des périodes.

Transfert : `POST /animals/{id}/transfer` (admin seulement), en une transaction — période fermée / nouvelle période `farm_transfer`, collier déplacé avec l’animal, alertes ouvertes de l’ancienne ferme résolues avec `resolved_reason: "animal_transferred"`.


### Pourquoi

Sécurité + validité scientifique.

### Données de développement (`livestock_dev`)

- Les périodes de suivi ont été étendues avec la source `history_backfill` par `backend/scripts/backfill_tracking_periods.py --apply`, le **2026-10-04**, sur les **données de développement uniquement** (jamais sur des données réelles sans provenance prouvée).
- Seule la sortie du dry-run a été conservée (`docs/backfill_dryrun.txt`) ; la sortie de `--apply` n’a pas été gardée.
- Les données de test (owner1/owner2, test-farmer-1, test-vet-1, Test Farm A/B, SIM-001) restent dans `livestock_dev` jusqu’au nettoyage de `docs/acceptance_checklist_roles.md` §7.

---

# 11. API utilisateur et RBAC

## 11.1 JWT

Le JWT identifie l’utilisateur.

Il ne transporte pas la liste de fermes.

```text
JWT
 ↓
current user
 ↓
FarmMembership lookup
 ↓
permission check
 ↓
business query
```

### Raison

Une révocation de membership doit prendre effet sans attendre l’expiration du JWT.

---

## 11.2 Rôles

Plateforme :

```text
admin
```

Par ferme :

```text
owner
farmer
vet
```

- le rôle éventuellement envoyé à l’inscription est ignoré (rôle par défaut uniquement) ;
- le déclenchement du dispatch des notifications est réservé à `admin` ;
- un membre ne change pas son propre rôle : `PATCH /farms/{id}/members/{id}` sur sa propre adhésion → 403 « You cannot change your own role. » (admin plateforme non concerné).

### Permissions par rôle (Phase 3, `role_defaults.py`)

| Permission | owner | farmer | vet |
|---|---|---|---|
| `view_animals` | ✓ | ✓ | ✓ |
| `edit_animals`, `manage_devices`, `manage_geofences`, `manage_alerts`, `give_feedback` | ✓ | ✓ | — |
| `view_veterinary` | ✓ | ✓ | ✓ |
| `add_vet_observation` (notes de type observation) | ✓ | ✓ | — |
| `manage_veterinary` (dossiers, tous types d’entrées, statut) | — | — | ✓ |
| `invite_members`, `manage_farm`, `view_farm_reports` | ✓ | — | — |

L’admin plateforme a l’union de toutes les permissions. Création de ferme : admin seulement (`owner_id` vide, l’admin n’est pas membre ; il invite ensuite le propriétaire). Inscription publique fermée (`PUBLIC_REGISTRATION_ENABLED=false` par défaut, ouverture en développement seulement) ; premier admin par `scripts/create_admin.py` (mot de passe demandé sans écho, jamais en argument).

---

# 12. Mobile

## 12.1 Stack

- React Native ;
- Expo ;
- Zustand ;
- TanStack Query ;
- react-native-maps ;
- React Navigation.

---

## 12.1b Ferme sélectionnée et données d’écran (Phase 2)

- ferme mémorisée par utilisateur (`@livestock/current_farm_id:<userId>`), restaurée seulement si elle est encore dans la liste de l’utilisateur ; l’ancienne clé commune au téléphone est supprimée ;
- admin sans ferme mémorisée : aucune ferme sélectionnée, les onglets dépendant d’une ferme affichent « No farm selected » ;
- requêtes : pas de nouvel essai sur 4xx ; rafraîchissement arrêté sur 403/404 (`api/queryPolicy.ts`) ;
- pile Troupeau remontée à la liste au changement de ferme et en quittant l’onglet ;
- erreurs : dialogues titrés par type (`utils/apiErrors.ts`) avec le motif du serveur.

## 12.1c Colliers (Phase 3)

- `POST /devices` (owner, farmer, admin) : identifiant 3–50 caractères `A–Z 0–9 - _` (unicité sans tenir compte de la casse), transport ID = plus petit libre à partir de 100, secret généré et **renvoyé une seule fois** ; seule son empreinte SHA-256 est stockée. L’appli l’affiche en texte et QR code avec les lignes `device_config.py` (copie manuelle tant que l’appairage LoRaWAN n’existe pas).
- `GET /devices` et `GET /devices/{id}` ajoutent `assigned_animal`, `last_position` et `health` ; position et fixes lus seulement dans les périodes de la ferme actuelle du collier.
- Indicateurs (`config.py`) : hors ligne si rien reçu depuis > 30 min ; batterie ≤ 25 % (la puce d’alimentation du M5 ne donne que 0/25/50/75/100 %) ; pas de fix GPS > 60 min ; batterie illisible > 60 min. **Indicateurs seulement** : « lost » reste confirmé par une personne (géofencing et qualité des données en dépendent). Le seuil hors ligne est à revoir pour les intervalles d’émission LoRaWAN.
- Écran Détail du collier (statut, vu pour la dernière fois, batterie, dernière position avec « Show on map », animal) ; sélection du collier dans le formulaire animal limitée aux colliers libres de la ferme.

## 12.1d Expérience utilisateur et feedback (Phase 4)

- Composants partagés (`mobile-app/src/components/`) : `dialog.tsx` (`showDialog`, mêmes arguments que `Alert.alert`, file d’attente, bouton retour Android = Cancel ou OK) ; `AppModal.tsx` (cadre unique des popups : Close à gauche, action principale en haut à droite, pied de page optionnel ; un dialogue ouvert par-dessus une popup est dessiné dans celle-ci, iOS ne superposant pas deux modales) ; `KeyboardAwareForm.tsx` (champs gardés au-dessus du clavier par mesure du recouvrement réel, compatible Android edge-to-edge) ; `SearchablePicker.tsx` (recherche nom, boucle d’oreille, ID).
- Formulaires : Save en haut à droite **et** en bas. « App & Server » en lecture seule (seule l’action admin « Run daily pipeline » agit).
- Feedback de prédiction : l’appli envoie un code stable `active`, `resting`, `grazing`, `walking`, `lying`, `running` et affiche un libellé anglais. `POST /feedback/predictions` n’accepte que ces codes et les valeurs stockées avant la Phase 4 (`Active`, `Resting`, `Grazing (Pâturage)`, `Walking (Marche)`, `Lying (Couché)`, `Running (Course)`), sinon **422** (`app/schemas/feedback.py`, `ALLOWED_CORRECTIONS`). Pas de migration ; correspondance ancienne valeur → code : `mobile-app/src/utils/feedbackLabels.ts` et `docs/acceptance_results_2026-10-07.md`.
- Textes affichés en anglais (Phase 4, A14) ; les lignes déjà en base (titres d’alertes, notifications) gardent leur texte d’origine.

## 12.2 Écrans / domaines existants

- Dashboard ;
- herd ;
- animal detail ;
- map ;
- alerts ;
- geofences ;
- reports ;
- settings ;
- veterinary ;
- onboarding.

### Preview uniquement

- video ;
- AI assistant ;
- marketplace.

Ces previews ne sont pas des services métier réels.

---

# 13. Mode offline

### 🟡 Module présent, non intégré

Le module de cache (`offlineCache.ts`) et la bannière (`OfflineBanner.tsx`) existent mais ne sont utilisés par aucun écran ; l’app n’a pas de détection réseau. Le flux ci-dessous est la règle de conception, pas le comportement actuel.

```text
network read success
     ↓
eligible endpoint?
     ↓ yes
cache by session + user + farm
```

En absence réseau :

```text
GET allowlisted resource
     ↓
read cache
     ↓
show age / read-only banner
```

### Jamais

```text
POST / PATCH / DELETE offline
```

### Pourquoi

Éviter conflits et faux états sur animaux / alertes / soins.

---

# 14. Notifications

## 14.1 Outbox

### 🟡 Outbox backend uniquement

```text
business alert
   ↓ same transaction intent
NotificationDelivery
   ↓
dispatcher (POST /notifications/dispatch, admin only)
   ↓
permission re-check
   ↓
preference
   ↓
provider
```

### Propriétés

- idempotence `(alert_id, user_id, channel, event_type)` : une livraison par utilisateur, envoyée à tous ses devices ;
- intent écrit dans la transaction de l’alerte ; réconciliation des intents manquants sur 24 h ;
- retry ;
- `SKIP LOCKED` ;
- token revocation ;
- permissions revalidées au moment de l’envoi.

### Non implémenté

- enregistrement du token push par l’app mobile ;
- dispatch automatique (le scheduler ne lance que le job quotidien) ;
- quiet hours.

---

# 15. Workflow vétérinaire

```text
Alert optional
   ↓
VeterinaryCase
   ↓
VeterinaryEntry append-only
```

### Architecture rule

Le système :

- ne diagnostique pas ;
- ne prescrit pas automatiquement ;
- n’écrit pas automatiquement une vérité terrain à partir d’une simple action logicielle.

### Règles d’intégrité

- suppression d’un animal ayant un historique → 409 `animal_has_history` ;
- changement de statut d’un cas → entrée de journal `status_change`.

---

# 16. Architecture ML

## 16.1 Training

```text
Zenodo Japanese Black dataset
      ↓
clean / normalize
      ↓
25 Hz → 10 Hz
      ↓
gap segmentation
      ↓
15 s non-overlapping windows
      ↓
purity 0.80
      ↓
12 features
      ↓
LOAO
      ↓
Random Forest
      ↓
serialized artifact
```

Le pipeline ci-dessus reste celui du modèle actif (M0).

### Évaluation hors production (étapes 2 et 3)

```text
Ito (25 Hz → passe-bas 5,1 Hz → 10 Hz) · Versluijs (10 Hz) · Morales-Vargas (10 Hz)
      ↓  chargeurs avec contrôle SHA-256
harmonisation : écrêtage [−2,048 ; 2,032] g, grille 0,016 g
      ↓
(étape 3, facteur) alignement sur la gravité par animal-jour
      ↓
segments (même classe de base, trou > 1 s = coupure) · fenêtres 15 s, ≥ 142/150 échantillons
      ↓
features A (12) ou B (12 + MSA) · RF 200 arbres · T1 LOAO / T2 leave-one-dataset-out
```

| Chemin | Rôle | Versionné |
|---|---|---|
| `backend/ml/step2/` | chargeurs, prétraitement aligné sur le device, harmonisation, fenêtrage commun, résumés | oui |
| `backend/ml/step3/` | évaluation inter-datasets selon `docs/ml/protocol_step3.md` (alignement, features, tiers, métriques, bootstrap, règle de décision) | oui |
| `backend/ml/step4/` | étape 4 selon `docs/ml/protocol_step4.md` : fenêtres grille device, normalisation par jour d’enregistrement, lissage HMM, budget temps et EM, règles de décision et choix de M2 (non exécutée au 2026-12-08) | oui |
| `backend/ml/data/` | datasets bruts et fichiers de hachage | non (ignoré par git) |
| `backend/ml/results/` | résultats d’analyse agrégés uniquement (comptes, métriques, matrices de confusion) | oui |
| `backend/ml/results_private/` | prédictions par fenêtre (nécessaires pour recalculer les bootstraps) | non (ignoré par git) |

Ces modules n’écrivent jamais dans `backend/ml/models/` ; le serveur ne les importe pas. Résultats et décisions : `docs/ml/model_registry.md` (carte S3-v1).

Note : malgré son nom, `backend/ml/train_copy_001.py` est une dépendance de `ablation_study.py` et `test_non_regression.py` ; il ne doit pas être archivé.

---

## 16.2 Runtime

```text
FastAPI startup
   ↓
load 15 s artifact
   ↓
telemetry arrives
   ↓
validate 12 features
   ↓
predict_proba
   ↓
predicted_behavior + confidence
```

### Règle

Pas de rechargement `.pkl` à chaque requête.

---

# 17. Architecture de détection d’anomalie

Deux rythmes :

## Temps proche du réel

```text
Telemetry
  ↓
ML
  ↓
store predicted behavior
```

## Quotidien

```text
aggregate daily behavior
        ↓
DailyBehaviorSummary
        ↓
history sufficient?
        ↓
median / MAD
        ↓
modified Z
        ↓
neutral deviation Alert
```

### Pourquoi

Une anomalie journalière est définie relativement à un historique multi-jours, pas à une fenêtre individuelle.

### Méthode (code `anomaly_detection.py`)

- Z = 0.6745 (x − médiane) / MAD ; seuil |Z| ≥ 3.5 (Iglewicz & Hoaglin 1993) ;
- si MAD = 0 : Z = (x − médiane) / (1.2533 × MeanAD) ; si les deux sont nuls, pas de Z et le changement seul décide (`reason = baseline_without_variation`) ;
- changement minimum de 5 points de pourcentage (provisoire) ;
- `critical` si Z ≥ 4.5 (heuristique, pas issu de la littérature), sinon `warning` ;
- métadonnées : `z_scale`, `z_score`, `baseline_mean_ad`, `reason` ;
- surcharges par variables d’environnement : `Z_THRESHOLD` (3.5), `MIN_ACTIVITY_CHANGE_PTS` (5), `MIN_HISTORY_DAYS` (10), `MAX_WINDOW_DAYS` (20) ;
- `TARGET_TIMEZONE` est une constante du code (`config.py`), pas une variable d’environnement.

### État d’activation

- scheduler désactivé par défaut (`SCHEDULER_ENABLED=false`) ;
- tant que `ANOMALY_MIN_COVERAGE_SECONDS` n’est pas défini, chaque jour ayant une heure de réception est exclu (comme cible et comme baseline) : les nouvelles données ne déclenchent jamais d’anomalie.

---

# 18. Data quality

Le calcul de qualité distingue :

- `available`
- `no_data`
- `not_computable`
- `partial`

Le système ne doit pas fabriquer un score unique arbitraire cachant la cause du manque de données.

---

# 19. Current deployment architecture

### ✅ Development / prototype

```text
M5Stack
   │ Wi‑Fi / HTTP
   ▼
public tunnel / local access path
   ▼
FastAPI local
   ▼
PostgreSQL local

Mobile
   │ REST
   └───────────────→ FastAPI
```

### Limites

- HTTP prototype non chiffré ;
- Wi‑Fi non représentatif du terrain extensif ;
- tunnel de développement ;
- pas de qualification de disponibilité.

---

# 20. Regulatory boundary for target radio

## ✅ Confirmed

### Côte d’Ivoire

- bande IoT nationale documentée : **868–870 MHz** ;
- LoRaWAN regional channel plan recommandé par RP002-1.0.5 : **EU868**.

### Sources

ARTCI :
https://www.artci.ci/images/stories/pdf/decisions_conseil_reg/decision_2017_0360_conseil_regulation.pdf

LoRa Alliance RP002-1.0.5 :
https://resources.lora-alliance.org/technical-specifications/rp002-1-0-5-lorawan-regional-parameters

### Important

La LoRa Alliance précise des paramètres régionaux ; elle n’est pas le régulateur ivoirien.

---


# 20.1 Puissance / duty-cycle : règle d’architecture

### ✅ Confirmé

ARTCI encadre 868–870 MHz avec des restrictions techniques de puissance et de rapport cyclique.

### ⚠️ À ne pas simplifier

Le document d’architecture ne considère pas « 14 dBm + 1 % partout » comme une loi universelle déjà vérifiée pour toutes les sous-bandes ivoiriennes.

### 💡 Design assumption provisoire

Pour les calculs de prototype radio :

```text
end-device TX target <= 14 dBm
airtime budget <= 1% (ou plus strict)
```

Ces valeurs sont des **contraintes conservatrices de conception** jusqu’à relecture du tableau réglementaire ARTCI complet.

### Sources

ARTCI :
https://www.artci.ci/images/stories/pdf/decisions_conseil_reg/decision_2017_0360_conseil_regulation.pdf

Source secondaire de conformité :
https://www.csiassoc.com/ivory-coast.html

EU868 technique :
https://www.thethingsnetwork.org/docs/lorawan/regional-parameters/eu868/

---

# 21. Payload budget LoRaWAN

## 21.1 EU863-870

RP002-1.0.5 donne, en l’absence de `FOpts`, un maximum applicatif de :

- DR0 : 51 B
- DR1 : 51 B
- DR2 : 51 B
- DR3 : 115 B
- DR4+ : davantage selon la table applicable.

### Conséquence système

```text
v2 45 B  → fits 51 B budget
v3 58 B  → does not fit DR0–DR2 budget
```

### Nuance

51 B n’est pas un budget garanti universel : `FOpts` peut réduire l’espace applicatif.

---

# 22. Architecture LoRaWAN proposée

## 22.1 Principe de normalisation

### 💡 PROPOSAL

Ne pas faire dépendre tout le backend du transport.

```text
HTTP decoder ─────┐
                  ├─→ InternalTelemetryInput → business services
LoRa decoder ─────┘
```

### Bénéfice

Les règles métier restent indépendantes du medium radio.

---

## 22.2 ChirpStack adapter

### 💡 PROPOSAL

Responsabilités :

- authentifier l’appel entrant ;
- résoudre DevEUI ;
- vérifier que le device est provisionné ;
- décoder le radio payload ;
- ajouter `received_at` ;
- extraire metadata réseau ;
- normaliser ;
- appeler service ingestion.

### Ne doit pas

- inventer une UTC de mesure ;
- inférer un animal à partir d’une simple position ;
- bypasser les contrôles de provenance.

---

# 23. Device-side vs server-side data

## 23.1 Peut être enrichi côté serveur

### 💡 PROPOSAL

- internal `device_id` ;
- `farm_id` courant / prouvé ;
- `animal_id` courant / prouvé ;
- `received_at` ;
- DevEUI mapping ;
- gateway ID ;
- RSSI ;
- SNR ;
- radio data rate.

### Raison

Ces informations sont connues de l’infrastructure après réception.

---

## 23.2 Doit rester produit côté device si requis

- acquisition sequence ;
- boot / session identity ;
- relative acquisition time ;
- clock uncertainty ;
- measured GPS ;
- sensor features ;
- battery measurement.

### Raison

Le serveur ne peut pas reconstruire fidèlement ces informations si le message a été différé.

---

# 24. Compact LoRaWAN payload

## 💡 PROPOSAL — Not final

Le projet ne doit pas simplement transporter v3/58 B tel quel sur LoRaWAN.

### Objectif

Concevoir un profil radio compact :

> **≤ 51 B lorsque possible**

### Base

- v2 = 45 B ;
- v3 = 58 B ;
- les low data rates EU868 ont un budget applicatif limité ;
- certaines métadonnées actuelles sont reconstructibles côté infrastructure.

### Possibilités à évaluer

- supprimer l’identité applicative redondante avec DevEUI ;
- compacter session identity ;
- flags bit-packed ;
- delta / relative time ;
- transmettre certaines données seulement lorsqu’elles changent ;
- séparer payload normal et payload recovery.

### Important

Aucune de ces optimisations n’est encore une décision de protocole.

---

# 25. Sampling ≠ Transmission

## 💡 PROPOSAL CENTRAL

```text
SENSING:
10 Hz → 15 s window → local features

TRANSPORT:
buffer → policy → radio uplink
```

Le système cible ne doit pas présumer :

```text
1 ML window = 1 uplink
```

### Raisons

- airtime ;
- duty cycle ;
- batterie ;
- collisions ;
- nombre d’animaux ;
- couverture ;
- retries.

---

# 26. Transmission policy candidates

## 💡 À comparer expérimentalement

### Periodic

```text
send every N minutes
```

Simple mais peut envoyer inutilement.

### Batch

Plusieurs résumés dans un message.

Économe, mais délai supérieur.

### Event-driven

Envoi si événement important.

Risque de manquer du contexte régulier.

### Hybrid

Heartbeat périodique + événements critiques.

**Candidat probablement le plus cohérent**, mais pas encore validé.

---

# 27. LoRaWAN security boundary

## 27.1 HTTP current

```text
X-Device-Secret
```

Le secret applicatif n’est pas un chiffrement réseau.

## 27.2 Target LoRaWAN

### 💡 PROPOSAL

```text
LoRaWAN device identity / session
        ↓
ChirpStack
        ↓
authenticated backend integration
```

### Règle

Ne pas transporter `X-Device-Secret` dans le FRMPayload.

### Source

LoRa Alliance TS001-1.0.4 :
https://resources.lora-alliance.org/home/ts001-1-0-4-lorawan-l2-1-0-4-specification

---

# 28. Radio hardware boundary

## 💡 PROCUREMENT RULE PROPOSAL

### Japan

Utiliser uniquement une configuration conforme au plan local japonais pour les essais radio effectués au Japon.

### Côte d’Ivoire

Choisir matériel :

- réellement compatible 868 MHz ;
- antenne adaptée ;
- firmware EU868 ;
- homologable / conforme aux règles ARTCI.

### Ne pas supposer

```text
AS923 / 920 MHz hardware == Côte d’Ivoire hardware
```

---

# 29. LoRaWAN validation plan

Avant de marquer LoRaWAN “validated”, tester :

1. join / rejoin ;
2. uplink decoding ;
3. duplicate handling ;
4. packet loss ;
5. DR0–DR5 ;
6. ADR si utilisé ;
7. confirmed vs unconfirmed ;
8. gateway outage ;
9. backhaul outage ;
10. multi-device ;
11. airtime ;
12. battery impact ;
13. payload budget ;
14. delayed messages ;
15. clock loss ;
16. security / revoke ;
17. ChirpStack integration auth ;
18. range in representative environment.

---

# 30. Architecture business-sensitive

L’architecture technique permet plusieurs modèles de déploiement.

## Option A — Gateway par exploitation

```text
Farm
 ├─ many collars
 └─ one gateway
```

## Option B — Gateway partagée

```text
Farm A ┐
Farm B ├─ shared gateway
Farm C ┘
```

## Option C — Service provider

```text
provider-managed gateways
        ↓
many farms
```

### Statut

💡 **BUSINESS / DEPLOYMENT PROPOSAL**

Le choix dépendra de :

- densité ;
- portée réelle ;
- backhaul ;
- coûts ;
- responsabilités maintenance.

---

# 31. Principes architecturaux à préserver

1. **Transport indépendant du métier.**
2. **Aucune date inventée.**
3. **Provenance avant commodité.**
4. **Raw data et derived data séparés.**
5. **Pas de diagnostic automatique.**
6. **Idempotence sur opérations rejouables.**
7. **Permissions relues depuis la base.**
8. **Offline = read-only (règle de conception ; module non intégré actuellement).**
9. **Device perdu ≠ position animale certaine.**
10. **GPS stale ≠ position actuelle.**
11. **Sampling ≠ transmission.**
12. **EU868 channel plan ≠ réglementation nationale complète.**
13. **v2/v3 HTTP existants ne doivent pas être modifiés silencieusement pour LoRaWAN.**
14. **Toute nouvelle radio payload version doit être explicitement versionnée.**

---

# 32. Résolution des anciennes contradictions documentaires

### ✅ État autoritaire retenu

- **Workflow vétérinaire** : implémenté.
- **Geofence engine** : implémenté.
- **Création de ferme** : idempotence durable PostgreSQL ; les anciens caches mémoire sont historiques.
- **Alembic / schéma** : réconcilié depuis B1 (`bc03c42`).
- **Tests mobile courants** : **161** (commit `8025bc0`, `node --test tests/*.test.cjs`, 2026-10-11 10:58–10:59 +0900 ; totaux complets : §0.2).
- **Lots B, C, D, E** : réalisés ; les anciennes mentions “prochain”, “futur” ou “pas encore codé” sont obsolètes.
- **LoRaWAN Côte d’Ivoire** : bande 868–870 MHz / profil EU868 documentés ; les anciennes mentions “plan à confirmer” sont historiques.

### Règle

Lorsqu’une ancienne section contredit une mise à jour plus récente, **la mise à jour la plus récente prend le dessus** et l’ancienne information ne doit plus être utilisée pour décrire l’architecture courante.

### Restent réellement à valider

- configuration backend v3 runtime si elle change à l’avenir ;
- réception push réelle sur téléphone (enregistrement du token mobile et dispatch automatique non implémentés) ;
- intégration du mode offline dans l’app ;
- autonomie batterie et résilience aux coupures réseau du client HTTP réécrit (endurance 2 h sur USB validée le 2026-10-06, `docs/validation_endurance_2026-10-06.md`) ;
- radio LoRaWAN ;
- terrain bovin cible.

---


# 33. Registre des propositions d’architecture

Ce tableau évite qu’une proposition soit confondue avec l’état courant.

| ID | Proposition | Pourquoi | Base / source | Validation requise | Statut |
|---|---|---|---|---|---|
| **P-RAD-01** | Adaptateur ChirpStack → contrat interne | L’endpoint HTTP actuel n’est pas un webhook LoRaWAN | architecture actuelle + LoRaWAN Backend/L2 | webhook, auth, replay, DevEUI mapping | 💡 |
| **P-RAD-02** | Payload radio compact ≤51 B lorsque possible | v3=58 B dépasse le budget DR0–DR2 | v2/v3 projet + RP002-1.0.5 | contrat byte-by-byte, FOpts, DR0–DR5 | 💡 |
| **P-RAD-03** | Découpler sensing et uplink | réduire airtime/énergie/congestion | cycle 15 s projet + contraintes LoRaWAN | essais periodic/batch/event/hybrid | 💡 |
| **P-RAD-04** | Séparer sécurité HTTP et LoRaWAN | éviter de transporter `X-Device-Secret` en radio | TS001 + architecture actuelle | OTAA, keys, revoke, integration auth | 💡 |
| **P-RAD-05** | Matériel Japon ≠ matériel CI | plans radio différents | RP002-1.0.5 + ARTCI | vérification RF/antenne/homologation | 💡 |
| **P-DEP-01** | Gateway propriétaire / partagée / provider à comparer | coût et maintenance dépendent de la topologie | design inference + business hypotheses | portée, densité, coût, backhaul | 💡 |
| **P-PROTO-01** | Versionner tout nouveau payload LoRaWAN séparément | préserver reproductibilité des contrats v2/v3 déjà testés | project evidence | tests de compatibilité et migration | 💡 |

### Sources directes associées

- **ARTCI** — bande IoT 868–870 MHz et conditions nationales :  
  https://www.artci.ci/images/stories/pdf/decisions_conseil_reg/decision_2017_0360_conseil_regulation.pdf
- **LoRa Alliance RP002-1.0.5** — Côte d’Ivoire → 868–870 MHz / EU868 et tailles maximales par data rate :  
  https://resources.lora-alliance.org/technical-specifications/rp002-1-0-5-lorawan-regional-parameters
- **LoRa Alliance TS001-1.0.4** — protocole LoRaWAN L2 / sécurité / activation :  
  https://resources.lora-alliance.org/home/ts001-1-0-4-lorawan-l2-1-0-4-specification
- **Project evidence** — formats v2/v3, firmware, tests, architecture backend : fichiers du dépôt et documents de validation.

---

# 34. Sources techniques

## Interne

- `project_master_handoff(5).md`
- `project_architecture(3).md`
- `m5stack/main.py`
- `m5stack/b4_runtime.py`
- `m5stack/b4_protocol.py`
- `m5stack/untimed_store.py`
- migrations Alembic
- scripts / tests de validation

## Externe

### LoRaWAN regional parameters

LoRa Alliance RP002-1.0.5  
https://resources.lora-alliance.org/technical-specifications/rp002-1-0-5-lorawan-regional-parameters

### LoRaWAN L2

LoRa Alliance TS001-1.0.4  
https://resources.lora-alliance.org/home/ts001-1-0-4-lorawan-l2-1-0-4-specification

### Régulation Côte d’Ivoire

ARTCI décision 2017-0360  
https://www.artci.ci/images/stories/pdf/decisions_conseil_reg/decision_2017_0360_conseil_regulation.pdf

### Dataset ML

Zenodo — Japanese Black Beef Cow Behavior Classification Dataset  
https://zenodo.org/records/5849025

### Scientific review

Riaboff et al.  
https://doi.org/10.1016/j.compag.2021.106610

---

*Livestock Monitoring IoT — Architecture de référence*  
*Révision : 2026-12-08*
