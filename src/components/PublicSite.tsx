import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { CMCLogo, ShareButton } from './CMCBrand.tsx';
import { PWAInstallButton } from './PWAInstallAndStatus.tsx';
import {
  ACADEMY_CATEGORIES,
  buildWhatsAppUrl,
  CMC_DEPARTMENTS,
  formatFCFA,
  PUBLIC_PAGES_META,
  WHATSAPP_DISPLAY,
  type PublicPageId,
} from '../lib/cmcData.ts';
import { apiRequest, type CMCUser } from '../lib/api.ts';

export interface PublicOverviewData {
  departments: Array<{ code: string; name: string; short_name: string; description: string }>;
  partners: Array<{ id: number; name: string; sector: string; city: string; partnership_scope: string }>;
  news: Array<{ id: number; title: string; category: string; published_date: string; summary: string; body: string }>;
  jobs: Array<{ id: number; title: string; department_code: string; location: string; contract_type: string; summary: string }>;
  courses: Array<{
    id: number;
    code: string;
    title: string;
    category: string;
    instructor_name: string;
    price_fcfa: number;
    duration_hours: number;
    level: string;
    summary: string;
  }>;
  groups: Array<{
    id: number;
    code: string;
    name: string;
    description: string;
    contribution_amount: number;
    frequency: string;
    duration_months: number;
    management_fee_pct: number;
  }>;
  siteSettings?: {
    institution_name: string;
    site_slug: string;
    custom_domain: string;
    whatsapp_business: string;
  };
}

interface PublicSiteProps {
  page: PublicPageId;
  onNavigate: (page: PublicPageId) => void;
  overview: PublicOverviewData | null;
  bootstrapStatus: { hasDirectionAdmin: boolean; passcodeConfigured: boolean } | null;
  currentUser: CMCUser | null;
  onAuthSuccess: (token: string, user: CMCUser) => void;
  onEnterWorkspace: () => void;
  onRefreshPublic: () => void;
}

export const PublicSite: React.FC<PublicSiteProps> = ({
  page,
  onNavigate,
  overview,
  bootstrapStatus,
  currentUser,
  onAuthSuccess,
  onEnterWorkspace,
  onRefreshPublic,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [serviceSuccess, setServiceSuccess] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [submittingService, setSubmittingService] = useState(false);

  // Auth form states
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Register states
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regType, setRegType] = useState<'client' | 'participant'>('client');
  const [regConsent, setRegConsent] = useState(false);

  // Production admin bootstrap states
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');

  // Job application state
  const [jobSuccess, setJobSuccess] = useState<string | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);

  // Academy category filter
  const [academyFilter, setAcademyFilter] = useState<string>('ALL');

  const handleServiceSubmit = async (e: React.FormEvent<HTMLFormElement>, defaultDept: string) => {
    e.preventDefault();
    setServiceError(null);
    setServiceSuccess(null);
    setSubmittingService(true);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ requestCode: string }>('/api/public/service-request', {
        method: 'POST',
        body: JSON.stringify({
          requesterName: fd.get('requesterName'),
          requesterPhone: fd.get('requesterPhone'),
          requesterEmail: fd.get('requesterEmail'),
          company: fd.get('company'),
          departmentCode: fd.get('departmentCode') || defaultDept,
          serviceType: fd.get('serviceType'),
          budgetEstimate: fd.get('budgetEstimate'),
          details: fd.get('details'),
        }),
      });
      setServiceSuccess(`Demande enregistrée (${res.requestCode}). Un conseiller CMC vous contactera rapidement.`);
      e.currentTarget.reset();
      onRefreshPublic();
    } catch (err: unknown) {
      setServiceError(err instanceof Error ? err.message : 'Erreur lors de l’envoi.');
    } finally {
      setSubmittingService(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CMCUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAuthSuccess(res.token, res.user);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Échec de connexion.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CMCUser }>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({
          fullName: adminName,
          email: adminEmail,
          phone: adminPhone,
          password: adminPassword,
          passcode: adminPasscode,
        }),
      });
      onAuthSuccess(res.token, res.user);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Erreur d’initialisation.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!regConsent) {
      setAuthError('Veuillez cocher la case de consentement pour finaliser votre inscription.');
      return;
    }
    if (regPassword.length < 6) {
      setAuthError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CMCUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: regName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim(),
          password: regPassword,
          accountType: regType,
          consentAccepted: regConsent,
        }),
      });
      onAuthSuccess(res.token, res.user);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Erreur d’inscription.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleJobSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setJobError(null);
    setJobSuccess(null);
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest('/api/public/job-application', {
        method: 'POST',
        body: JSON.stringify({
          offerId: fd.get('offerId') || null,
          fullName: fd.get('fullName'),
          phone: fd.get('phone'),
          email: fd.get('email'),
          city: fd.get('city'),
          motivation: fd.get('motivation'),
        }),
      });
      setJobSuccess('Votre candidature a bien été transmise à la Direction Générale CMC.');
      e.currentTarget.reset();
    } catch (err: unknown) {
      setJobError(err instanceof Error ? err.message : 'Erreur lors de la candidature.');
    }
  };

  const activeDept = CMC_DEPARTMENTS.find((d) => d.pageId === page);

  const renderServiceForm = (defaultDept: string, defaultTitle: string) => (
    <form
      onSubmit={(e) => handleServiceSubmit(e, defaultDept)}
      className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
    >
      <div>
        <h3 className="text-lg font-semibold text-[#0F2547]">{defaultTitle}</h3>
        <p className="mt-1 text-xs text-slate-500">
          Réponse sous 24h ouvrées · Dossier enregistré automatiquement dans votre suivi CMC
        </p>
      </div>

      {serviceSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-[#15803D] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{serviceSuccess}</span>
        </div>
      )}
      {serviceError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{serviceError}</div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Nom complet *</label>
          <input
            name="requesterName"
            required
            placeholder="Ex: Jean-Paul Okemba"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone / WhatsApp *</label>
          <input
            name="requesterPhone"
            required
            placeholder="+242 06 ..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
          <input
            name="requesterEmail"
            type="email"
            placeholder="contact@entreprise.cg"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Entreprise / Organisation</label>
          <input
            name="company"
            placeholder="Optionnel"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Objet / Prestation souhaitée *</label>
          <input
            name="serviceType"
            required
            defaultValue={
              defaultDept === 'ECONOMIE_NUMERIQUE'
                ? 'Création site web / application ou digitalisation'
                : defaultDept === 'EXPERTISE_SERVICES'
                ? 'Étude de marché / Business plan / Conseil'
                : 'Accompagnement financier et bancaire'
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Budget estimatif (FCFA)</label>
          <input
            name="budgetEstimate"
            placeholder="Ex: 500 000 FCFA"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">Description détaillée du besoin *</label>
        <textarea
          name="details"
          required
          rows={3}
          placeholder="Précisez votre activité, ville (Brazzaville, Pointe-Noire, etc.) et vos objectifs..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="submit"
          disabled={submittingService}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2547] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1a3668] disabled:opacity-60 min-h-[44px]"
        >
          <span>{submittingService ? 'Envoi en cours...' : 'Soumettre la demande'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <a
          href={buildWhatsAppUrl(`Bonjour CMC, je souhaite un devis / accompagnement (${defaultDept}).`)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#15803D] hover:underline min-h-[44px]"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Échanger directement sur WhatsApp ({WHATSAPP_DISPLAY})</span>
        </a>
      </div>
    </form>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('accueil')}
            className="text-left focus-visible:outline-2 focus-visible:outline-[#0F2547] rounded"
          >
            <CMCLogo />
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => onNavigate('accueil')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0F2547] transition-colors ${page === 'accueil' ? 'text-[#0F2547] font-semibold underline underline-offset-4' : ''}`}
            >
              Accueil
            </button>
            <button
              type="button"
              onClick={() => onNavigate('a-propos')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0F2547] transition-colors ${page === 'a-propos' ? 'text-[#0F2547] font-semibold underline underline-offset-4' : ''}`}
            >
              À propos
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ristourne')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0F2547] transition-colors ${page === 'ristourne' ? 'text-[#0F2547] font-semibold underline underline-offset-4' : ''}`}
            >
              Ristourne
            </button>
            <button
              type="button"
              onClick={() => onNavigate('formation-academie')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0F2547] transition-colors ${page === 'formation-academie' ? 'text-[#0F2547] font-semibold underline underline-offset-4' : ''}`}
            >
              Académie
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className={`whitespace-nowrap shrink-0 hover:text-[#0F2547] transition-colors ${page === 'contact' ? 'text-[#0F2547] font-semibold underline underline-offset-4' : ''}`}
            >
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white hover:bg-[#1a3668] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Mon Espace ({currentUser.role})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('connexion')}
                className="rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white hover:bg-[#1a3668] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Espace Connexion
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-[#0F2547] min-w-[44px] min-h-[44px] flex items-center justify-center"
              aria-label="Menu des pages"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Utility Strip (Below Header — All-15-Pages Quick Nav, Share & WhatsApp Business, PWA Install) */}
      <div className="bg-[#0F2547] text-slate-100 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span className="font-semibold text-[#C89B3C]">CAISSE MUTUELLE CONSEIL</span>
            <span aria-hidden="true">·</span>
            <span>République du Congo (Congo-Brazzaville)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Accès rapide aux 15 pages CMC"
              value={page}
              onChange={(e) => onNavigate(e.target.value as PublicPageId)}
              className="rounded-lg bg-slate-900/80 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#C89B3C] min-h-[38px]"
            >
              {PUBLIC_PAGES_META.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <ShareButton
              title={PUBLIC_PAGES_META.find((p) => p.id === page)?.label || 'Caisse Mutuelle Conseil'}
              page={page}
              label={`WhatsApp ${WHATSAPP_DISPLAY}`}
              variant="whatsapp"
            />
            <PWAInstallButton compact />
          </div>
        </div>
      </div>

      {/* Mobile / Full 15-Page Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-4">
          <p className="text-xs font-semibold text-slate-500 mb-2">Toutes les pages CMC (15)</p>
          <div className="grid grid-cols-2 gap-2">
            {PUBLIC_PAGES_META.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onNavigate(p.id);
                  setMobileMenuOpen(false);
                }}
                className={`text-left px-3 py-2.5 rounded-lg text-xs font-medium min-h-[44px] border ${
                  page === p.id
                    ? 'bg-[#0F2547] text-white border-[#0F2547]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MAIN CONTENT VIEWPORT */}
      <main className="flex-1">
        {/* 1. ACCUEIL */}
        {page === 'accueil' && (
          <>
            <section className="bg-white border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-xs font-semibold text-[#15803D] tracking-wide">
                    Caisse Mutuelle Conseil · République du Congo
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#0F2547] leading-[1.12] text-balance">
                    Conseil, Closing et Solutions Financières pour l’économie congolaise.
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    Six départements intégrés sous une direction centrale unifiée : ingénierie financière, montage de dossiers, gestion transparente des ristournes, académie professionnelle et digitalisation des PME.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onNavigate('expertise-services')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0F2547] px-5 py-3 text-sm font-medium text-white hover:bg-[#1a3668] transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      <span>Demander un accompagnement</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('formation-academie')}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-[#0F2547] hover:bg-slate-50 transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      <span>S’inscrire à une formation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('ristourne')}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#15803D] bg-emerald-50/60 px-4 py-3 text-sm font-medium text-[#15803D] hover:bg-emerald-100/70 transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      <span>Rejoindre une ristourne</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative">
                    <img
                      src="/src/assets/images/hero_cmc_brazzaville_1796729786992.jpg"
                      alt="Siège Caisse Mutuelle Conseil à Brazzaville"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F2547]/90 via-[#0F2547]/50 to-transparent p-5 text-white">
                      <p className="text-xs font-medium text-[#C89B3C]">CONSEIL – CLOSING – SOLUTIONS FINANCIÈRES</p>
                      <p className="text-sm font-medium mt-0.5">
                        Brazzaville · Pointe-Noire · Couverture nationale & expansion internationale
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Full-width 4-column summary strip below hero split */}
              <div className="border-t border-slate-200 bg-slate-50">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
                  <div>
                    <p className="font-mono-num text-2xl font-bold text-[#0F2547]">6 Départements</p>
                    <p className="text-xs text-slate-600 mt-1">Pilotés par une direction centrale unique</p>
                  </div>
                  <div>
                    <p className="font-mono-num text-2xl font-bold text-[#15803D]">100% Cloisonné</p>
                    <p className="text-xs text-slate-600 mt-1">Comptabilité isolée par groupe de ristourne</p>
                  </div>
                  <div>
                    <p className="font-mono-num text-2xl font-bold text-[#0F2547]">5 Filières</p>
                    <p className="text-xs text-slate-600 mt-1">Académie e-learning certifiante & supports PDF</p>
                  </div>
                  <div>
                    <p className="font-mono-num text-2xl font-bold text-[#0F2547]">{WHATSAPP_DISPLAY}</p>
                    <p className="text-xs text-slate-600 mt-1">Guichet WhatsApp Business connecté</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Six Departments Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#0F2547] text-balance">
                    Nos six départements spécialisés
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 max-w-2xl">
                    Chaque pôle dispose d’une expertise métier dédiée tout en restant connecté au CRM, à la comptabilité analytique et à la Direction Générale.
                  </p>
                </div>
                <ShareButton title="Plateforme Caisse Mutuelle Conseil (CMC)" page="accueil" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {CMC_DEPARTMENTS.map((dept) => (
                  <div
                    key={dept.code}
                    className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between hover:border-[#0F2547]/40 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono-num font-semibold text-[#C89B3C]">Département {dept.index}</span>
                        <span>CMC Congo</span>
                      </div>
                      <h3 className="mt-2 text-lg font-bold text-[#0F2547]">{dept.name}</h3>
                      <p className="mt-2 text-sm text-slate-600 leading-relaxed">{dept.tagline}</p>
                      <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
                        {dept.services.slice(0, 4).map((srv) => (
                          <li key={srv} className="flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                            <span>{srv}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(dept.pageId)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2547] hover:text-[#15803D] min-h-[40px]"
                      >
                        <span>{dept.ctaLabel}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Advantages + Direct WhatsApp CTA */}
            <section className="bg-white border-t border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <h2 className="text-2xl font-bold text-[#0F2547]">Pourquoi choisir Caisse Mutuelle Conseil ?</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <h3 className="font-semibold text-sm text-[#0F2547]">01. Séparation comptable stricte</h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        Aucun mélange entre les fonds des groupes de ristourne ni entre les 6 départements.
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <h3 className="font-semibold text-sm text-[#0F2547]">02. Double validation des paiements</h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        Contrôle des références MTN/Airtel/Manuelles et détection automatique des doublons.
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <h3 className="font-semibold text-sm text-[#0F2547]">03. Conformité CEMAC & Congo</h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        Intermédiation commerciale transparente en partenariat avec les établissements agréés.
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <h3 className="font-semibold text-sm text-[#0F2547]">04. Conçue pour Android & bas débit</h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        Application PWA installable avec mise en cache hors-ligne et partage WhatsApp instantané.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-xl bg-[#0F2547] text-white p-6 sm:p-8 space-y-4">
                  <p className="text-xs font-semibold text-[#C89B3C]">Guichet Direct WhatsApp Business</p>
                  <h3 className="text-xl font-bold">Parlez immédiatement avec un conseiller CMC</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Partagez notre lien officiel à vos associés ou contactez directement notre bureau sur WhatsApp Business pour un devis, une inscription ou une adhésion ristourne.
                  </p>
                  <div className="pt-2 flex flex-col gap-3">
                    <a
                      href={buildWhatsAppUrl('Bonjour CMC, je souhaite être accompagné(e) par un conseiller.')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-3 text-sm font-medium text-white hover:bg-[#166534] min-h-[44px]"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Écrire sur WhatsApp ({WHATSAPP_DISPLAY})</span>
                    </a>
                    <ShareButton title="Caisse Mutuelle Conseil (CMC)" page="accueil" label="Partager le lien & QR Code" />
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* 2. À PROPOS DE CMC */}
        {page === 'a-propos' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#15803D]">Identité Institutionnelle</p>
              <h1 className="text-3xl font-bold text-[#0F2547]">À propos de Caisse Mutuelle Conseil (CMC)</h1>
              <p className="text-base text-slate-600 leading-relaxed">
                Implantée en République du Congo (Congo-Brazzaville), <strong>Caisse Mutuelle Conseil (CMC)</strong> est une entreprise multiservices dédiée à l’accompagnement financier, au closing commercial, à l’organisation des ristournes, à la formation professionnelle et à l’économie numérique.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <Building2 className="w-6 h-6 text-[#0F2547]" />
                <h2 className="text-lg font-bold text-[#0F2547]">Gouvernance & Direction Centrale</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Nos six départements fonctionnent de manière spécialisée mais sous une direction générale unique assurant la conformité, la traçabilité des opérations et l’étanchéité comptable.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <ShieldCheck className="w-6 h-6 text-[#15803D]" />
                <h2 className="text-lg font-bold text-[#0F2547]">Cadre Légal & Conformité CEMAC</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  CMC respecte scrupuleusement la réglementation congolaise et CEMAC : aucune activité de collecte de dépôts bancaires ni d’octroi direct de crédits n’est pratiquée sans agrément. Nous agissons en conseil, intermédiation commerciale autorisée et mise en relation avec les institutions financières partenaires.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 3. VISION & MISSION */}
        {page === 'vision-mission' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#C89B3C]">CONSEIL – CLOSING – SOLUTIONS FINANCIÈRES</p>
              <h1 className="text-3xl font-bold text-[#0F2547]">Notre Vision & Notre Mission</h1>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="text-xl font-bold text-[#0F2547]">Notre Vision</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Devenir la plateforme de référence au Congo-Brazzaville et en Afrique Centrale dans l’accompagnement financier, commercial, mutualiste et numérique des entrepreneurs, professionnels et organisations.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="text-xl font-bold text-[#0F2547]">Notre Mission</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Structurer l’épargne collaborative (ristournes) avec une rigueur comptable irréprochable, professionnaliser le closing commercial, former les talents aux métiers de la banque/finance/IA et accélérer la transformation digitale des PME.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 4–9. SIX DEPARTMENT PAGES */}
        {activeDept && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 space-y-4">
                <p className="text-xs font-semibold text-[#15803D]">
                  Département {activeDept.index} · Caisse Mutuelle Conseil
                </p>
                <h1 className="text-3xl font-bold text-[#0F2547] text-balance">{activeDept.name}</h1>
                <p className="text-base text-slate-600 leading-relaxed">{activeDept.tagline}</p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <ShareButton
                    title={activeDept.name}
                    page={activeDept.pageId}
                    label="Partager ce département sur WhatsApp"
                    variant="whatsapp"
                  />
                  {!currentUser && (
                    <button
                      type="button"
                      onClick={() => onNavigate('inscription')}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-[#0F2547] hover:bg-slate-50 min-h-[40px]"
                    >
                      Créer un compte client / participant
                    </button>
                  )}
                </div>
              </div>
              {activeDept.image && (
                <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={activeDept.image}
                    alt={activeDept.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-60 object-cover"
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-[#0F2547] mb-4">Prestations & Périmètre opérationnel</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeDept.services.map((s) => (
                  <div key={s} className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-100 text-sm text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Ristourne specific public groups preview */}
            {page === 'ristourne' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-[#0F2547]">
                    Groupes de Ristourne Actifs
                  </h2>
                  <button
                    type="button"
                    onClick={() => (currentUser ? onEnterWorkspace() : onNavigate('inscription'))}
                    className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white hover:bg-[#166534] min-h-[40px]"
                  >
                    {currentUser ? 'Accéder au module Ristourne' : 'S’inscrire pour adhérer'}
                  </button>
                </div>

                {overview && overview.groups.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {overview.groups.map((g) => (
                      <div key={g.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                        <div className="flex justify-between items-center text-xs text-slate-500">
                          <span className="font-mono-num font-semibold text-[#0F2547]">{g.code}</span>
                          <span>{g.frequency}</span>
                        </div>
                        <h3 className="font-bold text-base text-[#0F2547]">{g.name}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{g.description}</p>
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-500">Cotisation</span>
                          <span className="font-mono-num font-bold text-[#15803D]">{formatFCFA(g.contribution_amount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                    Aucun groupe de ristourne n’est encore enregistré. Connectez-vous en Direction Générale ou en tant que gestionnaire pour créer votre premier groupe réel.
                  </div>
                )}
              </div>
            )}

            {/* Academy 5 categories & catalog */}
            {page === 'formation-academie' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-xl font-bold text-[#0F2547]">Les 5 Filières de l’Académie CMC</h2>
                  <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setAcademyFilter('ALL')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium ${academyFilter === 'ALL' ? 'bg-white text-[#0F2547] shadow-sm' : 'text-slate-600'}`}
                    >
                      Toutes
                    </button>
                    {ACADEMY_CATEGORIES.map((cat) => (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setAcademyFilter(cat.key)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium ${academyFilter === cat.key ? 'bg-white text-[#0F2547] shadow-sm' : 'text-slate-600'}`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {ACADEMY_CATEGORIES.filter((c) => academyFilter === 'ALL' || academyFilter === c.key).map((cat) => (
                    <div key={cat.key} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                      <div className="flex items-center gap-2 text-[#0F2547]">
                        <GraduationCap className="w-5 h-5 text-[#C89B3C]" />
                        <h3 className="font-bold text-base">{cat.label}</h3>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-600">
                        {cat.topics.map((t) => (
                          <li key={t}>· {t}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                {overview && overview.courses.length > 0 && (
                  <div className="space-y-3 pt-4">
                    <h3 className="text-lg font-bold text-[#0F2547]">Formations ouvertes à l’inscription</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {overview.courses
                        .filter((c) => academyFilter === 'ALL' || c.category === academyFilter)
                        .map((c) => (
                          <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
                            <div>
                              <div className="flex items-center justify-between text-xs text-slate-500">
                                <span className="font-mono-num">{c.code}</span>
                                <span>{c.duration_hours}h · {c.level}</span>
                              </div>
                              <h4 className="mt-1.5 font-bold text-base text-[#0F2547]">{c.title}</h4>
                              <p className="mt-1 text-xs text-slate-600">{c.summary}</p>
                            </div>
                            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                              <span className="font-mono-num font-bold text-sm text-[#15803D]">{formatFCFA(c.price_fcfa)}</span>
                              <button
                                type="button"
                                onClick={() => (currentUser ? onEnterWorkspace() : onNavigate('inscription'))}
                                className="rounded-lg bg-[#0F2547] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1a3668] min-h-[38px]"
                              >
                                {currentUser ? 'Ouvrir dans l’Académie' : 'S’inscrire'}
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {renderServiceForm(activeDept.code, `Demander un devis ou accompagnement — ${activeDept.name}`)}
          </section>
        )}

        {/* 10. PARTENAIRES */}
        {page === 'partenaires' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <div>
              <h1 className="text-3xl font-bold text-[#0F2547]">Nos Partenaires Institutionnels & Techniques</h1>
              <p className="mt-2 text-sm text-slate-600">
                Banques agréées, compagnies d’assurance, réseaux de microfinance et opérateurs Mobile Money.
              </p>
            </div>
            {overview && overview.partners.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {overview.partners.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
                    <p className="text-xs text-[#15803D] font-medium">{p.sector} · {p.city}</p>
                    <h2 className="text-lg font-bold text-[#0F2547]">{p.name}</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{p.partnership_scope}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                Aucun partenaire publié pour le moment. La Direction Générale peut enregistrer et publier vos partenaires officiels depuis son tableau de bord.
              </div>
            )}
          </section>
        )}

        {/* 11. ACTUALITÉS */}
        {page === 'actualites' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <h1 className="text-3xl font-bold text-[#0F2547]">Actualités & Communiqués CMC</h1>
            {overview && overview.news.length > 0 ? (
              <div className="space-y-5">
                {overview.news.map((n) => (
                  <article key={n.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-[#15803D]">{n.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{n.published_date}</span>
                    </div>
                    <h2 className="text-xl font-bold text-[#0F2547]">{n.title}</h2>
                    <p className="text-sm font-medium text-slate-700">{n.summary}</p>
                    <p className="text-sm text-slate-600 leading-relaxed">{n.body}</p>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                Aucune actualité publiée pour le moment.
              </div>
            )}
          </section>
        )}

        {/* 12. CONTACT */}
        {page === 'contact' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <h1 className="text-3xl font-bold text-[#0F2547]">Contacter Caisse Mutuelle Conseil</h1>
                <p className="mt-2 text-sm text-slate-600">
                  Nos équipes vous accueillent à Brazzaville et interviennent sur l’ensemble de la République du Congo.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-[#0F2547] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0F2547]">Siège Social</p>
                    <p className="text-slate-600">Brazzaville, République du Congo (Intervention nationale & internationale)</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0F2547]">WhatsApp Business Officiel</p>
                    <a
                      href={buildWhatsAppUrl('Bonjour CMC, je vous contacte depuis la page Contact de votre plateforme.')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono-num font-semibold text-[#15803D] hover:underline"
                    >
                      {WHATSAPP_DISPLAY}
                    </a>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-[#0F2547] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0F2547]">Email Direction & Conseil</p>
                    <p className="text-slate-600">contact@cmc-congo.cg</p>
                  </div>
                </div>
                <div className="pt-2">
                  <ShareButton
                    title="Contact Caisse Mutuelle Conseil (CMC)"
                    page="contact"
                    label="Partager notre contact WhatsApp & QR"
                    variant="whatsapp"
                  />
                </div>
              </div>
            </div>
            <div className="lg:col-span-7">
              {renderServiceForm('BANQUE_FINANCE', 'Envoyer un message ou une demande de rendez-vous')}
            </div>
          </section>
        )}

        {/* 13. RECRUTEMENT */}
        {page === 'recrutement' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <div>
              <h1 className="text-3xl font-bold text-[#0F2547]">Recrutement & Carrières CMC</h1>
              <p className="mt-2 text-sm text-slate-600">
                Rejoignez nos équipes d’agents commerciaux, formateurs, analystes financiers et ingénieurs numériques.
              </p>
            </div>

            {overview && overview.jobs.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {overview.jobs.map((job) => (
                  <div key={job.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
                    <p className="text-xs text-[#15803D] font-medium">{job.location} · {job.contract_type}</p>
                    <h2 className="font-bold text-base text-[#0F2547]">{job.title}</h2>
                    <p className="text-xs text-slate-600 leading-relaxed">{job.summary}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleJobSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 max-w-3xl">
              <h2 className="text-lg font-bold text-[#0F2547]">Déposer votre candidature</h2>
              {jobSuccess && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-[#15803D]">{jobSuccess}</div>
              )}
              {jobError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{jobError}</div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input name="fullName" required placeholder="Nom complet *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input name="phone" required placeholder="Téléphone / WhatsApp *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input name="email" type="email" required placeholder="Email *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input name="city" placeholder="Ville (Brazzaville, Pointe-Noire...)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              {overview && overview.jobs.length > 0 && (
                <select name="offerId" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Candidature spontanée</option>
                  {overview.jobs.map((j) => (
                    <option key={j.id} value={j.id}>{j.title} ({j.location})</option>
                  ))}
                </select>
              )}
              <textarea
                name="motivation"
                required
                rows={4}
                placeholder="Présentez votre expérience en banque, closing commercial, formation ou informatique..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0F2547] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1a3668] min-h-[44px]"
              >
                Envoyer ma candidature
              </button>
            </form>
          </section>
        )}

        {/* 14. CONNEXION */}
        {page === 'connexion' && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <div className="text-center space-y-2">
              <h1 className="text-3xl font-bold text-[#0F2547]">Connexion aux Espaces CMC</h1>
              <p className="text-sm text-slate-600">
                Accédez à votre espace réel sécurisé Caisse Mutuelle Conseil
              </p>
            </div>

            {authError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 text-center">
                {authError}
              </div>
            )}

            {/* First-run Production Admin Setup/Claim Form */}
            {bootstrapStatus && !bootstrapStatus.hasDirectionAdmin && (
              <form onSubmit={handleBootstrapAdmin} className="rounded-xl border-2 border-[#C89B3C] bg-white p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <Lock className="w-5 h-5 text-[#C89B3C] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-lg font-bold text-[#0F2547]">Initialisation du Compte Propriétaire Direction Générale</h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Créez votre premier compte Administrateur Direction Générale pour configurer vos équipes, groupes de ristourne, partenaires, actualités et formations.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Nom complet du Directeur Général *"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="Email administrateur *"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="Téléphone (+242...)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Mot de passe (8 car. min.) *"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                {bootstrapStatus.passcodeConfigured && (
                  <input
                    required
                    type="password"
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    placeholder="Code d'activation CMC_ADMIN_PASSCODE *"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="rounded-lg bg-[#0F2547] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1a3668] min-h-[44px]"
                >
                  Activer le compte Direction Générale
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={handleLogin} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#0F2547]">Connexion par identifiants</h2>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="nom@cmc-congo.cg"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mot de passe</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-lg bg-[#0F2547] py-2.5 text-sm font-medium text-white hover:bg-[#1a3668] min-h-[44px]"
                >
                  {authLoading ? 'Vérification...' : 'Se connecter'}
                </button>
                <p className="text-xs text-slate-600 text-center">
                  Pas encore de compte ?{' '}
                  <button type="button" onClick={() => onNavigate('inscription')} className="text-[#15803D] font-semibold hover:underline">
                    Créer un espace Client / Participant
                  </button>
                </p>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#15803D]" />
                    <h2 className="text-lg font-bold text-[#0F2547]">Accès des Espaces Métiers CMC</h2>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Toutes les opérations enregistrées sur cette plateforme (clients, cotisations de ristourne, dossiers CRM, inscriptions académiques et écritures comptables) sont réelles et sauvegardées.
                  </p>
                  <ul className="space-y-2 text-xs text-slate-700 pt-1">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                      <span><strong>Clients & Participants Ristourne :</strong> inscrivez-vous directement via l’espace d’inscription.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0F2547] shrink-0 mt-0.5" />
                      <span><strong>Direction, Comptabilité, Agents & Formateurs :</strong> les comptes collaborateurs sont créés et habilités par la Direction Générale.</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('inscription')}
                    className="rounded-lg bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#166534] min-h-[44px]"
                  >
                    Créer un compte Client / Participant
                  </button>
                  <a
                    href={buildWhatsAppUrl('Bonjour CMC, j’ai besoin d’assistance pour accéder à mon espace.')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2.5 text-xs font-medium text-[#0F2547] hover:bg-slate-50 min-h-[44px]"
                  >
                    <MessageCircle className="w-4 h-4 text-[#15803D]" />
                    <span>WhatsApp {WHATSAPP_DISPLAY}</span>
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 15. INSCRIPTION */}
        {page === 'inscription' && (
          <section className="max-w-xl mx-auto px-4 sm:px-6 py-12">
            <form onSubmit={handleRegister} className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
              <div>
                <h1 className="text-2xl font-bold text-[#0F2547]">Créer votre compte CMC</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Enregistrement sécurisé de votre compte réel Caisse Mutuelle Conseil
                </p>
              </div>

              {authError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{authError}</div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Type d’espace souhaité</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegType('client')}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-semibold min-h-[44px] ${
                      regType === 'client' ? 'bg-[#0F2547] text-white border-[#0F2547]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Client / Apprenant
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegType('participant')}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-semibold min-h-[44px] ${
                      regType === 'participant' ? 'bg-[#15803D] text-white border-[#15803D]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Participant Ristourne
                  </button>
                </div>
              </div>

              <input
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Nom et Prénom *"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="Adresse email *"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="Téléphone / WhatsApp (+242...) *"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="password"
                minLength={6}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Mot de passe (6 caractères minimum) *"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regConsent}
                  onChange={(e) => setRegConsent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  J’accepte le traitement sécurisé de mes données par Caisse Mutuelle Conseil conformément aux exigences légales de la République du Congo et de la zone CEMAC.
                </span>
              </label>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-[#0F2547] py-2.5 text-sm font-medium text-white hover:bg-[#1a3668] min-h-[44px]"
              >
                {authLoading ? 'Création du compte...' : 'Finaliser mon inscription'}
              </button>
            </form>
          </section>
        )}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs text-slate-600">
          <div className="space-y-3">
            <CMCLogo />
            <p className="leading-relaxed">
              CONSEIL – CLOSING – SOLUTIONS FINANCIÈRES. Plateforme multiservices basée en République du Congo.
            </p>
            <p className="font-mono-num text-[#15803D] font-semibold">WhatsApp Business : {WHATSAPP_DISPLAY}</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#0F2547]">Institution</p>
            <div className="flex flex-col gap-1.5 items-start">
              <button type="button" onClick={() => onNavigate('a-propos')} className="hover:text-[#0F2547]">À propos de CMC</button>
              <button type="button" onClick={() => onNavigate('vision-mission')} className="hover:text-[#0F2547]">Vision & Mission</button>
              <button type="button" onClick={() => onNavigate('partenaires')} className="hover:text-[#0F2547]">Nos partenaires</button>
              <button type="button" onClick={() => onNavigate('actualites')} className="hover:text-[#0F2547]">Actualités</button>
              <button type="button" onClick={() => onNavigate('recrutement')} className="hover:text-[#0F2547]">Recrutement</button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#0F2547]">Départements</p>
            <div className="flex flex-col gap-1.5 items-start">
              {CMC_DEPARTMENTS.map((d) => (
                <button key={d.code} type="button" onClick={() => onNavigate(d.pageId)} className="hover:text-[#0F2547]">
                  {d.name}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#0F2547]">Conformité & Partage</p>
            <p className="leading-relaxed">
              CMC ne collecte pas de dépôts bancaires et n’octroie pas de crédits directs sans agrément. Les paiements automatiques Mobile Money requièrent une clé officielle activée.
            </p>
            <div className="pt-1">
              <ShareButton title="Caisse Mutuelle Conseil (CMC)" page={page} />
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Caisse Mutuelle Conseil (CMC) · République du Congo. Tous droits réservés.
        </div>
      </footer>
    </div>
  );
};
