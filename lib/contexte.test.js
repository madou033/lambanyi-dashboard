import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ROLES_DASHBOARD,
  MESSAGES_REFUS,
  accueilDuProfil,
  contexteDepuisProfil,
  messageRefus,
  peutEcrire,
  lienVisible,
  cheminContexte,
  refusAcces,
} from './contexte.js';
import { cheminHorsFacade } from './facade-routes.js';

test('admin → niveau commune, droits ecrire', function () {
  const ctx = contexteDepuisProfil({
    role: 'admin',
    commune_id: 'c1',
    pme_id: null,
  });
  assert.equal(ctx.niveau, 'commune');
  assert.equal(ctx.communeId, 'c1');
  assert.equal(peutEcrire(ctx), true);
  assert.deepEqual(ctx.droits, ['lire', 'ecrire']);
});

test('observateur → region, pas ecrire', function () {
  const ctx = contexteDepuisProfil({
    role: 'observateur_regional',
    commune_id: null,
    pme_id: null,
  });
  assert.equal(ctx.niveau, 'region');
  assert.equal(peutEcrire(ctx), false);
  assert.ok(ctx.droits.includes('agreger'));
});

test('gerant → pme', function () {
  const ctx = contexteDepuisProfil({
    role: 'gerant_pme',
    commune_id: null,
    pme_id: 'p1',
  });
  assert.equal(ctx.niveau, 'pme');
  assert.equal(peutEcrire(ctx), true);
});

test('superviseur n est pas un role dashboard', function () {
  assert.equal(ROLES_DASHBOARD.includes('superviseur'), false);
  assert.throws(function () {
    contexteDepuisProfil({ role: 'superviseur', commune_id: 'c1' });
  });
});

test('lien tarifs masque pour la PME', function () {
  const ctx = contexteDepuisProfil({
    role: 'gerant_pme',
    pme_id: 'p1',
  });
  assert.equal(
    lienVisible({ facades: ['region', 'commune'] }, ctx),
    false,
  );
  assert.equal(
    lienVisible({ facades: ['region', 'commune', 'pme'] }, ctx),
    true,
  );
});

test('lien Communes visible seulement en region', function () {
  const lien = { facades: ['region'] };
  assert.equal(
    lienVisible(lien, contexteDepuisProfil({ role: 'observateur_regional' })),
    true,
  );
  assert.equal(
    lienVisible(lien, contexteDepuisProfil({ role: 'admin', commune_id: 'c1' })),
    false,
  );
});

test('cheminContexte conserve le drill-down observateur', function () {
  const base = contexteDepuisProfil({ role: 'observateur_regional' });
  const ctx = { ...base, lectureCommuneId: 'c-lam' };
  assert.equal(cheminContexte('/dashboard/menages', ctx), '/dashboard/menages?commune=c-lam');
  assert.equal(cheminContexte('/dashboard', base), '/dashboard');
  assert.equal(
    cheminContexte('/dashboard/menages?foo=1', ctx),
    '/dashboard/menages?foo=1&commune=c-lam',
  );
});

test('cheminHorsFacade bloque parametres hors commune et tarifs hors PME', function () {
  const pme = contexteDepuisProfil({ role: 'gerant_pme', pme_id: 'p1' });
  const region = contexteDepuisProfil({ role: 'observateur_regional' });
  const admin = contexteDepuisProfil({ role: 'admin', commune_id: 'c1' });
  assert.equal(cheminHorsFacade('/dashboard/parametres', pme), true);
  assert.equal(cheminHorsFacade('/dashboard/parametres', region), true);
  assert.equal(cheminHorsFacade('/dashboard/parametres', admin), false);
  assert.equal(cheminHorsFacade('/dashboard/tarifs', pme), true);
  assert.equal(cheminHorsFacade('/dashboard/tarifs', region), true);
  assert.equal(cheminHorsFacade('/dashboard/paiements', region), true);
  assert.equal(cheminHorsFacade('/dashboard/paiements', admin), false);
  assert.equal(cheminHorsFacade('/dashboard/communes', pme), true);
  assert.equal(cheminHorsFacade('/dashboard/communes', region), false);
  assert.equal(cheminHorsFacade('/dashboard/profil', pme), false);
});

/* ------------------------------------------------------------------ */
/* La décision d'accès                                                 */
/* ------------------------------------------------------------------ */

const GERANT = { role: 'gerant_pme', actif: true, commune_id: null, pme_id: 'p1' };
const ADMIN = { role: 'admin', actif: true, commune_id: 'c1', pme_id: null };
const OBSERVATEUR = { role: 'observateur_regional', actif: true, commune_id: null, pme_id: null };

test('les trois rôles de pilotage entrent', function () {
  for (const profil of [GERANT, ADMIN, OBSERVATEUR]) {
    assert.equal(refusAcces(profil), null, profil.role);
    assert.equal(accueilDuProfil(profil), '/dashboard');
  }
});

test('un compte désactivé n’entre pas', function () {
  // Ni la connexion ni le shell ne lisaient `actif` : un gérant désactivé
  // continuait d'ouvrir sa PME.
  assert.equal(refusAcces({ ...GERANT, actif: false }), 'desactive');
  assert.equal(refusAcces({ ...ADMIN, actif: false }), 'desactive');
});

test('un habitant est renvoyé vers l’application mobile', function () {
  // Le message compte autant que le refus : il doit dire où aller.
  assert.equal(refusAcces({ role: 'citoyen', actif: true }), 'mobile');
  assert.equal(refusAcces({ role: 'collecteur', actif: true }), 'mobile');
  assert.match(messageRefus('mobile'), /application mobile/i);
});

test('un admin sans commune ne voit pas les treize', function () {
  // Le vrai danger : `contexteDepuisProfil` rendait communeId null, et
  // `filtreCommune` rend alors la requête SANS filtre.
  assert.equal(refusAcces({ ...ADMIN, commune_id: null }), 'sans_commune');
});

test('un gérant sans PME non plus', function () {
  assert.equal(refusAcces({ ...GERANT, pme_id: null }), 'sans_pme');
});

test('un profil absent est un refus, pas une exception', function () {
  assert.equal(refusAcces(null), 'inconnu');
  assert.equal(refusAcces(undefined), 'inconnu');
});

test('chaque code de refus a son message, et un inconnu ne laisse pas vide', function () {
  for (const code of Object.keys(MESSAGES_REFUS)) {
    assert.ok(messageRefus(code).length > 20, code);
  }
  assert.equal(messageRefus('fantaisie'), MESSAGES_REFUS.role);
  assert.equal(messageRefus(undefined), MESSAGES_REFUS.role);
});

test('tout rôle admis par ROLES_DASHBOARD passe, correctement ancré', function () {
  // Garde-fou : si quelqu'un ajoute un rôle à la liste sans décider de son
  // ancrage, ce test le lui rappelle.
  const ancrages = {
    observateur_regional: {},
    admin: { commune_id: 'c1' },
    gerant_pme: { pme_id: 'p1' },
  };
  for (const role of ROLES_DASHBOARD) {
    assert.ok(ancrages[role], `${role} : ancrage non décidé`);
    assert.equal(refusAcces({ role, actif: true, ...ancrages[role] }), null, role);
  }
});
