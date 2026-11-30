/**
 * Les scènes du panneau d'affichage public.
 *
 * Pourquoi un fichier à part de `components/icons.js` : ce ne sont pas des
 * icônes. Une icône de 24 px accompagne un libellé qu'on lit ; ces dessins
 * REMPLACENT le libellé. La majorité des passants de Lambanyi ne lit pas —
 * le chiffre et l'image doivent dire la même chose, chacun de son côté, et
 * l'image doit tenir seule.
 *
 * Trois langages, choisis parce qu'ils se lisent sans mode d'emploi :
 *
 *   L'ISOTYPE — une maison dessinée vaut dix foyers, une charrette vaut un
 *   collecteur. Compter des silhouettes est antérieur à la lecture ; c'est
 *   le plus vieux graphique du monde et le seul qui ne demande rien.
 *
 *   LA CARTE — un habitant reconnaît la forme de sa ville avant de savoir
 *   lire son nom. Elle est faite des 560 points de dépôt réels, pas d'un
 *   littoral dessiné de mémoire : la base ne contient aucun polygone, alors
 *   on ne prétend pas en avoir.
 *
 *   LA BANDE DESSINÉE — trois cases et une flèche. C'est ainsi qu'on
 *   explique un geste à qui ne lit pas, depuis les notices de secours
 *   jusqu'aux consignes d'évacuation.
 *
 * Aucun composant ne va chercher ses données (§6 du design system) : ils
 * reçoivent des valeurs déjà agrégées. Les couleurs viennent du conteneur,
 * par `currentColor`.
 */

/* ------------------------------------------------------------------ */
/* Isotype                                                             */
/* ------------------------------------------------------------------ */

/**
 * Choisit combien une silhouette représente, pour qu'il y en ait entre huit
 * et vingt-quatre. Moins de huit et on ne « voit » pas la quantité ; plus de
 * vingt-quatre et on ne les distingue plus à dix mètres.
 */
export function pasIsotype(n) {
  const echelle = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
  for (const p of echelle) {
    if (n / p <= 24) return p;
  }
  return echelle[echelle.length - 1];
}

/** Maison vue de face, toit à deux pentes. Pleine = desservie. */
function Maison({ pleine }) {
  return (
    <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
      <path
        d="M3 10.6 12 3.4l9 7.2V21H3z"
        fill={pleine ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        opacity={pleine ? 1 : 0.32}
      />
    </svg>
  );
}

/**
 * Charrette à bras — la vraie unité du terrain à Conakry, pas un camion
 * qu'on ne voit jamais dans ces rues. Caisse, roue, et le brancard que le
 * collecteur tient.
 *
 * Elle honore `pleine` comme la maison, et ce n'est pas un détail : une
 * rangée se complète en silhouettes creuses pour que l'oeil lise une
 * proportion. Une charrette toujours pleine ferait compter quinze
 * collecteurs là où il y en a onze — le dessin mentirait.
 */
function Charrette({ pleine }) {
  return (
    <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden opacity={pleine ? 1 : 0.3}>
      <path
        d="M4.5 8.5h11v6.5h-11z"
        fill={pleine ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 11.5h3.2l2 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="18" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * Une rangée de silhouettes. `valeur` est la quantité réelle, `pas` ce que
 * vaut une silhouette.
 */
export function Isotype({ valeur, pas, Forme, legende }) {
  const pleines = Math.max(1, Math.round(valeur / pas));
  // On complète la dernière rangée en silhouettes creuses : l'oeil mesure
  // une proportion bien mieux qu'un nombre absolu.
  const parRangee = pleines <= 6 ? pleines : Math.ceil(Math.sqrt(pleines * 1.8));
  const total = Math.ceil(pleines / parRangee) * parRangee;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-[2vmin]">
      <div
        className="grid justify-center"
        style={{
          gridTemplateColumns: `repeat(${parRangee}, minmax(0, 1fr))`,
          gap: 'clamp(4px, 1.1vmin, 14px)',
          width: 'min(100%, 92vmin)',
        }}
        role="img"
        aria-label={`${valeur} — une silhouette vaut ${pas}`}
      >
        {[...Array(total).keys()].map((i) => (
          <div key={i} style={{ aspectRatio: '1 / 1' }}>
            <Forme pleine={i < pleines} />
          </div>
        ))}
      </div>
      {legende ? (
        <p
          className="flex items-center gap-[1vmin] text-nav-muted"
          style={{ fontSize: 'clamp(0.7rem, 1.9vmin, 1.4rem)' }}
        >
          <span style={{ width: 'clamp(14px, 2.6vmin, 30px)', display: 'inline-block' }}>
            <Forme pleine />
          </span>
          <span className="font-mono font-bold tabular-nums">= {pas}</span>
          <span>{legende}</span>
        </p>
      ) : null}
    </div>
  );
}

export function IsotypeFoyers({ valeur }) {
  const pas = pasIsotype(valeur);
  return <Isotype valeur={valeur} pas={pas} Forme={Maison} legende="foyers" />;
}

export function IsotypeCollecteurs({ valeur }) {
  const pas = pasIsotype(valeur);
  return (
    <Isotype
      valeur={valeur}
      pas={pas}
      Forme={Charrette}
      legende={pas === 1 ? null : 'collecteurs'}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Carte                                                               */
/* ------------------------------------------------------------------ */

const CARTE_L = 1000;
const CARTE_H = 620;

/**
 * Projette des couples [lon, lat] dans le cadre, en conservant le rapport
 * d'aspect réel — une ville étirée n'est plus reconnaissable, et c'est la
 * reconnaissance qui fait tout le travail ici.
 *
 * Projection linéaire, sans correction de convergence des méridiens :
 * Conakry est à 9,6° de latitude, où le facteur vaut cos(9,6°) = 0,986. Un
 * écart de 1,4 % sur la largeur, invisible à l'écran, pour une formule de
 * plus à maintenir.
 */
function cadrer(couples, marge = 18) {
  if (!couples || !couples.length) return null;
  const lons = couples.map((p) => p[0]);
  const lats = couples.map((p) => p[1]);
  const lon0 = Math.min(...lons);
  const lon1 = Math.max(...lons);
  const lat0 = Math.min(...lats);
  const lat1 = Math.max(...lats);
  const dLon = lon1 - lon0 || 1e-6;
  const dLat = lat1 - lat0 || 1e-6;

  const echelle = Math.min((CARTE_L - 2 * marge) / dLon, (CARTE_H - 2 * marge) / dLat);
  const decalageX = (CARTE_L - dLon * echelle) / 2;
  const decalageY = (CARTE_H - dLat * echelle) / 2;

  return (lon, lat) => [
    decalageX + (lon - lon0) * echelle,
    // L'axe des y de l'écran descend, celui des latitudes monte.
    decalageY + (lat1 - lat) * echelle,
  ];
}

/**
 * La carte de Conakry, faite de ses propres points.
 *
 * `fond` est le semis qui dessine la ville — les points de dépôt. `pins`
 * sont les marques qu'on veut montrer par-dessus : [lon, lat, ouvert].
 */
/**
 * Les classes de teinte sont écrites en toutes lettres : Tailwind ne
 * compile que ce qu'il lit dans la source, `text-${ton}` n'existerait pas.
 */
const TEINTE_FOND = {
  blue: 'text-blue',
  teal: 'text-teal',
  green: 'text-green',
  muted: 'text-nav-muted',
};

export function CarteConakry({ fond, pins, tonFond = 'blue' }) {
  // Le cadrage suit le SUJET. Sans marques, c'est le semis des points de
  // dépôt ; avec, ce sont les marques — sinon quelques points de dépôt
  // isolés à l'est de Manéah étirent le cadre et tassent tout le reste dans
  // un tiers de l'écran. Les points du fond qui sortent alors du cadre sont
  // rognés, et c'est juste : ils sont le décor, pas le propos.
  const vers = cadrer(pins && pins.length ? pins.map((p) => [p[0], p[1]]) : fond);
  if (!vers) return null;

  const nFond = fond ? fond.length : 0;
  const nPins = pins ? pins.length : 0;
  const ouverts = pins ? pins.filter((p) => p[2] === 1).length : 0;

  return (
    <svg
      viewBox={`0 0 ${CARTE_L} ${CARTE_H}`}
      className="h-full w-full"
      role="img"
      aria-label={
        nPins
          ? `Carte de Conakry : ${nPins} signalements, dont ${ouverts} en attente`
          : `Carte de Conakry : ${nFond} points de dépôt`
      }
    >
      {/* Le semis. Discret quand des marques passent par-dessus : il n'est
          plus le sujet, il est le plan de la ville. */}
      <g className={TEINTE_FOND[tonFond] ?? TEINTE_FOND.blue}>
        {(fond || []).map((p, i) => {
          const [x, y] = vers(p[0], p[1]);
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={nPins ? 3.2 : 5}
              fill="currentColor"
              opacity={nPins ? 0.26 : 0.9}
            />
          );
        })}
      </g>

      {/* Les marques : une goutte posée sur son point, la forme universelle
          du « ici ». Creuse quand c'est réglé, pleine quand ça attend. */}
      {(pins || []).map((p, i) => {
        const [x, y] = vers(p[0], p[1]);
        const ouvert = p[2] === 1;
        return (
          // Deux cent trente gouttes sur un écran : à pleine taille elles
          // se recouvraient jusqu'à faire une masse. Réduites et un peu
          // transparentes, la densité se lit sans que rien ne disparaisse.
          <g
            key={i}
            transform={`translate(${x} ${y}) scale(0.62)`}
            className={ouvert ? 'text-red' : 'text-teal'}
          >
            <path
              d="M0 0c-7.2-9.4-11-14.6-11-18.6a11 11 0 0 1 22 0c0 4-3.8 9.2-11 18.6z"
              fill={ouvert ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth={ouvert ? 0 : 3.6}
              opacity={ouvert ? 0.92 : 0.62}
            />
            {ouvert ? <circle cy="-18.6" r="3.8" fill="var(--lp-nav)" /> : null}
          </g>
        );
      })}

      {/* Les noms de communes ne sont PAS dessinés, et c'est un choix qu'on
          a payé pour apprendre : les treize centres de Conakry tiennent
          dans un mouchoir de poche sur la presqu'île, et posés sur la carte
          ils s'empilaient — RATOMA par-dessus MATAM par-dessus GBÉSSIA,
          plus rien de lisible. Les écarter demanderait un placement de
          libellés, beaucoup de code pour un texte que la moitié du public
          ne lit pas. La forme de la ville suffit : on la reconnaît avant de
          savoir lire son nom. `communes` reste accepté pour les écrans de
          pilotage, qui eux ont la place. */}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* La bande dessinée du signalement                                    */
/* ------------------------------------------------------------------ */

/** Un tas d'ordures : trois sacs affaissés et les mouches. */
function Tas({ propre }) {
  if (propre) {
    return (
      <g>
        <path d="M6 54h52" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M22 40l8 8 14-16"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }
  // Trois sacs distincts plutôt qu'une masse : une tache rose ne se lit pas
  // comme des ordures, trois sacs noués si. Chacun garde son contour pour
  // qu'on les compte du regard.
  return (
    <g>
      <path d="M6 54h52" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M10 54c0-9 4-14 9-14s9 5 9 14z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M17 40l-2.5-5h9L21 40z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path
        d="M27 54c0-12 5-19 12-19s12 7 12 19z"
        fill="currentColor"
        stroke="var(--lp-nav)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M36 35l-3-6h11l-3 6z" fill="currentColor" stroke="var(--lp-nav)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 54c0-7 3-11 7-11s7 4 7 11z" fill="currentColor" stroke="var(--lp-nav)" strokeWidth="2.2" strokeLinejoin="round" />
      {/* Les traits qui montent : l'odeur, les mouches. Ce sont eux qui
          disent « ça ne devrait pas être là ». */}
      <path d="M13 26l2.5-6M30 22l1.5-7M50 28l2-6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}

/** Un téléphone tenu de face, l'objectif tourné vers la scène. */
function Telephone() {
  return (
    <g>
      <rect
        x="16"
        y="6"
        width="32"
        height="52"
        rx="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
      />
      <circle cx="32" cy="30" r="9" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="32" cy="30" r="3.4" fill="currentColor" />
      <path d="M26 14h12" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}

/** La flèche entre deux cases : ce qui fait de trois dessins une histoire. */
function Fleche() {
  return (
    <svg viewBox="0 0 48 64" className="h-full w-full" aria-hidden>
      <path
        d="M6 32h30M28 22l10 10-10 10"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Case({ children, ton }) {
  return (
    <div
      className={`flex items-center justify-center ${ton}`}
      style={{ width: 'clamp(90px, 24vmin, 300px)', aspectRatio: '1 / 1' }}
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden>
        {children}
      </svg>
    </div>
  );
}

/**
 * Comment signaler, sans un mot : on photographie le tas, on l'envoie, il
 * disparaît. Trois cases et deux flèches — la grammaire des notices de
 * sécurité, qui marche dans toutes les langues et sans aucune.
 */
export function BandeSignalement() {
  return (
    <div
      className="flex w-full items-center justify-center"
      style={{ gap: 'clamp(4px, 1.4vmin, 18px)' }}
      role="img"
      aria-label="Photographiez le dépôt sauvage, envoyez-le, il est enlevé."
    >
      <Case ton="text-nav-txt">
        <g transform="translate(0 2) scale(0.92)">
          <Telephone />
        </g>
      </Case>
      <div className="text-nav-muted" style={{ width: 'clamp(32px, 8vmin, 110px)', aspectRatio: '3 / 4' }}>
        <Fleche />
      </div>
      <Case ton="text-red">
        <Tas />
      </Case>
      <div className="text-nav-muted" style={{ width: 'clamp(32px, 8vmin, 110px)', aspectRatio: '3 / 4' }}>
        <Fleche />
      </div>
      <Case ton="text-teal">
        <Tas propre />
      </Case>
    </div>
  );
}
