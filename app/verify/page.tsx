'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  Store,
  Calendar,
  CreditCard,
  ArrowLeft,
  Hash,
  DollarSign,
} from 'lucide-react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { db } from '@/lib/db';
import type { Sale } from '@/lib/types';
import { computeReceiptHash, shortReceiptHash } from '@/lib/services/receiptHash';

type VerifyState =
  | { status: 'checking' }
  | { status: 'verified'; sale: Sale; displayHash: string }
  | { status: 'unverified'; reason: string; orderNumber: string };

function VerifyContent() {
  const searchParams = useSearchParams();
  const orderNumber = searchParams.get('order');
  const urlHash = searchParams.get('hash');

  const [state, setState] = useState<VerifyState>({ status: 'checking' });

  useEffect(() => {
    let ignore = false;

    (async () => {
      if (!orderNumber) {
        if (!ignore) {
          setState({ status: 'unverified', reason: 'No order reference was supplied.', orderNumber: '—' });
        }
        return;
      }

      try {
        // Look up the real stored sale — URL parameters alone are never trusted
        const sale = await db.sales.where('orderNumber').equals(orderNumber).first();

        if (!sale) {
          if (!ignore) {
            setState({
              status: 'unverified',
              reason: 'No matching transaction exists in the store ledger for this order reference.',
              orderNumber,
            });
          }
          return;
        }

        const computedHash = await computeReceiptHash(sale);

        if (!urlHash || urlHash.toLowerCase() !== computedHash.toLowerCase()) {
          if (!ignore) {
            setState({
              status: 'unverified',
              reason: 'The receipt signature does not match the stored transaction record. This link may have been altered.',
              orderNumber,
            });
          }
          return;
        }

        if (!ignore) {
          setState({ status: 'verified', sale, displayHash: shortReceiptHash(computedHash, sale.orderNumber) });
        }
      } catch (err) {
        console.error('[Verify] Lookup failed:', err);
        if (!ignore) {
          setState({
            status: 'unverified',
            reason: 'The ledger could not be read on this device, so authenticity cannot be confirmed.',
            orderNumber,
          });
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [orderNumber, urlHash]);

  if (state.status === 'checking') {
    return (
      <div className="text-slate-400 text-sm flex items-center gap-2">
        <div className="w-4 h-4 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
        <span>Looking up transaction in local ledger...</span>
      </div>
    );
  }

  const isVerified = state.status === 'verified';

  return (
    <motion.div
      initial={{ opacity: 0, y: 28, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden"
    >
      {/* Ambient background glow */}
      <div
        className={`absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 blur-3xl pointer-events-none rounded-full ${
          isVerified ? 'bg-emerald-500/15' : 'bg-amber-500/15'
        }`}
      />

      {/* Status Header */}
      <div
        className={`relative border-b p-6 sm:p-7 text-center space-y-3 ${
          isVerified
            ? 'bg-gradient-to-b from-emerald-500/20 via-emerald-600/10 to-transparent border-emerald-500/20'
            : 'bg-gradient-to-b from-amber-500/20 via-amber-600/10 to-transparent border-amber-500/20'
        }`}
      >
        <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={isVerified ? { scale: [1, 1.35, 1], opacity: [0.3, 0.7, 0.3] } : { scale: 1, opacity: 0.35 }}
            transition={{ duration: 3, repeat: isVerified ? Infinity : 0, ease: 'easeInOut' }}
            className={`absolute inset-0 rounded-2xl blur-md ${isVerified ? 'bg-emerald-400/25' : 'bg-amber-400/25'}`}
          />

          <motion.div
            initial={{ scale: 0, rotate: -25 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.15 }}
            className={`relative z-10 w-14 h-14 text-slate-950 rounded-2xl flex items-center justify-center shadow-xl border ${
              isVerified
                ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/40'
                : 'bg-gradient-to-br from-amber-400 to-amber-600 border-amber-300/40'
            }`}
          >
            {isVerified ? <ShieldCheck className="w-8 h-8 drop-shadow-sm" /> : <ShieldAlert className="w-8 h-8 drop-shadow-sm" />}
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.3 }}
          className="space-y-1.5"
        >
          <h1 className="text-xl font-black tracking-tight text-white">
            {isVerified ? 'Transaction Found in Ledger' : 'Unable to Verify Transaction'}
          </h1>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            {isVerified
              ? 'This order reference and signature match the transaction stored on this device.'
              : state.status === 'unverified'
                ? state.reason
                : ''}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.45 }}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-bold shadow-xs ${
            isVerified
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
          }`}
        >
          {isVerified ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Signature Matches Stored Record</span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Unverified — Do Not Rely On This Link</span>
            </>
          )}
        </motion.div>
      </div>

      {/* Details */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.55 }}
        className="p-6 space-y-5"
      >
        <div className="bg-slate-950/90 rounded-2xl p-4.5 border border-slate-800/90 space-y-3.5 shadow-inner">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-slate-400" />
              <span>Order Reference</span>
            </span>
            <span className="font-mono font-bold text-white text-sm bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-800">
              {state.status === 'verified' ? state.sale.orderNumber : state.orderNumber}
            </span>
          </div>

          {state.status === 'verified' && (
            <>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Receipt Signature</span>
                </span>
                <span className="font-mono text-emerald-400 font-semibold text-xs tracking-wider bg-emerald-950/50 px-2 py-0.5 rounded-lg border border-emerald-900/60">
                  {state.displayHash}
                </span>
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>Transaction Time</span>
                </span>
                <span className="text-slate-200 font-mono text-[11px]">
                  {new Date(state.sale.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-slate-400" />
                  <span>Cashier</span>
                </span>
                <span className="text-slate-200 font-mono text-[11px]">{state.sale.cashierName}</span>
              </div>

              <div className="flex justify-between items-center text-xs border-t border-slate-800/80 pt-3 font-bold">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Amount Paid</span>
                </span>
                <span className="text-emerald-400 font-mono text-lg font-black">${state.sale.total.toFixed(2)}</span>
              </div>
            </>
          )}
        </div>

        {/* Disclosures */}
        <div className="space-y-2.5 text-xs text-slate-400 px-1">
          <div className="flex items-center gap-2.5">
            <Store className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Records are read from the local store ledger on this device.</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Refunds and exchanges follow the store&apos;s posted policy.</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Payment settlement is handled by the store&apos;s payment provider.</span>
          </div>
        </div>

        {/* Return to POS CTA */}
        <div className="pt-2">
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Link
              href="/"
              className="w-full py-3.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-750 border border-slate-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-lg hover:shadow-slate-900/60"
            >
              <ArrowLeft className="w-4 h-4 text-slate-400" />
              <span>Return to Nexora POS Terminal</span>
            </Link>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function VerifyPage() {
  return (
    <main className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 selection:bg-emerald-500 selection:text-white">
      <Suspense
        fallback={
          <div className="text-slate-400 text-sm flex items-center gap-2">
            <div className="w-4 h-4 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
            <span>Verifying transaction certificate...</span>
          </div>
        }
      >
        <VerifyContent />
      </Suspense>
    </main>
  );
}
