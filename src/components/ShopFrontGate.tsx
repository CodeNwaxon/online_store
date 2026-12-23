'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { doc, onSnapshot } from 'firebase/firestore';
import { FaStore } from 'react-icons/fa';
import { db } from '@/lib/firebase';
import { getShopFrontSettingsId, SHOP_FRONT_CATEGORIES, ShopFrontCategory } from '@/lib/shopFront';

interface ShopFrontGateProps {
  category: ShopFrontCategory;
  children: React.ReactNode;
}

export default function ShopFrontGate({ category, children }: ShopFrontGateProps) {
  const [status, setStatus] = useState<'loading' | 'open' | 'closed' | 'error'>('loading');

  useEffect(() => {
    return onSnapshot(
      doc(db, 'settings', getShopFrontSettingsId(category)),
      snapshot => setStatus(snapshot.data()?.isClosed === true ? 'closed' : 'open'),
      error => {
        console.error(`Failed to load ${category} shop-front status:`, error);
        setStatus('error');
      }
    );
  }, [category]);

  if (status === 'loading') {
    return (
      <div className="min-h-[60vh] flex items-center justify-center" role="status" aria-label="Checking shop availability">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-4 text-center">
        <h1 className="text-2xl font-bold">Shop unavailable</h1>
        <p className="text-muted-foreground">We couldn&apos;t check this shop right now. Please try again later.</p>
        <Link href="/" className="text-primary font-bold hover:underline">Return to home</Link>
      </div>
    );
  }

  if (status === 'closed') {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-white px-4 text-center">
        <div className="w-20 h-20 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-6">
          <FaStore size={32} />
        </div>
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-primary mb-2">
          {SHOP_FRONT_CATEGORIES[category]}
        </p>
        <h1 className="text-3xl md:text-5xl font-black text-slate-900 mb-4">Coming Soon</h1>
        <p className="max-w-lg text-muted-foreground mb-8">
          This shop is temporarily closed. Please check back soon.
        </p>
        <Link href="/" className="rounded-full bg-primary px-6 py-3 font-bold text-white transition-colors hover:bg-primary/90">
          Return to Home
        </Link>
      </div>
    );
  }

  return children;
}
