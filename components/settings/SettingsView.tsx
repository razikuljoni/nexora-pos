'use client';

import React, { useState, useEffect } from 'react';
import {
  Settings,
  Building,
  Coffee,
  ShoppingBag,
  Users,
  Database,
  RefreshCw,
  Sliders,
  Check,
  Download,
  Lock,
  FileCheck,
<<<<<<< HEAD
  Archive,
=======
>>>>>>> main
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Location, Register, User as StaffUser, BusinessMode } from '@/lib/types';
import { seedDatabase } from '@/lib/mockData';
import { sound } from '@/lib/audio';
import { syncEngine, type SyncEngineStatus } from '@/lib/services/syncService';
import { ExportArchiveModal } from './ExportArchiveModal';
import { PrintQueueManager } from './PrintQueueManager';

interface SettingsViewProps {
  locations: Location[];
  currentLocation: Location;
  registers: Register[];
  currentRegister: Register;
  users: StaffUser[];
  currentUser: StaffUser;
  businessMode: BusinessMode;
  onSetBusinessMode: (mode: BusinessMode) => void;
  onSwitchLocation: (location: Location) => void;
  onSwitchRegister: (register: Register) => void;
  onSwitchUser: (user: StaffUser) => void;
  onRefreshData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  locations,
  currentLocation,
  registers: _registers,
  currentRegister: _currentRegister,
  users,
  currentUser,
  businessMode,
  onSetBusinessMode,
  onSwitchLocation,
  onSwitchRegister: _onSwitchRegister,
  onSwitchUser,
  onRefreshData,
}) => {
  const [isResetting, setIsResetting] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [lastBackupDate, setLastBackupDate] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('nexora_last_backup_at');
    }
    return null;
  });

  // Background Sync Setting & Status State
  const [syncStatus, setSyncStatus] = useState<SyncEngineStatus>(() => {
    return {
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      isSimulatedOffline: false,
      lastSyncTime: null,
      pendingCount: 0,
      isSyncing: false,
      dbHealthy: true,
      isAutoSyncEnabled:
        typeof window !== 'undefined'
          ? localStorage.getItem('nexora_auto_background_sync_enabled') !== 'false'
          : true,
      autoSyncIntervalSec: 30,
    };
  });

  useEffect(() => {
    let isMounted = true;
    const unsub = syncEngine.subscribe(status => {
      if (isMounted) {
        setSyncStatus(status);
      }
    });
    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  // Real service-worker registration state (never assumed)
  const [swStatus, setSwStatus] = useState<'checking' | 'active' | 'inactive'>('checking');

  useEffect(() => {
    let isMounted = true;
    (async () => {
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        if (isMounted) setSwStatus('inactive');
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const running = !!(reg && (reg.active || reg.installing || reg.waiting));
        if (isMounted) setSwStatus(running ? 'active' : 'inactive');
      } catch {
        if (isMounted) setSwStatus('inactive');
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleResetData = async () => {
    if (confirm('Are you sure you want to reset offline IndexedDB storage with fresh demo data?')) {
      setIsResetting(true);
      try {
        await seedDatabase();
        await onRefreshData();
        sound.playSaleSuccess();
        alert('Database reset successfully with fresh demo catalog, shifts, and outbox records.');
      } catch (err: any) {
        alert(err.message);
      } finally {
        setIsResetting(false);
      }
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 sm:space-y-6 bg-slate-950 text-slate-100">
      {/* Top Header */}
      <div className="border-b border-slate-800 pb-5">
        <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-sky-400" />
          Terminal Settings & Environment
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Configure business operating modes, store locations, staff cashiers, secure database backups, and hardware printers.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-5xl">
        {/* Business Mode (Retail vs Café QSR) */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Business Operating Mode</h2>
              <p className="text-xs text-slate-400">Optimizes POS terminal layout and workflows</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              onClick={() => {
                sound.playClick();
                onSetBusinessMode('RETAIL');
              }}
              className={`p-3.5 rounded-xl border text-left flex flex-col justify-between transition ${
                businessMode === 'RETAIL'
                  ? 'bg-purple-500/15 border-purple-500 text-white shadow-md'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-850'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <ShoppingBag className={`w-5 h-5 ${businessMode === 'RETAIL' ? 'text-purple-400' : 'text-slate-500'}`} />
                {businessMode === 'RETAIL' && <Check className="w-4 h-4 text-purple-400" />}
              </div>
              <div>
                <div className="font-bold text-xs text-white">Retail High-Speed</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Barcode scanning & SKU grids</div>
              </div>
            </button>

            <button
              onClick={() => {
                sound.playClick();
                onSetBusinessMode('CAFE');
              }}
              className={`p-3.5 rounded-xl border text-left flex flex-col justify-between transition ${
                businessMode === 'CAFE'
                  ? 'bg-purple-500/15 border-purple-500 text-white shadow-md'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-850'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <Coffee className={`w-5 h-5 ${businessMode === 'CAFE' ? 'text-purple-400' : 'text-slate-500'}`} />
                {businessMode === 'CAFE' && <Check className="w-4 h-4 text-purple-400" />}
              </div>
              <div>
                <div className="font-bold text-xs text-white">Café / QSR</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Modifiers, tables & KDS tickets</div>
              </div>
            </button>
          </div>
        </div>

        {/* Store Location Selector */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Active Store Location</h2>
              <p className="text-xs text-slate-400">Determines inventory scope and local tax rates</p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {locations.map(loc => {
              const isSelected = loc.id === currentLocation.id;
              return (
                <button
                  key={loc.id}
                  onClick={() => {
                    sound.playClick();
                    onSwitchLocation(loc);
                  }}
                  className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-850'
                  }`}
                >
                  <div>
                    <div className="font-bold text-xs text-white">{loc.name}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{loc.address}</div>
                  </div>
                  <div className="text-right text-[11px] font-mono">
                    <span className="text-slate-400">Tax: {(loc.taxRate * 100).toFixed(2)}%</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Staff Switcher & PIN Security */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Staff Cashier & Roles</h2>
              <p className="text-xs text-slate-400">Active Cashier: {currentUser.name} ({currentUser.role})</p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {users.map(u => {
              const isSelected = u.id === currentUser.id;
              return (
                <button
                  key={u.id}
                  onClick={() => {
                    sound.playClick();
                    onSwitchUser(u);
                  }}
                  className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-850'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center font-bold text-xs text-sky-400">
                      {u.name.slice(0, 1)}
                    </div>
                    <div>
                      <div className="font-bold text-xs text-white">{u.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {isSelected ? 'Active cashier' : 'PIN required to switch'}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-300">
                    {u.role}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Local Data Storage (no cloud sync in this build) */}
        <div id="settings-card-background-sync" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  Data Storage
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border bg-slate-800 text-slate-300 border-slate-700">
                    DEVICE ONLY
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  All sales, inventory and cash records are stored on this device only
                </p>
              </div>
            </div>
          </div>

          {/* Offline behaviour note */}
          <div className="p-3.5 bg-slate-950 border border-slate-800/90 rounded-xl">
            <div className="text-xs font-bold text-white mb-1">Offline behaviour</div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Checkout, refunds and stock adjustments keep working with no network connection.
              Records are written to this device&apos;s local database and are not uploaded anywhere.
            </p>
          </div>

          {/* Device Status */}
          <div className="p-3.5 bg-slate-950/60 border border-slate-800/80 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Network:</span>
              <span className="font-mono font-semibold flex items-center gap-1.5">
                {syncStatus.isOnline ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                    Online {syncStatus.isSimulatedOffline ? '(Simulated Offline)' : '(Active)'}
                  </span>
                ) : (
                  <span className="text-amber-400 flex items-center gap-1">
                    <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                    Offline — terminal keeps working
                  </span>
                )}
              </span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-slate-400">Storage target:</span>
              <span className="font-mono text-slate-300 flex items-center gap-1">
<<<<<<< HEAD
                <Database className="w-3.5 h-3.5 text-slate-400" />
=======
                <Database className="w-3.5 h-3.5 text-slate-500" />
>>>>>>> main
                This device (IndexedDB)
              </span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-slate-400">Cloud sync:</span>
              <span className="font-mono text-slate-400">Not configured</span>
            </div>
          </div>
        </div>

        {/* Thermal Print Queue & Spooler Manager */}
        <PrintQueueManager />

        {/* Secure Data Archive & Off-Site Storage */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                Export Data Archive
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  AES-256-GCM
                </span>
              </h2>
              <p className="text-xs text-slate-400">Secure encrypted JSON backup for off-site disaster recovery</p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Cipher Protocol:</span>
              <span className="font-mono text-sky-400 font-semibold flex items-center gap-1">
                <Lock className="w-3 h-3" /> AES-256-GCM + PBKDF2
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Payload Format:</span>
              <span className="font-mono text-emerald-400 font-semibold">Immutable JSON Archive</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Last Off-Site Archive:</span>
              <span className="font-mono text-slate-300">
                {lastBackupDate ? new Date(lastBackupDate).toLocaleString() : 'Never'}
              </span>
            </div>
          </div>

<<<<<<< HEAD
          <div className="space-y-2 pt-1">
            <button
              id="btn-open-export-archive-modal"
              onClick={() => {
                sound.playClick();
                setIsExportModalOpen(true);
              }}
              className="w-full py-2.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-sky-950"
            >
              <Download className="w-4 h-4" />
              Export Encrypted Database Backup
            </button>
            <button
              id="btn-verify-archive-modal"
              onClick={() => {
                sound.playClick();
                setIsExportModalOpen(true);
              }}
              className="w-full py-2 rounded-xl border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-medium transition flex items-center justify-center gap-1.5"
            >
              <FileCheck className="w-3.5 h-3.5 text-slate-400" />
              Verify / Decrypt Existing Backup
            </button>
          </div>
=======
          <button
            id="btn-open-export-archive-modal"
            onClick={() => {
              sound.playClick();
              setIsExportModalOpen(true);
            }}
            className="w-full py-2.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-md shadow-sky-950"
          >
            <Download className="w-4 h-4" />
            Export Encrypted Archive (.nexo)
          </button>
>>>>>>> main
        </div>

        {/* Offline Storage & Demo Seed */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Offline Storage & Demo Seed</h2>
              <p className="text-xs text-slate-400">IndexedDB persistence layer diagnostics</p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Database Engine:</span>
              <span className="font-mono text-emerald-400 font-semibold">Dexie.js v4 (IndexedDB)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Audio Haptic Engine:</span>
              <span className="font-mono text-sky-400 font-semibold">Web Audio API Synthesizer</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Service Worker:</span>
              <span
                className={`font-mono ${
                  swStatus === 'active'
                    ? 'text-emerald-400'
                    : swStatus === 'inactive'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }`}
              >
                {swStatus === 'checking'
                  ? 'Checking…'
                  : swStatus === 'active'
                    ? '/sw.js (Active Cache)'
                    : '/sw.js (Not registered)'}
              </span>
            </div>
          </div>

          <button
            onClick={handleResetData}
            disabled={isResetting}
            className="w-full py-2.5 rounded-xl border border-rose-500/40 hover:bg-rose-500/10 text-rose-300 text-xs font-bold transition flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${isResetting ? 'animate-spin' : ''}`} />
            Reset Local Demo Database
          </button>
        </div>
      </div>

      <ExportArchiveModal
        isOpen={isExportModalOpen}
        onClose={() => {
          setIsExportModalOpen(false);
          if (typeof window !== 'undefined') {
            setLastBackupDate(localStorage.getItem('nexora_last_backup_at'));
          }
        }}
        currentUser={currentUser}
        allUsers={users}
      />
    </div>
  );
};
