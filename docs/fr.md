# Klereo

Suivez et pilotez votre piscine Klereo Connect depuis Gladys : température de l'eau, pH, redox, pression du filtre, filtration, éclairage, chauffage et auxiliaires.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Klereo** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et renseignez :

- **Identifiant** et **Mot de passe** : ceux de votre compte Klereo Connect (connect.klereo.fr). Le mot de passe est stocké comme un secret et seule son empreinte SHA-1 est envoyée à Klereo, comme le fait l'application web Klereo.
- **Intervalle de rafraîchissement** : fréquence de lecture de la piscine, en secondes. Klereo actualise ses données toutes les 10 minutes et prévient que les interrogations trop rapides peuvent être bannies : 600 s est donc le minimum.

Cliquez sur **Tester la connexion** pour vérifier le compte. L'intégration a besoin d'Internet (cloud uniquement) : Klereo Connect n'a pas d'API locale.

## Utilisation

Allez dans **Découverte** et ajoutez votre piscine : un appareil par piscine, avec

- des capteurs en lecture seule : température de l'eau, de l'air, du local technique, pH, redox et pression du filtre (ceux de votre coffret) ;
- des interrupteurs : éclairage, filtration, chauffage et auxiliaires. Un interrupteur passe la sortie en manuel, marche ou arrêt. Les sorties correcteur de pH, désinfectant, floculant et désinfectant hybride sont en lecture seule : Klereo refuse de les commander sous un compte professionnel.

## Scènes et tableaux de bord

- **Déclencheur « Alerte piscine déclenchée »** : émis quand Klereo signale une nouvelle alerte. Filtre par piscine et code d'alerte ; variables `code` et `pool_name`.
- **Action « Commander une sortie de piscine »** : allume ou éteint l'éclairage, la filtration, le chauffage ou un auxiliaire ; sortie `applied`.
- **Action « Rafraîchir une piscine »** : lit la piscine maintenant (au plus une fois par minute) ; sortie `probes`.
- **Widget « État de la piscine »** : température de l'eau, pH et redox (en direct), filtration, nombre d'alertes, un bouton d'éclairage et un bouton de rafraîchissement. Choisissez la piscine dans les réglages du widget.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-klereo/issues).

Cette intégration n'est pas affiliée à Klereo ; elle utilise le même protocole cloud que l'application web Klereo Connect.
