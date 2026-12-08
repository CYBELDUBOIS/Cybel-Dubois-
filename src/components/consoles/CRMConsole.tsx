import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, MessageCircle, PhoneCall, Plus } from 'lucide-react';
import { apiRequest, type CMCUser } from '../../lib/api.ts';
import { buildWhatsAppUrl, CMC_DEPARTMENTS, CRM_STAGES, exportCsvExcel, formatFCFA } from '../../lib/cmcData.ts';

interface CRMLead {
  id: number;
  lead_code: string;
  full_name: string;
  company: string;
  phone: string;
  email: string;
  department_code: string;
  stage: string;
  estimated_value: number;
  commission_rate: number;
  agent_name: string | null;
  next_followup_at: string | null;
  source: string;
  notes: string;
}

interface CRMContract {
  id: number;
  contract_code: string;
  client_name: string;
  department_code: string;
  contract_value: number;
  commission_rate: number;
  commission_amount: number;
  status: string;
  signed_at: string;
  agent_name?: string;
}

export const CRMConsole: React.FC<{ user: CMCUser }> = ({ user }) => {
  const [leads, setLeads] = useState<CRMLead[]>([]);
  const [contracts, setContracts] = useState<CRMContract[]>([]);
  const [activities, setActivities] = useState<Array<{ id: number; lead_name: string; activity_type: string; summary: string; created_at: string }>>([]);
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [showNewLead, setShowNewLead] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);

  const loadCRM = useCallback(async () => {
    try {
      const data = await apiRequest<{
        leads: CRMLead[];
        contracts: CRMContract[];
        activities: Array<{ id: number; lead_name: string; activity_type: string; summary: string; created_at: string }>;
      }>('/api/crm/overview');
      setLeads(data.leads);
      setContracts(data.contracts);
      setActivities(data.activities);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    loadCRM();
  }, [loadCRM]);

  const handleCreateLead = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await apiRequest<{ leadCode: string }>('/api/crm/leads', {
      method: 'POST',
      body: JSON.stringify({
        fullName: fd.get('fullName'),
        company: fd.get('company'),
        phone: fd.get('phone'),
        email: fd.get('email'),
        departmentCode: fd.get('departmentCode'),
        estimatedValue: fd.get('estimatedValue'),
        commissionRate: fd.get('commissionRate'),
        nextFollowupAt: fd.get('nextFollowupAt'),
        notes: fd.get('notes'),
      }),
    });
    setFeedback(`Prospect ${res.leadCode} ajouté à l'étape 1 (Nouveau prospect).`);
    setShowNewLead(false);
    await loadCRM();
  };

  const handleStageChange = async (leadId: number, stage: string) => {
    await apiRequest(`/api/crm/leads/${leadId}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage }),
    });
    setFeedback(`Pipeline mis à jour : ${stage}`);
    await loadCRM();
  };

  const handleLogActivity = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedLeadId) return;
    const fd = new FormData(e.currentTarget);
    await apiRequest('/api/crm/activities', {
      method: 'POST',
      body: JSON.stringify({
        leadId: selectedLeadId,
        activityType: fd.get('activityType'),
        summary: fd.get('summary'),
        scheduledAt: fd.get('scheduledAt'),
      }),
    });
    e.currentTarget.reset();
    setSelectedLeadId(null);
    setFeedback('Activité commerciale enregistrée.');
    await loadCRM();
  };

  const handlePayCommission = async (contractId: number) => {
    await apiRequest(`/api/crm/contracts/${contractId}/pay`, { method: 'PATCH' });
    setFeedback('Commission contractuelle validée et imputée en comptabilité.');
    await loadCRM();
  };

  const wonCount = leads.filter((l) => l.stage === 'Contrat conclu').length;
  const totalCommissions = contracts.reduce((acc, c) => acc + c.commission_amount, 0);
  const pipelineValue = leads
    .filter((l) => l.stage !== 'Prospect perdu')
    .reduce((acc, l) => acc + l.estimated_value, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2547]">CRM & Closing Commercial (8 Étapes)</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Identifiant Agent : <span className="font-mono-num font-semibold">{user.cmc_code}</span> · Suivi des prospects, relances et commissions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportCsvExcel(
                'CMC-CRM-Pipeline.csv',
                ['Code', 'Prospect', 'Société', 'Téléphone', 'Département', 'Étape', 'Valeur FCFA', 'Commission %'],
                leads.map((l) => [l.lead_code, l.full_name, l.company, l.phone, l.department_code, l.stage, l.estimated_value, l.commission_rate])
              )
            }
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#0F2547] hover:bg-slate-50 min-h-[40px]"
          >
            Exporter Excel
          </button>
          <button
            type="button"
            onClick={() => setShowNewLead(!showNewLead)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white hover:bg-[#1a3668] min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Nouveau prospect</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Portefeuille actif</p>
          <p className="font-mono-num text-xl font-bold text-[#0F2547] mt-1">{leads.length} prospects</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Valeur pipeline</p>
          <p className="font-mono-num text-xl font-bold text-[#0F2547] mt-1">{formatFCFA(pipelineValue)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Contrats conclus</p>
          <p className="font-mono-num text-xl font-bold text-[#15803D] mt-1">{wonCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Commissions calculées</p>
          <p className="font-mono-num text-xl font-bold text-[#C89B3C] mt-1">{formatFCFA(totalCommissions)}</p>
        </div>
      </div>

      {showNewLead && (
        <form onSubmit={handleCreateLead} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-base font-bold text-[#0F2547]">Ajouter un prospect au pipeline</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input name="fullName" required placeholder="Nom du contact *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="company" placeholder="Entreprise" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="phone" required placeholder="Téléphone / WhatsApp *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="email" type="email" placeholder="Email" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select name="departmentCode" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
              {CMC_DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>{d.name}</option>
              ))}
            </select>
            <input name="estimatedValue" type="number" defaultValue="500000" placeholder="Valeur estimée FCFA" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="commissionRate" type="number" step="0.5" defaultValue="10" placeholder="Commission %" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="nextFollowupAt" type="date" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="notes" placeholder="Notes initiales" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white min-h-[38px]">
              Enregistrer
            </button>
            <button type="button" onClick={() => setShowNewLead(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs text-slate-700 min-h-[38px]">
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* 8-Stage Pipeline Filter Bar */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setStageFilter('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${stageFilter === 'ALL' ? 'bg-white text-[#0F2547] shadow-sm' : 'text-slate-600'}`}
        >
          Toutes ({leads.length})
        </button>
        {CRM_STAGES.map((st, idx) => {
          const cnt = leads.filter((l) => l.stage === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${stageFilter === st ? 'bg-[#0F2547] text-white' : 'text-slate-600 hover:bg-white/60'}`}
            >
              {idx + 1}. {st} ({cnt})
            </button>
          );
        })}
      </div>

      {/* Leads Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Prospect</th>
                <th className="py-3 px-3 font-semibold">Département</th>
                <th className="py-3 px-3 font-semibold text-right">Valeur</th>
                <th className="py-3 px-3 font-semibold">Étape Pipeline</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leads
                .filter((l) => stageFilter === 'ALL' || l.stage === stageFilter)
                .map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F2547]">{lead.full_name} {lead.company ? `· ${lead.company}` : ''}</p>
                      <p className="font-mono-num text-[11px] text-slate-500">{lead.lead_code} · {lead.phone}</p>
                      {lead.notes && <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">{lead.notes}</p>}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{lead.department_code}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#0F2547]">
                      {formatFCFA(lead.estimated_value)}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={lead.stage}
                        onChange={(e) => handleStageChange(lead.id, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2547]"
                      >
                        {CRM_STAGES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedLeadId(selectedLeadId === lead.id ? null : lead.id)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-[11px] font-medium text-[#0F2547] hover:bg-slate-50"
                      >
                        <PhoneCall className="w-3 h-3" />
                        <span>Suivi</span>
                      </button>
                      <a
                        href={buildWhatsAppUrl(`Bonjour ${lead.full_name}, suite à votre dossier ${lead.lead_code} chez Caisse Mutuelle Conseil (CMC)...`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#166534]"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inline Activity Modal/Form */}
      {selectedLeadId && (
        <form onSubmit={handleLogActivity} className="rounded-xl border border-[#0F2547] bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F2547]">Enregistrer un échange ou rendez-vous</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select name="activityType" className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="APPEL">Appel téléphonique</option>
              <option value="WHATSAPP">Échange WhatsApp</option>
              <option value="RDV">Rendez-vous</option>
              <option value="RELANCE">Relance client</option>
              <option value="EMAIL">Email</option>
            </select>
            <input name="scheduledAt" type="datetime-local" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="summary" required placeholder="Compte-rendu / Prochaine action *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-medium text-white">Enregistrer l’activité</button>
            <button type="button" onClick={() => setSelectedLeadId(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs text-slate-700">Fermer</button>
          </div>
        </form>
      )}

      {/* Contracts & Commissions + Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Contrats conclus & Commissions ({contracts.length})</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {contracts.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#0F2547]">{c.client_name}</p>
                  <p className="font-mono-num text-slate-500">
                    {c.contract_code} · Valeur {formatFCFA(c.contract_value)} · Comm. {c.commission_rate}% = {formatFCFA(c.commission_amount)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`font-semibold ${c.status === 'PAYE' ? 'text-[#15803D]' : 'text-amber-700'}`}>{c.status}</span>
                  {c.status === 'ACTIF' && (user.role === 'comptabilite' || user.role === 'direction') && (
                    <button
                      type="button"
                      onClick={() => handlePayCommission(c.id)}
                      className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      <span>Régler</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {contracts.length === 0 && <p className="py-3 text-slate-500">Aucun contrat conclu pour le moment.</p>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Historique récent des activités</h2>
          <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
            {activities.map((a) => (
              <div key={a.id} className="py-2.5">
                <p className="font-semibold text-[#0F2547]">{a.activity_type} · {a.lead_name}</p>
                <p className="text-slate-600 mt-0.5">{a.summary}</p>
              </div>
            ))}
            {activities.length === 0 && <p className="py-3 text-slate-500">Aucune activité enregistrée.</p>}
          </div>
        </div>
      </div>
    </div>
  );
};
