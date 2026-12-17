# LichtBlick

Contrats et prix dynamiques de l'électricité LichtBlick, quart d'heure par quart d'heure.

## Installation

Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes. Cherchez **LichtBlick** et cliquez sur **Installer**. Attendez le démarrage du conteneur.

## Configuration

Ouvrez l'onglet **Configuration** et saisissez l'e-mail et le mot de passe de votre compte client LichtBlick (Allemagne uniquement). Le bouton **Tester la connexion LichtBlick** les vérifie. Réglages facultatifs : un numéro de contrat (vide = tous les contrats d'électricité), le seuil de prix bas en €/kWh et l'intervalle de rafraîchissement.

L'intégration utilise le même service cloud que l'application LichtBlick. Il n'est pas officiel et LichtBlick peut le modifier à tout moment. Votre mot de passe reste dans le conteneur de l'intégration et n'est jamais écrit dans les logs.

## Utilisation

Chaque contrat d'électricité devient un appareil avec six capteurs de prix en €/kWh : prix actuel, prix suivant, moyenne, minimum et maximum du jour, et moyenne de demain (disponible quand LichtBlick publie les prix de demain, en général l'après-midi). Les prix sont lus toutes les 15 minutes par défaut.

## Scènes et tableaux de bord

**Déclencheurs :** _Prix sous le seuil_ (le prix actuel vient de passer sous votre seuil) et _Prix de demain disponibles_.

**Action :** _Rafraîchir les prix_ lit les prix tout de suite et renvoie le prix actuel et le nombre de créneaux.

**Widget :** _Prix de l'électricité_ affiche le prix actuel et suivant, ainsi que le minimum et le maximum du jour.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-lichtblick/issues).
