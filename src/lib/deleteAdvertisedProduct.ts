import { doc, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export async function deleteAdvertisedProduct(collectionName: string, productId: string): Promise<void> {
  const productRef = doc(db, collectionName, productId);
  const advertSettingsRef = doc(db, 'settings', `advert_${collectionName}`);

  await runTransaction(db, async (transaction) => {
    const advertSettingsSnapshot = await transaction.get(advertSettingsRef);

    transaction.delete(productRef);

    if (!advertSettingsSnapshot.exists()) return;

    const selections = advertSettingsSnapshot.data().selections;
    if (!selections || typeof selections !== 'object' || Array.isArray(selections)) return;

    let hasRemovedSelection = false;
    const updatedSelections: Record<string, unknown> = { ...selections };

    for (const [vendorEmail, productIds] of Object.entries(selections)) {
      if (!Array.isArray(productIds)) continue;

      const filteredProductIds = productIds.filter(id => id !== productId);
      if (filteredProductIds.length !== productIds.length) {
        updatedSelections[vendorEmail] = filteredProductIds;
        hasRemovedSelection = true;
      }
    }

    if (hasRemovedSelection) {
      transaction.update(advertSettingsRef, { selections: updatedSelections });
    }
  });
}

export async function removeStaleAdvertSelections(
  collectionName: string,
  existingProductIds: readonly string[]
): Promise<void> {
  const advertSettingsRef = doc(db, 'settings', `advert_${collectionName}`);
  const validProductIds = new Set(existingProductIds);

  await runTransaction(db, async (transaction) => {
    const advertSettingsSnapshot = await transaction.get(advertSettingsRef);
    if (!advertSettingsSnapshot.exists()) return;

    const selections = advertSettingsSnapshot.data().selections;
    if (!selections || typeof selections !== 'object' || Array.isArray(selections)) return;

    let hasRemovedSelection = false;
    const updatedSelections: Record<string, unknown> = { ...selections };

    for (const [vendorEmail, productIds] of Object.entries(selections)) {
      if (!Array.isArray(productIds)) continue;

      const filteredProductIds = productIds.filter(id => validProductIds.has(id));
      if (filteredProductIds.length !== productIds.length) {
        updatedSelections[vendorEmail] = filteredProductIds;
        hasRemovedSelection = true;
      }
    }

    if (hasRemovedSelection) {
      transaction.update(advertSettingsRef, { selections: updatedSelections });
    }
  });
}
