import type { Locale } from "@/contexts/LocaleContext";

export interface FarmerGuideStep {
  title: string;
  description: string;
}

export interface AppMessages {
  language: string;
  homeHeadline: string;
  homeLatest: string;
  homeSellTitle: string;
  homeSellText: string;
  homeSellCta: string;
  homeDriveTitle: string;
  homeDriveText: string;
  homeDriveCta: string;
  homeBuyCta: string;
  homeDemo: string;
  homeSignIn: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchClear: string;
  categoryAll: string;
  sortLabel: string;
  sortRecent: string;
  sortPriceAsc: string;
  sortPriceDesc: string;
  regionLabel: string;
  regionAll: string;
  priceMaxLabel: string;
  priceMaxAny: string;
  priceMaxOption: string;
  catalogCountOne: string;
  catalogCountMany: string;
  catalogLoadFailed: string;
  catalogNoMatch: string;
  catalogEmpty: string;
  catalogReset: string;
  productAvailable: string;
  productAnywhere: string;
  notFoundTitle: string;
  notFoundText: string;
  notFoundCta: string;
  login: string;
  farmerTitle: string;
  farmerProducts: string;
  farmerAdd: string;
  farmerOrders: string;
  farmerMoney: string;
  farmerMoneySoon: string;
  farmerHelp: string;
  guideTitle: string;
  guideIntro: string;
  guideSteps: FarmerGuideStep[];
  previous: string;
  next: string;
  finish: string;
  speakStep: string;
  photoSuggestion: string;
  yes: string;
  no: string;
  productName: string;
  category: string;
  price: string;
  quantity: string;
  location: string;
  captureGps: string;
  gpsCaptured: string;
  gpsHint: string;
  gpsUnavailable: string;
  demoWallet: string;
  walletBalance: string;
  walletNoRealTransfer: string;
  paymentPending: string;
  paymentLegacy: string;
  paymentEscrowedDemo: string;
  paymentReleasedDemo: string;
  simulatePayment: string;
  selectProduct: string;
  voiceHint: string;
  voiceReview: string;
  publish: string;
  takePhoto: string;
  photoHint: string;
  loading: string;
  voiceUnavailable: string;
  voiceWolofSoon: string;
  voiceNotHeard: string;
  nameRequired: string;
  confirmPhotoFirst: string;
  publishFailed: string;
  networkOffline: string;
  networkSlow: string;
  retry: string;
  assistantDemoNotice: string;
  assistantSellWhat: string;
  assistantPublishPartial: string;
  spokenName: string;
  spokenQuantity: string;
  spokenPrice: string;
  priceInDerem: string;
  priceHintTitle: string;
  priceHintRange: string;
  priceHintUse: string;
  photoQuestion: string;
  qualityLabel: string;
  quality_bonne: string;
  quality_moyenne: string;
  quality_faible: string;
  maturite_vert: string;
  maturite_mur: string;
  maturite_trop_mur: string;
  defaut_taches: string;
  defaut_meurtrissures: string;
  defaut_moisissure: string;
  defaut_insectes: string;
  defaut_fletri: string;
  defaut_casse: string;
  stopListening: string;
  microphoneUnavailable: string;
  assistantTitle: string;
  assistantHint: string;
  assistantListening: string;
  assistantThinking: string;
  assistantNotUnderstood: string;
  assistantYouSaid: string;
  assistantPublish: string;
  assistantMissing: string;
  assistantStock: string;
  assistantOrders: string;
  assistantAcceptOrder: string;
  assistantRefuseOrder: string;
  assistantMoney: string;
  assistantHelp: string;
  aiDemoNotice: string;
  photoNotRecognized: string;
  aiSessionExpired: string;
  aiRateLimited: string;
  aiUnavailable: string;
  noPendingOrders: string;
  driverMissions: string;
  driverTooManyMissions: string;
  driverPendingTitle: string;
  driverPendingText: string;
  driverRefusedText: string;
  farmerProductHidden: string;
  driverMissionSay: string;
  driverMissionSayNoFee: string;
  driverListen: string;
  listen: string;
  farmerNewOrder: string;
  driverNewMission: string;
  alertsEnable: string;
  alertsEnableHelp: string;
  alertsSoundOff: string;
  farmerOrderHiddenError: string;
  callTeam: string;
  driverCallFarmer: string;
  driverCallBuyer: string;
  driverNoPhone: string;
  driverAccepted: string;
  driverOnTheWay: string;
  driverLoadFailed: string;
  driverSending: string;
  back: string;
  noMessages: string;
  driverAssistantHint: string;
  driverAskAccept: string;
  driverChooseMission: string;
  driverAskPickedUp: string;
  driverAskCode: string;
  driverCodeHeard: string;
  driverNoCurrent: string;
  driverHelp: string;
  driverActionFailed: string;
  driverNoMission: string;
  driverHistoryEmpty: string;
  driverAccept: string;
  driverPickedUp: string;
  driverArrived: string;
  driverCodeTitle: string;
  driverCodeValidate: string;
  driverCodeDelete: string;
  driverCodeInvalid: string;
  driverCodeBlocked: string;
  driverNavigate: string;
  driverPickup: string;
  driverDropoff: string;
  driverTooHeavy: string;
  driverMissionTaken: string;
  driverDelivered: string;
  vehicleChoose: string;
  vehicleCapacity: string;
  vehicleChange: string;
  vehicleMissing: string;
  vehicleTooSmall: string;
  vehicle_tiak_tiak: string;
  vehicle_voiture: string;
  vehicle_camion: string;
  deliveryStatus_disponible: string;
  deliveryStatus_acceptee: string;
  deliveryStatus_en_cours: string;
  deliveryStatus_terminee: string;
  deliveryStatus_annulee: string;
  confirmOrder: string;
  refuseOrder: string;
  refuseOrderQuestion: string;
  orderActionFailed: string;
  simulatedPaymentNotice: string;
  paymentRefundedDemo: string;
  changeStock: string;
  stockSaveFailed: string;
  farmerShortcuts: string;
  decrease: string;
  increase: string;
  available: string;
  soldOut: string;
  navHome: string;
  navAdd: string;
  navMessages: string;
  navCatalog: string;
  navOrders: string;
  navMissions: string;
  navHistory: string;
  signOut: string;
  readScreen: string;
  audioUnavailable: string;
  emptyProducts: string;
}

export const APP_MESSAGES: Record<Locale, AppMessages> = {
  fr: {
    language: "Langue",
    homeHeadline: "Produits frais, en direct des producteurs du Sénégal",
    homeLatest: "Dernières annonces",
    homeSellTitle: "Vous cultivez ?",
    homeSellText: "Mettez vos récoltes en vente avec une photo, ou en parlant.",
    homeSellCta: "Vendre mes récoltes",
    homeDriveTitle: "Vous livrez ?",
    homeDriveText: "Tiak-tiak, voiture ou camion : trouvez des livraisons près de chez vous.",
    homeDriveCta: "Devenir livreur",
    homeBuyCta: "Créer un compte acheteur",
    homeDemo: "Essayer sans compte",
    homeSignIn: "Se connecter",
    searchLabel: "Rechercher",
    searchPlaceholder: "Tomates, oignons, mil…",
    searchClear: "Effacer la recherche",
    categoryAll: "Tout",
    sortLabel: "Trier",
    sortRecent: "Plus récentes",
    sortPriceAsc: "Prix croissant",
    sortPriceDesc: "Prix décroissant",
    regionLabel: "Région",
    regionAll: "Toutes les régions",
    priceMaxLabel: "Prix maximum",
    priceMaxAny: "Prix max",
    priceMaxOption: "{prix} F/kg max",
    catalogCountOne: "{n} annonce",
    catalogCountMany: "{n} annonces",
    catalogLoadFailed: "Les annonces ne se chargent pas. Vérifiez votre connexion.",
    catalogNoMatch: "Aucune annonce ne correspond.",
    catalogEmpty: "Pas encore d’annonce en ligne.",
    catalogReset: "Effacer les filtres",
    productAvailable: "{quantite} kg disponibles",
    productAnywhere: "Sénégal",
    notFoundTitle: "Cette page n’existe pas",
    notFoundText: "Le lien est peut-être incomplet, ou l’annonce a été retirée.",
    notFoundCta: "Retour à l’accueil",
    login: "Connexion / Inscription",
    farmerTitle: "Mon espace agricole",
    farmerProducts: "Mes produits",
    farmerAdd: "Ajouter",
    farmerOrders: "Commandes",
    farmerMoney: "Mon argent",
    farmerMoneySoon: "Paiements bientôt",
    farmerHelp: "Aide et tutoriel",
    guideTitle: "Bien démarrer",
    guideIntro: "Quatre étapes simples pour vendre vos récoltes.",
    guideSteps: [
      { title: "1. Choisissez un produit", description: "Touchez Ajouter, puis choisissez un produit dans la grille ou prenez une photo." },
      { title: "2. Vérifiez les informations", description: "Dites le nom, la quantité en kilos et le prix en francs CFA. Relisez les champs avant de continuer." },
      { title: "3. Publiez votre annonce", description: "Enregistrez le GPS de l’exploitation, vérifiez la commune puis touchez Publier. La position aide à calculer la livraison." },
      { title: "4. Gérez les commandes", description: "Ouvrez Commandes pour voir les demandes et les confirmer." },
    ],
    previous: "Précédent",
    next: "Suivant",
    finish: "Terminer",
    speakStep: "Écouter cette étape",
    photoSuggestion: "Le produit reconnu est-il correct ?",
    yes: "Oui",
    no: "Non",
    productName: "Nom du produit",
    category: "Catégorie",
    price: "Prix (CFA/kg)",
    quantity: "Quantité (kg)",
    location: "Commune",
    captureGps: "Enregistrer la position GPS",
    gpsCaptured: "Position GPS enregistrée",
    gpsHint: "La position sert à calculer les frais de livraison et à guider le livreur.",
    gpsUnavailable: "Position GPS indisponible. Autorisez la localisation et réessayez.",
    demoWallet: "Portefeuille (simulation)",
    walletBalance: "Solde disponible",
    walletNoRealTransfer: "Solde de démonstration — aucun transfert d’argent réel.",
    paymentPending: "Paiement en attente",
    paymentLegacy: "Commande antérieure au portefeuille de démonstration",
    paymentEscrowedDemo: "Paiement simulé placé en séquestre",
    paymentReleasedDemo: "Solde simulé crédité après le code OTP",
    simulatePayment: "Simuler le paiement",
    selectProduct: "Choisissez un produit",
    voiceHint: "Dites le nom, la quantité et le prix, par exemple : « tomates, 200 kilos, 800 francs ».",
    voiceReview: "Vérifiez les informations reconnues avant de publier.",
    publish: "Publier",
    takePhoto: "Prendre une photo",
    photoHint: "La photo peut identifier le produit",
    loading: "Chargement…",
    voiceUnavailable: "Reconnaissance vocale indisponible sur cet appareil.",
    voiceWolofSoon: "La voix en wolof arrive bientôt. Utilisez la photo ou les images de produits.",
    voiceNotHeard: "Je n’ai pas bien entendu. Parlez plus près du téléphone et réessayez.",
    nameRequired: "Choisissez ou dites le produit à vendre.",
    confirmPhotoFirst: "Dites d’abord si le produit reconnu sur la photo est le bon.",
    publishFailed: "La publication n’a pas marché. Vérifiez la connexion et réessayez.",
    networkOffline: "Pas de connexion internet. Réessayez quand le réseau revient.",
    networkSlow: "Le réseau est très lent. Réessayez dans un moment.",
    retry: "Réessayer",
    assistantDemoNotice: "Mode démonstration : l’assistant comprend seulement quelques mots.",
    assistantSellWhat: "Que voulez-vous vendre ? Dites le produit, la quantité et le prix.",
    assistantPublishPartial: "Vendre {nom} ? Il manque {champs}.",
    spokenName: "le produit",
    spokenQuantity: "la quantité",
    spokenPrice: "le prix",
    priceInDerem: "soit {derem} dërëm",
    priceHintTitle: "Prix sur Bana-Bana (90 derniers jours)",
    priceHintRange: "Entre {bas} et {haut} le kilo. Le plus souvent : {mediane}.",
    priceHintUse: "Prendre ce prix",
    photoQuestion: "C’est {nom}. Combien de kilos avez-vous ?",
    qualityLabel: "Vu sur la photo",
    quality_bonne: "Bonne qualité",
    quality_moyenne: "Qualité moyenne",
    quality_faible: "Qualité faible",
    maturite_vert: "Pas encore mûr",
    maturite_mur: "Mûr",
    maturite_trop_mur: "Trop mûr",
    defaut_taches: "Taches",
    defaut_meurtrissures: "Meurtrissures",
    defaut_moisissure: "Moisissure",
    defaut_insectes: "Insectes",
    defaut_fletri: "Flétri",
    defaut_casse: "Abîmé",
    stopListening: "Arrêter l’écoute",
    microphoneUnavailable: "Microphone non accessible. Autorisez le micro et réessayez.",
    assistantTitle: "Parlez à Bana-Bana",
    assistantHint: "Appuyez sur le micro et dites ce que vous voulez faire.",
    assistantListening: "Je vous écoute… Appuyez encore pour terminer.",
    assistantThinking: "Je réfléchis…",
    assistantNotUnderstood: "Je n’ai pas compris. Réessayez ou utilisez les boutons.",
    assistantYouSaid: "Vous avez dit :",
    assistantPublish: "Vendre {nom} : {quantite} kg à {prix} le kilo ?",
    assistantMissing: "Il manque : {champs}. Vous pourrez le compléter.",
    assistantStock: "Ouvrir vos produits pour changer le stock de {nom} ?",
    assistantOrders: "J’ouvre vos commandes.",
    assistantAcceptOrder: "J’ouvre vos commandes. Appuyez sur ✅ pour accepter.",
    assistantRefuseOrder: "J’ouvre vos commandes. Appuyez sur ❌ pour refuser.",
    assistantMoney: "J’ouvre votre argent.",
    assistantHelp: "J’ouvre le guide.",
    aiDemoNotice: "Mode démonstration : le produit n’a pas été reconnu automatiquement. Vérifiez-le.",
    photoNotRecognized: "Produit non reconnu sur la photo. Choisissez-le parmi les images.",
    aiSessionExpired: "Votre session a expiré. Reconnectez-vous.",
    aiRateLimited: "Trop de demandes. Réessayez dans quelques minutes.",
    aiUnavailable: "Service momentanément indisponible. Choisissez le produit vous-même.",
    noPendingOrders: "Aucune commande en attente.",
    driverMissions: "Mes missions",
    driverTooManyMissions: "Terminez d’abord vos missions en cours (3 au plus).",
    driverPendingTitle: "Compte en vérification",
    driverPendingText: "L’équipe Bana-Bana va vous appeler pour vérifier votre identité. Ensuite, vous verrez les missions.",
    driverRefusedText: "Votre compte livreur n’a pas été validé. Appelez l’équipe Bana-Bana.",
    farmerProductHidden: "Masquée par l’équipe : les acheteurs ne la voient plus.",
    driverMissionSay: "{nom} : {poids} kg. Livraison payée {frais}.",
    driverMissionSayNoFee: "{nom} : {poids} kg.",
    driverListen: "Écouter la mission",
    listen: "Écouter",
    farmerNewOrder: "Nouvelle commande ! Acceptez-la ou refusez-la.",
    driverNewMission: "Nouvelle mission disponible.",
    alertsEnable: "Activer les alertes",
    alertsEnableHelp: "Laissez Bana-Bana ouvert pour être prévenu.",
    alertsSoundOff: "Touchez ici pour entendre les alertes",
    farmerOrderHiddenError: "Impossible d’accepter : l’équipe a masqué cette annonce. Appelez l’équipe.",
    callTeam: "Appeler l’équipe",
    driverCallFarmer: "Appeler l’agriculteur",
    driverCallBuyer: "Appeler le client",
    driverNoPhone: "Pas de numéro de téléphone.",
    driverAccepted: "Mission acceptée. Allez au ramassage.",
    driverOnTheWay: "Bonne route ! Allez chez le client.",
    driverLoadFailed: "Les missions ne se chargent pas. Vérifiez la connexion.",
    driverSending: "Envoi…",
    back: "Retour",
    noMessages: "Aucun message.",
    driverAssistantHint: "Appuyez et dites : « j’accepte », « j’ai le colis », « je suis arrivé » ou le code du client.",
    driverAskAccept: "Accepter cette mission ?",
    driverChooseMission: "Choisissez la mission dans la liste.",
    driverAskPickedUp: "Vous avez le colis et vous partez ?",
    driverAskCode: "Tapez ou dites le code du client.",
    driverCodeHeard: "Vérifiez le code, puis appuyez sur Valider.",
    driverNoCurrent: "Vous n’avez pas de mission en route.",
    driverHelp: "Dites « j’accepte » pour prendre une mission, « j’ai le colis » pour partir, « je suis arrivé » chez le client, puis le code.",
    driverActionFailed: "L’action n’a pas marché. Vérifiez la connexion et réessayez.",
    driverNoMission: "Aucune mission pour le moment.",
    driverHistoryEmpty: "Aucune livraison terminée.",
    driverAccept: "Accepter",
    driverPickedUp: "J’ai le colis, je pars",
    driverArrived: "Je suis arrivé",
    driverCodeTitle: "Demandez au client son code à 4 chiffres",
    driverCodeValidate: "Valider la livraison",
    driverCodeDelete: "Effacer",
    driverCodeInvalid: "Code incorrect. Redemandez le code au client.",
    driverCodeBlocked: "Trop d’essais. Le code est bloqué pour un moment.",
    driverNavigate: "Itinéraire",
    driverPickup: "Ramassage",
    driverDropoff: "Livraison",
    driverTooHeavy: "Trop lourd pour votre véhicule",
    driverMissionTaken: "Cette mission n’est plus disponible.",
    driverDelivered: "Livraison terminée. Merci !",
    vehicleChoose: "Quel est votre véhicule ?",
    vehicleCapacity: "Charge maximale",
    vehicleChange: "Changer de véhicule",
    vehicleMissing: "Choisissez d’abord votre véhicule.",
    vehicleTooSmall: "Votre véhicule est trop petit pour cette livraison.",
    vehicle_tiak_tiak: "Tiak-tiak (moto)",
    vehicle_voiture: "Voiture",
    vehicle_camion: "Camion",
    deliveryStatus_disponible: "Disponible",
    deliveryStatus_acceptee: "Acceptée",
    deliveryStatus_en_cours: "En route",
    deliveryStatus_terminee: "Livrée",
    deliveryStatus_annulee: "Annulée",
    confirmOrder: "Accepter",
    refuseOrder: "Refuser",
    refuseOrderQuestion: "Refuser cette commande ? L’acheteur sera remboursé.",
    orderActionFailed: "L’action n’a pas marché. Vérifiez la connexion et réessayez.",
    simulatedPaymentNotice: "Paiement simulé : aucun argent réel",
    paymentRefundedDemo: "Commande refusée : paiement simulé remboursé",
    changeStock: "Changer la quantité",
    stockSaveFailed: "La quantité n’a pas été enregistrée. Réessayez.",
    farmerShortcuts: "Raccourcis",
    decrease: "Diminuer",
    increase: "Augmenter",
    available: "Disponible",
    soldOut: "Épuisé",
    navHome: "Accueil",
    navAdd: "Ajouter",
    navMessages: "Messages",
    navCatalog: "Catalogue",
    navOrders: "Commandes",
    navMissions: "Missions",
    navHistory: "Historique",
    signOut: "Déconnexion",
    readScreen: "Lire le contenu de l’écran",
    audioUnavailable: "Lecture vocale indisponible sur cet appareil.",
    emptyProducts: "Vous n’avez pas encore publié de produit.",
  },
  wo: {
    language: "Làkk",
    homeHeadline: "Ñam yu bees, jóge ci beykat yi ci Senegaal",
    homeLatest: "Yi mujj a ñëw",
    homeSellTitle: "Ndax yaa bey ?",
    homeSellText: "Jaayal sa ngóob ak nataal, walla ci wax.",
    homeSellCta: "Jaay sama ngóob",
    homeDriveTitle: "Ndax yaa yobbu ?",
    homeDriveText: "Tiak-tiak, oto walla kamiyoŋ : gis yobbu yu jege sa kër.",
    homeDriveCta: "Nekk yobbukat",
    homeBuyCta: "Ubbi compte jëndkat",
    homeDemo: "Jéem ko te amul compte",
    homeSignIn: "Dugg",
    searchLabel: "Seet",
    searchPlaceholder: "Tamaate, soble, dugub…",
    searchClear: "Far li nga seet",
    categoryAll: "Lépp",
    sortLabel: "Tëral",
    sortRecent: "Yi mujj",
    sortPriceAsc: "Njëg gu yomb jëkk",
    sortPriceDesc: "Njëg gu jafe jëkk",
    regionLabel: "Diiwaan",
    regionAll: "Diiwaan yépp",
    priceMaxLabel: "Njëg gu ëpp",
    priceMaxAny: "Njëg",
    priceMaxOption: "Ba {prix} F/kg",
    catalogCountOne: "{n} jaay",
    catalogCountMany: "{n} jaay",
    catalogLoadFailed: "Jaay yi duñu indiku. Seetal internet bi.",
    catalogNoMatch: "Amul jaay bu ko méngoo.",
    catalogEmpty: "Amagul jaay.",
    catalogReset: "Far tànn yi",
    productAvailable: "{quantite} kg am na",
    productAnywhere: "Senegaal",
    notFoundTitle: "Xët wii amul",
    notFoundText: "Lien bi matul, walla jaay bi dem na.",
    notFoundCta: "Dellu ci kër gi",
    login: "Dugg / Bind",
    farmerTitle: "Sama kërug mbay",
    farmerProducts: "Sama mbay yi",
    farmerAdd: "Yokk mbay",
    farmerOrders: "Commandes",
    farmerMoney: "Sama xaalis",
    farmerMoneySoon: "Paiement dina ñëw",
    farmerHelp: "Ndimbal ak njàngale",
    guideTitle: "Tambali bu baax",
    guideIntro: "Néew néew la, ngir jaay sa mbay.",
    guideSteps: [
      { title: "1. Tànn mbay", description: "Cuq Yokk mbay, nga tànn ci nataal yi walla nga jël nataal." },
      { title: "2. Seetal xibaar yi", description: "Waxal tur wi, limu kilo yi ak njëg ci CFA. Seetal xibaar yi bala ngay wéy." },
      { title: "3. Yónnee sa jaay", description: "Bind GPS sa tool bi, seetal sa dëkk te cuq Yónnee. GPS bi dafay jariñ ci yónne." },
      { title: "4. Saytu commandes", description: "Ubbil Commandes ngir gis te nangu laaj yi." },
    ],
    previous: "Bi jiitu",
    next: "Wéy",
    finish: "Jeexal",
    speakStep: "Déglu njàngale bi",
    photoSuggestion: "Mbay mi ñu xam, mooy bi nga bëgg?",
    yes: "Waaw",
    no: "Déedéet",
    productName: "Tur mbay",
    category: "Wàll",
    price: "Njëg (CFA/kg)",
    quantity: "Limu kilo yi",
    location: "Dëkk",
    captureGps: "Bind sa GPS",
    gpsCaptured: "GPS bi bind nañu ko",
    gpsHint: "GPS bi dafay jariñ ngir xam njëgu yobbu bi, ak won yobbukat bi yoon wi.",
    gpsUnavailable: "GPS bi amul. Mayal localisation te nga jéemaat.",
    demoWallet: "Portefeuille ci defar",
    walletBalance: "Xaalis bi nekk",
    walletNoRealTransfer: "Xaalis ci defar rekk — amul yónne xaalis dëgg.",
    paymentPending: "Fay gi nekk na ci xaar",
    paymentLegacy: "Commande bu njëkk la, bala portefeuille ci defar",
    paymentEscrowedDemo: "Fay ci defar bi ñu denc nañu ko",
    paymentReleasedDemo: "Xaalis ci defar bi ñu yokk gannaaw code OTP",
    simulatePayment: "Defar fay gi",
    selectProduct: "Tànn mbay",
    voiceHint: "Waxal tur, kilo yi ak njëg. Misaal : tamaate, 200 kilo, 160 dërëm kilo bi.",
    voiceReview: "Seetal xibaar yi bala ngay yónnee.",
    publish: "Yónnee",
    takePhoto: "Jël nataal",
    photoHint: "Nataal bi dina mana xam mbay mi",
    loading: "Dafay yor...",
    voiceUnavailable: "Wax ji mëneesul ci telefon bii.",
    voiceWolofSoon: "Wax ci wolof dina ñëw ci kanam. Jëfandikool nataal bi walla nataali mbay yi.",
    voiceNotHeard: "Dégguma bu baax. Jegeleel telefon bi te waxaat.",
    nameRequired: "Tànnal walla waxal mbay mi ngay jaay.",
    confirmPhotoFirst: "Waxal bala noppi ndax mbay mi ci nataal bi mooy bi.",
    publishFailed: "Yónnee gi antu wul. Seetal internet bi te jéemaat.",
    networkOffline: "Amul internet. Jéemaatal bu rezo bi délloo.",
    networkSlow: "Rezo bi dafa yeex lool. Xaaral tuuti te jéemaat.",
    retry: "Jéemaat",
    assistantDemoNotice: "Mode démonstration : assistant bi xam na ay baat yu néew rekk.",
    assistantSellWhat: "Lan nga bëgg jaay ? Waxal mbay mi, lim bi ak njëg gi.",
    assistantPublishPartial: "Ndax danga bëgg jaay {nom} ? Li des : {champs}.",
    spokenName: "mbay mi",
    spokenQuantity: "lim bi",
    spokenPrice: "njëg gi",
    priceInDerem: "mooy {derem} dërëm",
    priceHintTitle: "Njëg yi ci Bana-Bana (90 fan yu mujj)",
    priceHintRange: "Diggante {bas} ak {haut} kilo bi. Li ëpp : {mediane}.",
    priceHintUse: "Jël njëg gii",
    photoQuestion: "{nom} la. Ñaata kilo nga am ?",
    qualityLabel: "Li ñu gis ci nataal bi",
    quality_bonne: "Baax na",
    quality_moyenne: "Yemb na",
    quality_faible: "Baaxul",
    maturite_vert: "Ñorul",
    maturite_mur: "Ñor na",
    maturite_trop_mur: "Ñor na lool",
    defaut_taches: "Am na ay tomb",
    defaut_meurtrissures: "Am na fu gaañu",
    defaut_moisissure: "Dafa tooy-tooy",
    defaut_insectes: "Am na ay gunóor",
    defaut_fletri: "Lax na",
    defaut_casse: "Yàqu na",
    stopListening: "Taxawal déglu bi",
    microphoneUnavailable: "Mikro bi mënul dox. Mayal ko te jéemaat.",
    assistantTitle: "Waxal ak Bana-Bana",
    assistantHint: "Bësal mikro bi te wax li nga bëgg def.",
    assistantListening: "Maa ngi lay déglu… Bësaatal ngir jeexal.",
    assistantThinking: "Maa ngi xalaat…",
    assistantNotUnderstood: "Dégguma. Jéemaatal walla bësal butoŋ yi.",
    assistantYouSaid: "Li nga wax :",
    assistantPublish: "Jaay {nom} : {quantite} kilo, {prix} kilo bi ?",
    assistantMissing: "Dafa des : {champs}. Dinga ko mëna yokk.",
    assistantStock: "Ubbi sa mbay yi ngir soppi limu {nom} ?",
    assistantOrders: "Maa ngi ubbi sa commande yi.",
    assistantAcceptOrder: "Maa ngi ubbi sa commande yi. Bësal ✅ ngir nangu.",
    assistantRefuseOrder: "Maa ngi ubbi sa commande yi. Bësal ❌ ngir bañ.",
    assistantMoney: "Maa ngi ubbi sa xaalis.",
    assistantHelp: "Maa ngi ubbi ndimbal li.",
    aiDemoNotice: "Mode démonstration la : masin bi xamul mbay mi. Seetal ko.",
    photoNotRecognized: "Xamuñu mbay mi ci nataal bi. Tànnal ko ci nataal yi.",
    aiSessionExpired: "Sa session jeex na. Duggaatal.",
    aiRateLimited: "Laaj yi bari nañu. Jéemaatal ci ay simili.",
    aiUnavailable: "Liggéey bi mënul léegi. Tànnal mbay mi sa bopp.",
    noPendingOrders: "Amul commande bu bees.",
    driverMissions: "Sama liggéey yi",
    driverTooManyMissions: "Jeexal bala noppi sa liggéey yi nekk ci yoon wi (3 rekk).",
    driverPendingTitle: "Ñungi saytu sa compte",
    driverPendingText: "Kurélu Bana-Bana dina la woo ngir saytu ki nga doon. Su ñu noppee, dinga gis liggéey yi.",
    driverRefusedText: "Nanguwuñu sa compte yobbukat. Wool kurélu Bana-Bana.",
    farmerProductHidden: "Kurél bi nëbb na ko : jëndkat yi gisatuñu ko.",
    driverMissionSay: "{nom} : {poids} kilo. Yobbu bi, {frais}.",
    driverMissionSayNoFee: "{nom} : {poids} kilo.",
    driverListen: "Déglu liggéey bi",
    listen: "Déglu",
    farmerNewOrder: "Am nga commande bu bees ! Nangu ko walla bañ ko.",
    driverNewMission: "Am na liggéey bu bees.",
    alertsEnable: "Ubbil yégle yi",
    alertsEnableHelp: "Bayil Bana-Bana mu ubbeeku ngir ñu yégal la.",
    alertsSoundOff: "Laalal fii ngir dégg yégle yi",
    farmerOrderHiddenError: "Mënuloo ko nangu : kurél bi nëbb na yëf bi. Wool kurél bi.",
    callTeam: "Woo kurél bi",
    driverCallFarmer: "Woo beykat bi",
    driverCallBuyer: "Woo kiliyaan bi",
    driverNoPhone: "Amul nimero telefon.",
    driverAccepted: "Nangu nga liggéey bi. Demal fa ñuy jël.",
    driverOnTheWay: "Yàlla na yoon wi neex ! Demal ca kiliyaan ba.",
    driverLoadFailed: "Liggéey yi duñu indiku. Seetal internet bi.",
    driverSending: "Mu ngi yónnee…",
    back: "Dellu",
    noMessages: "Amul bataaxal.",
    driverAssistantHint: "Bësal te wax : « nangu naa », « jël naa njaay mi », « agsi naa » walla code kiliyaan bi.",
    driverAskAccept: "Ndax nangu nga liggéey bii ?",
    driverChooseMission: "Tànnal liggéey bi ci lim bi.",
    driverAskPickedUp: "Ndax jël nga njaay mi te yaa ngi dem ?",
    driverAskCode: "Bindal walla waxal code kiliyaan bi.",
    driverCodeHeard: "Seetal code bi, ba noppi bës ci Dëggal.",
    driverNoCurrent: "Amoo liggéey bu nekk ci yoon wi.",
    driverHelp: "Waxal « nangu naa » ngir jël liggéey, « jël naa njaay mi » ngir dem, « agsi naa » bu nga agsee, te nga wax code bi.",
    driverActionFailed: "Lii antu wul. Seetal internet bi te jéemaat.",
    driverNoMission: "Amul liggéey léegi.",
    driverHistoryEmpty: "Amul yobbu bu jeex.",
    driverAccept: "Nangu",
    driverPickedUp: "Jël naa njaay mi, maa ngi dem",
    driverArrived: "Agsi naa",
    driverCodeTitle: "Laajal kiliyaan bi code bi (4 lim)",
    driverCodeValidate: "Dëggal yobbu bi",
    driverCodeDelete: "Far",
    driverCodeInvalid: "Code bi baaxul. Laajaatal kiliyaan bi.",
    driverCodeBlocked: "Jéem nga lu bari. Code bi tëju na ab diir.",
    driverNavigate: "Yoon wi",
    driverPickup: "Fu ñuy jël",
    driverDropoff: "Fu ñuy yobbu",
    driverTooHeavy: "Dafa diis lool ci sa oto",
    driverMissionTaken: "Liggéey bii amatul.",
    driverDelivered: "Yobbu bi jeex na. Jërëjëf !",
    vehicleChoose: "Ban oto nga am ?",
    vehicleCapacity: "Ñaata kilo la mën a yenu",
    vehicleChange: "Soppi oto bi",
    vehicleMissing: "Tànnal bala noppi sa oto.",
    vehicleTooSmall: "Sa oto bi dafa tuuti ci yobbu bii.",
    vehicle_tiak_tiak: "Tiak-tiak",
    vehicle_voiture: "Oto",
    vehicle_camion: "Kamiyoŋ",
    deliveryStatus_disponible: "Am na",
    deliveryStatus_acceptee: "Nangu nañu ko",
    deliveryStatus_en_cours: "Ci yoon wi",
    deliveryStatus_terminee: "Yobbu nañu ko",
    deliveryStatus_annulee: "Neenal nañu ko",
    confirmOrder: "Nangu",
    refuseOrder: "Bañ",
    refuseOrderQuestion: "Ndax danga bëgg bañ commande bii ? Dinañu delloo jëndkat bi xaalisam.",
    orderActionFailed: "Lii antu wul. Seetal internet bi te jéemaat.",
    simulatedPaymentNotice: "Fey bu roy-roy la : amul xaalis bu dëgg",
    paymentRefundedDemo: "Commande bi ñu bañ : xaalis bu roy-roy bi dellu na",
    changeStock: "Soppi lim bi",
    stockSaveFailed: "Lim bi duggul. Jéemaatal.",
    farmerShortcuts: "Yoon yu gaaw",
    decrease: "Wàññi",
    increase: "Yokk",
    available: "Am na",
    soldOut: "Jeex na",
    navHome: "Kër",
    navAdd: "Yokk",
    navMessages: "Bataaxal",
    navCatalog: "Mbay yi",
    navOrders: "Commandes",
    navMissions: "Yónne yi",
    navHistory: "Liggéey yi",
    signOut: "Génn",
    readScreen: "Déglu li ci écran bi",
    audioUnavailable: "Lecteur bii mëneesul ci telefon bii.",
    emptyProducts: "Amul mbay bu ñu yónnee ba léegi.",
  },
};

/** Remplace les {repères} d'un texte traduit. */
export function fillMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  );
}

/** Prix lisible : en wolof, on ajoute l'équivalent en dërëm (1 dërëm = 5 francs CFA). */
export function formatPriceCfa(value: number, locale: Locale): string {
  const cfa = `${Math.round(value).toLocaleString("fr-FR")} F`;
  if (locale !== "wo") return cfa;
  const derem = value / 5;
  return Number.isInteger(derem) ? `${cfa} (${derem.toLocaleString("fr-FR")} dërëm)` : cfa;
}

export function getAppMessages(locale: Locale) {
  return APP_MESSAGES[locale];
}

export const WOLOF_TRANSLATIONS_REQUIRE_NATIVE_REVIEW = true;

export const WOLOF = {
  welcome: "Dalal jàmm",
  takePhoto: "Jël nataal",
  publish: "Yónnee",
  price: "Njëg (CFA/kg)",
  quantity: "Quantité (kg)",
  location: "Commune",
  confirm: "Dëggël",
  cancel: "Neenal",
  myProducts: "Sama mbay",
  newProduct: "Mbay bu bees",
  myOrders: "Sama commandes",
  money: "Sama xaalis",
  moneySoon: "Paiements bientôt",
  help: "Ndimbal",
  noPendingOrders: "Amul commande bu bees — Aucune commande en attente",
  selectProduct: "Tànnal mbay — Choisir un produit",
  photoSuggestion: "Mbay bii la? — C’est le bon produit ?",
  yes: "Waaw — Oui",
  no: "Déedéet — Non",
  decrease: "Diminuer",
  increase: "Augmenter",
  voiceUnavailable: "Reconnaissance vocale indisponible sur cet appareil",
  audioUnavailable: "Lecture vocale indisponible sur cet appareil",
  voiceReview: "Vérifiez les champs remplis",
  available: "Am na",
  soldOut: "Jeex na",
  messages: "Bataaxal",
  home: "Kër",
  loading: "Dafay yor...",
  success: "Baax na!",
  error: "Am na njumte",
  speak: "Wax",
  listening: "Dafay déglu...",
  productName: "Tur mbay",
  category: "Wàll",
  photoHint: "Jël nataal mbay bi",
  voiceConfirm: "Waxal walla bind ngir dëggël",
  logout: "Génn",
} as const;

export const FR = {
  catalog: "Catalogue",
  filters: "Filtres",
  order: "Commander",
  myOrders: "Mes commandes",
  rate: "Noter le vendeur",
  delivery: "Livraisons",
  availableMissions: "Missions disponibles",
  myDeliveries: "Mes livraisons",
  accept: "Accepter",
  start: "Démarrer",
  complete: "Terminer",
  deliveryCode: "Code de livraison",
  deliveryCodeHint: "À communiquer au livreur pour confirmer la livraison.",
  enterDeliveryCode: "Saisissez le code à 4 chiffres de l’acheteur",
  deliveryCodeInvalid: "Code incorrect. Vérifiez le code auprès de l’acheteur.",
  deliveryCodeBlocked: "Trop d’essais. Le code est temporairement bloqué.",
  history: "Historique",
  messages: "Messages",
  login: "Connexion",
  register: "Inscription",
  email: "Email",
  password: "Mot de passe",
  name: "Nom complet",
  phone: "Téléphone",
  phoneHelp: "Numéro sénégalais : l’équipe, le livreur et le paiement l’utilisent.",
  phoneInvalid: "Numéro sénégalais attendu, par exemple 77 123 45 67.",
  registerFailed: "Inscription impossible. Vérifiez le numéro de téléphone puis réessayez.",
  buyerOrderAlert: {
    confirmee: "{produit} : commande confirmée par le vendeur.",
    en_livraison: "{produit} : le livreur est en route.",
    livree: "{produit} : commande livrée.",
    annulee: "{produit} : commande annulée.",
  } as Record<string, string>,
  seeMyOrders: "Voir mes commandes",
  close: "Fermer",
  commune: "Commune",
  allCategories: "Toutes catégories",
  allRegions: "Toutes régions",
  priceRange: "Prix max (CFA/kg)",
  seller: "Vendeur",
  stock: "Stock",
  confirmOrder: "Confirmer la commande",
  deliveryAddress: "Adresse de livraison",
  notes: "Notes",
  pending: "En attente",
  confirmed: "Confirmée",
  inDelivery: "En livraison",
  delivered: "Livrée",
  cancelled: "Annulée",
  noOrders: "Aucune commande pour l’instant.",
  browseProducts: "Voir les produits",
  ordersLoadFailed: "Chargement impossible. Vérifiez la connexion puis réessayez.",
  retry: "Réessayer",
  orderSeller: "Vendeur",
  orderProducts: "Produits",
  orderDelivery: "Livraison",
  orderPendingDelay: "Le vendeur a 48 h pour confirmer ; sinon la commande est annulée et remboursée.",
  orderConfirmedDelay: "Si aucun livreur ne la prend sous 72 h, elle est annulée et remboursée.",
  cancelOrder: "Annuler la commande",
  cancelOrderConfirm: "Oui, annuler",
  keepOrder: "Garder",
  cancelOrderQuestion: "Annuler cette commande ? Le paiement vous est rendu.",
  orderCancelled: "Commande annulée.",
  notCancellable: "Le vendeur a déjà confirmé : la commande ne peut plus être annulée.",
  reportIssue: "Signaler un problème",
  issueReasonLabel: "Quel problème ?",
  issueReasons: { qualite: "Qualité", quantite: "Quantité", autre: "Autre" } as Record<string, string>,
  issueDescription: "Précisez (facultatif)",
  issueSend: "Envoyer",
  issueSent: "Problème signalé. L’équipe Bana-Bana vous appelle.",
  issueOpen: "Problème signalé : l’équipe Bana-Bana vous appelle.",
  issueResolved: "Problème traité",
  issueWindow: "Possible pendant 72 h après la livraison.",
  issueTooLate: "Le délai de 72 h après la livraison est dépassé.",
  issueAlready: "Un problème est déjà signalé pour cette commande.",
  actionFailed: "L’action a échoué. Réessayez.",
} as const;

/**
 * Titres et descriptions des pages pour les moteurs de recherche et les aperçus de partage (français seulement :
 * ces balises sont lues avant que la langue de l'utilisateur soit connue). Titre ≈ 60 caractères, description ≈ 155.
 */
export const PAGE_META = {
  home: {
    title: "Bana-Bana — Produits frais des producteurs du Sénégal",
    description:
      "Achetez tomates, oignons, mil et autres récoltes directement aux producteurs du Sénégal. Vente par photo ou à la voix, livraison en tiak-tiak, voiture ou camion.",
  },
  login: {
    title: "Connexion",
    description: "Connectez-vous à Bana-Bana pour vendre vos récoltes, commander des produits frais ou livrer près de chez vous.",
  },
  register: {
    title: "Inscription",
    description:
      "Créez votre compte Bana-Bana : agriculteur, acheteur (particulier, restaurant, commerçant) ou livreur, en quelques minutes.",
  },
  demo: {
    title: "Essayer sans compte",
    description: "Découvrez Bana-Bana sans créer de compte : l'espace agriculteur, acheteur et livreur en démonstration.",
  },
  offline: { title: "Hors connexion" },
  acheteur: { title: "Espace acheteur" },
  agriculteur: { title: "Espace agriculteur" },
  livreur: { title: "Espace livreur" },
  shareImageAlt: "Bana-Bana : produits frais, en direct des producteurs du Sénégal",
} as const;
