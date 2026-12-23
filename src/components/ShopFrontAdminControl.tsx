'use client';

import { FormEvent, useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { FaLock, FaStore, FaTimes } from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import { db } from '@/lib/firebase';
import { getShopFrontSettingsId, SHOP_FRONT_CATEGORIES, ShopFrontCategory } from '@/lib/shopFront';

interface ShopFrontAdminControlProps {
  category: ShopFrontCategory;
}

export default function ShopFrontAdminControl({ category }: ShopFrontAdminControlProps) {
  const [isClosed, setIsClosed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    return onSnapshot(
      doc(db, 'settings', getShopFrontSettingsId(category)),
      snapshot => {
        setIsClosed(snapshot.data()?.isClosed === true);
        setStatusError(false);
        setIsLoading(false);
      },
      error => {
        console.error(`Failed to load ${category} shop-front status:`, error);
        setStatusError(true);
        setIsLoading(false);
        toast.error('Could not load shop-front status.');
      }
    );
  }, [category]);

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsVerifying(true);

    try {
      const settingsSnapshot = await getDoc(doc(db, 'settings', 'general'));
      const correctPasskey = settingsSnapshot.data()?.passkey || 'admin1234';

      if (password !== correctPasskey) {
        toast.error('Incorrect CEO passkey.');
        setPassword('');
        return;
      }

      await setDoc(
        doc(db, 'settings', getShopFrontSettingsId(category)),
        { isClosed: !isClosed, updatedAt: new Date().toISOString() },
        { merge: true }
      );

      toast.success(`${SHOP_FRONT_CATEGORIES[category]} shop front ${isClosed ? 'opened' : 'closed'}.`);
      setIsModalOpen(false);
      setPassword('');
    } catch (error) {
      console.error(`Failed to update ${category} shop-front status:`, error);
      toast.error('Could not update shop-front status. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const closeModal = () => {
    if (isVerifying) return;
    setIsModalOpen(false);
    setPassword('');
  };

  return (
    <>
      <div className="mb-4 flex w-full justify-start">
        <button
          type="button"
          disabled={isLoading || statusError}
          onClick={() => setIsModalOpen(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition-colors sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
            isClosed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
          }`}
        >
          <FaStore />
          {isLoading ? 'Loading shop status…' : isClosed ? 'Open Shop Front' : 'Close Shop Front'}
        </button>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <button type="button" onClick={closeModal} className="float-right text-muted-foreground hover:text-foreground" aria-label="Close dialog">
              <FaTimes />
            </button>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <FaLock size={20} />
            </div>
            <h2 className="mb-2 text-center text-xl font-bold">CEO Authorization</h2>
            <p className="mb-5 text-center text-sm text-muted-foreground">
              Enter the CEO passkey to {isClosed ? 'reopen' : 'close'} the {SHOP_FRONT_CATEGORIES[category]} shop front.
            </p>
            <form onSubmit={submitPassword}>
              <input
                type="password"
                required
                autoFocus
                autoComplete="current-password"
                placeholder="Enter CEO passkey"
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="mb-4 w-full rounded-lg border border-border bg-background p-3 text-center font-bold tracking-widest outline-none focus:border-primary"
              />
              <div className="flex gap-3">
                <button type="button" onClick={closeModal} className="flex-1 rounded-lg border border-border p-3 text-sm font-bold hover:bg-muted">
                  Cancel
                </button>
                <button type="submit" disabled={isVerifying} className="flex-1 rounded-lg bg-primary p-3 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-60">
                  {isVerifying ? 'Verifying…' : 'Authorize'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
