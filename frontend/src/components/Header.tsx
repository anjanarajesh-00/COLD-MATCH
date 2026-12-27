import React from 'react';
import {
  Building2,
  ClipboardList,
  Globe,
  Home,
  LogIn,
  LogOut,
  Search,
  SlidersHorizontal,
  Snowflake,
  User as UserIcon,
} from 'lucide-react';
import type { ActiveTab, Lang, User } from '../types';
import { t } from '../i18n';

interface HeaderProps {
  lang: Lang;
  onToggleLang: () => void;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  user: User | null;
  pendingCount: number;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenRanking: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  onToggleLang,
  activeTab,
  onSelectTab,
  user,
  pendingCount,
  onOpenAuth,
  onLogout,
  onOpenRanking,
}) => {
  const canAccessOwner = user && (user.role === 'owner' || user.role === 'dual');

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <button
          id="brand-home-btn"
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 text-left group"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-700 to-cyan-600 text-white shadow-sm shadow-teal-900/20 transition group-hover:scale-105">
            <Snowflake className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-slate-900">
                CoolMatch
              </span>
              <span className="rounded bg-teal-50 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-teal-800 border border-teal-200/80">
                KL v2
              </span>
            </div>
            <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
              {t(lang, 'brandSub')}
            </p>
          </div>
        </button>

        {/* Primary nav */}
        <nav className="flex items-center gap-1 rounded-xl bg-slate-100/90 p-1 border border-slate-200/70">
          <button
            id="nav-home"
            type="button"
            onClick={() => onSelectTab('home')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === 'home'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Home className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t(lang, 'navHome')}</span>
          </button>
          <button
            id="nav-search"
            type="button"
            onClick={() => onSelectTab('search')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === 'search'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t(lang, 'navSearch')}</span>
          </button>
          <button
            id="nav-bookings"
            type="button"
            onClick={() => onSelectTab('bookings')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === 'bookings'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t(lang, 'navBookings')}</span>
            {pendingCount > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            id="nav-owner"
            type="button"
            onClick={() => onSelectTab('owner')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === 'owner'
                ? 'bg-white text-teal-800 shadow-xs'
                : canAccessOwner
                ? 'text-slate-600 hover:text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t(lang, 'navOwner')}</span>
          </button>
        </nav>

        {/* Right controls */}
        <div className="flex items-center gap-2">
          <button
            id="ranking-model-btn"
            type="button"
            onClick={onOpenRanking}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-300 hover:text-teal-800 lg:flex"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t(lang, 'rankingBtn')}
          </button>

          <button
            id="lang-toggle-btn"
            type="button"
            onClick={onToggleLang}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-300 hover:text-teal-800"
            title="Switch English / Malayalam"
          >
            <Globe className="h-3.5 w-3.5" />
            <span className="font-mono-num">{lang === 'en' ? 'EN' : 'ML'}</span>
          </button>

          {user ? (
            <div className="flex items-center gap-1.5">
              <div className="hidden items-center gap-2 rounded-lg border border-teal-200/80 bg-teal-50/70 px-2.5 py-1 sm:flex">
                <UserIcon className="h-3.5 w-3.5 text-teal-700" />
                <div className="leading-tight">
                  <div className="text-[11px] font-bold text-slate-900">{user.name.split(' ')[0]}</div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-teal-700">
                    {user.role}
                  </div>
                </div>
              </div>
              <button
                id="logout-btn"
                type="button"
                onClick={onLogout}
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                title={t(lang, 'signOut')}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{t(lang, 'signOut')}</span>
              </button>
            </div>
          ) : (
            <button
              id="signin-btn"
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{t(lang, 'signIn')}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
