# Crema Fox

A better first shot with every new bag.  
Un meilleur espresso dès l’ouverture du sac.

**Status — Planning.** No software release is available yet.

## English

Licensed under the [Apache License 2.0](LICENSE).

Crema Fox is a bilingual espresso assistant for home baristas. The goal is to help you find a recipe you like and get back to it when you switch beans.

The first version will let you identify a coffee from its bag, record the grind setting, dose, yield and time, and rate a shot after the first sip. Crema Fox will suggest one change for your next shot and keep your favourite recipe intact. Everyone sharing the machine can keep their own preferences.

We plan to support self-hosting and offer an optional managed service with AI included. The first version will work with manual shot logs. Machine integrations are a later goal.

### Install

Follow the [self-hosting guide](docs/self-hosting.md) to build the image from this repository and use one data volume. There is no published image yet. Run `crema setup` before starting the server for the first time.

## Français

Distribué sous [licence Apache 2.0](LICENSE).

Crema Fox est un assistant bilingue pour les amateurs d’espresso à la maison. Le but est de trouver une recette à votre goût et de la retrouver facilement quand vous changez de café.

La première version vous permettra de reconnaître un café à partir d’une photo du sac, de noter la mouture, la dose, le poids en tasse et la durée d’extraction, puis d’évaluer le résultat dès la première gorgée. Crema Fox vous proposera un seul ajustement pour le prochain espresso, tout en conservant votre recette préférée. Chaque personne qui utilise la machine pourra garder ses propres préférences.

On prévoit une version à héberger soi-même et un service clé en main avec IA intégrée. Au départ, vous pourrez saisir vos données à la main. La connexion aux machines est prévue pour plus tard.

### Installation

Suivez le [guide d’auto-hébergement](docs/self-hosting.fr.md) pour construire l’image à partir de ce dépôt et utiliser un seul volume de données. Aucune image n’est encore publiée. Exécutez `crema setup` avant le premier démarrage du serveur.
