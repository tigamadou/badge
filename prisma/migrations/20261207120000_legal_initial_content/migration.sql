-- Contenu initial des cinq documents légaux : version 1 INITIAL en vigueur + brouillon. Idempotent, textes provisoires (à réécrire par le juriste).

INSERT INTO `LegalDocumentVersion` (`id`, `documentKey`, `number`, `body`, `change`, `publishedAt`, `effectiveAt`, `notifyByEmail`)
SELECT UUID(), 'legal-notice', 1, '## Éditeur du site

Le présent site est édité par {{editeur.denomination}}, {{editeur.forme}} au capital de {{editeur.capital}}, immatriculée sous le numéro RCCM {{editeur.rccm}} (IFU {{editeur.ifu}}), dont le siège social est situé {{editeur.adresse}}.

Directeur de la publication : {{editeur.directeur_publication}}. Contact : {{contact.email}}.

## Hébergement

Le site et la plateforme sont hébergés par {{hebergeur.nom}}, {{hebergeur.adresse}} ({{hebergeur.pays}}).

## Propriété intellectuelle

L''ensemble des éléments composant le site (marque, logo, textes, interfaces, structure) est protégé par le droit de la propriété intellectuelle. Toute reproduction ou représentation, totale ou partielle, sans autorisation écrite préalable est interdite.

## Responsabilité

{{editeur.denomination}} s''efforce d''assurer l''exactitude des informations diffusées sur ce site. Toutefois, elle ne saurait être tenue responsable des omissions, inexactitudes ou carences dans la mise à jour, qu''elles soient de son fait ou du fait de tiers.

## Liens hypertextes

Le site peut contenir des liens vers des sites tiers. {{editeur.denomination}} n''exerce aucun contrôle sur ces sites et décline toute responsabilité quant à leur contenu.

## Droit applicable

Les présentes mentions légales sont soumises au droit français. Tout litige relatif à leur interprétation ou leur exécution relève de la compétence des tribunaux français.', 'INITIAL', NOW(3), NOW(3), 0 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `LegalDocumentVersion` WHERE `documentKey` = 'legal-notice' AND `number` = 1);

INSERT INTO `LegalDocumentDraft` (`documentKey`, `body`, `updatedAt`)
SELECT 'legal-notice', `body`, NOW(3) FROM `LegalDocumentVersion` WHERE `documentKey` = 'legal-notice' AND `number` = 1
AND NOT EXISTS (SELECT 1 FROM `LegalDocumentDraft` WHERE `documentKey` = 'legal-notice');

INSERT INTO `LegalDocumentVersion` (`id`, `documentKey`, `number`, `body`, `change`, `publishedAt`, `effectiveAt`, `notifyByEmail`)
SELECT UUID(), 'privacy', 1, '{{editeur.denomination}} accorde une importance particulière à la protection des données personnelles. La présente politique décrit les traitements réalisés dans le cadre de l''utilisation de la plateforme, conformément au Règlement général sur la protection des données (RGPD).

## Responsable de traitement

Le responsable de traitement des données du site est {{editeur.denomination}}. Dans le cadre des événements gérés par ses clients, {{editeur.denomination}} agit en qualité de sous-traitant pour le compte de l''organisation cliente, responsable de traitement.

## Données collectées

- Données de compte : nom, adresse e-mail, organisation, rôle.
- Données d''inscription des participants : identité, catégorie, champs définis par l''organisateur.
- Données techniques : journaux de connexion et d''activité, à des fins de sécurité et d''audit.

## Finalités

- Fournir et exploiter le service de gestion d''inscriptions, de badges et de contrôle d''accès.
- Assurer la sécurité, prévenir la fraude et tracer les actions sensibles.
- Communiquer avec les utilisateurs à propos de leur compte et du service.

## Hébergement et localisation

Les données sont hébergées par {{hebergeur.nom}}, {{hebergeur.adresse}} ({{hebergeur.pays}}).

## Durée de conservation

Les données sont conservées pour la durée nécessaire aux finalités décrites, puis archivées ou supprimées conformément aux obligations légales et aux instructions de l''organisation cliente.

## Vos droits

Conformément à la réglementation applicable, vous disposez d''un droit d''accès, de rectification, d''effacement, de limitation, d''opposition et de portabilité. Pour exercer ces droits, écrivez à [{{donnees.contact_email}}](mailto:{{donnees.contact_email}}).

## Cookies

Le site utilise des cookies strictement nécessaires à son fonctionnement. Vous pouvez configurer votre navigateur pour les refuser. Voir la page « Cookies ».

## Contact

Pour toute question relative à cette politique, contactez-nous à [{{donnees.contact_email}}](mailto:{{donnees.contact_email}}).', 'INITIAL', NOW(3), NOW(3), 0 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `LegalDocumentVersion` WHERE `documentKey` = 'privacy' AND `number` = 1);

INSERT INTO `LegalDocumentDraft` (`documentKey`, `body`, `updatedAt`)
SELECT 'privacy', `body`, NOW(3) FROM `LegalDocumentVersion` WHERE `documentKey` = 'privacy' AND `number` = 1
AND NOT EXISTS (SELECT 1 FROM `LegalDocumentDraft` WHERE `documentKey` = 'privacy');

INSERT INTO `LegalDocumentVersion` (`id`, `documentKey`, `number`, `body`, `change`, `publishedAt`, `effectiveAt`, `notifyByEmail`)
SELECT UUID(), 'cookies', 1, '## Cookies utilisés

Le site n''utilise que des cookies strictement nécessaires à son fonctionnement (session de connexion, sécurité). Aucun cookie publicitaire ni de mesure d''audience n''est déposé : aucun consentement n''est donc demandé.

## Gérer les cookies

Vous pouvez configurer votre navigateur pour refuser ou supprimer les cookies ; certaines fonctions du service (connexion) ne seront alors plus disponibles.

## Contact

Pour toute question : {{donnees.contact_email}}.', 'INITIAL', NOW(3), NOW(3), 0 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `LegalDocumentVersion` WHERE `documentKey` = 'cookies' AND `number` = 1);

INSERT INTO `LegalDocumentDraft` (`documentKey`, `body`, `updatedAt`)
SELECT 'cookies', `body`, NOW(3) FROM `LegalDocumentVersion` WHERE `documentKey` = 'cookies' AND `number` = 1
AND NOT EXISTS (SELECT 1 FROM `LegalDocumentDraft` WHERE `documentKey` = 'cookies');

INSERT INTO `LegalDocumentVersion` (`id`, `documentKey`, `number`, `body`, `change`, `publishedAt`, `effectiveAt`, `notifyByEmail`)
SELECT UUID(), 'terms', 1, '## 1. Objet

Les présentes conditions générales d''utilisation (CGU) régissent l''accès et l''usage de la plateforme Badge. En créant un compte ou en utilisant le service, l''utilisateur accepte sans réserve les présentes CGU.

## 2. Accès au service

L''accès à la plateforme nécessite un compte valide. L''utilisateur est responsable de la confidentialité de ses identifiants et de toute activité réalisée depuis son compte.

## 3. Utilisation conforme

- Ne pas détourner le service de sa finalité de gestion d''événements.
- Ne pas porter atteinte à la sécurité ou à l''intégrité de la plateforme.
- Respecter les droits des tiers et la réglementation applicable, notamment en matière de données personnelles.

## 4. Responsabilités

L''organisation cliente demeure responsable des données qu''elle collecte auprès des participants et du paramétrage de ses événements. {{editeur.denomination}} fournit les moyens techniques et s''engage à une obligation de moyens quant à la disponibilité du service.

## 5. Disponibilité

{{editeur.denomination}} met en œuvre les moyens raisonnables pour assurer la continuité du service. Des interruptions peuvent survenir pour maintenance ou en cas de force majeure, sans que la responsabilité de {{editeur.denomination}} puisse être engagée.

## 6. Propriété intellectuelle

La plateforme, ses composants et sa marque restent la propriété exclusive de {{editeur.denomination}}. Aucune licence n''est concédée en dehors du droit d''usage du service souscrit.

## 7. Résiliation

L''utilisateur peut résilier son abonnement à tout moment. {{editeur.denomination}} peut suspendre ou clôturer un compte en cas de manquement grave aux présentes CGU.

## 8. Modification des CGU

{{editeur.denomination}} peut faire évoluer les présentes CGU. Les utilisateurs sont informés des modifications substantielles. La poursuite de l''utilisation vaut acceptation des CGU mises à jour.

## 9. Droit applicable

Les présentes CGU sont régies par le droit français. Tout litige relève de la compétence des tribunaux français, sous réserve des dispositions légales impératives.

## 10. Contact

Pour toute question sur ces conditions : {{contact.email}}.', 'INITIAL', NOW(3), NOW(3), 0 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `LegalDocumentVersion` WHERE `documentKey` = 'terms' AND `number` = 1);

INSERT INTO `LegalDocumentDraft` (`documentKey`, `body`, `updatedAt`)
SELECT 'terms', `body`, NOW(3) FROM `LegalDocumentVersion` WHERE `documentKey` = 'terms' AND `number` = 1
AND NOT EXISTS (SELECT 1 FROM `LegalDocumentDraft` WHERE `documentKey` = 'terms');

INSERT INTO `LegalDocumentVersion` (`id`, `documentKey`, `number`, `body`, `change`, `publishedAt`, `effectiveAt`, `notifyByEmail`)
SELECT UUID(), 'service-terms', 1, '## 1. Objet

Les présentes conditions de service s''appliquent aux organisations clientes qui utilisent la plateforme de {{editeur.denomination}}.

## 2. Compte de l''organisation

L''acceptation des présentes conditions est donnée par un propriétaire de l''organisation, au nom de celle-ci.

## 3. Données des participants et responsabilités

L''organisation est responsable des données qu''elle collecte auprès des participants. Cette section est réservée à l''accord de sous-traitance, qui sera précisé par le service juridique.

## 4. Disponibilité

{{editeur.denomination}} met en œuvre les moyens raisonnables pour assurer la continuité du service, sans garantie de disponibilité permanente.

## 5. Contact

Pour toute question sur ces conditions : {{contact.email}}.', 'INITIAL', NOW(3), NOW(3), 0 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `LegalDocumentVersion` WHERE `documentKey` = 'service-terms' AND `number` = 1);

INSERT INTO `LegalDocumentDraft` (`documentKey`, `body`, `updatedAt`)
SELECT 'service-terms', `body`, NOW(3) FROM `LegalDocumentVersion` WHERE `documentKey` = 'service-terms' AND `number` = 1
AND NOT EXISTS (SELECT 1 FROM `LegalDocumentDraft` WHERE `documentKey` = 'service-terms');
