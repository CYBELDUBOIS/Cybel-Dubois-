import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, Plus, ShieldAlert, MessageCircle } from 'lucide-react';
import { apiRequest, type CMCUser } from '../../lib/api.ts';
import { buildWhatsAppUrl, exportCsvExcel, formatFCFA, WHATSAPP_DISPLAY } from '../../lib/cmcData.ts';
import { PrintableDocumentModal, type PrintableDocument } from '../ReceiptAndCertPrint.tsx';
import { ShareButton } from '../CMCBrand.tsx';

interface GroupStats {
  memberCount: number;
  confirmedPrincipal: number;
  confirmedFees: number;
  confirmedPenalties: number;
  pendingAmount: number;
  pendingCount: number;
  totalDistributed: number;
  scheduledAmount: number;
  isolatedBalance: number;
}

interface RistourneGroup {
  id: number;
  code: string;
  name: string;
  description: string;
  contribution_amount: number;
  frequency: string;
  duration_months: number;
  management_fee_pct: number;
  late_penalty_pct: number;
  start_date: string;
  status: string;
  stats: GroupStats;
}

interface GroupLedger {
  group: RistourneGroup;
  stats: GroupStats;
  members: Array<{
    id: number;
    participant_code: string;
    full_name: string;
    phone: string;
    payout_order: number;
    status: string;
  }>;
  contributions: Array<{
    id: number;
    member_id: number;
    member_name: string;
    participant_code: string;
    period_label: string;
    amount: number;
    fee_amount: number;
    penalty_amount: number;
    total_paid: number;
    payment_method: string;
    transaction_ref: string;
    proof_note: string;
    status: string;
    receipt_number: string;
    created_at: string;
  }>;
  distributions: Array<{
    id: number;
    member_id: number;
    member_name: string;
    participant_code: string;
    cycle_label: string;
    gross_amount: number;
    fee_retained: number;
    net_amount: number;
    scheduled_date: string;
    status: string;
    receipt_number: string;
  }>;
  claims: Array<{
    id: number;
    member_name: string;
    participant_code: string;
    subject: string;
    message: string;
    status: string;
    resolution_note: string;
    created_at: string;
  }>;
}

export const RistourneConsole: React.FC<{ user: CMCUser }> = ({ user }) => {
  const [groups, setGroups] = useState<RistourneGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [ledger, setLedger] = useState<GroupLedger | null>(null);
  const [mySpace, setMySpace] = useState<{
    memberships: Array<Record<string, unknown>>;
    contributions: Array<Record<string, unknown>>;
    distributions: Array<Record<string, unknown>>;
    claims: Array<Record<string, unknown>>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);
  const [showCreateGroup, setShowCreateGroup] = useState(false);

  const isStaff = ['direction', 'comptabilite', 'agent'].includes(user.role);
  const canCreateGroup = ['direction', 'comptabilite', 'agent'].includes(user.role);
  const canConfirmCompta = ['direction', 'comptabilite'].includes(user.role);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, mRes] = await Promise.all([
        apiRequest<{ groups: RistourneGroup[] }>('/api/ristourne/groups'),
        apiRequest<{
          memberships: Array<Record<string, unknown>>;
          contributions: Array<Record<string, unknown>>;
          distributions: Array<Record<string, unknown>>;
          claims: Array<Record<string, unknown>>;
        }>('/api/ristourne/my-space'),
      ]);
      setGroups(gRes.groups);
      setMySpace(mRes);
      if (gRes.groups.length > 0 && !selectedGroupId) {
        setSelectedGroupId(gRes.groups[0].id);
      }
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur de chargement.' });
    } finally {
      setLoading(false);
    }
  }, [selectedGroupId]);

  const loadLedger = useCallback(async (gid: number) => {
    try {
      const data = await apiRequest<GroupLedger>(`/api/ristourne/groups/${gid}/ledger`);
      setLedger(data);
    } catch {
      setLedger(null);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    if (selectedGroupId) {
      loadLedger(selectedGroupId);
    }
  }, [selectedGroupId, loadLedger]);

  const handleCreateGroup = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ group: RistourneGroup }>('/api/ristourne/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: fd.get('name'),
          description: fd.get('description'),
          contributionAmount: fd.get('contributionAmount'),
          frequency: fd.get('frequency'),
          durationMonths: fd.get('durationMonths'),
          managementFeePct: fd.get('managementFeePct'),
          latePenaltyPct: fd.get('latePenaltyPct'),
        }),
      });
      setFeedback({ type: 'ok', text: `Groupe ${res.group.code} créé avec comptabilité isolée.` });
      setShowCreateGroup(false);
      await loadGroups();
      setSelectedGroupId(res.group.id);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création groupe.' });
    }
  };

  const handleAddMember = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedGroupId) return;
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ participantCode: string }>('/api/ristourne/members', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroupId,
          fullName: fd.get('fullName') || user.full_name,
          phone: fd.get('phone') || user.phone,
        }),
      });
      setFeedback({ type: 'ok', text: `Participant inscrit (${res.participantCode}).` });
      e.currentTarget.reset();
      await loadGroups();
      await loadLedger(selectedGroupId);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur inscription.' });
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedGroupId) return;
    setFeedback(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ receiptNumber: string }>('/api/ristourne/contributions', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroupId,
          memberId: fd.get('memberId'),
          periodLabel: fd.get('periodLabel'),
          amount: fd.get('amount'),
          penaltyAmount: fd.get('penaltyAmount') || 0,
          paymentMethod: fd.get('paymentMethod'),
          transactionRef: fd.get('transactionRef'),
          proofNote: fd.get('proofNote'),
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Paiement enregistré en attente de vérification (${res.receiptNumber}). Aucun paiement n’est confirmé sans validation.`,
      });
      e.currentTarget.reset();
      await loadGroups();
      await loadLedger(selectedGroupId);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur soumission paiement.' });
    }
  };

  const handleVerifyContribution = async (contribId: number, decision: 'APPROVE' | 'REJECT') => {
    if (!selectedGroupId) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{ status: string }>(`/api/ristourne/contributions/${contribId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      setFeedback({ type: 'ok', text: `Statut mis à jour : ${res.status}` });
      await loadGroups();
      await loadLedger(selectedGroupId);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur de validation.' });
    }
  };

  const handleCreateDistribution = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedGroupId || !ledger) return;
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ receiptNumber: string }>('/api/ristourne/distributions', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroupId,
          memberId: fd.get('memberId'),
          cycleLabel: fd.get('cycleLabel'),
          grossAmount: fd.get('grossAmount'),
          feeRetained: fd.get('feeRetained') || 0,
          scheduledDate: fd.get('scheduledDate'),
          markPaid: fd.get('markPaid') === 'on',
        }),
      });
      setFeedback({ type: 'ok', text: `Distribution enregistrée (${res.receiptNumber}).` });
      e.currentTarget.reset();
      await loadGroups();
      await loadLedger(selectedGroupId);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur distribution.' });
    }
  };

  const handleDistributionAction = async (distId: number, action: 'PAY' | 'BENEFICIARY_CONFIRM') => {
    if (!selectedGroupId) return;
    try {
      await apiRequest(`/api/ristourne/distributions/${distId}/confirm`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      setFeedback({ type: 'ok', text: 'Distribution mise à jour.' });
      await loadGroups();
      await loadLedger(selectedGroupId);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur mise à jour.' });
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedGroupId) return;
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest('/api/ristourne/claims', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroupId,
          memberId: fd.get('memberId'),
          subject: fd.get('subject'),
          message: fd.get('message'),
        }),
      });
      setFeedback({ type: 'ok', text: 'Réclamation transmise à la direction CMC.' });
      e.currentTarget.reset();
      await loadLedger(selectedGroupId);
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erreur envoi réclamation.' });
    }
  };

  const handleExportExcel = () => {
    if (!ledger) return;
    exportCsvExcel(
      `CMC-Ristourne-${ledger.group.code}.csv`,
      ['Reçu', 'Participant', 'Code Membre', 'Période', 'Principal FCFA', 'Frais FCFA', 'Pénalité FCFA', 'Total FCFA', 'Mode', 'Référence', 'Statut', 'Date'],
      ledger.contributions.map((c) => [
        c.receipt_number,
        c.member_name,
        c.participant_code,
        c.period_label,
        c.amount,
        c.fee_amount,
        c.penalty_amount,
        c.total_paid,
        c.payment_method,
        c.transaction_ref,
        c.status,
        c.created_at,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2547]">
            {isStaff ? 'CMC Ristourne — Gestion Multi-Groupes Isolés' : 'Mon Espace Participant Ristourne'}
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Comptabilité analytique stricte par groupe · Protection anti-doublon & double validation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ShareButton
            title={ledger ? `Groupe Ristourne ${ledger.group.name}` : 'CMC Ristourne'}
            page="ristourne"
            label="Inviter via WhatsApp"
            variant="whatsapp"
          />
          {canCreateGroup && (
            <button
              type="button"
              onClick={() => setShowCreateGroup(!showCreateGroup)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2547] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1a3668] min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Nouveau groupe</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border p-3.5 text-sm flex items-start gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {showCreateGroup && canCreateGroup && (
        <form onSubmit={handleCreateGroup} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F2547]">Créer un nouveau groupe de ristourne</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input name="name" required placeholder="Nom du groupe *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input name="contributionAmount" type="number" required min="1000" placeholder="Cotisation FCFA *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select name="frequency" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="MENSUELLE">Mensuelle</option>
              <option value="BI_MENSUELLE">Bi-mensuelle</option>
              <option value="HEBDOMADAIRE">Hebdomadaire</option>
            </select>
            <input name="durationMonths" type="number" required min="1" defaultValue="10" placeholder="Durée (mois) *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input name="managementFeePct" type="number" step="0.1" defaultValue="2.0" placeholder="Frais de gestion (%)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input name="latePenaltyPct" type="number" step="0.1" defaultValue="5.0" placeholder="Pénalité retard (%)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <input name="description" placeholder="Description / Règlement du groupe" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white hover:bg-[#166534] min-h-[40px]">
              Créer le groupe isolé
            </button>
            <button type="button" onClick={() => setShowCreateGroup(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs text-slate-700 min-h-[40px]">
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Participant Personal Summary */}
      {mySpace && mySpace.memberships.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Mes adhésions actives ({mySpace.memberships.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mySpace.memberships.map((m) => (
              <button
                key={String(m.id)}
                type="button"
                onClick={() => setSelectedGroupId(Number(m.group_id))}
                className="text-left rounded-lg border border-slate-200 bg-slate-50 p-3.5 hover:border-[#0F2547] transition-colors"
              >
                <p className="font-mono-num text-xs font-semibold text-[#15803D]">{String(m.participant_code)}</p>
                <p className="font-semibold text-sm text-[#0F2547] mt-0.5">{String(m.group_name)}</p>
                <p className="text-xs text-slate-600 mt-1">
                  Tour n°{String(m.payout_order)} · {formatFCFA(Number(m.contribution_amount))} ({String(m.frequency)})
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement des groupes Ristourne...</div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Aucun groupe de ristourne créé dans cet environnement. {canCreateGroup ? 'Cliquez sur « Nouveau groupe » pour démarrer.' : ''}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Group Selector List */}
          <div className="lg:col-span-4 space-y-3">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGroupId(g.id)}
                className={`w-full text-left rounded-xl border p-4 transition-colors ${
                  selectedGroupId === g.id
                    ? 'border-[#0F2547] bg-[#0F2547] text-white'
                    : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="flex justify-between items-center text-xs opacity-80">
                  <span className="font-mono-num">{g.code}</span>
                  <span>{g.stats.memberCount} membres</span>
                </div>
                <p className="font-bold text-sm mt-1">{g.name}</p>
                <div className="mt-3 pt-2.5 border-t border-current/15 flex justify-between text-xs">
                  <span className="opacity-80">Solde isolé</span>
                  <span className="font-mono-num font-bold">{formatFCFA(g.stats.isolatedBalance)}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Active Isolated Group Ledger */}
          {ledger && (
            <div className="lg:col-span-8 space-y-6">
              {/* Isolated Metrics */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono-num text-xs text-slate-500">{ledger.group.code} · {ledger.group.frequency}</p>
                    <h2 className="text-xl font-bold text-[#0F2547]">{ledger.group.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0F2547] hover:bg-slate-50 min-h-[38px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exporter Excel (CSV)</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xs text-slate-500">Solde isolé net</p>
                    <p className="font-mono-num text-base font-bold text-[#15803D]">{formatFCFA(ledger.stats.isolatedBalance)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Cotisations confirmées</p>
                    <p className="font-mono-num text-base font-bold text-[#0F2547]">{formatFCFA(ledger.stats.confirmedPrincipal)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Frais & Pénalités</p>
                    <p className="font-mono-num text-base font-bold text-[#0F2547]">
                      {formatFCFA(ledger.stats.confirmedFees + ledger.stats.confirmedPenalties)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">En attente validation</p>
                    <p className="font-mono-num text-base font-bold text-amber-700">
                      {ledger.stats.pendingCount} ({formatFCFA(ledger.stats.pendingAmount)})
                    </p>
                  </div>
                </div>
              </div>

              {/* Enroll Member + Submit Contribution */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <form onSubmit={handleAddMember} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0F2547]">
                    {isStaff ? 'Inscrire un participant au groupe' : 'Rejoindre ce groupe de ristourne'}
                  </h3>
                  {isStaff && (
                    <>
                      <input name="fullName" required placeholder="Nom complet *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                      <input name="phone" required placeholder="Téléphone (+242...) *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                    </>
                  )}
                  <button type="submit" className="w-full rounded-lg bg-[#0F2547] py-2 text-xs font-medium text-white hover:bg-[#1a3668] min-h-[40px]">
                    {isStaff ? 'Attribuer un identifiant unique' : 'Confirmer mon adhésion'}
                  </button>
                </form>

                <form onSubmit={handleSubmitPayment} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0F2547]">Enregistrer un paiement (Anti-Doublon)</h3>
                  <select name="memberId" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                    <option value="">Sélectionner le participant *</option>
                    {ledger.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.participant_code})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input name="periodLabel" required placeholder="Période (ex: Mois 03) *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                    <input name="amount" type="number" required defaultValue={ledger.group.contribution_amount} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select name="paymentMethod" className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                      <option value="MTN_MOMO">MTN Mobile Money</option>
                      <option value="AIRTEL_MONEY">Airtel Money</option>
                      <option value="MANUEL">Paiement Manuel / Caisse</option>
                    </select>
                    <input name="transactionRef" required placeholder="Réf. Transaction unique *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num uppercase" />
                  </div>
                  <input name="proofNote" placeholder="Preuve / N° bordereau ou SMS opérateur" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <button type="submit" className="w-full rounded-lg bg-[#15803D] py-2 text-xs font-medium text-white hover:bg-[#166534] min-h-[40px]">
                    Soumettre pour vérification
                  </button>
                </form>
              </div>

              {/* Contributions & 2-Level Verification Table */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F2547]">Journal des cotisations ({ledger.contributions.length})</h3>
                  <span className="text-xs text-slate-500">Frais {ledger.group.management_fee_pct}%</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Participant</th>
                        <th className="py-2.5 px-3 font-semibold">Période</th>
                        <th className="py-2.5 px-3 font-semibold">Réf. & Mode</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                        <th className="py-2.5 px-3 font-semibold">Statut</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ledger.contributions.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-4">
                            <p className="font-semibold text-slate-900">{c.member_name}</p>
                            <p className="font-mono-num text-[11px] text-slate-500">{c.participant_code}</p>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{c.period_label}</td>
                          <td className="py-2.5 px-3">
                            <p className="font-mono-num font-medium text-slate-800">{c.transaction_ref}</p>
                            <p className="text-[11px] text-slate-500">{c.payment_method}</p>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#0F2547]">
                            {formatFCFA(c.total_paid)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`font-medium ${
                                c.status === 'CONFIRME_COMPTA'
                                  ? 'text-[#15803D]'
                                  : c.status === 'REJETE'
                                  ? 'text-red-600'
                                  : 'text-amber-700'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {c.status === 'EN_ATTENTE' && (user.role === 'agent' || user.role === 'direction') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleVerifyContribution(c.id, 'APPROVE')}
                                  className="rounded bg-[#0F2547] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1a3668]"
                                >
                                  Vérifier N1
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleVerifyContribution(c.id, 'REJECT')}
                                  className="rounded border border-red-300 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50"
                                >
                                  Rejeter
                                </button>
                              </>
                            )}
                            {c.status === 'VERIFIE_AGENT' && canConfirmCompta && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleVerifyContribution(c.id, 'APPROVE')}
                                  className="rounded bg-[#15803D] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#166534]"
                                >
                                  Confirmer Compta N2
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleVerifyContribution(c.id, 'REJECT')}
                                  className="rounded border border-red-300 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50"
                                >
                                  Rejeter
                                </button>
                              </>
                            )}
                            {c.status === 'CONFIRME_COMPTA' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPrintDoc({
                                    type: 'RECEIPT',
                                    documentNumber: c.receipt_number,
                                    title: 'Reçu Officiel de Cotisation Ristourne',
                                    holderName: c.member_name,
                                    holderCode: c.participant_code,
                                    groupOrCourse: `${ledger.group.name} (${ledger.group.code}) — ${c.period_label}`,
                                    amountFcfa: c.amount,
                                    feesFcfa: c.fee_amount,
                                    penaltyFcfa: c.penalty_amount,
                                    paymentMethod: c.payment_method,
                                    transactionRef: c.transaction_ref,
                                    dateStr: c.created_at,
                                    statusLabel: 'Confirmé par la Comptabilité CMC',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-[#0F2547] hover:bg-slate-100"
                              >
                                <FileText className="w-3 h-3" />
                                <span>Reçu PDF</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Distributions Section */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F2547]">Calendrier & Distributions ({ledger.distributions.length})</h3>
                </div>

                {canConfirmCompta && (
                  <form onSubmit={handleCreateDistribution} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                    <select name="memberId" required className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
                      <option value="">Bénéficiaire *</option>
                      {ledger.members.map((m) => (
                        <option key={m.id} value={m.id}>Tour #{m.payout_order} — {m.full_name}</option>
                      ))}
                    </select>
                    <input name="cycleLabel" required placeholder="Libellé tour *" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                    <input name="grossAmount" type="number" required placeholder="Montant brut *" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                    <input name="scheduledDate" type="date" required className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                    <button type="submit" className="rounded bg-[#0F2547] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1a3668]">
                      Programmer
                    </button>
                  </form>
                )}

                <div className="divide-y divide-slate-100 text-xs">
                  {ledger.distributions.map((d) => (
                    <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#0F2547]">
                          {d.cycle_label} · {d.member_name} ({d.participant_code})
                        </p>
                        <p className="text-slate-500 font-mono-num">
                          Échéance : {d.scheduled_date} · Net : {formatFCFA(d.net_amount)} · {d.status}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {d.status === 'PROGRAMMEE' && canConfirmCompta && (
                          <button
                            type="button"
                            onClick={() => handleDistributionAction(d.id, 'PAY')}
                            className="rounded bg-[#15803D] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#166534]"
                          >
                            Verser
                          </button>
                        )}
                        {d.status === 'VERSEE' && (
                          <button
                            type="button"
                            onClick={() => handleDistributionAction(d.id, 'BENEFICIARY_CONFIRM')}
                            className="rounded bg-[#C89B3C] px-3 py-1.5 text-[11px] font-semibold text-[#0F2547]"
                          >
                            Confirmer réception
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              type: 'RECEIPT',
                              documentNumber: d.receipt_number,
                              title: 'Bordereau Officiel de Distribution Ristourne',
                              holderName: d.member_name,
                              holderCode: d.participant_code,
                              groupOrCourse: `${ledger.group.name} — ${d.cycle_label}`,
                              amountFcfa: d.net_amount,
                              dateStr: d.scheduled_date,
                              statusLabel: d.status,
                            })
                          }
                          className="rounded border border-slate-300 px-2.5 py-1.5 text-[11px] text-[#0F2547] hover:bg-slate-50"
                        >
                          PDF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Participant Claims */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F2547]">Réclamations & Support ({ledger.claims.length})</h3>
                  <a
                    href={buildWhatsAppUrl(`Bonjour CMC, réclamation concernant le groupe ${ledger.group.name} (${ledger.group.code}).`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Escalade WhatsApp {WHATSAPP_DISPLAY}</span>
                  </a>
                </div>

                <form onSubmit={handleSubmitClaim} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <select name="memberId" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                    <option value="">Membre *</option>
                    {ledger.members.map((m) => (
                      <option key={m.id} value={m.id}>{m.full_name}</option>
                    ))}
                  </select>
                  <input name="subject" required placeholder="Objet *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <input name="message" required placeholder="Détail de la réclamation *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <button type="submit" className="rounded-lg bg-[#0F2547] px-3 py-2 text-xs font-medium text-white hover:bg-[#1a3668]">
                    Soumettre
                  </button>
                </form>

                {ledger.claims.length > 0 && (
                  <div className="divide-y divide-slate-100 text-xs">
                    {ledger.claims.map((cl) => (
                      <div key={cl.id} className="py-2.5 flex justify-between gap-4">
                        <div>
                          <p className="font-semibold text-slate-900">{cl.subject} — {cl.member_name}</p>
                          <p className="text-slate-600">{cl.message}</p>
                        </div>
                        <span className="font-medium text-[#0F2547] shrink-0">{cl.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <PrintableDocumentModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
