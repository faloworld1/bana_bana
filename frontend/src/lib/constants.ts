export const APP_NAME = "Bana-Bana";
export const APP_TAGLINE_WOLOF = "Jëkkal ci suuf, jaay ci nettali";
export const APP_TAGLINE_FR = "De la terre à votre table";

export const REGIONS_SENEGAL = [
  "Dakar",
  "Thiès",
  "Saint-Louis",
  "Diourbel",
  "Louga",
  "Fatick",
  "Kaolack",
  "Kaffrine",
  "Tambacounda",
  "Kédougou",
  "Kolda",
  "Sédhiou",
  "Ziguinchor",
  "Matam",
];

export const PRODUCT_CATEGORIES = [
  { id: "legumes", label: "Légumes", labelWolof: "Legum" },
  { id: "fruits", label: "Fruits", labelWolof: "Fruyi" },
  { id: "cereales", label: "Céréales", labelWolof: "Cereaal" },
  { id: "tubercules", label: "Tubercules", labelWolof: "Tubercule" },
  { id: "epices", label: "Épices", labelWolof: "Epice" },
  { id: "autres", label: "Autres", labelWolof: "Yeneen" },
];

// « name » est le nom enregistré en base (stable, sert aussi au prix indicatif) ;
// « wolof » n'est qu'un libellé d'affichage, à faire relire par un locuteur natif.
export const QUICK_PRODUCTS = [
  { name: "Tomate", wolof: "Tamaate", icon: "🍅", category: "legumes" },
  { name: "Oignon", wolof: "Soble", icon: "🧅", category: "legumes" },
  { name: "Piment", wolof: "Kaani", icon: "🌶️", category: "epices" },
  { name: "Pomme de terre", wolof: "Pombiteer", icon: "🥔", category: "tubercules" },
  { name: "Mangue", wolof: "Mango", icon: "🥭", category: "fruits" },
  { name: "Riz", wolof: "Ceeb", icon: "🌾", category: "cereales" },
] as const;
