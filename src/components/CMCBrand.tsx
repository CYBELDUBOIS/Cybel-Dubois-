import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, MessageCircle, QrCode, Share2, X } from 'lucide-react';
import {
  buildShareUrl,
  buildWhatsAppUrl,
  getActiveSiteBranding,
  slugifyInstitution,
  WHATSAPP_DISPLAY,
  type PublicPageId,
} from '../lib/cmcData.ts';

export const CMCLogo: React.FC<{ inverted?: boolean; showText?: boolean }> = ({
  inverted = false,
  showText = true,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="12" fill={inverted ? '#FFFFFF' : '#0F2547'} />
        <rect
          x="5"
          y="5"
          width="54"
          height="54"
          rx="9"
          stroke="#C89B3C"
          strokeWidth="1.75"
          strokeOpacity="0.8"
        />
        <path
          d="M17 32c0-8.8 7.2-16 16-16 4.8 0 9.1 2.1 12 5.4l-4.4 4.1c-1.8-2.2-4.6-3.6-7.6-3.6-5.6 0-10.1 4.5-10.1 10.1s4.5 10.1 10.1 10.1c3.1 0 5.9-1.4 7.7-3.6l4.4 4.1C42.1 45.9 37.8 48 33 48c-8.8 0-16-7.2-16-16z"
          fill={inverted ? '#0F2547' : '#FFFFFF'}
        />
        <path d="M35 32l5.5-5.5 3.3 3.3L49 24.5V36H37.5l2.8-2.8L35 32z" fill="#15803D" />
        <circle cx="49" cy="18" r="2.8" fill="#C89B3C" />
      </svg>
      {showText && (
        <span className={`font-display font-bold tracking-tight text-base ${inverted ? 'text-white' : 'text-[#0F2547]'}`}>
          CAISSE MUTUELLE CONSEIL
        </span>
      )}
    </span>
  );
};

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  page?: PublicPageId;
  extraParams?: Record<string, string>;
  customMessage?: string;
}

export const ShareWhatsAppModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  title,
  page = 'accueil',
  extraParams,
  customMessage,
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [customSlug, setCustomSlug] = useState(getActiveSiteBranding().site_slug);
  const [note, setNote] = useState(customMessage || `Bonjour CMC, je souhaite obtenir des informations sur : ${title}`);

  useEffect(() => {
    if (isOpen) {
      setCustomSlug(getActiveSiteBranding().site_slug);
    }
  }, [isOpen]);

  const shareUrl = buildShareUrl(page, extraParams, customSlug);

  useEffect(() => {
    setNote(customMessage || `Bonjour CMC, je souhaite obtenir des informations sur : ${title}`);
  }, [customMessage, title]);

  useEffect(() => {
    if (!isOpen) return;
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0F2547', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [isOpen, shareUrl]);

  if (!isOpen) return null;

  const fullWhatsAppText = `${note}\n\nLien CMC : ${shareUrl}`;
  const waHref = buildWhatsAppUrl(fullWhatsAppText);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `CMC — ${title}`,
          text: note,
          url: shareUrl,
        });
      } catch {
        // cancelled
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-[#0F2547]">Partager & WhatsApp Business</h3>
            <p className="mt-1 text-xs text-slate-500">
              Connexion directe au guichet WhatsApp CMC ({WHATSAPP_DISPLAY})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nom de l’établissement dans le lien
            </label>
            <input
              type="text"
              value={customSlug}
              onChange={(e) => setCustomSlug(slugifyInstitution(e.target.value) || 'caisse-mutuelle-conseil')}
              placeholder="caisse-mutuelle-conseil"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num text-[#0F2547] focus:border-[#0F2547] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Lien direct personnalisé partageable
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono-num text-slate-700"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-3 py-2 text-xs font-medium text-white hover:bg-[#1a3668] whitespace-nowrap shrink-0 min-h-[38px]"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copié' : 'Copier'}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Message pré-rempli pour WhatsApp Business
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-[#0F2547] focus:outline-none"
            />
          </div>

          {qrDataUrl && (
            <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <img src={qrDataUrl} alt="QR Code lien CMC" className="w-20 h-20 rounded bg-white p-1 border border-slate-200" />
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-medium text-[#0F2547]">QR Code de partage rapide</p>
                <p>Scannez depuis un téléphone Android pour ouvrir ce lien et contacter CMC.</p>
                <a
                  href={qrDataUrl}
                  download={`cmc-qr-${page}.png`}
                  className="inline-flex items-center gap-1 text-[#15803D] font-medium hover:underline"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Télécharger le QR Code</span>
                </a>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#166534] transition-colors min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>Envoyer sur WhatsApp ({WHATSAPP_DISPLAY})</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>

            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-[#0F2547] hover:bg-slate-50 min-h-[44px]"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>Partager</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ShareButton: React.FC<{
  title: string;
  page?: PublicPageId;
  extraParams?: Record<string, string>;
  label?: string;
  variant?: 'outline' | 'whatsapp';
}> = ({ title, page = 'accueil', extraParams, label = 'Partager / WhatsApp', variant = 'outline' }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          variant === 'whatsapp'
            ? 'inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
            : 'inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#0F2547] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
        }
      >
        <Share2 className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
      <ShareWhatsAppModal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={title}
        page={page}
        extraParams={extraParams}
      />
    </>
  );
};
