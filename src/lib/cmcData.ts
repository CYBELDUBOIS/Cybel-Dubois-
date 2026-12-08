export const WHATSAPP_BUSINESS_NUMBER = '242053120342';
export const WHATSAPP_DISPLAY = '+242 05 312 03 42';

export type PublicPageId =
  | 'accueil'
  | 'a-propos'
  | 'vision-mission'
  | 'banque-finance'
  | 'financement-assurance'
  | 'ristourne'
  | 'formation-academie'
  | 'economie-numerique'
  | 'expertise-services'
  | 'partenaires'
  | 'actualites'
  | 'contact'
  | 'recrutement'
  | 'connexion'
  | 'inscription';

export const PUBLIC_PAGES_META: Array<{ id: PublicPageId; label: string; group: 'institution' | 'departements' | 'infos' | 'compte' }> = [
  { id: 'accueil', label: 'Accueil', group: 'institution' },
  { id: 'a-propos', label: 'À propos de CMC', group: 'institution' },
  { id: 'vision-mission', label: 'Notre vision & mission', group: 'institution' },
  { id: 'banque-finance', label: 'CMC Banque & Finance', group: 'departements' },
  { id: 'financement-assurance', label: 'CMC Financement & Assurance', group: 'departements' },
  { id: 'ristourne', label: 'CMC Ristourne', group: 'departements' },
  { id: 'formation-academie', label: 'CMC Formation & Académie', group: 'departements' },
  { id: 'economie-numerique', label: 'CMC Économie Numérique', group: 'departements' },
  { id: 'expertise-services', label: 'CMC Expertise & Services', group: 'departements' },
  { id: 'partenaires', label: 'Nos partenaires', group: 'infos' },
  { id: 'actualites', label: 'Actualités', group: 'infos' },
  { id: 'contact', label: 'Contact', group: 'infos' },
  { id: 'recrutement', label: 'Recrutement', group: 'infos' },
  { id: 'connexion', label: 'Connexion', group: 'compte' },
  { id: 'inscription', label: 'Inscription', group: 'compte' },
];

export interface DepartmentSpec {
  code: string;
  pageId: PublicPageId;
  index: string;
  name: string;
  tagline: string;
  services: string[];
  ctaLabel: string;
  image?: string;
}

export const CMC_DEPARTMENTS: DepartmentSpec[] = [
  {
    code: 'BANQUE_FINANCE',
    pageId: 'banque-finance',
    index: '01',
    name: 'CMC Banque & Finance',
    tagline: 'Conseil stratégique, éducation financière et accompagnement bancaire des particuliers et entreprises.',
    services: [
      'Conseil en produits bancaires',
      'Éducation financière',
      'Gestion budgétaire',
      'Épargne structurée',
      'Analyse financière',
      'Accompagnement bancaire',
      'Acquisition de clients pour les banques partenaires',
      'Intermédiation commerciale autorisée',
      'Conseil en trésorerie',
      'Gestion financière des entreprises',
    ],
    ctaLabel: 'Demander un conseil financier',
  },
  {
    code: 'FINANCEMENT_ASSURANCE',
    pageId: 'financement-assurance',
    index: '02',
    name: 'CMC Financement & Assurance',
    tagline: 'Montage de dossiers bancables, études de rentabilité et orientation vers nos partenaires agréés.',
    services: [
      'Accompagnement des entrepreneurs',
      'Montage de dossiers de financement',
      'Élaboration de business plans',
      'Études de rentabilité',
      'Orientation vers les crédits',
      'Mise en relation avec les banques',
      'Présentation des produits d’assurance',
      'Partenariats avec les établissements autorisés',
    ],
    ctaLabel: 'Monter mon dossier',
  },
  {
    code: 'RISTOURNE',
    pageId: 'ristourne',
    index: '03',
    name: 'CMC Ristourne',
    tagline: 'Gestion centralisée et transparente des groupes de ristourne à comptabilité analytique strictement isolée.',
    services: [
      'Groupes illimités à comptabilité indépendante',
      'Identifiants uniques participants & calendriers',
      'Paiements manuels, MTN Mobile Money & Airtel Money',
      'Détection automatique des doublons & double validation',
      'Calcul transparent des frais de gestion et pénalités',
      'Programmation des distributions & confirmation bénéficiaire',
      'Reçus PDF automatiques & exports Excel',
      'Rapports quotidiens, hebdomadaires et mensuels',
    ],
    ctaLabel: 'Rejoindre une ristourne',
    image: '/src/assets/images/dept_ristourne_community_1796729786196.jpg',
  },
  {
    code: 'FORMATION_ACADEMIE',
    pageId: 'formation-academie',
    index: '04',
    name: 'CMC Formation & Académie',
    tagline: 'Plateforme e-learning professionnelle : cours vidéo, supports PDF, quiz et attestations certifiantes.',
    services: [
      'Banque (Métiers, Caisse, Risques & Conformité)',
      'Finance (Comptabilité OHADA, Trésorerie, Fiscalité)',
      'Entrepreneuriat (Business plan, Closing, Négociation)',
      'Économie Numérique (IA, ChatGPT, Web, E-commerce, Cybersécurité)',
      'Formations Professionnelles (Assistant comptable, Conseiller clientèle, RH)',
    ],
    ctaLabel: 'Explorer le catalogue',
    image: '/src/assets/images/dept_academy_learning_1796729786667.jpg',
  },
  {
    code: 'ECONOMIE_NUMERIQUE',
    pageId: 'economie-numerique',
    index: '05',
    name: 'CMC Économie Numérique',
    tagline: 'Digitalisation des PME congolaises : sites web, applications, e-commerce, automatisation et IA.',
    services: [
      'Création de sites internet professionnels',
      'Développement d’applications web & mobiles',
      'Création de boutiques en ligne',
      'Marketing digital & Community management',
      'Automatisation des entreprises',
      'Solutions d’intelligence artificielle',
      'Digitalisation des PME',
      'Accompagnement numérique & Assistance technique',
    ],
    ctaLabel: 'Demander un devis numérique',
    image: '/src/assets/images/dept_digital_economy_1796729786475.jpg',
  },
  {
    code: 'EXPERTISE_SERVICES',
    pageId: 'expertise-services',
    index: '06',
    name: 'CMC Expertise & Services',
    tagline: 'Études économiques, organisation commerciale et accompagnement opérationnel sur tout le territoire.',
    services: [
      'Études de marché',
      'Études économiques',
      'Business plans stratégiques',
      'Études de rentabilité',
      'Conseil en gestion',
      'Accompagnement entrepreneurial',
      'Assistance administrative',
      'Organisation commerciale',
      'Conseil en développement économique',
      'Digitalisation des entreprises',
    ],
    ctaLabel: 'Demander une prestation',
  },
];

export const ACADEMY_CATEGORIES: Array<{
  key: 'BANQUE' | 'FINANCE' | 'ENTREPRENEURIAT' | 'ECONOMIE_NUMERIQUE' | 'FORMATION_PRO';
  label: string;
  topics: string[];
}> = [
  {
    key: 'BANQUE',
    label: 'A. Banque',
    topics: [
      'Métiers de la banque',
      'Opérations de caisse',
      'Gestion des comptes',
      'Relation clientèle',
      'Moyens de paiement',
      'Analyse des crédits',
      'Risques bancaires',
      'Conformité bancaire',
    ],
  },
  {
    key: 'FINANCE',
    label: 'B. Finance',
    topics: [
      'Comptabilité générale',
      'Comptabilité analytique',
      'Analyse financière',
      'Gestion financière',
      'Gestion de trésorerie',
      'Finance d’entreprise',
      'Fiscalité',
      'Contrôle de gestion',
    ],
  },
  {
    key: 'ENTREPRENEURIAT',
    label: 'C. Entrepreneuriat',
    topics: [
      'Création d’entreprise',
      'Business plan',
      'Gestion des PME',
      'Marketing et vente',
      'Closing commercial',
      'Négociation',
      'Gestion de projet',
      'Management',
    ],
  },
  {
    key: 'ECONOMIE_NUMERIQUE',
    label: 'D. Économie Numérique',
    topics: [
      'Intelligence artificielle',
      'Utilisation de ChatGPT',
      'Création de sites web',
      'Création d’applications',
      'Marketing digital',
      'Community management',
      'E-commerce',
      'Automatisation',
      'Cybersécurité',
      'Bureautique',
    ],
  },
  {
    key: 'FORMATION_PRO',
    label: 'E. Formations Professionnelles',
    topics: [
      'Assistant comptable',
      'Gestionnaire de caisse',
      'Assistant administratif',
      'Agent commercial',
      'Conseiller clientèle',
      'Secrétariat bureautique',
      'Gestionnaire de projet',
      'Ressources humaines',
    ],
  },
];

export const CRM_STAGES = [
  'Nouveau prospect',
  'Prospect contacté',
  'Prospect qualifié',
  'Rendez-vous programmé',
  'Offre présentée',
  'Négociation',
  'Contrat conclu',
  'Prospect perdu',
] as const;

export function formatFCFA(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `${Math.round(num).toLocaleString('fr-FR')} FCFA`;
}

export const DEFAULT_SITE_SLUG = 'caisse-mutuelle-conseil';

export interface SiteBrandingConfig {
  institution_name: string;
  site_slug: string;
  custom_domain: string;
  whatsapp_business: string;
}

let activeSiteBranding: SiteBrandingConfig = {
  institution_name: 'Caisse Mutuelle Conseil',
  site_slug: DEFAULT_SITE_SLUG,
  custom_domain: '',
  whatsapp_business: '+242053120342',
};

export function setActiveSiteBranding(cfg: Partial<SiteBrandingConfig>) {
  activeSiteBranding = {
    ...activeSiteBranding,
    ...cfg,
    site_slug: slugifyInstitution(cfg.site_slug || activeSiteBranding.site_slug) || DEFAULT_SITE_SLUG,
  };
}

export function getActiveSiteBranding(): SiteBrandingConfig {
  return activeSiteBranding;
}

export function slugifyInstitution(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function parsePageFromLocation(): PublicPageId {
  if (typeof window === 'undefined') return 'accueil';
  const validIds = new Set(PUBLIC_PAGES_META.map((p) => p.id));
  const queryParam = new URLSearchParams(window.location.search).get('page');
  if (queryParam && validIds.has(queryParam as PublicPageId)) {
    return queryParam as PublicPageId;
  }
  const segments = window.location.pathname.split('/').filter(Boolean);
  if (segments.length >= 2) {
    const candidate = segments[segments.length - 1] as PublicPageId;
    if (validIds.has(candidate)) return candidate;
  } else if (segments.length === 1 && validIds.has(segments[0] as PublicPageId)) {
    return segments[0] as PublicPageId;
  }
  return 'accueil';
}

export function buildShareUrl(
  page?: PublicPageId,
  extra?: Record<string, string>,
  overrideSlug?: string
): string {
  if (typeof window === 'undefined') return `https://cmc-congo.cg/${DEFAULT_SITE_SLUG}`;
  const slug = slugifyInstitution(overrideSlug || activeSiteBranding.site_slug) || DEFAULT_SITE_SLUG;
  const customDomain = activeSiteBranding.custom_domain?.trim().replace(/\/+$/, '');
  const baseOrigin =
    customDomain && (customDomain.startsWith('https://') || customDomain.startsWith('http://'))
      ? customDomain
      : window.location.origin;

  const pagePath = page && page !== 'accueil' ? `/${slug}/${page}` : `/${slug}`;
  const url = new URL(baseOrigin + pagePath);
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => {
      if (v) url.searchParams.set(k, v);
    });
  }
  return url.toString();
}

export function buildWhatsAppUrl(message: string): string {
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${WHATSAPP_BUSINESS_NUMBER}?text=${encoded}`;
}

export function exportCsvExcel(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
