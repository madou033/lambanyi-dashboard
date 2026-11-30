'use client';

/**
 * Courbes d'activité — série temporelle, maison, zéro dépendance.
 *
 * Module à part de `graphes.js` : les graphes y sont des fonctions de rendu
 * pur, sans état ni hook. Celui-ci porte un curseur — survol, focus, flèches
 * du clavier — et donc de l'état. Les mélanger obligerait `graphes.js` à
 * devenir un module à hooks pour un seul de ses habitants.
 *
 * Les valeurs arrivent déjà agrégées : aucun fetch ici, aucune date non plus.
 * Les libellés de tranche sont calculés par l'appelant, qui sait quel pas il
 * a demandé à la base.
 */

import { useState } from 'react';

function cn(...parts) {
  return parts.filter(Boolean).join(' ');
}

/**
 * Interpolation cubique monotone (Fritsch–Carlson).
 *
 * Une Bézier naïve — tangentes prises sur le voisin — dépasse sous le dernier
 * point quand deux creux se suivent : la courbe plongerait sous zéro et
 * dessinerait une activité négative. Celle-ci ne sort jamais de l'intervalle
 * des points qu'elle relie, ce qui est la seule garantie qui compte ici.
 */
function cheminMonotone(pts) {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0].x},${pts[0].y}`;
  if (n === 2) return `M${pts[0].x},${pts[0].y} L${pts[1].x},${pts[1].y}`;

  const dx = [];
  const pentes = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = pts[i + 1].x - pts[i].x;
    pentes[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }

  const m = new Array(n);
  m[0] = pentes[0];
  m[n - 1] = pentes[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (pentes[i - 1] * pentes[i] <= 0) {
      // Un extremum : tangente horizontale, sinon la courbe le dépasse.
      m[i] = 0;
    } else {
      const g = 2 * dx[i] + dx[i - 1];
      const d = dx[i] + 2 * dx[i - 1];
      m[i] = (g + d) / (g / pentes[i - 1] + d / pentes[i]);
    }
  }

  let trace = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const t = dx[i] / 3;
    trace +=
      ` C${pts[i].x + t},${pts[i].y + m[i] * t}` +
      ` ${pts[i + 1].x - t},${pts[i + 1].y - m[i + 1] * t}` +
      ` ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return trace;
}

/** Un plafond rond, pour que les lignes de fond portent des nombres lisibles. */
function plafondJoli(max) {
  if (max <= 5) return Math.max(1, max);
  const ordre = Math.pow(10, Math.floor(Math.log10(max)));
  for (const p of [1, 2, 2.5, 5, 10]) {
    const v = p * ordre;
    if (max <= v && Number.isInteger(v)) return v;
  }
  return Math.ceil(max / ordre) * ordre;
}

/**
 * @param series  [{ label, couleur, valeurs: number[] }]
 * @param points  [{ court, long }] — étiquette d'axe, libellé de survol
 */
export function CourbesActivite({
  series,
  points,
  uniteVide = 'Aucune activité sur la période',
  enAttente = false,
  pasEtiquette = 4,
}) {
  const [actif, setActif] = useState(null);

  const n = points.length;
  const brut = Math.max(1, ...series.flatMap(function (s) { return s.valeurs; }));
  const plafond = plafondJoli(brut);
  const vide = series.every(function (s) {
    return s.valeurs.every(function (v) { return v === 0; });
  });

  function abscisse(i) {
    return n <= 1 ? 50 : (i / (n - 1)) * 100;
  }
  function ordonnee(v) {
    return 100 - (v / plafond) * 100;
  }

  const traces = series.map(function (s) {
    const pts = s.valeurs.map(function (v, i) {
      return { x: abscisse(i) * 10, y: ordonnee(v) };
    });
    const ligne = cheminMonotone(pts);
    const pic = s.valeurs.reduce(function (meilleur, v, i) {
      return v > s.valeurs[meilleur] ? i : meilleur;
    }, 0);
    return {
      label: s.label,
      couleur: s.couleur,
      valeurs: s.valeurs,
      ligne,
      aire: ligne ? `${ligne} L1000,100 L0,100 Z` : '',
      pic,
      total: s.valeurs.reduce(function (somme, v) { return somme + v; }, 0),
    };
  });

  const paliers = [0, 1, 2, 3, 4].map(function (i) {
    return Math.round((plafond * (4 - i)) / 4);
  });

  function deplacer(sens) {
    setActif(function (i) {
      if (i === null) return sens > 0 ? 0 : n - 1;
      return Math.min(n - 1, Math.max(0, i + sens));
    });
  }

  return (
    <div>
      {/* La légende est toujours là : l'identité ne tient jamais à la couleur seule. */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-4">
          {traces.map(function (s) {
            return (
              <span key={s.label} className="flex items-center gap-1.5 text-[10.5px] text-muted">
                <span className="h-[2px] w-4 rounded-full" style={{ background: s.couleur }} />
                {s.label}
                <span className="font-mono text-[10px] text-muted2 tabular-nums">{s.total}</span>
              </span>
            );
          })}
        </div>
        <span className="font-mono text-[10px] text-muted2 tabular-nums">pic · {brut}</span>
      </div>

      <div
        className={cn(
          'relative h-56 pl-8 transition-opacity duration-300',
          enAttente && 'opacity-40',
        )}
      >
        {/* Lignes de fond : filets pleins, un ton au-dessus du panneau. */}
        <div aria-hidden className="absolute inset-y-0 right-0 left-8 flex flex-col justify-between">
          {paliers.map(function (_, i) {
            return <div key={i} className={cn('h-px w-full bg-line', i < 4 && 'opacity-60')} />;
          })}
        </div>
        <div aria-hidden className="absolute inset-y-0 left-0 flex w-7 flex-col justify-between">
          {paliers.map(function (v, i) {
            // Deux paliers arrondis au même nombre : on ne l'écrit pas deux fois.
            if (i > 0 && paliers[i - 1] === v) return <span key={i} className="h-px" />;
            return (
              <span
                key={i}
                className="-translate-y-1/2 text-right font-mono text-[9.5px] text-muted2 tabular-nums"
              >
                {v}
              </span>
            );
          })}
        </div>

        <div
          tabIndex={0}
          role="img"
          aria-label={`Courbe d'activité sur ${n} tranches. ${traces
            .map(function (s) { return `${s.label} : ${s.total} au total`; })
            .join('. ')}. Le détail chiffré est sous le graphe.`}
          onKeyDown={function (e) {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              deplacer(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              deplacer(-1);
            } else if (e.key === 'Escape') {
              setActif(null);
            }
          }}
          onPointerLeave={function () { setActif(null); }}
          className="relative h-full rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-blue"
        >
          <svg
            viewBox="0 0 1000 100"
            preserveAspectRatio="none"
            aria-hidden
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            {traces.map(function (s) {
              return (
                <path
                  key={`aire-${s.label}`}
                  d={s.aire}
                  fill={`color-mix(in srgb, ${s.couleur} 13%, transparent)`}
                  stroke="none"
                />
              );
            })}
            {traces.map(function (s) {
              return (
                <path
                  key={`ligne-${s.label}`}
                  d={s.ligne}
                  fill="none"
                  stroke={s.couleur}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>

          {/* Étiquette directe sur le pic de chaque série — jamais sur chaque point. */}
          {vide
            ? null
            : traces.map(function (s) {
                if (s.valeurs[s.pic] === 0) return null;
                return (
                  <span
                    key={`pic-${s.label}`}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-[170%] font-mono text-[10px] tabular-nums"
                    style={{
                      left: `${abscisse(s.pic)}%`,
                      top: `${ordonnee(s.valeurs[s.pic])}%`,
                      color: s.couleur,
                    }}
                  >
                    {s.valeurs[s.pic]}
                  </span>
                );
              })}

          {/* Colonnes de survol : on vise une tranche, jamais un trait de deux pixels. */}
          <div className="absolute inset-0 flex">
            {points.map(function (p, i) {
              return (
                <div
                  key={i}
                  className="h-full flex-1 cursor-crosshair"
                  onPointerEnter={function () { setActif(i); }}
                />
              );
            })}
          </div>

          {actif === null ? null : (
            <>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 w-px bg-line2"
                style={{ left: `${abscisse(actif)}%` }}
              />
              {traces.map(function (s) {
                return (
                  <span
                    key={`point-${s.label}`}
                    aria-hidden
                    className="pointer-events-none absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      left: `${abscisse(actif)}%`,
                      top: `${ordonnee(s.valeurs[actif])}%`,
                      background: s.couleur,
                      boxShadow: '0 0 0 2px var(--lp-panel)',
                    }}
                  />
                );
              })}
              <div
                className="pointer-events-none absolute top-1 z-10 rounded-lg border border-line bg-panel px-2.5 py-2 shadow-lg"
                style={{
                  left: `${abscisse(actif)}%`,
                  transform:
                    abscisse(actif) > 55 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)',
                }}
              >
                <p className="m-0 mb-1 text-[10px] whitespace-nowrap text-muted2">
                  {points[actif].long}
                </p>
                {traces.map(function (s) {
                  return (
                    <p
                      key={`tt-${s.label}`}
                      className="m-0 flex items-center gap-2 text-[11px] whitespace-nowrap"
                    >
                      <span className="h-[2px] w-3 rounded-full" style={{ background: s.couleur }} />
                      <span className="font-mono text-[12px] text-txt tabular-nums">
                        {s.valeurs[actif]}
                      </span>
                      <span className="text-muted">{s.label}</span>
                    </p>
                  );
                })}
              </div>
            </>
          )}

          {vide ? (
            <div className="absolute inset-0 grid place-items-center">
              <span className="text-[12px] text-muted2">{uniteVide}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-2 flex justify-between pl-8 font-mono text-[9.5px] text-muted2">
        {points
          .filter(function (_, i) { return i % pasEtiquette === 0; })
          .map(function (p, i) {
            return <span key={`${p.court}-${i}`}>{p.court}</span>;
          })}
        <span>{points[n - 1] ? points[n - 1].court : ''}</span>
      </div>
    </div>
  );
}

/** Le jumeau chiffré de la courbe — toute valeur reste lisible sans survol. */
export function TableauActivite({ series, points }) {
  return (
    <div className="max-h-64 overflow-y-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-[11.5px]">
        <thead className="sticky top-0 bg-panel2">
          <tr>
            <th className="px-3 py-2 text-left font-semibold text-muted">Tranche</th>
            {series.map(function (s) {
              return (
                <th key={s.label} className="px-3 py-2 text-right font-semibold text-muted">
                  {s.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {points.map(function (p, i) {
            return (
              <tr key={i} className="border-t border-line">
                <td className="px-3 py-1.5 text-muted">{p.long}</td>
                {series.map(function (s) {
                  return (
                    <td
                      key={s.label}
                      className="px-3 py-1.5 text-right font-mono text-txt tabular-nums"
                    >
                      {s.valeurs[i]}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
