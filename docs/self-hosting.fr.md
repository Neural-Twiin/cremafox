# Héberger Crema Fox chez vous

[English](self-hosting.md)

## Prérequis

Utilisez Linux amd64 (plateforme testée), Docker Engine avec le module Compose v2 ou ultérieur, Git, OpenSSL et tar. La [fiche de l’image Ubuntu utilisée en intégration continue](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md) indique Engine 28.0.4 et Compose 2.38.2. La tâche `selfhost` affiche les versions exactes à chaque exécution. La construction de l’image nécessite un accès à Internet. La saisie manuelle et le réglage de l’espresso fonctionnent hors ligne sans clé d’IA.

- Utilisez **un seul serveur par volume**. Arrêtez l’ancien serveur avant de démarrer une nouvelle image. Arrêtez le serveur avant de copier ou de restaurer les données.
- Utilisez un stockage local qui accepte les liens physiques. Les systèmes de fichiers réseau (NFS, SMB/CIFS, sshfs) ne sont pas pris en charge.
- Compose conserve `DATA_DIR` (tout le dossier `/data`) dans `crema-fox_crema-data` par défaut, ou dans `<project>_crema-data` pour [un autre foyer](#un-autre-foyer-sur-le-même-hôte). N’exécutez jamais `docker compose down -v`. Cette commande supprime les données.
- Le port est ouvert sur toutes les interfaces. Utilisez un réseau domestique de confiance. HTTP transmet les données en clair. N’exposez jamais ce port à Internet sans HTTPS.

## Installation

Exécutez les commandes une par une. Arrêtez-vous en cas d’erreur. Pour un autre foyer sur cet hôte, suivez plutôt la section [Un autre foyer sur le même hôte](#un-autre-foyer-sur-le-même-hôte). Exécutez ensuite les commandes dans le dossier qui contient `compose.yaml`. Laissez `CREMA_IMAGE`, `SESSION_SECRET`, `CREMA_PORT` et `COMPOSE_PROJECT_NAME` indéfinies dans votre terminal pour éviter de remplacer les valeurs de `.env`.

```sh
git clone https://github.com/Neural-Twiin/cremafox.git
cd cremafox
IMAGE="crema-fox:$(git rev-parse --short HEAD)"
docker build -t "$IMAGE" .
(umask 077; set -C; printf 'CREMA_IMAGE=%s\nSESSION_SECRET=%s\n' "$IMAGE" "$(openssl rand -hex 32)" > .env)
```

Gardez `.env` confidentiel. Si le port 3000 est occupé, ajoutez `CREMA_PORT=3001` à ce fichier et utilisez 3001 dans votre navigateur.

Exécutez la configuration **avant le premier démarrage du serveur**. Saisissez le nom du foyer (1 à 60 caractères), le nom d’utilisateur (1 à 64 caractères sans caractères de contrôle) et le mot de passe (une ligne de 12 à 1024 caractères). Le mot de passe reste masqué. La commande refuse d’écraser une base existante.

```sh
docker compose run --rm crema crema setup
docker compose up -d
docker compose ps
```

Vérifiez l’état du serveur comme dans la section [Utilisation courante](#utilisation-courante). Ouvrez `http://<adresse locale du serveur>:3000` sur un téléphone ou un ordinateur du même réseau. Connectez-vous avec les identifiants du foyer et ajoutez un profil par personne.

## Un autre foyer sur le même hôte

Attribuez à chaque foyer un dossier, un fichier `.env` confidentiel, un nom de projet Compose et un port distincts. Le nom du projet détermine le volume `<project>_crema-data`. Par défaut, chaque dossier utilise `crema-fox`. **Un deuxième dossier à lui seul donne accès aux données du premier foyer** et la commande `docker compose up -d` lancée dans ce dossier remplace le serveur du premier foyer.

N’ajoutez, ne modifiez et ne supprimez jamais `COMPOSE_PROJECT_NAME` pour un foyer existant.

**Si vous avez déjà démarré le serveur dans un deuxième dossier sans nom de projet distinct**, exécutez `docker compose stop` dans ce dossier. Dans le dossier du premier foyer, exécutez `docker compose up -d`, vérifiez l’état du serveur comme dans la section [Utilisation courante](#utilisation-courante) et connectez-vous. Si les données semblent incorrectes, restaurez une sauvegarde en suivant la [restauration manuelle](#restauration-manuelle). Pour corriger cette erreur, n’exécutez jamais la configuration ni `docker compose down -v` et ne supprimez jamais de volume.

Pour un **nouveau** foyer, laissez les variables indéfinies dans votre terminal comme dans la section [Installation](#installation). Remplacez `<name>` par un nom court et inutilisé qui commence par une lettre minuscule ou un chiffre. Utilisez uniquement des lettres minuscules, des chiffres, des tirets et des tirets bas. Remplacez `<port>` par un port libre. Par exemple, `dupont` et `3001` donnent le projet `crema-fox-dupont` sur le port 3001. Exécutez les commandes une par une et arrêtez-vous en cas d’erreur.

```sh
git clone https://github.com/Neural-Twiin/cremafox.git cremafox-<name>
cd cremafox-<name>
IMAGE="crema-fox:$(git rev-parse --short HEAD)"
docker build -t "$IMAGE" .
(umask 077; set -C; printf 'CREMA_IMAGE=%s\nSESSION_SECRET=%s\nCOMPOSE_PROJECT_NAME=crema-fox-<name>\nCREMA_PORT=<port>\n' "$IMAGE" "$(openssl rand -hex 32)" > .env)
docker compose config | head -n 1
```

**Vérifiez le nom avant de lister les données.** La dernière commande doit afficher exactement `name: crema-fox-<name>` avec le nom choisi. Si le nom diffère, arrêtez-vous. Exécutez `unset COMPOSE_PROJECT_NAME` dans votre terminal, vérifiez la ligne dans `.env` et refaites la vérification. Affichez le contenu du volume uniquement si le nom correspond.

```sh
docker compose run --rm crema ls -A /data
```

**La liste doit être vide.** Si vous voyez des fichiers, arrêtez-vous. Un autre foyer utilise peut-être déjà ce nom. Choisissez un autre `<name>`, modifiez `COMPOSE_PROJECT_NAME` dans le fichier `.env` de ce nouveau foyer et refaites les deux vérifications.

Une fois les deux vérifications réussies, reprenez à la commande de configuration de la section [Installation](#installation). Utilisez un autre nom d’utilisateur et un autre mot de passe. Démarrez le serveur, vérifiez son état et ouvrez `http://<adresse locale du serveur>:<port>`. Sur un téléphone ou un ordinateur partagé, utilisez un profil de navigateur distinct pour chaque foyer. Dans un même profil, la connexion à un foyer vous déconnecte de l’autre.

Exécutez toutes les commandes suivantes (sauvegarde, mise à niveau, restauration et réinitialisation du mot de passe) dans le dossier du foyer concerné. Gardez une copie externe et un fichier `.env` distincts pour chaque foyer.

## Utilisation courante

Arrêtez le serveur avec `docker compose stop`. Démarrez-le avec `docker compose up -d`. Après **chaque** démarrage, répétez `docker compose ps` jusqu’à ce que vous voyiez `healthy`, puis vérifiez que vous obtenez `{"status":"ok"}`.

```sh
docker compose ps
docker compose exec crema node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>r.text()).then(console.log)"
```

Même `setup_required` donne l’état `healthy`. Si le service disparaît, utilisez `docker compose ps -a`. Si vous voyez `restarting`, `exited` ou `unhealthy`, exécutez immédiatement `docker compose stop`, consultez `docker compose logs crema` et suivez la rubrique [Dépannage](#dépannage).

## Sauvegarde et copie externe

Avant chaque migration, Crema Fox sauvegarde la base dans `/data/backups/`. Ces sauvegardes restent sur le même volume. La version M1 ne les supprime jamais automatiquement. Surveillez l’espace libre.

Copiez tout le contenu de `DATA_DIR` hors du serveur régulièrement et avant chaque mise à niveau. Créez l’archive en dehors du dépôt, serveur arrêté.

```sh
docker compose stop
ARCHIVE="../crema-data-$(date -u +%Y%m%dT%H%M%SZ).tar"
(umask 077; set -C; docker compose run --rm -T crema tar -C /data -cf - . > "$ARCHIVE")
tar -tf "$ARCHIVE"
docker compose up -d
```

Vérifiez que tar s’est terminé sans erreur et que la liste contient `./crema.sqlite`. Une interruption peut laisser un fichier incomplet. En cas de doute, refaites la copie. Vérifiez l’état du serveur. Conservez l’archive et une copie de `.env` ensemble sur un autre disque ou ordinateur. Réservez-vous l’accès en lecture.

## Mise à niveau

Faites d’abord une copie externe. Notez l’ancienne étiquette. Conservez cette image jusqu’à ce que vous ayez confirmé la réussite de la mise à niveau.

```sh
grep '^CREMA_IMAGE=' .env
git pull --ff-only
IMAGE="crema-fox:$(git rev-parse --short HEAD)"
docker build -t "$IMAGE" .
docker compose stop
printf '%s\n' "$IMAGE"
```

Modifiez uniquement la ligne `CREMA_IMAGE=` dans `.env` pour y inscrire l’étiquette affichée. Vérifiez que la première commande ci-dessous affiche bien cette étiquette avant de démarrer.

```sh
docker compose config --images
docker compose up -d
docker compose ps
docker compose logs crema
```

Consultez immédiatement `docker compose ps` et surveillez l’état jusqu’à ce que vous voyiez `healthy`. En cas de statut `restarting` ou `exited`, exécutez immédiatement `docker compose stop`. Docker relance le serveur après un échec et chaque tentative de migration peut créer une nouvelle sauvegarde. Consultez la rubrique [Dépannage](#dépannage). Vérifiez l’état du serveur et connectez-vous pour contrôler vos données.

## Restauration manuelle

**La restauration fait perdre à la base active toutes les modifications ultérieures.** Les fichiers remplacés restent dans `/data/replaced-<UTC>`. Remplacez les indications entre chevrons avant d’exécuter les commandes.

1. Arrêtez le serveur.

   ```sh
   docker compose stop
   ```

2. Choisissez une sauvegarde dans `DATA_DIR/backups/`. Son nom `crema-schema<N>-before-<version>-<time>` indique le schéma enregistré, la version qui allait effectuer la mise à niveau et l’horodatage. Utilisez la sauvegarde **la plus récente** dont le schéma correspond à l’image que vous allez démarrer. Il s’agit de la copie faite juste avant la mise à niveau que vous annulez. La restauration annule toutes les modifications apportées depuis cette sauvegarde.

   ```sh
   docker run --rm crema-fox:<sha> crema --version
   docker compose run --rm crema ls -1 /data/backups
   ```

   Utilisez l’ancienne étiquette notée lors de la mise à niveau. Comparez les horodatages UTC à la fin des noms de fichiers correspondants. Arrêtez-vous si aucun fichier ne convient.

3. Déplacez `crema.sqlite` et les éventuels fichiers voisins `crema.sqlite-wal`, `crema.sqlite-shm` et `crema.sqlite-journal` dans un dossier daté. Aucun fichier n’est supprimé.

   ```sh
   docker compose run --rm crema sh -ec 'd="/data/replaced-$(date -u +%Y%m%dT%H%M%SZ)"; mkdir "$d"; for f in crema.sqlite crema.sqlite-wal crema.sqlite-shm crema.sqlite-journal; do if [ -e "/data/$f" ]; then mv "/data/$f" "$d/"; fi; done'
   ```

4. Copiez la sauvegarde dans `DATA_DIR/crema.sqlite`.

   ```sh
   docker compose run --rm crema cp /data/backups/<file> /data/crema.sqlite
   ```

5. Démarrez une image dont la commande `crema --version` indique ce schéma (généralement celle que vous utilisiez avant la mise à niveau) et vérifiez `/healthz`. Une image plus récente mettrait de nouveau à niveau la copie restaurée et créerait une nouvelle sauvegarde.

   Dans `.env`, donnez à `CREMA_IMAGE=` l’étiquette de l’étape 2. Vérifiez-la avant de démarrer. Attendez l’état `healthy` avant la dernière commande.

   ```sh
   docker compose config --images
   docker compose up -d
   docker compose ps
   docker compose exec crema node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>r.text()).then(console.log)"
   ```

   Vous devez obtenir `{"status":"ok"}`. Si vous voyez `setup_required`, **ne lancez jamais la configuration**. Exécutez `docker compose stop`, vérifiez le volume et répétez les étapes 4 et 5.

## Restauration d’une copie sur une nouvelle machine

Munissez-vous de l’archive et du fichier `.env` sauvegardé. Relevez `<sha>` sur la ligne `CREMA_IMAGE=crema-fox:<sha>` de ce fichier. Clonez le dépôt et construisez la même révision.

Pour un autre foyer, remplacez les deux premières commandes ci-dessous par `git clone https://github.com/Neural-Twiin/cremafox.git cremafox-<name>` et `cd cremafox-<name>`. Après avoir rétabli le fichier `.env` et avant de lister ou d’extraire les fichiers, vérifiez que `docker compose config | head -n 1` affiche le nom du projet enregistré dans ce fichier. Arrêtez-vous si le nom diffère.

```sh
git clone https://github.com/Neural-Twiin/cremafox.git
cd cremafox
git checkout <sha>
docker build -t crema-fox:<sha> .
```

Placez le fichier `.env` sauvegardé à côté de `compose.yaml` avec les permissions 600. Utilisez uniquement un nouveau volume **vide**. Vérifiez l’étiquette et assurez-vous que la liste est vide avant d’extraire les fichiers. Adaptez le chemin de l’archive.

```sh
docker compose config --images
docker compose run --rm crema ls -A /data
docker compose run --rm -T crema tar -C /data -xf - < ../<file>.tar
docker compose up -d
```

Vérifiez l’état du serveur comme à l’étape 5 et connectez-vous pour contrôler vos données. Si vous voyez `setup_required`, arrêtez le serveur, vérifiez l’archive et le volume et réessayez sur un volume vide. Ne lancez jamais la configuration. Exécutez `git switch main` avant la prochaine mise à niveau.

## Réinitialisation du mot de passe

Utilisez l’image correspondant à la base. Saisissez le nouveau mot de passe à l’invite. Cette opération déconnecte tout le monde. Vérifiez l’état du serveur après le redémarrage.

```sh
docker compose stop
docker compose run --rm crema crema reset-password
docker compose up -d
```

## Dépannage

Consultez `docker compose logs crema`. Après correction, vérifiez l’image avec `docker compose config --images`, démarrez le serveur et contrôlez son état.

| Code | Action |
| --- | --- |
| `migration.failed`, `migration.foreign_key_violation` | La base est inchangée. Rétablissez l’ancienne étiquette dans `.env` et démarrez le serveur. |
| `migration.ended_transaction`, `migration.rollback_failed` | La mise à niveau peut être partielle. Laissez le serveur arrêté et suivez la [restauration manuelle](#restauration-manuelle). |
| `db.schema_newer` | Démarrez l’image plus récente ou restaurez une sauvegarde compatible. |
| `backup.failed` | Libérez de l’espace ou corrigez les droits d’écriture sur `backups/`, puis démarrez le serveur. |
| `storage.*` | Vérifiez le montage local sur `/data`, l’espace libre et les droits d’écriture de l’utilisateur `node` de l’image. |
| `config.session_secret_missing` | Rétablissez `SESSION_SECRET` dans `.env` (au moins 32 caractères). |
| `db.not_from_setup` | Vérifiez le volume. Préservez les fichiers et restaurez une copie fiable. Pour un [nouveau foyer](#un-autre-foyer-sur-le-même-hôte), utilisez un volume vide. |
| `setup.db_exists` | Ce projet contient déjà une base de données. **Ne démarrez pas le serveur.** Comparez le résultat de `docker compose config \| head -n 1` au nom de projet prévu pour ce foyer. Pour un nouveau foyer, suivez la section [Un autre foyer sur le même hôte](#un-autre-foyer-sur-le-même-hôte). |
| `setup_required` | Lors de la première installation uniquement, arrêtez le serveur, exécutez la configuration et redémarrez. Après une restauration, suivez les consignes de récupération ci-dessus. |
