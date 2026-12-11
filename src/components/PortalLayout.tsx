import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export interface NavTab {
  id: string;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
}

interface PortalLayoutProps {
  portalTitle: string;
  breadcrumb: string;
  tabs: NavTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  portalTitle,
  breadcrumb,
  tabs,
  activeTab,
  onTabChange,
  headerAction,
  children,
}) => {
  const { user, mode, fallbackNotice, dismissFallbackNotice, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [tabHistory, setTabHistory] = useState<string[]>([]);
  const prevTabRef = useRef<string>(activeTab);
  const goingBackRef = useRef(false);

  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      if (goingBackRef.current) {
        goingBackRef.current = false;
      } else {
        const previous = prevTabRef.current;
        setTabHistory((prev) => (prev[prev.length - 1] === previous ? prev : [...prev, previous]));
      }
      prevTabRef.current = activeTab;
    }
  }, [activeTab]);

  const homeTabId = tabs[0]?.id;
  const canGoBackInTabs = tabHistory.length > 0 || (homeTabId !== undefined && activeTab !== homeTabId);

  const handleBack = () => {
    if (tabHistory.length > 0) {
      const nextHistory = [...tabHistory];
      const prevTab = nextHistory.pop()!;
      setTabHistory(nextHistory);
      goingBackRef.current = true;
      onTabChange(prevTab);
      return;
    }
    if (homeTabId && activeTab !== homeTabId) {
      goingBackRef.current = true;
      onTabChange(homeTabId);
      return;
    }
    logout();
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-stone-200/90 px-4 py-5">
      <div>
        <div className="px-2 pb-5 border-b border-stone-100">
          <div className="text-lg font-bold tracking-tight text-[#14532D]">CampusBite</div>
          <div className="mt-1 text-xs text-stone-500">
            {portalTitle} · {mode === 'DEMO_MODE' ? 'Demo Mode' : 'Live Server'}
          </div>
        </div>

        <nav className="mt-5 space-y-1" aria-label="Dashboard navigation">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onTabChange(tab.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#1F2937] hover:bg-[#F8FAF5] hover:text-[#14532D]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0">{tab.icon}</span>
                  <span className="truncate">{tab.label}</span>
                </span>
                {tab.badgeCount !== undefined && tab.badgeCount > 0 && (
                  <span
                    className={`ml-2 text-xs font-mono tabular-nums ${
                      active ? 'text-[#22C55E]' : 'text-[#F59E0B] font-semibold'
                    }`}
                  >
                    {tab.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-stone-100">
        <div className="px-2">
          <div className="text-sm font-semibold text-[#1F2937] truncate">{user?.fullName}</div>
          <div className="text-xs text-stone-500 font-mono truncate">{user?.identifier}</div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#1F2937] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 bg-white/95 backdrop-blur-xs border-b border-stone-200/90 px-4 sm:px-6 lg:px-8 h-16">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-stone-600 hover:bg-stone-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleBack}
              title={canGoBackInTabs ? 'Go back to previous page' : 'Back to Login Portal'}
              aria-label={canGoBackInTabs ? 'Go back to previous page' : 'Back to Login Portal'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-[#F8FAF5] px-2.5 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-50 transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="text-sm font-medium text-stone-500 truncate">
              <span className="text-[#14532D] font-semibold">{portalTitle}</span>
              <span className="mx-2 text-stone-300">/</span>
              <span className="text-[#1F2937]">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {mode === 'DEMO_MODE' && (
              <span className="hidden sm:inline text-xs font-medium text-[#B45309] whitespace-nowrap">
                Demo Mode Active
              </span>
            )}
            {headerAction}
          </div>
        </header>

        {fallbackNotice && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>{fallbackNotice}</span>
            </div>
            <button
              type="button"
              onClick={dismissFallbackNotice}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
