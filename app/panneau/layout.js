export const metadata = {
  title: 'SICOD · Panneau',
  description:
    "Affichage public des chiffres de la collecte à Conakry, en temps réel.",
  // Une borne d'affichage n'a rien à faire dans un moteur de recherche.
  robots: { index: false, follow: false },
};

export default function PanneauLayout({ children }) {
  return children;
}
