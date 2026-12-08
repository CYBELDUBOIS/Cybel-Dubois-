import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, MessageCircle, ShieldCheck } from 'lucide-react';
import { apiRequest, type CMCUser, type UserRole } from '../../lib/api.ts';
import { buildWhatsAppUrl, CMC_DEPARTMENTS, exportCsvExcel, formatFCFA, WHATSAPP_DISPLAY } from '../../lib/cmcData.ts';

// ==========================================
// 1. CLIENT & SERVICES SPACE
// ==========================================

export const ClientSpaceConsole: React.FC<{ user: CMCUser; onUserUpdated: (u: CMCUser) => void }> = ({
  user,
  onUserUpdated,
}) => {
  const [requests, setRequests] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [fullName, setFullName] = useState(user.full_name);
  const [phone, setPhone] = useState(user.phone);
  const [msg, setMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [reqRes, meRes] = await Promise.all([
      apiRequest<{ requests: Array<Record<string, unknown>> }>('/api/services/requests'),
      apiRequest<{ notifications: Array<Record<string, unknown>> }>('/api/auth/me'),
    ]);
    setRequests(reqRes.requests);
    setNotifications(meRes.notifications);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ user: CMCUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName, phone }),
    });
    onUserUpdated(res.user);
    setMsg('Profil mis à jour.');
  };

  const handleNewRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await apiRequest<{ requestCode: string }>('/api/public/service-request', {
      method: 'POST',
      body: JSON.stringify({
        requesterName: user.full_name,
        requesterPhone: user.phone || '+242000000000',
        requesterEmail: user.email,
        departmentCode: fd.get('departmentCode'),
        serviceType: fd.get('serviceType'),
        budgetEstimate: fd.get('budgetEstimate'),
        details: fd.get('details'),
      }),
    });
    setMsg(`Demande ${res.requestCode} créée et transmise au département concerné.`);
    e.currentTarget.reset();
    await loadData();
  };

  const isStaff = ['direction', 'comptabilite', 'agent'].includes(user.role);

  const handleUpdateRequest = async (id: number, status: string, quoteAmount?: number) => {
    await apiRequest(`/api/services/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, quoteAmount }),
    });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2547]">
            {isStaff ? 'Dossiers Clients, Devis & Prestations' : 'Mon Espace Client CMC'}
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Identifiant : <span className="font-mono-num font-semibold">{user.cmc_code}</span> · Suivi des demandes et profil
          </p>
        </div>
        <a
          href={buildWhatsAppUrl(`Bonjour CMC, je suis ${user.full_name} (${user.cmc_code}). Je souhaite un suivi sur mon dossier.`)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white hover:bg-[#166534] min-h-[40px]"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Assistance WhatsApp ({WHATSAPP_DISPLAY})</span>
        </a>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleProfileSave} className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit">
          <h2 className="text-sm font-bold text-[#0F2547]">Gestion de mon profil</h2>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Téléphone" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={user.email} disabled className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500" />
          <button type="submit" className="w-full rounded-lg bg-[#0F2547] py-2 text-xs font-medium text-white min-h-[40px]">
            Enregistrer les modifications
          </button>
        </form>

        <form onSubmit={handleNewRequest} className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Nouvelle demande de conseil, devis ou prestation</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select name="departmentCode" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
              {CMC_DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>{d.name}</option>
              ))}
            </select>
            <input name="serviceType" required placeholder="Type de prestation / devis *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <input name="budgetEstimate" placeholder="Budget estimatif (FCFA)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <textarea name="details" required rows={3} placeholder="Détails de votre besoin..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" className="rounded-lg bg-[#15803D] px-5 py-2 text-xs font-medium text-white min-h-[40px]">
            Envoyer la demande
          </button>
        </form>
      </div>

      {/* Service Requests Tracker */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#0F2547]">Suivi des dossiers & devis ({requests.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-3">Demandeur</th>
                <th className="py-2.5 px-3">Département & Objet</th>
                <th className="py-2.5 px-3 text-right">Devis FCFA</th>
                <th className="py-2.5 px-4">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((r) => (
                <tr key={String(r.id)}>
                  <td className="py-2.5 px-4 font-mono-num font-semibold text-[#0F2547]">{String(r.request_code)}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold">{String(r.requester_name)}</p>
                    <p className="text-slate-500">{String(r.requester_phone)}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-medium text-[#0F2547]">{String(r.department_code)}</p>
                    <p className="text-slate-600">{String(r.service_type)}</p>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                    {Number(r.quote_amount || 0) > 0 ? formatFCFA(Number(r.quote_amount)) : 'En évaluation'}
                  </td>
                  <td className="py-2.5 px-4">
                    {isStaff ? (
                      <select
                        value={String(r.status)}
                        onChange={(e) => handleUpdateRequest(Number(r.id), e.target.value)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      >
                        <option value="RECUE">Reçue</option>
                        <option value="ETUDE">En étude</option>
                        <option value="DEVIS_ENVOYE">Devis envoyé</option>
                        <option value="EN_COURS">En cours</option>
                        <option value="TERMINE">Terminé</option>
                      </select>
                    ) : (
                      <span className="font-semibold text-[#15803D]">{String(r.status)}</span>
                    )}
                  </td>
                </tr>
              ))}
              {requests.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">Aucun dossier enregistré.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Notifications */}
      {notifications.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <h2 className="text-sm font-bold text-[#0F2547]">Notifications</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {notifications.map((n) => (
              <div key={String(n.id)} className="py-2">
                <p className="font-semibold text-[#0F2547]">{String(n.title)}</p>
                <p className="text-slate-600">{String(n.message)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ==========================================
// 2. ACCOUNTING & CONTROL CONSOLE
// ==========================================

export const AccountingConsole: React.FC = () => {
  const [data, setData] = useState<{
    entries: Array<Record<string, unknown>>;
    departmentBreakdown: Array<{ code: string; name: string; total_in: number; total_out: number }>;
    ristourneIsolation: Array<{ id: number; code: string; name: string; isolatedBalance: number; confirmedPrincipal: number; totalDistributed: number }>;
  } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAccounting = useCallback(async () => {
    const res = await apiRequest<{
      entries: Array<Record<string, unknown>>;
      departmentBreakdown: Array<{ code: string; name: string; total_in: number; total_out: number }>;
      ristourneIsolation: Array<{ id: number; code: string; name: string; isolatedBalance: number; confirmedPrincipal: number; totalDistributed: number }>;
    }>('/api/accounting/overview');
    setData(res);
  }, []);

  useEffect(() => {
    loadAccounting();
  }, [loadAccounting]);

  const handleAddEntry = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await apiRequest<{ entryCode: string }>('/api/accounting/entries', {
      method: 'POST',
      body: JSON.stringify({
        departmentCode: fd.get('departmentCode'),
        entryType: fd.get('entryType'),
        amount: fd.get('amount'),
        description: fd.get('description'),
        referenceCode: fd.get('referenceCode'),
      }),
    });
    setMsg(`Écriture ${res.entryCode} imputée au département.`);
    e.currentTarget.reset();
    await loadAccounting();
  };

  const handleToggleReconcile = async (id: number) => {
    await apiRequest(`/api/accounting/entries/${id}/reconcile`, { method: 'PATCH' });
    await loadAccounting();
  };

  if (!data) return <div className="p-6 text-sm text-slate-500">Chargement comptabilité...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2547]">Comptabilité Analytique & Contrôle</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Séparation stricte des 6 départements et isolation totale des fonds par groupe de ristourne
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportCsvExcel(
              'CMC-Journal-Comptable.csv',
              ['Code', 'Date', 'Département', 'Groupe Ristourne', 'Type', 'Montant FCFA', 'Description', 'Référence', 'Rapproché'],
              data.entries.map((e) => [
                String(e.entry_code),
                String(e.entry_date),
                String(e.department_code),
                String(e.ristourne_group_name || '-'),
                String(e.entry_type),
                Number(e.amount),
                String(e.description),
                String(e.reference_code),
                Number(e.reconciled) === 1 ? 'OUI' : 'NON',
              ])
            )
          }
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white min-h-[40px]"
        >
          <Download className="w-4 h-4" />
          <span>Exporter Grand Livre Excel</span>
        </button>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-[#15803D]">{msg}</div>}

      {/* Department Separation Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.departmentBreakdown.map((d) => (
          <div key={d.code} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <p className="font-bold text-sm text-[#0F2547]">{d.name}</p>
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Recettes / Entrées</span>
              <span className="font-mono-num font-semibold text-[#15803D]">{formatFCFA(d.total_in)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Dépenses / Sorties</span>
              <span className="font-mono-num font-semibold text-slate-700">{formatFCFA(d.total_out)}</span>
            </div>
            <div className="flex justify-between text-xs border-t border-slate-100 pt-2">
              <span className="font-semibold text-[#0F2547]">Solde analytique</span>
              <span className="font-mono-num font-bold text-[#0F2547]">{formatFCFA(d.total_in - d.total_out)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Isolated Ristourne Funds */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0F2547]">Contrôle d’étanchéité des groupes Ristourne</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.ristourneIsolation.map((g) => (
            <div key={g.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
              <p className="font-mono-num text-slate-500">{g.code}</p>
              <p className="font-bold text-[#0F2547]">{g.name}</p>
              <p>Cotisations confirmées : <span className="font-mono-num font-semibold">{formatFCFA(g.confirmedPrincipal)}</span></p>
              <p>Distributions versées : <span className="font-mono-num font-semibold">{formatFCFA(g.totalDistributed)}</span></p>
              <p className="text-[#15803D] font-bold">Solde isolé : <span className="font-mono-num">{formatFCFA(g.isolatedBalance)}</span></p>
            </div>
          ))}
          {data.ristourneIsolation.length === 0 && <p className="text-xs text-slate-500">Aucun groupe de ristourne enregistré.</p>}
        </div>
      </div>

      {/* Manual Accounting Entry */}
      <form onSubmit={handleAddEntry} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0F2547]">Enregistrer une opération comptable (Recette / Dépense)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <select name="departmentCode" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
            {CMC_DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code}>{d.name}</option>
            ))}
          </select>
          <select name="entryType" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
            <option value="RECETTE">Recette prestation</option>
            <option value="DEPENSE">Dépense fonctionnement</option>
            <option value="COMMISSION">Commission</option>
          </select>
          <input name="amount" type="number" required min="1" placeholder="Montant FCFA *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="referenceCode" placeholder="Réf. pièce" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num" />
          <input name="description" required placeholder="Libellé exact *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
        </div>
        <button type="submit" className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white">Imputer l’écriture</button>
      </form>

      {/* Journal Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#0F2547]">Journal des transactions ({data.entries.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Code & Date</th>
                <th className="py-2.5 px-3">Département</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Libellé</th>
                <th className="py-2.5 px-3 text-right">Montant</th>
                <th className="py-2.5 px-4 text-right">Rapprochement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.entries.map((e) => (
                <tr key={String(e.id)}>
                  <td className="py-2.5 px-4 font-mono-num">
                    <p className="font-semibold text-[#0F2547]">{String(e.entry_code)}</p>
                    <p className="text-[11px] text-slate-500">{String(e.entry_date)}</p>
                  </td>
                  <td className="py-2.5 px-3">{String(e.department_code)}</td>
                  <td className="py-2.5 px-3 font-medium">{String(e.entry_type)}</td>
                  <td className="py-2.5 px-3 text-slate-700">{String(e.description)}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-bold">{formatFCFA(Number(e.amount))}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleReconcile(Number(e.id))}
                      className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                        Number(e.reconciled) === 1 ? 'bg-emerald-50 text-[#15803D] border border-emerald-200' : 'border border-slate-300 text-slate-700'
                      }`}
                    >
                      {Number(e.reconciled) === 1 ? 'Rapproché' : 'Pointer'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 3. DIRECTION GENERALE ADMIN CONSOLE
// ==========================================

export const DirectionConsole: React.FC<{ onRefreshPublic: () => void }> = ({ onRefreshPublic }) => {
  const [data, setData] = useState<{
    users: Array<{ id: number; cmc_code: string; full_name: string; email: string; phone: string; role: UserRole; active: number }>;
    auditLogs: Array<{ id: number; actor_email: string; action: string; entity_type: string; details: string; created_at: string }>;
    jobApplications: Array<{ id: number; full_name: string; phone: string; email: string; city: string; offer_title?: string; motivation: string }>;
    gateways: {
      mtnMomoConfigured: boolean;
      airtelMoneyConfigured: boolean;
      whatsappCloudConfigured: boolean;
      smsGatewayConfigured: boolean;
      whatsappBusinessDirect: string;
    };
    siteSettings?: {
      institution_name: string;
      site_slug: string;
      custom_domain: string;
      whatsapp_business: string;
    };
  } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const loadDirection = useCallback(async () => {
    const res = await apiRequest<typeof data>('/api/direction/overview');
    setData(res);
  }, []);

  useEffect(() => {
    loadDirection();
  }, [loadDirection]);

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await apiRequest<{ cmcCode: string }>('/api/direction/users', {
      method: 'POST',
      body: JSON.stringify({
        fullName: fd.get('fullName'),
        email: fd.get('email'),
        phone: fd.get('phone'),
        role: fd.get('role'),
        password: fd.get('password'),
      }),
    });
    setMsg(`Collaborateur créé (${res.cmcCode}).`);
    e.currentTarget.reset();
    await loadDirection();
  };

  const handleToggleUser = async (id: number) => {
    await apiRequest(`/api/direction/users/${id}/toggle`, { method: 'PATCH' });
    await loadDirection();
  };

  const handlePublishPartner = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await apiRequest('/api/direction/content', {
      method: 'POST',
      body: JSON.stringify({
        type: 'partner',
        data: {
          name: fd.get('name'),
          sector: fd.get('sector'),
          city: fd.get('city'),
          partnershipScope: fd.get('partnershipScope'),
        },
      }),
    });
    setMsg('Partenaire publié sur le site public.');
    e.currentTarget.reset();
    onRefreshPublic();
  };

  const handlePublishNews = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await apiRequest('/api/direction/content', {
      method: 'POST',
      body: JSON.stringify({
        type: 'news',
        data: {
          title: fd.get('title'),
          category: fd.get('category'),
          summary: fd.get('summary'),
          body: fd.get('body'),
        },
      }),
    });
    setMsg('Actualité publiée sur le site public.');
    e.currentTarget.reset();
    onRefreshPublic();
  };

  const handlePublishJob = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await apiRequest('/api/direction/content', {
      method: 'POST',
      body: JSON.stringify({
        type: 'job',
        data: {
          title: fd.get('title'),
          departmentCode: fd.get('departmentCode'),
          location: fd.get('location'),
          contractType: fd.get('contractType'),
          summary: fd.get('summary'),
        },
      }),
    });
    setMsg('Offre de recrutement publiée sur le site public.');
    e.currentTarget.reset();
    onRefreshPublic();
  };

  if (!data) return <div className="p-6 text-sm text-slate-500">Chargement Direction Générale...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2547]">Direction Générale — Pilotage & Administration</h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Contrôle central des utilisateurs, passerelles Mobile Money, publications et journal d’audit
        </p>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-[#15803D]">{msg}</div>}
      {errMsg && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errMsg}</div>}

      {/* Branded Link & Institution Slug Settings */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErrMsg(null);
          setMsg(null);
          const fd = new FormData(e.currentTarget);
          try {
            const res = await apiRequest<{ siteSettings: { site_slug: string } }>('/api/direction/site-settings', {
              method: 'PATCH',
              body: JSON.stringify({
                institutionName: fd.get('institutionName'),
                siteSlug: fd.get('siteSlug'),
                customDomain: fd.get('customDomain'),
              }),
            });
            setMsg(`Lien officiel de l'établissement mis à jour : /${res.siteSettings.site_slug}`);
            await loadDirection();
            onRefreshPublic();
          } catch (err: unknown) {
            setErrMsg(err instanceof Error ? err.message : 'Erreur mise à jour lien.');
          }
        }}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
      >
        <h2 className="text-sm font-bold text-[#0F2547]">Personnalisation du Lien Officiel de l’Établissement</h2>
        <p className="text-xs text-slate-600">
          Définissez le chemin URL au nom de votre établissement (ex. <span className="font-mono-num">/caisse-mutuelle-conseil</span>) utilisé pour les liens partagés, QR Codes et messages WhatsApp Business ({WHATSAPP_DISPLAY}).
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            name="institutionName"
            required
            defaultValue={data.siteSettings?.institution_name || 'Caisse Mutuelle Conseil'}
            placeholder="Nom de l'établissement *"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            name="siteSlug"
            required
            defaultValue={data.siteSettings?.site_slug || 'caisse-mutuelle-conseil'}
            placeholder="Slug URL (ex: caisse-mutuelle-conseil) *"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num"
          />
          <input
            name="customDomain"
            defaultValue={data.siteSettings?.custom_domain || ''}
            placeholder="Domaine propre optionnel (https://...)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
        <button type="submit" className="rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white">
          Enregistrer le lien personnalisé
        </button>
      </form>

      {/* Payment & Notification Gateways Readiness */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#0F2547]" />
          <h2 className="text-sm font-bold text-[#0F2547]">Architecture Passerelles Paiements & Notifications</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="font-semibold text-[#0F2547]">MTN Mobile Money API</p>
            <p className="mt-1 text-slate-600">{data.gateways.mtnMomoConfigured ? 'Activée (Clé détectée)' : 'En attente clés marchandes'}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="font-semibold text-[#0F2547]">Airtel Money API</p>
            <p className="mt-1 text-slate-600">{data.gateways.airtelMoneyConfigured ? 'Activée (Clé détectée)' : 'En attente clés marchandes'}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="font-semibold text-[#0F2547]">WhatsApp Business Direct</p>
            <p className="mt-1 font-mono-num text-[#15803D] font-semibold">Connecté : {WHATSAPP_DISPLAY}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <p className="font-semibold text-[#0F2547]">Passerelle SMS / Cloud API</p>
            <p className="mt-1 text-slate-600">{data.gateways.smsGatewayConfigured ? 'Activée' : 'Prête (mode manuel actif)'}</p>
          </div>
        </div>
      </div>

      {/* Create Staff User */}
      <form onSubmit={handleCreateUser} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0F2547]">Créer un compte collaborateur (Agent, Comptable, Formateur)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <input name="fullName" required placeholder="Nom complet *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="email" type="email" required placeholder="Email *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="phone" placeholder="Téléphone" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <select name="role" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
            <option value="agent">Agent Commercial</option>
            <option value="comptabilite">Comptabilité & Contrôle</option>
            <option value="formateur">Formateur Académie</option>
            <option value="direction">Direction Générale</option>
          </select>
          <input name="password" type="password" required minLength={6} placeholder="Mot de passe *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
        </div>
        <button type="submit" className="rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white">Créer l’accès</button>
      </form>

      {/* Users Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#0F2547]">Utilisateurs & Droits d’accès ({data.users.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Code CMC</th>
                <th className="py-2.5 px-3">Nom</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Rôle</th>
                <th className="py-2.5 px-4 text-right">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-mono-num">{u.cmc_code}</td>
                  <td className="py-2.5 px-3 font-semibold">{u.full_name}</td>
                  <td className="py-2.5 px-3">{u.email}</td>
                  <td className="py-2.5 px-3 font-medium uppercase">{u.role}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleUser(u.id)}
                      className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                        u.active === 1 ? 'bg-emerald-50 text-[#15803D]' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {u.active === 1 ? 'Actif' : 'Suspendu'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Publish Partner, News & Job Offer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <form onSubmit={handlePublishPartner} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Publier un Partenaire</h2>
          <input name="name" required placeholder="Nom de l'établissement *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="sector" required placeholder="Secteur (Banque, Assurance, Microfinance...) *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="city" placeholder="Ville" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="partnershipScope" required placeholder="Objet du partenariat *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white">Publier partenaire</button>
        </form>

        <form onSubmit={handlePublishNews} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Publier une Actualité</h2>
          <input name="title" required placeholder="Titre de l'actualité *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="category" placeholder="Catégorie (Institutionnel, Formation...)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="summary" required placeholder="Résumé court *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <textarea name="body" required rows={2} placeholder="Texte complet *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" className="rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white">Publier actualité</button>
        </form>

        <form onSubmit={handlePublishJob} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Publier une Offre d’Emploi</h2>
          <input name="title" required placeholder="Intitulé du poste *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <select name="departmentCode" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
            {CMC_DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code}>{d.name}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input name="location" placeholder="Ville (Brazzaville...)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="contractType" placeholder="Contrat (CDI, CDD...)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <textarea name="summary" required rows={2} placeholder="Descriptif du poste *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" className="rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white">Publier l’offre</button>
        </form>
      </div>

      {/* Audit Logs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0F2547]">Journal d’Audit & Sécurité ({data.auditLogs.length})</h2>
        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
          {data.auditLogs.map((log) => (
            <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-mono-num font-semibold text-[#0F2547]">{log.action}</span>
                <span className="text-slate-500"> · {log.actor_email} · {log.entity_type} {log.details}</span>
              </div>
              <span className="font-mono-num text-[11px] text-slate-400">{log.created_at}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
