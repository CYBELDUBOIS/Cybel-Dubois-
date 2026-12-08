import React from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import { CMCLogo } from './CMCBrand.tsx';
import { formatFCFA, WHATSAPP_DISPLAY } from '../lib/cmcData.ts';

export interface PrintableDocument {
  type: 'RECEIPT' | 'CERTIFICATE';
  documentNumber: string;
  title: string;
  holderName: string;
  holderCode?: string;
  groupOrCourse: string;
  amountFcfa?: number;
  feesFcfa?: number;
  penaltyFcfa?: number;
  paymentMethod?: string;
  transactionRef?: string;
  dateStr: string;
  statusLabel: string;
  extraLine?: string;
}

export const PrintableDocumentModal: React.FC<{
  doc: PrintableDocument | null;
  onClose: () => void;
}> = ({ doc, onClose }) => {
  if (!doc) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-xl bg-white border border-slate-200 shadow-2xl p-6 sm:p-8">
        <div className="no-print flex items-center justify-between border-b border-slate-200 pb-4 mb-6">
          <span className="text-sm font-semibold text-[#0F2547]">
            {doc.type === 'RECEIPT' ? 'Aperçu Reçu Officiel (PDF)' : 'Aperçu Attestation Officielle (PDF)'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2547] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1a3668]"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimer / Enregistrer PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="border border-slate-300 rounded-lg p-6 bg-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <CMCLogo />
              <p className="mt-1.5 text-xs text-slate-500">
                CONSEIL – CLOSING – SOLUTIONS FINANCIÈRES · République du Congo
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-slate-500">N° Document</p>
              <p className="font-mono-num text-sm font-semibold text-[#0F2547]">{doc.documentNumber}</p>
              <p className="text-xs text-slate-500 mt-0.5">{doc.dateStr}</p>
            </div>
          </div>

          <div className="mt-6">
            <h2 className="text-lg font-bold text-[#0F2547]">{doc.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.groupOrCourse}</p>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-lg p-4 border border-slate-200 text-sm">
            <div>
              <p className="text-xs text-slate-500">Titulaire</p>
              <p className="font-semibold text-slate-900">{doc.holderName}</p>
              {doc.holderCode && <p className="font-mono-num text-xs text-slate-600 mt-0.5">ID : {doc.holderCode}</p>}
            </div>
            <div>
              <p className="text-xs text-slate-500">Statut de vérification</p>
              <p className="inline-flex items-center gap-1.5 font-semibold text-[#15803D]">
                <CheckCircle2 className="w-4 h-4" />
                <span>{doc.statusLabel}</span>
              </p>
              {doc.transactionRef && (
                <p className="font-mono-num text-xs text-slate-600 mt-0.5">
                  Réf : {doc.transactionRef} ({doc.paymentMethod})
                </p>
              )}
            </div>
          </div>

          {doc.type === 'RECEIPT' && doc.amountFcfa !== undefined && (
            <div className="mt-5 border-t border-b border-slate-200 py-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Montant principal</span>
                <span className="font-mono-num font-medium">{formatFCFA(doc.amountFcfa)}</span>
              </div>
              {Boolean(doc.feesFcfa) && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Frais de gestion CMC</span>
                  <span className="font-mono-num">{formatFCFA(doc.feesFcfa)}</span>
                </div>
              )}
              {Boolean(doc.penaltyFcfa) && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Pénalité de retard</span>
                  <span className="font-mono-num">{formatFCFA(doc.penaltyFcfa)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-[#0F2547]">
                <span>Total vérifié</span>
                <span className="font-mono-num">
                  {formatFCFA((doc.amountFcfa || 0) + (doc.feesFcfa || 0) + (doc.penaltyFcfa || 0))}
                </span>
              </div>
            </div>
          )}

          {doc.extraLine && <p className="mt-4 text-sm text-slate-700 leading-relaxed">{doc.extraLine}</p>}

          <div className="mt-6 pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between text-xs text-slate-500 gap-2">
            <span>Caisse Mutuelle Conseil (CMC) · Brazzaville, République du Congo</span>
            <span>Support WhatsApp Business : {WHATSAPP_DISPLAY}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
