import React, { useState } from 'react';
import {
  Briefcase,
  Calculator,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Repeat,
  UserCheck,
} from 'lucide-react';
import { CMCLogo, ShareButton } from './CMCBrand.tsx';
import { PWAInstallButton } from './PWAInstallAndStatus.tsx';
import { RistourneConsole } from './consoles/RistourneConsole.tsx';
import { CRMConsole } from './consoles/CRMConsole.tsx';
import { AcademyConsole } from './consoles/AcademyConsole.tsx';
import {
  AccountingConsole,
  ClientSpaceConsole,
  DirectionConsole,
} from './consoles/AccountingAndDirectionConsole.tsx';
import type { CMCUser, UserRole } from '../lib/api.ts';
import type { PublicOverviewData } from './PublicSite.tsx';
import { WHATSAPP_DISPLAY } from '../lib/cmcData.ts';

type WorkspaceTab = 'direction' | 'ristourne' | 'crm' | 'comptabilite' | 'academie' | 'client';

interface TabDef {
  id: WorkspaceTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}

const ALL_TABS: TabDef[] = [
  { id: 'direction', label: 'Direction Générale', shortLabel: 'Direction', icon: LayoutDashboard },
  { id: 'ristourne', label: 'CMC Ristourne', shortLabel: 'Ristourne', icon: Repeat },
  { id: 'crm', label: 'CRM & Closing', shortLabel: 'CRM', icon: Briefcase },
  { id: 'comptabilite', label: 'Comptabilité & Contrôle', shortLabel: 'Compta', icon: Calculator },
  { id: 'academie', label: 'Formation & Académie', shortLabel: 'Académie', icon: GraduationCap },
  { id: 'client', label: 'Espace Client & Devis', shortLabel: 'Client', icon: UserCheck },
];

function getAllowedTabs(role: UserRole): TabDef[] {
  switch (role) {
    case 'direction':
      return ALL_TABS;
    case 'comptabilite':
      return ALL_TABS.filter((t) => ['comptabilite', 'ristourne', 'crm', 'academie', 'client'].includes(t.id));
    case 'agent':
      return ALL_TABS.filter((t) => ['crm', 'ristourne', 'client', 'academie'].includes(t.id));
    case 'formateur':
      return ALL_TABS.filter((t) => ['academie', 'client'].includes(t.id));
    case 'participant':
      return ALL_TABS.filter((t) => ['ristourne', 'academie', 'client'].includes(t.id));
    case 'client':
    default:
      return ALL_TABS.filter((t) => ['client', 'academie', 'ristourne'].includes(t.id));
  }
}

export const WorkspaceShell: React.FC<{
  user: CMCUser;
  overview: PublicOverviewData | null;
  onUserUpdated: (u: CMCUser) => void;
  onLogout: () => void;
  onBackToSite: () => void;
  onRefreshPublic: () => void;
}> = ({ user, overview, onUserUpdated, onLogout, onBackToSite, onRefreshPublic }) => {
  const allowedTabs = getAllowedTabs(user.role);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(allowedTabs[0].id);

  const currentTabDef = allowedTabs.find((t) => t.id === activeTab) || allowedTabs[0];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900 pb-20 md:pb-0">
      {/* Desktop Sidebar (256px) */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-[#0F2547] text-white border-r border-slate-800">
        <div className="h-16 px-5 flex items-center border-b border-white/10">
          <CMCLogo inverted showText={false} />
          <span className="ml-2.5 font-display font-bold text-sm tracking-tight">CMC PORTAIL</span>
        </div>

        <div className="px-4 py-3 border-b border-white/10 text-xs">
          <p className="font-semibold text-white truncate">{user.full_name}</p>
          <p className="font-mono-num text-[11px] text-[#C89B3C] mt-0.5">
            {user.cmc_code} · {user.role.toUpperCase()}
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {allowedTabs.map((tab) => {
            const Icon = tab.icon;
            const active = currentTabDef.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors min-h-[42px] ${
                  active ? 'bg-[#15803D] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={onBackToSite}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 min-h-[40px]"
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span>Site public CMC</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-200 hover:bg-red-500/20 min-h-[40px]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
            <span className="text-slate-400 hidden sm:inline">CMC</span>
            <span className="text-slate-400 hidden sm:inline">/</span>
            <span className="font-semibold text-[#0F2547] truncate">{currentTabDef.label}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ShareButton
              title="Plateforme CMC Congo"
              page="accueil"
              label={`WhatsApp ${WHATSAPP_DISPLAY}`}
              variant="whatsapp"
            />
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onBackToSite}
              className="md:hidden rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-[#0F2547] min-h-[38px]"
            >
              Site
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="md:hidden rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 min-h-[38px]"
            >
              Quitter
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          {currentTabDef.id === 'direction' && <DirectionConsole onRefreshPublic={onRefreshPublic} />}
          {currentTabDef.id === 'ristourne' && <RistourneConsole user={user} />}
          {currentTabDef.id === 'crm' && <CRMConsole user={user} />}
          {currentTabDef.id === 'comptabilite' && <AccountingConsole />}
          {currentTabDef.id === 'academie' && (
            <AcademyConsole user={user} courses={overview?.courses || []} onRefreshPublic={onRefreshPublic} />
          )}
          {currentTabDef.id === 'client' && <ClientSpaceConsole user={user} onUserUpdated={onUserUpdated} />}
        </main>
      </div>

      {/* Android Mobile Thumb Navigation Bar (<= 15% sticky cap) */}
      <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200">
        <div
          className="grid items-center h-16"
          style={{ gridTemplateColumns: `repeat(${Math.min(4, allowedTabs.length)}, minmax(0, 1fr))` }}
        >
          {allowedTabs.slice(0, 4).map((tab) => {
            const Icon = tab.icon;
            const active = currentTabDef.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] py-1 ${
                  active ? 'text-[#15803D] font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-0.5 truncate max-w-[72px]">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
