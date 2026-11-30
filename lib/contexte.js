export const ROLES_DASHBOARD = [
  'observateur_regional',
  'admin',
  'gerant_pme',
];

/**
 * La décision d'accès au pilotage, prise à un seul endroit.
 *
 * Elle rend le CODE du refus, ou `null` si le profil peut entrer. Le code
 * plutôt que la phrase : la connexion et le shell refusent tous les deux,
 * et deux messages écrits séparément finissent toujours par diverger.
 *
 * Trois choses sont vérifiées, et les trois manquaient :
 *
 *   L'ACTIVITÉ. Ni la connexion ni le shell ne regardaient `actif`. Un
 *   gérant désactivé continuait d'entrer, et de voir sa PME.
 *
 *   L'ANCRAGE. Un admin sans commune produisait un contexte à
 *   `communeId: null`, et `filtreCommune` rend alors la requête SANS filtre
 *   — l'agent d'une commune voyait les treize. Même trou pour un gérant
 *   sans PME. La base a bien une contrainte d'ancrage, mais un garde-fou
 *   qui ne coûte rien vaut mieux qu'une confiance qui coûte tout.
 *
 *   LE RÔLE. `contexteDepuisProfil` lève pour un citoyen. Dans le shell,
 *   l'appel est fait pendant le rendu : l'exception y était une page
 *   blanche, sans message et sans retour possible.
 */
export function refusAcces(profil) {
  if (!profil) return 'inconnu';
  if (profil.actif === false) return 'desactive';
  if (!ROLES_DASHBOARD.includes(profil.role)) {
    return profil.role === 'citoyen' || profil.role === 'collecteur' ? 'mobile' : 'role';
  }
  if (profil.role === 'admin' && !profil.commune_id) return 'sans_commune';
  if (profil.role === 'gerant_pme' && !profil.pme_id) return 'sans_pme';
  return null;
}

/**
 * Ce qu'on affiche pour chaque refus. Un message de refus doit dire quoi
 * faire ensuite, sinon il ne sert qu'à fermer la porte : un habitant qui
 * s'est trompé d'adresse doit apprendre qu'il existe une application pour
 * lui, pas seulement qu'il n'est pas le bienvenu ici.
 */
export const MESSAGES_REFUS = {
  inconnu: "Ce compte n'a pas de profil. Contactez l'administrateur de votre commune.",
  desactive: 'Ce compte a été désactivé. Contactez l’administrateur de votre commune.',
  mobile:
    'Cet espace est réservé aux mairies, au gouvernorat et aux entreprises de collecte. '
    + 'Comme habitant ou collecteur, utilisez l’application mobile SICOD.',
  role: 'Accès réservé au pilotage : gouvernorat, mairie ou entreprise de collecte.',
  sans_commune:
    'Ce compte administrateur n’est rattaché à aucune commune. '
    + 'Contactez l’administrateur de la plateforme.',
  sans_pme:
    'Ce compte de gérant n’est rattaché à aucune entreprise. '
    + 'Contactez l’administrateur de votre commune.',
};

/** Le message d'un code de refus, avec un repli qui ne laisse jamais vide. */
export function messageRefus(code) {
  return MESSAGES_REFUS[code] ?? MESSAGES_REFUS.role;
}

/**
 * Où atterrit un profil autorisé, après la connexion.
 *
 * Une seule adresse aujourd'hui, et c'est un choix : les trois espaces
 * partagent le shell, la navigation et les écrans de liste, et c'est
 * l'ACCUEIL qui change selon le rôle. Cette fonction existe quand même,
 * parce que c'est ici qu'on viendra le jour où les espaces prendront des
 * adresses distinctes — et parce qu'un `router.push` écrit en dur dans la
 * page de connexion serait le seul endroit du code à savoir cette règle.
 */
export function accueilDuProfil(profil) {
  return refusAcces(profil) === null ? '/dashboard' : '/login';
}

export function contexteDepuisProfil(profil) {
  const role = profil && profil.role;
  if (!ROLES_DASHBOARD.includes(role)) {
    throw new Error('role_non_autorise');
  }
  if (role === 'observateur_regional') {
    return {
      niveau: 'region',
      communeId: null,
      pmeId: null,
      droits: ['lire', 'agreger'],
      lectureCommuneId: null,
    };
  }
  if (role === 'admin') {
    return {
      niveau: 'commune',
      communeId: profil.commune_id,
      pmeId: null,
      droits: ['lire', 'ecrire'],
      lectureCommuneId: null,
    };
  }
  return {
    niveau: 'pme',
    communeId: null,
    pmeId: profil.pme_id,
    droits: ['lire', 'ecrire'],
    lectureCommuneId: null,
  };
}

export function peutEcrire(ctx) {
  return Boolean(ctx && ctx.droits && ctx.droits.indexOf('ecrire') !== -1);
}

export function avecLectureCommune(ctx, communeId) {
  if (!ctx || ctx.niveau !== 'region') return ctx;
  return { ...ctx, lectureCommuneId: communeId || null };
}

export function lienVisible(lien, ctx) {
  if (!lien || !ctx) return false;
  const facades = lien.facades || ['commune'];
  return facades.indexOf(ctx.niveau) !== -1;
}

/**
 * Conserve le drill-down observateur (?commune=) sur les liens de navigation.
 * Sans lectureCommuneId, renvoie le chemin tel quel.
 */
export function cheminContexte(to, ctx) {
  if (!to || !ctx || !ctx.lectureCommuneId) return to;
  if (String(to).indexOf('commune=') !== -1) return to;
  const sep = String(to).indexOf('?') === -1 ? '?' : '&';
  return `${to}${sep}commune=${encodeURIComponent(ctx.lectureCommuneId)}`;
}
