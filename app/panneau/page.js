'use client';

/**
 * Panneau d'affichage public — `/panneau`
 *
 * Une page faite pour tourner seule sur un écran LED en bord de route, pas
 * pour être lue à cinquante centimètres.
 *
 * 1. ON LIT À DIX MÈTRES. Le chiffre occupe un tiers de la hauteur. §1.2 du
 *    design system fixe le KPI à 32 px : c'est la règle de l'application,
 *    pas celle d'une enseigne. Le principe — « le chiffre est roi » — est
 *    ici poussé à son terme, pas enfreint.
 *
 * 2. LA MAJORITÉ DES PASSANTS NE LIT PAS. C'est la contrainte qui commande
 *    tout le reste. Chaque tableau porte donc une SCÈNE qui dit la même
 *    chose que le chiffre, et qui tient seule : des silhouettes qu'on
 *    compte, la carte de sa propre ville, une bande dessinée en trois
 *    cases. Les scènes vivent dans `components/panneau-scenes.js`, avec le
 *    raisonnement qui a présidé à chacune.
 *
 * 3. UN PANNEAU DÉFILE. Personne ne reste neuf secondes devant une enseigne
 *    chargée de douze chiffres. Une idée par tableau, et on tourne.
 *
 * Surface : le vert forêt de la marque (`nav`) couvre tout l'écran. §2
 * réserve le vert à la barre, « jamais les murs » — mais cette page n'est
 * pas une surface de contenu, c'est une enseigne, elle est tout entière de
 * la marque. Comme la sidebar, elle porte `data-theme="dark"` en propre :
 * les jetons `nav*` ne suivent pas le thème, les accents si, et un `teal`
 * de thème clair sur du vert forêt serait illisible. Une borne n'a de toute
 * façon pas de préférence de thème à respecter.
 *
 * Données : `panneau_public()` pour les chiffres, `panneau_carte()` pour la
 * géographie. Seules fonctions ouvertes à `anon`, elles ne rendent que des
 * totaux et des coordonnées de lieux publics. La borne n'a pas de session
 * et n'apprend rien de personne.
 */

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import {
  BandeSignalement,
  CarteConakry,
  IsotypeCollecteurs,
  IsotypeFoyers,
} from '@/components/panneau-scenes';
import { supabase } from '@/lib/supabase';

/** Durée d'affichage d'un tableau. En dessous de 7 s, on ne lit pas. */
const CYCLE_MS = 9000;
/** Fréquence d'interrogation des chiffres. Un panneau n'a pas besoin de la seconde. */
const SONDAGE_MS = 20000;
/** La géographie ne bouge pas dans la journée : on la relit rarement. */
const SONDAGE_CARTE_MS = 600000;

const nf = new Intl.NumberFormat('fr-FR');
const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/**
 * Les classes de teinte sont écrites en littéral : Tailwind ne compile que
 * ce qu'il voit dans la source, une classe assemblée à l'exécution
 * n'existerait pas.
 */
/** Teintes d'un nombre d'appui — même jeu, écrit en littéral pour que
 *  Tailwind les compile. */
const TONS_APPUI = {
  teal: 'text-teal',
  red: 'text-red',
};

const TONS = {
  teal: 'text-teal',
  green: 'text-green',
  blue: 'text-blue',
  gold: 'text-gold',
};

/**
 * Les tableaux, dans l'ordre du défilé.
 *
 * `valeur` rend le nombre vedette, ou `null` quand il n'y a rien à dire :
 * un tableau qui annoncerait « 0 foyer collecté aujourd'hui » est retiré du
 * défilé. Mieux vaut deux tableaux justes que cinq dont trois affichent
 * zéro. `toujours` marque celui qui reste même sans chiffre — sans lui, un
 * écran vide à six heures du matin.
 *
 * `Scene` reçoit les chiffres et la géographie déjà chargés ; elle ne va
 * rien chercher elle-même (§6).
 */
const TABLEAUX = [
  {
    id: 'collecte',
    ton: 'teal',
    kicker: "Aujourd'hui · Conakry",
    valeur: (c) => (c.foyers_collectes_jour > 0 ? nf.format(c.foyers_collectes_jour) : null),
    legende: () => 'foyers collectés',
    Scene: ({ c }) => <IsotypeFoyers valeur={c.foyers_collectes_jour} />,
    appuis: (c) =>
      c.charrettes_jour > 0
        ? [{ n: nf.format(c.charrettes_jour), t: 'charrettes déversées depuis minuit' }]
        : [],
  },
  {
    id: 'terrain',
    ton: 'green',
    kicker: 'En ce moment',
    vivant: true,
    valeur: (c) => (c.collecteurs_en_tournee > 0 ? nf.format(c.collecteurs_en_tournee) : null),
    legende: () => 'collecteurs en tournée',
    Scene: ({ c }) => <IsotypeCollecteurs valeur={c.collecteurs_en_tournee} />,
    appuis: () => [],
  },
  {
    id: 'reseau',
    ton: 'blue',
    kicker: 'Le réseau',
    valeur: (c) => (c.points_depot_actifs > 0 ? nf.format(c.points_depot_actifs) : null),
    legende: () => 'points de dépôt en service',
    // La carte EST le chiffre : cinq cent soixante points, un par bac.
    // Personne ne les compte, tout le monde voit qu'il y en a partout.
    Scene: ({ carte }) =>
      carte ? (
        <CarteConakry fond={carte.points} tonFond="blue" />
      ) : null,
    appuis: (c) => {
      const lignes = [];
      // Pas de « 0 / 146 » : un zéro dans une ligne d'appui fait campagne
      // contre le service. Tant qu'aucun quartier n'est desservi, la ligne
      // n'existe pas.
      if (c.quartiers_couverts > 0 && c.quartiers_total > 0) {
        lignes.push({
          n: `${nf.format(c.quartiers_couverts)} / ${nf.format(c.quartiers_total)}`,
          t: 'quartiers desservis',
        });
      }
      if (c.entreprises > 0) {
        lignes.push({ n: nf.format(c.entreprises), t: 'entreprises partenaires' });
      }
      return lignes;
    },
  },
  {
    id: 'signalements',
    ton: 'gold',
    kicker: 'Vos signalements',
    // Au-delà de deux jours, on compte en jours : « 187 heures » ne se lit
    // pas. La mesure ne change pas, seule son unité s'adapte.
    valeur: (c) =>
      c.delai_median_heures === null || c.delai_median_heures === undefined
        ? null
        : c.delai_median_heures >= 48
          ? nf1.format(c.delai_median_heures / 24)
          : nf1.format(c.delai_median_heures),
    legende: (c) =>
      c.delai_median_heures >= 48
        ? 'jours pour traiter un dépôt sauvage'
        : 'heures pour traiter un dépôt sauvage',
    // La même ville, mais ce sont les signalements qu'on y pose : rouges
    // ceux qui attendent, verts ceux qui sont réglés. Sans un mot, on voit
    // que la plupart finissent verts — c'est tout l'argument.
    Scene: ({ carte }) =>
      carte ? (
        <CarteConakry fond={carte.points} pins={carte.signalements} />
      ) : null,
    appuis: (c) => {
      const lignes = [];
      if (c.signalements_resolus_30j > 0) {
        lignes.push({
          n: nf.format(c.signalements_resolus_30j),
          t: 'résolus ce mois',
          ton: 'teal',
        });
      }
      if (c.signalements_ouverts > 0) {
        lignes.push({
          n: nf.format(c.signalements_ouverts),
          t: 'en cours de traitement',
          ton: 'red',
        });
      }
      return lignes;
    },
  },
  {
    id: 'appel',
    ton: 'green',
    toujours: true,
    pleineLargeur: true,
    kicker: 'Lambanyi Propre',
    // Pas de chiffre : c'est le seul tableau qui parle, et il parle à la
    // deuxième personne. Il tient l'écran quand rien d'autre n'a de chiffre
    // à montrer. La bande fait le travail pour qui ne lit pas la phrase.
    valeur: () => null,
    titre: 'Signalez un dépôt sauvage',
    legende: () => 'photo et position, en un geste, depuis l’application',
    Scene: () => <BandeSignalement />,
    appuis: (c) =>
      c.foyers_abonnes > 0
        ? [{ n: nf.format(c.foyers_abonnes), t: 'foyers déjà abonnés' }]
        : [],
  },
];

/** Des chiffres d'exemple, pour régler la mise en page sans attendre que la
 *  base se remplisse. Jamais en production : une enseigne qui invente des
 *  nombres est pire qu'une enseigne éteinte. */
const EXEMPLE = {
  foyers_collectes_jour: 1847,
  charrettes_jour: 412,
  collecteurs_en_tournee: 23,
  foyers_inscrits: 1362,
  foyers_abonnes: 971,
  quartiers_couverts: 118,
  quartiers_total: 146,
  points_depot_actifs: 560,
  entreprises: 53,
  signalements_resolus_30j: 178,
  signalements_ouverts: 24,
  delai_median_heures: 6.5,
  mesure_le: null,
};

const VIDE = {
  foyers_collectes_jour: 0,
  charrettes_jour: 0,
  collecteurs_en_tournee: 0,
  foyers_inscrits: 0,
  foyers_abonnes: 0,
  quartiers_couverts: 0,
  quartiers_total: 0,
  points_depot_actifs: 0,
  entreprises: 0,
  signalements_resolus_30j: 0,
  signalements_ouverts: 0,
  delai_median_heures: null,
  mesure_le: null,
};

/** Lit l'horloge en continu. Hors du rendu : §4.2 interdit l'impureté
 *  pendant le rendu, et un `new Date()` dans le corps du composant
 *  provoquerait en plus un écart d'hydratation. */
function useHorloge() {
  const [heure, setHeure] = useState(null);
  useEffect(() => {
    const poser = () => setHeure(new Date());
    poser();
    const t = setInterval(poser, 1000);
    return () => clearInterval(t);
  }, []);
  return heure;
}

/**
 * Interroge la base et garde la dernière réponse valide.
 *
 * En cas d'échec on ne vide rien : les chiffres restent, et c'est leur ÂGE
 * qui vieillit à l'écran. Un panneau qui passe au rouge « il y a 4 min » dit
 * la vérité ; un panneau qui se vide ou qui fige un horodatage mentit.
 */
function useChiffres(exemple) {
  const [chiffres, setChiffres] = useState(exemple ? EXEMPLE : null);
  const [recuLe, setRecuLe] = useState(null);
  const [enPanne, setEnPanne] = useState(false);

  const lire = useCallback(async () => {
    const { data, error } = await supabase.rpc('panneau_public');
    if (error || !data || !data.length) {
      setEnPanne(true);
      return;
    }
    setChiffres(data[0]);
    setRecuLe(Date.now());
    setEnPanne(false);
  }, []);

  useEffect(() => {
    if (exemple) return undefined;
    // Chargement initial. React déconseille de déclencher un fetch depuis un
    // effet ; la parade propre serait une couche de données, que ce chantier
    // n'introduit pas. Les setState n'ont lieu qu'après l'await, donc sans
    // rendu en cascade synchrone. Même dérogation que les écrans de liste.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    lire();
    const t = setInterval(lire, SONDAGE_MS);
    return () => clearInterval(t);
  }, [exemple, lire]);

  return { chiffres, recuLe, enPanne };
}

/**
 * La géographie. Chargée même en mode exemple : elle est réelle de toute
 * façon, et c'est elle qu'il faut voir pour juger la mise en page.
 */
function useCarte() {
  const [carte, setCarte] = useState(null);

  const lire = useCallback(async () => {
    const { data, error } = await supabase.rpc('panneau_carte');
    if (error || !data || !data.length || !data[0].points) return;
    setCarte(data[0]);
  }, []);

  useEffect(() => {
    // Même dérogation que ci-dessus, même raison.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    lire();
    const t = setInterval(lire, SONDAGE_CARTE_MS);
    return () => clearInterval(t);
  }, [lire]);

  return carte;
}

/** Le défilé. `tenu` suspend l'avance — utile pour garder un tableau à
 *  l'écran pendant qu'on en parle. */
function useDefile(nombre, tenu) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (tenu || nombre < 2) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % nombre), CYCLE_MS);
    return () => clearInterval(t);
  }, [tenu, nombre]);

  // Le défilé a pu raccourcir entre deux sondages : on ramène l'index dans
  // les bornes pendant le rendu plutôt que dans un effet (§4.2).
  const borne = nombre > 0 ? index % nombre : 0;
  return [borne, setIndex];
}

function ageEnMots(secondes) {
  if (secondes === null) return 'en attente';
  if (secondes < 10) return 'à l’instant';
  if (secondes < 60) return `il y a ${secondes} s`;
  const minutes = Math.floor(secondes / 60);
  if (minutes < 60) return `il y a ${minutes} min`;
  return `il y a ${Math.floor(minutes / 60)} h`;
}

/** Vert sous une minute, or sous trois, rouge au-delà : la fraîcheur se lit
 *  à la couleur avant de se lire au texte. */
function tonAge(secondes) {
  if (secondes === null) return 'bg-nav-muted';
  if (secondes < 60) return 'bg-teal';
  if (secondes < 180) return 'bg-gold';
  return 'bg-red';
}

function PanneauVue() {
  // `?exemple=1` ne vaut qu'en développement. En production le drapeau est
  // ignoré, quelle que soit l'URL : impossible d'afficher des chiffres
  // inventés sur une borne déployée.
  const parametres = useSearchParams();
  const exemple =
    process.env.NODE_ENV !== 'production' && parametres.get('exemple') === '1';

  const { chiffres, recuLe, enPanne } = useChiffres(exemple);
  const carte = useCarte();
  const heure = useHorloge();
  const [tenu, setTenu] = useState(false);

  const c = chiffres ?? VIDE;
  const visibles = TABLEAUX.filter((t) => t.toujours || t.valeur(c) !== null);
  const [index, setIndex] = useDefile(visibles.length, tenu);
  const tableau = visibles[index] ?? TABLEAUX[TABLEAUX.length - 1];

  // Espace retient le tableau, les flèches le changent à la main. De quoi
  // commenter un chiffre sur scène sans courir après le défilé.
  useEffect(() => {
    const touche = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setTenu((v) => !v);
      } else if (e.key === 'ArrowRight') {
        setIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft') {
        setIndex((i) => i + visibles.length - 1);
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [setIndex, visibles.length]);

  // L'âge se déduit de l'horloge déjà tenue en état, pas d'un `Date.now()`
  // pendant le rendu : §4.2 interdit l'impureté à cet endroit, et la valeur
  // se rafraîchit de toute façon chaque seconde avec elle.
  const ageSec =
    recuLe === null || heure === null
      ? null
      : Math.max(0, Math.floor((heure.getTime() - recuLe) / 1000));

  const teinte = TONS[tableau.ton] ?? TONS.green;
  const valeur = tableau.valeur(c);
  const appuis = tableau.appuis(c);
  const { Scene } = tableau;
  const large = Boolean(tableau.pleineLargeur);

  return (
    <main
      data-theme="dark"
      className="flex h-dvh w-full flex-col overflow-hidden bg-nav text-nav-txt"
    >
      {/* En-tête — la marque à gauche, l'heure à droite. Une enseigne qui
          porte l'heure se donne pour vivante avant tout autre argument. */}
      <header className="flex shrink-0 items-center justify-between border-b border-nav-line px-[3vw] py-[1.4vh]">
        <div className="flex items-center gap-[1.4vw]">
          <span className="text-green" style={{ width: 'clamp(28px, 5vmin, 64px)' }}>
            <MarqueSicod />
          </span>
          <span
            className="font-display font-bold tracking-tight"
            style={{ fontSize: 'clamp(1.1rem, 3.4vmin, 2.6rem)' }}
          >
            SICOD
            <span className="text-nav-muted"> · Lambanyi Propre</span>
          </span>
        </div>
        <span
          className="font-mono font-bold tabular-nums text-nav-txt"
          style={{ fontSize: 'clamp(1.1rem, 3.6vmin, 2.8rem)' }}
        >
          {heure
            ? `${String(heure.getHours()).padStart(2, '0')}:${String(heure.getMinutes()).padStart(2, '0')}`
            : '--:--'}
        </span>
      </header>

      {/* Le tableau. `key` remonte le bloc à chaque changement : l'entrée
          `lp-rise` rejoue, et le défilé se voit sans transition sur mesure.

          La scène et les chiffres se partagent l'écran côte à côte en
          paysage, l'un au-dessus de l'autre en portrait. Le tableau d'appel
          prend toute la largeur : sa bande dessinée a besoin de s'étaler. */}
      <section
        key={tableau.id}
        className={`lp-rise flex min-h-0 flex-1 items-center justify-center gap-[3vmin] px-[3vw] py-[2vh] text-center ${
          large ? 'flex-col' : 'flex-col landscape:flex-row'
        }`}
      >
        {Scene ? (
          // La scene prend la teinte du tableau : les silhouettes et le
          // chiffre disent la meme chose, elles doivent avoir la meme
          // couleur. Les scenes qui portent leurs propres teintes -- la
          // carte, la bande dessinee -- les posent plus bas et l'emportent.
          <div
            className={`flex min-h-0 w-full items-center justify-center ${teinte} ${
              large ? 'flex-none' : 'flex-[1.5] landscape:h-full'
            }`}
            style={large ? { maxHeight: '54%' } : { maxHeight: '100%' }}
          >
            <Scene c={c} carte={carte} />
          </div>
        ) : null}

        <div
          className={`flex min-w-0 flex-col items-center justify-center gap-[0.8vh] ${
            large ? 'flex-none' : 'flex-1'
          }`}
        >
          <p
            className="uppercase text-nav-muted"
            style={{ fontSize: 'clamp(0.7rem, 1.45vmin, 1.5rem)', letterSpacing: '0.3em' }}
          >
            {tableau.kicker}
          </p>

          {valeur === null ? (
            <h1
              className="font-display font-bold leading-[1.05]"
              style={{ fontSize: 'clamp(2rem, 9vmin, 7rem)' }}
            >
              {tableau.titre}
            </h1>
          ) : (
            <div className="flex flex-col items-center gap-[0.5vh]">
              <span
                className={`font-mono font-bold tabular-nums leading-[0.86] ${teinte}`}
                style={{ fontSize: 'clamp(3.5rem, 26vmin, 18rem)' }}
              >
                {valeur}
              </span>
              {tableau.vivant ? (
                <span
                  className="motion-safe:animate-[lp-pulse_1.8s_ease-in-out_infinite] inline-block rounded-full bg-teal"
                  style={{ width: 'clamp(8px, 1vmin, 18px)', height: 'clamp(8px, 1vmin, 18px)' }}
                  aria-hidden
                />
              ) : null}
            </div>
          )}

          <h2
            className={valeur === null ? 'text-nav-muted' : 'font-display font-bold'}
            style={{
              fontSize:
                valeur === null ? 'clamp(1rem, 2.6vmin, 2.4rem)' : 'clamp(1.2rem, 5.5vmin, 3.6rem)',
            }}
          >
            {tableau.legende(c)}
          </h2>

          {appuis.length ? (
            <div className="flex flex-wrap items-baseline justify-center gap-x-[2.5vw] gap-y-[0.8vh] pt-[1vh]">
              {appuis.map((a) => (
                <p key={a.t} className="text-nav-muted">
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      a.ton ? TONS_APPUI[a.ton] : 'text-nav-txt'
                    }`}
                    style={{ fontSize: 'clamp(1rem, 3.6vmin, 2.4rem)' }}
                  >
                    {a.n}
                  </span>
                  {/* Marge en `em` plutôt qu'une espace JSX : entre deux
                      `span` de tailles très différentes, l'espace se perd. */}
                  <span
                    style={{ fontSize: 'clamp(0.8rem, 2.2vmin, 1.5rem)', marginLeft: '0.4em' }}
                  >
                    {a.t}
                  </span>
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* Pied — la fraîcheur à gauche, la position dans le défilé à droite.
          Rien de cliquable : personne ne clique sur un panneau. */}
      <footer className="shrink-0 border-t border-nav-line">
        <div
          className="flex items-center justify-between px-[3vw] py-[1.2vh] text-nav-muted"
          style={{ fontSize: 'clamp(0.7rem, 1.3vmin, 1.3rem)' }}
        >
          <span className="flex items-center gap-[0.8vw]">
            <span
              className={`inline-block rounded-full ${tonAge(ageSec)} ${
                enPanne ? '' : 'motion-safe:animate-[lp-pulse_2.4s_ease-in-out_infinite]'
              }`}
              style={{ width: 'clamp(7px, 0.8vmin, 14px)', height: 'clamp(7px, 0.8vmin, 14px)' }}
              aria-hidden
            />
            {exemple ? 'chiffres d’exemple' : `mis à jour ${ageEnMots(ageSec)}`}
            {tenu ? ' · en pause' : ''}
          </span>
          <span className="flex items-center gap-[0.7vw]" aria-hidden>
            {visibles.map((t, i) => (
              <span
                key={t.id}
                className={`inline-block rounded-full ${i === index ? 'bg-nav-txt' : 'bg-nav-line'}`}
                style={{ width: 'clamp(6px, 0.7vmin, 12px)', height: 'clamp(6px, 0.7vmin, 12px)' }}
              />
            ))}
          </span>
        </div>
        {/* La progression du tableau courant, remontée à chaque changement.
            Sous `prefers-reduced-motion` elle se remplit d'un coup : c'est
            une décoration, sa perte ne coûte rien. */}
        <div className="h-[0.5vh] w-full bg-nav-line">
          {tenu ? null : (
            <div
              key={`${tableau.id}-${index}`}
              className="h-full bg-green"
              style={{ animation: `lp-panneau-progression ${CYCLE_MS}ms linear both` }}
            />
          )}
        </div>
      </footer>
    </main>
  );
}

/** Le logo, repris de `components/icons.js` mais dimensionné par son
 *  conteneur : à cette taille, la version 24 px perdrait ses proportions
 *  de trait. */
function MarqueSicod() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-auto w-full" aria-hidden>
      <path d="M6 4.5A9 9 0 0 1 20 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M20 4.5V9h-4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M18 19.5A9 9 0 0 1 4 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M4 19.5V15h4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    </svg>
  );
}

/**
 * `useSearchParams` demande une frontière Suspense : sans elle, Next
 * bascule la page entière en rendu dynamique. Le repli est vide — un
 * panneau qui clignote une fraction de seconde au démarrage ne dérange
 * personne, et il démarre une fois par semaine.
 */
export default function Panneau() {
  return (
    <Suspense fallback={null}>
      <PanneauVue />
    </Suspense>
  );
}
