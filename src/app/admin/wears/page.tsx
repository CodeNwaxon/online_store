'use client';

import { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import {
  collection,
  addDoc,
  updateDoc,
  doc,
  onSnapshot,
  query,
  orderBy
} from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import { FaPlus, FaTrash, FaImage, FaTimes, FaSearch, FaChevronDown, FaBoxes, FaEdit } from 'react-icons/fa';
import AdminGuard from '@/components/AdminGuard';
import Fuse from 'fuse.js';
import { uploadImageToCloudinary, deleteImagesFromCloudinary } from '@/actions/upload';
import ShopCard, { ShopProduct, getValidColor } from '@/components/ShopCard';
import SearchableSelect from '@/components/SearchableSelect';
import SpecialStoreEditOverlay from '@/components/SpecialStoreEditOverlay';
import VendorSalesHistory from '@/components/VendorSalesHistory';
import AllowShuffleToggle from '@/components/AllowShuffleToggle';
import { useAllowShuffle } from '@/hooks/useAllowShuffle';
import { searchProductsWithRamRom } from '@/lib/searchUtils';
import { useStableShuffle } from '@/hooks/useStableShuffle';
import { shuffleWithLatestTwoFirst } from '@/lib/shuffleUtils';
import { useAdmin } from '@/hooks/useAdmin';
import AdvertManager from '@/components/AdvertManager';
import { deleteAdvertisedProduct } from '@/lib/deleteAdvertisedProduct';

const formatPriceInput = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat().format(parseInt(digits));
};

const parsePriceInput = (value: string) => {
  return value.replace(/\D/g, "");
};

const isImageColorKey = (key: string) => {
  return key.startsWith('http://') || key.startsWith('https://') || key.startsWith('data:') || key.startsWith('local_image_');
};

export default function AdminWears() {
  const { user, isCEO, adminData } = useAdmin();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [admins, setAdmins] = useState<any[]>([]);
  const [isStoreOverlayOpen, setIsStoreOverlayOpen] = useState(false);

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedVendorEmail, setSelectedVendorEmail] = useState('');
  const [isVendorDropdownOpen, setIsVendorDropdownOpen] = useState(false);
  const [name, setName] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [price, setPrice] = useState('');

  const [isPromo, setIsPromo] = useState(false);
  const [oldPrice, setOldPrice] = useState('');
  const [promoEndDate, setPromoEndDate] = useState('');

  const [description, setDescription] = useState('');
  const [group, setGroup] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [size, setSize] = useState('');
  const [sizeQuantities, setSizeQuantities] = useState<Record<string, number>>({});
  const [sizeColorQuantities, setSizeColorQuantities] = useState<Record<string, Record<string, number>>>({});
  const [activeSizeForColors, setActiveSizeForColors] = useState<string | null>(null);
  const [tempColorsForSize, setTempColorsForSize] = useState('');
  const [color, setColor] = useState('');

  // Per-Size Pricing State
  const [useUniquePricing, setUseUniquePricing] = useState(true);
  const [uniquePrice, setUniquePrice] = useState('');
  const [uniqueCostPrice, setUniqueCostPrice] = useState('');
  const [customSizePrices, setCustomSizePrices] = useState<Record<string, string>>({});
  const [customSizeCosts, setCustomSizeCosts] = useState<Record<string, string>>({});

  const setCustomSizePrice = (sz: string, val: string) => {
    setCustomSizePrices(prev => ({ ...prev, [sz]: val }));
  };

  const setCustomSizeCost = (sz: string, val: string) => {
    setCustomSizeCosts(prev => ({ ...prev, [sz]: val }));
  };

  // Measurements State (for Materials)
  const [includeMeasurements, setIncludeMeasurements] = useState(false);
  const [selectedMeasurements, setSelectedMeasurements] = useState<Record<string, string>>({});
  const [selectedMeasurementCosts, setSelectedMeasurementCosts] = useState<Record<string, string>>({});

  const materialMeasurements = ['1 yard', '2 yards', '3 yards', '4 yards', '5 yards', '6 yards', '8 yards', '10 yards', '12 yards'];
  const trouserMeasurements = ['1 trouser length', '2 trouser lengths', '3 trouser lengths', '4 trouser lengths', '5 trouser lengths'];

  const toggleMeasurement = (m: string) => {
    setSelectedMeasurements(prev => {
      const copy = { ...prev };
      if (m in copy) delete copy[m];
      else copy[m] = '';
      return copy;
    });
    setSelectedMeasurementCosts(prev => {
      const copy = { ...prev };
      if (m in copy) delete copy[m];
      else copy[m] = '';
      return copy;
    });
  };

  const setMeasurementPrice = (m: string, value: string) => {
    setSelectedMeasurements(prev => ({ ...prev, [m]: value }));
  };

  const setMeasurementCost = (m: string, value: string) => {
    setSelectedMeasurementCosts(prev => ({ ...prev, [m]: value }));
  };

  // Size definitions
  const menShoeSizes = ['45', '44', '43', '42', '41', '40', '39', '38', '36', '32', '30'];
  const womenShoeSizes = ['42', '41', '40', '39', '38', '37', '36', '35', '34', '33'];
  const childrenShoeSizes = ['34', '33', '32', '31', '30', '29', '28', '27', '26', '25', '24', '23', '22'];
  const clothLetterSizes = ['XXL', 'XL', 'L', 'M', 'S', 'XS', 'XXS'];
  const clothNumberSizes = ['24', '22', '20', '18', '16', '14', '12', '10', '8', '6', '4', '2'];
  const clothWaistSizes = ['44', '42', '40', '38', '36', '34', '32', '30', '28', '26'];
  const clothChildrenSizes = ['0-3 months', '3-6 months', '6-12 months', '1 year', '2 years', '3 years', '4 years', '5 years', '6 years', '7 years', '8 years', '9 years', '10 years', '11 years', '12 years'];

  const isShoeGroup = group?.toLowerCase() === 'shoes' || group?.toLowerCase() === 'shoe';
  const isClothGroup = group?.toLowerCase() === 'cloth' || group?.toLowerCase() === 'cloths' || group?.toLowerCase() === 'clothes';
  const isMaterialGroup = group?.toLowerCase() === 'material' || group?.toLowerCase() === 'materials';

  useEffect(() => {
    if (isMaterialGroup) {
      setIncludeMeasurements(true);
    } else {
      setIncludeMeasurements(false);
      setSelectedMeasurements({});
      setSelectedMeasurementCosts({});
    }
  }, [isMaterialGroup]);

  const toggleSize = (sz: string) => {
    setSizeQuantities(prev => {
      const copy = { ...prev };
      if (copy[sz] !== undefined) {
        delete copy[sz];
      } else {
        copy[sz] = 1;
      }
      return copy;
    });
  };

  const updateSizeQty = (sz: string, qty: string) => {
    setSizeQuantities(prev => ({ ...prev, [sz]: qty as any }));
  };

  const handleSizeQtyBlur = (sz: string, val: any) => {
    const num = parseInt(val);
    if (isNaN(num) || num < 1) {
      setSizeQuantities(prev => ({ ...prev, [sz]: 1 }));
    }
  };

  const handleToggleUseImagesAsColors = (checked: boolean) => {
    setUseImagesAsColors(checked);
    setTempColorsForSize('');

    // Clean sizeColorQuantities so text colors and image colors never mix
    setSizeColorQuantities(prev => {
      const updated: Record<string, Record<string, number>> = {};
      for (const [sz, colorMap] of Object.entries(prev)) {
        const filtered: Record<string, number> = {};
        for (const [cKey, qty] of Object.entries(colorMap)) {
          const isImg = isImageColorKey(cKey);
          if (checked ? isImg : !isImg) {
            filtered[cKey] = qty;
          }
        }
        updated[sz] = filtered;
      }
      return updated;
    });

    // Re-calculate each size's stock so total quantity updates accurately without lingering ghost quantities
    setSizeQuantities(prev => {
      const updatedSq: Record<string, number> = { ...prev };
      for (const sz of Object.keys(updatedSq)) {
        const colorMap = sizeColorQuantities[sz];
        if (colorMap && Object.keys(colorMap).length > 0) {
          const activeColorTotal = Object.entries(colorMap)
            .filter(([cKey]) => checked ? isImageColorKey(cKey) : !isImageColorKey(cKey))
            .reduce((sum, [, q]) => sum + (q || 0), 0);
          if (activeColorTotal > 0) {
            updatedSq[sz] = activeColorTotal;
          }
        }
      }
      return updatedSq;
    });
  };

  // Auto-compute total quantity from sizeQuantities when wears group
  useEffect(() => {
    if (isShoeGroup || isClothGroup) {
      const total = Object.values(sizeQuantities).reduce((a, b) => a + (parseInt(b as any) || 0), 0);
      if (total > 0) {
        setQuantity(total.toString());
      }
    }
  }, [sizeQuantities, isShoeGroup, isClothGroup]);
  const [requiresMinShipping, setRequiresMinShipping] = useState(false);
  const [minShippingQty, setMinShippingQty] = useState('0');
  const [isCustomShipping, setIsCustomShipping] = useState(false);
  const [customShippingAmount, setCustomShippingAmount] = useState('');
  const [includeColor, setIncludeColor] = useState(false);

  // Dynamic Groups & Categories State
  const [groups, setGroups] = useState<string[]>([]);
  const [categoriesByGroup, setCategoriesByGroup] = useState<Record<string, string[]>>({});
  const [isAddingGroup, setIsAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [useImagesAsColors, setUseImagesAsColors] = useState(false);

  const formatStructure = (str: string) => {
    if (!str) return '';
    return str.trim().split(/\s+/).map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
  };

  // Check if a new group name is too similar to existing ones (singular/plural)
  const findSimilarGroup = (newName: string, existingGroups: string[]): string | null => {
    const normalize = (s: string) => s.toLowerCase().trim();
    const stem = (s: string) => {
      const n = normalize(s);
      // Remove trailing 's', 'es', 'ies' -> 'y'
      if (n.endsWith('ies')) return n.slice(0, -3) + 'y';
      if (n.endsWith('es')) return n.slice(0, -2);
      if (n.endsWith('s') && !n.endsWith('ss')) return n.slice(0, -1);
      return n;
    };
    const newStem = stem(newName);
    for (const g of existingGroups) {
      if (normalize(g) === normalize(newName)) return g;
      if (stem(g) === newStem) return g;
    }
    return null;
  };

  // Image State
  const [images, setImages] = useState<{ type: 'file' | 'url', value: string | File }[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGroup, setFilterGroup] = useState('All');

  // Size shipping prices
  const [sizePrices, setSizePrices] = useState<Record<string, string>>({});

  // Delete state
  const [productToDelete, setProductToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const unsub2 = onSnapshot(collection(db, 'distribution_areas'), (snap) => {
      const areas = snap.docs.map(d => d.data());
      if (areas.length > 0) {
        const priceStrings: Record<string, string> = {};
        const sizes = ['extra-large', 'large', 'medium', 'small', 'extra-small', 'extra-extra-small'];
        sizes.forEach(s => {
          const vals = areas.map(a => (a.prices?.[s] || 0) as number).filter(v => v > 0);
          const uniqueVals = Array.from(new Set(vals)).sort((a, b) => b - a);
          if (uniqueVals.length === 0) {
            priceStrings[s] = '';
          } else if (uniqueVals.length === 1) {
            priceStrings[s] = `₦${uniqueVals[0].toLocaleString()}`;
          } else {
            const highest = uniqueVals[0];
            const rest = uniqueVals.slice(1).map(v => `₦${v.toLocaleString()}`).join(', ');
            priceStrings[s] = `₦${highest.toLocaleString()} (${rest})`;
          }
        });
        setSizePrices(priceStrings);
      }
    });
    return () => unsub2();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'wears'), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(q, async (snap) => {
      const prods = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as ShopProduct[];

      
      // Auto-remove expired promos
      const now = new Date();
      const expiredPromos = prods.filter((p: any) =>
        p.isPromo &&
        p.promoEndDate &&
        new Date(p.promoEndDate) < now
      );

      if (expiredPromos.length > 0) {
        for (const promo of expiredPromos) {
          try {
            const updateData: any = {
              isPromo: false,
              promoEndDate: null,
              updatedAt: now.toISOString()
            };
            if ((promo as any).oldPrice) {
              updateData.price = (promo as any).oldPrice;
              updateData.oldPrice = null;
            }
            await updateDoc(doc(db, 'wears', promo.id), updateData);
          } catch (err) {
            console.error("Error auto-removing promo:", err);
          }
        }
        // The snapshot listener will trigger again after updates
        return;
      }

      const sortedProds = [...prods].sort((a, b) => {
        const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        return dateB - dateA;
      });

      setProducts(sortedProds);

      // Extract unique groups and categories
      const uniqueGroups = Array.from(new Set(sortedProds.map(p => p.group).filter(Boolean)));
      const newMap: Record<string, string[]> = {};

      uniqueGroups.forEach((g: any) => {
        const groupUpper = g.toUpperCase();
        if (!newMap[groupUpper]) newMap[groupUpper] = [];
        const catsForGroup = Array.from(new Set(sortedProds.filter(p => p.group && p.group.toUpperCase() === groupUpper).map(p => p.category))).filter(Boolean);
        newMap[groupUpper] = Array.from(new Set([...newMap[groupUpper], ...catsForGroup as string[]]));
      });

      setGroups(prev => Array.from(new Set([...prev, ...uniqueGroups.map((g: any) => formatStructure(g))])).sort());
      setCategoriesByGroup(newMap);

    }, (error) => {
      console.warn("Wears listener error:", error);
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isCEO) return;
    const unsub = onSnapshot(collection(db, 'admins'), (snap) => {
      setAdmins(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsub();
  }, [isCEO]);

  const handleAddImageUrl = () => {
    if (!imageUrlInput) return;
    try { new URL(imageUrlInput); } catch {
      toast.error('Please enter a valid URL');
      return;
    }
    if (images.length >= 5) {
      toast.error('Maximum 5 images allowed');
      return;
    }
    setImages([...images, { type: 'url', value: imageUrlInput }]);
    setImageUrlInput('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    if (images.length + files.length > 5) {
      toast.error('Maximum 5 images allowed');
      return;
    }
    const newImages = Array.from(files).map(file => ({ type: 'file' as const, value: file }));
    setImages([...images, ...newImages]);
  };

  const removeImage = (index: number) => {
    setImages(images.filter((_, i) => i !== index));
  };

  const resetForm = () => {
    setEditingId(null);
    setSelectedVendorEmail('');
    setName('');
    setCostPrice('');
    setPrice('');

    setIsPromo(false);
    setOldPrice('');
    setPromoEndDate('');

    setDescription('');
    setGroup('');
    setCategory('');
    setQuantity('1');
    setSize('');
    setSizeQuantities({});
    setSizeColorQuantities({});
    setColor('');
    setIncludeColor(false);
    setUseImagesAsColors(false);
    setActiveSizeForColors(null);
    setTempColorsForSize('');
    setIsAddingGroup(false);
    setIsAddingCategory(false);
    setNewGroupName('');
    setNewCategoryName('');
    setImages([]);
    setRequiresMinShipping(false);
    setMinShippingQty('0');
    setIsCustomShipping(false);
    setCustomShippingAmount('');
    setIncludeColor(false);
    setIncludeMeasurements(false);
    setSelectedMeasurements({});
    setSelectedMeasurementCosts({});
    setUseUniquePricing(true);
    setUniquePrice('');
    setUniqueCostPrice('');
    setCustomSizePrices({});
    setCustomSizeCosts({});
    setImageUrlInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) return toast.error('Product name is required.');
    if (!costPrice.trim()) return toast.error('Cost price is required.');
    if (!price.trim()) return toast.error('Selling price is required.');
    if (!group) return toast.error('Please select a group.');
    if (!category) return toast.error('Please select a category.');
    if (!size && !isCustomShipping && !isMaterialGroup) return toast.error('Please select a shipping size.');
    if ((isShoeGroup || isClothGroup) && Object.keys(sizeQuantities).length === 0) return toast.error('Please select at least one product size.');
    if (images.length === 0) return toast.error('Please add at least one image');

    // Validate measurement prices and costs
    if (isMaterialGroup && includeMeasurements && Object.keys(selectedMeasurements).length > 0) {
      for (const [mName, mPrice] of Object.entries(selectedMeasurements)) {
        if (mName === '1 yard') continue; // uses default product price
        const parsed = parseFloat(mPrice.replace(/,/g, ''));
        if (!mPrice.trim() || isNaN(parsed) || parsed < 1) {
          return toast.error(`Please enter a valid selling price (minimum ₦1) for "${mName}".`);
        }
      }

      for (const [mName, mCost] of Object.entries(selectedMeasurementCosts)) {
        if (mName === '1 yard') continue;
        const parsed = parseFloat(mCost.replace(/,/g, ''));
        if (!mCost.trim() || isNaN(parsed) || parsed < 1) {
          return toast.error(`Please enter a valid cost price (minimum ₦1) for "${mName}".`);
        }
      }
    }

    const parsedCost = parseFloat(costPrice.replace(/,/g, '')) || 0;
    const parsedPrice = parseFloat(price.replace(/,/g, '')) || 0;

    if (parsedCost >= parsedPrice) {
      return toast.error('Cost Price cannot be higher or equal to Selling Price.');
    }

    setLoading(true);
    try {
      const uploadedUrls = await Promise.all(images.map(async (img) => {
        if (img.type === 'url') return img.value as string;
        const formData = new FormData();
        formData.append('file', img.value);
        const data = await uploadImageToCloudinary(formData);
        return data.secure_url;
      }));

      const productData: any = {
        name: name.trim(),
        costPrice: parsedCost,
        
        price: isPromo ? Number(parsePriceInput(oldPrice)) : parsedPrice,
        isPromo,
        oldPrice: isPromo ? Number(parsePriceInput(price)) : null,
        promoEndDate: isPromo && promoEndDate ? promoEndDate : null,

        description: description.trim(),
        group: formatStructure(group),
        category: formatStructure(category),
        quantity: Number(quantity),
        size: size || 'medium',
        sizeQuantities: (isShoeGroup || isClothGroup) ? Object.fromEntries(Object.entries(sizeQuantities).map(([k, v]) => [k, parseInt(v as any) || 1])) : {},
        sizeColorQuantities: (isShoeGroup || isClothGroup) ? (() => {
          if (useImagesAsColors) {
            const mappedSq: Record<string, Record<string, number>> = {};
            for (const [sz, colorMap] of Object.entries(sizeColorQuantities)) {
              mappedSq[sz] = {};
              for (const [colorKey, qty] of Object.entries(colorMap)) {
                if (!isImageColorKey(colorKey)) continue; // skip any lingering text colors
                if (colorKey.startsWith('local_image_')) {
                  const idx = parseInt(colorKey.replace('local_image_', ''));
                  if (uploadedUrls[idx]) mappedSq[sz][uploadedUrls[idx]] = qty;
                } else {
                  mappedSq[sz][colorKey] = qty;
                }
              }
            }
            return mappedSq;
          }
          const textSq: Record<string, Record<string, number>> = {};
          for (const [sz, colorMap] of Object.entries(sizeColorQuantities)) {
            textSq[sz] = {};
            for (const [colorKey, qty] of Object.entries(colorMap)) {
              if (!isImageColorKey(colorKey)) {
                textSq[sz][colorKey] = qty;
              }
            }
          }
          return textSq;
        })() : {},
        itemSize: Object.keys(sizeQuantities).join(', '),
        color: (isShoeGroup || isClothGroup)
          ? Array.from(new Set(Object.values(sizeColorQuantities).flatMap(colorMap => Object.keys(colorMap).filter(c => (colorMap[c] || 0) > 0 && (useImagesAsColors ? isImageColorKey(c) : !isImageColorKey(c)))))).join(', ')
          : (includeColor ? color.trim() : ''),
        requiresMinShipping,
        minShippingQty: requiresMinShipping ? Number(minShippingQty) : 0,
        customShippingAmount: isCustomShipping && customShippingAmount ? Number(parsePriceInput(customShippingAmount)) : null,
        measurements: isMaterialGroup && includeMeasurements && Object.keys(selectedMeasurements).length > 0
          ? JSON.stringify(Object.fromEntries(Object.entries(selectedMeasurements).map(([k, v]) => [k, parseFloat(v.replace(/,/g, '')) || 0])))
          : '',
        measurementCostPrices: isMaterialGroup && includeMeasurements && Object.keys(selectedMeasurementCosts).length > 0
          ? JSON.stringify(Object.fromEntries(Object.entries(selectedMeasurementCosts).map(([k, v]) => [k, parseFloat(v.replace(/,/g, '')) || 0])))
          : '',
        images: uploadedUrls,
        updatedAt: new Date().toISOString(),
        vendor: isCEO ? (selectedVendorEmail || user?.email || '') : (user?.email || ''),
        useImagesAsColors: useImagesAsColors,
        useUniquePricing: useUniquePricing,
        sizePrices: (!useUniquePricing && (isShoeGroup || isClothGroup))
          ? JSON.stringify(Object.fromEntries(
              Object.keys(sizeQuantities)
                .filter(sz => customSizePrices[sz] && parseFloat(customSizePrices[sz].replace(/,/g, '')) > 0)
                .map(sz => [sz, parseFloat(customSizePrices[sz].replace(/,/g, ''))])
            ))
          : '',
        sizeCostPrices: (!useUniquePricing && (isShoeGroup || isClothGroup))
          ? JSON.stringify(Object.fromEntries(
              Object.keys(sizeQuantities)
                .filter(sz => customSizeCosts[sz] && parseFloat(customSizeCosts[sz].replace(/,/g, '')) > 0)
                .map(sz => [sz, parseFloat(customSizeCosts[sz].replace(/,/g, ''))])
            ))
          : ''
      };

      if (editingId) {
        // Verify ownership before updating (CEO can edit any)
        const existingProduct = products.find(p => p.id === editingId);
        if (!isCEO && existingProduct && (existingProduct as any).vendor !== user?.email) {
          toast.error('You can only edit your own products.');
          setLoading(false);
          return;
        }
        await updateDoc(doc(db, 'wears', editingId), { ...productData, isNewItem: false });
        toast.success('Product updated!');
      } else {
        await addDoc(collection(db, 'wears'), {
          ...productData,
          createdAt: new Date().toISOString()
        });
        toast.success('Product added!');
      }
      resetForm();
    } catch (error: any) {
      console.error(error);
      toast.error('Operation failed. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (product: ShopProduct) => {
    // Block editing another admin's products (CEO can edit any)
    if (!isCEO && (product as any).vendor && (product as any).vendor !== user?.email) {
      toast.error('You can only edit your own products.');
      return;
    }
    setEditingId(product.id);
    setSelectedVendorEmail((product as any).vendor || '');
    setName(product.name);
    setCostPrice(formatPriceInput((product.costPrice || 0).toString()));
    
    setIsPromo((product as any).isPromo || false);
    setPromoEndDate((product as any).promoEndDate || '');
    setPrice((product as any).isPromo ? formatPriceInput(((product as any).oldPrice || 0).toString()) : formatPriceInput((product.price || 0).toString()));
    setOldPrice((product as any).isPromo ? formatPriceInput((product.price || 0).toString()) : '');

    setDescription(product.description || '');
    setGroup(product.group || '');
    setCategory(product.category || '');
    setQuantity(product.quantity?.toString() || '1');
    setSize(product.size || '');
    setSizeQuantities((product as any).sizeQuantities || {});
    setSizeColorQuantities((product as any).sizeColorQuantities || {});
    setColor(product.color || '');
    setIncludeColor(!!product.color);
    setUseImagesAsColors((product as any).useImagesAsColors || false);
    setRequiresMinShipping(product.requiresMinShipping || false);
    setMinShippingQty(product.minShippingQty?.toString() || '0');
    setIsCustomShipping(!!(product as any).customShippingAmount);
    setCustomShippingAmount((product as any).customShippingAmount ? formatPriceInput((product as any).customShippingAmount.toString()) : '');
    
    // Load measurements if they exist
    const prodMeasurements = (product as any).measurements;
    if (prodMeasurements) {
      setIncludeMeasurements(true);
      try {
        const parsed = JSON.parse(prodMeasurements);
        const mObj: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          mObj[k] = v === 0 ? '' : formatPriceInput(v!.toString());
        }
        setSelectedMeasurements(mObj);
      } catch (e) {
        setSelectedMeasurements({});
      }
      
      const prodMeasurementCosts = (product as any).measurementCostPrices;
      if (prodMeasurementCosts) {
        try {
          const parsedCosts = JSON.parse(prodMeasurementCosts);
          const costObj: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsedCosts)) {
            costObj[k] = v === 0 ? '' : formatPriceInput(v!.toString());
          }
          setSelectedMeasurementCosts(costObj);
        } catch (e) {
          setSelectedMeasurementCosts({});
        }
      } else {
        setSelectedMeasurementCosts({});
      }
    } else {
      setIncludeMeasurements(false);
      setSelectedMeasurements({});
      setSelectedMeasurementCosts({});
    }

    const pUnique = (product as any).useUniquePricing !== undefined ? (product as any).useUniquePricing : true;
    setUseUniquePricing(pUnique);
    setUniquePrice(formatPriceInput(((product as any).price || 0).toString()));
    setUniqueCostPrice(formatPriceInput(((product as any).costPrice || 0).toString()));

    if ((product as any).sizePrices) {
      try {
        const parsed = typeof (product as any).sizePrices === 'string'
          ? JSON.parse((product as any).sizePrices)
          : (product as any).sizePrices;
        const sMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          sMap[k] = formatPriceInput(String(v));
        }
        setCustomSizePrices(sMap);
      } catch (e) {
        setCustomSizePrices({});
      }
    } else {
      setCustomSizePrices({});
    }

    if ((product as any).sizeCostPrices) {
      try {
        const parsed = typeof (product as any).sizeCostPrices === 'string'
          ? JSON.parse((product as any).sizeCostPrices)
          : (product as any).sizeCostPrices;
        const cMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          cMap[k] = formatPriceInput(String(v));
        }
        setCustomSizeCosts(cMap);
      } catch (e) {
        setCustomSizeCosts({});
      }
    } else {
      setCustomSizeCosts({});
    }

    const loadedImages = (product.images || []).map(url => ({ type: 'url' as const, value: url }));
    setImages(loadedImages);
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = async () => {
    if (!productToDelete) return;
    // Block deleting another admin's products (CEO can delete any)
    const existingProduct = products.find(p => p.id === productToDelete);
    if (!isCEO && existingProduct && (existingProduct as any).vendor && (existingProduct as any).vendor !== user?.email) {
      toast.error('You can only delete your own products.');
      setProductToDelete(null);
      return;
    }
    setIsDeleting(true);
    try {
      const existingProduct = products.find(p => p.id === productToDelete);
      const imagesToDelete: string[] = [];
      if (existingProduct?.images && Array.isArray(existingProduct.images)) {
        imagesToDelete.push(...existingProduct.images);
      }
      if ((existingProduct as any)?.image && typeof (existingProduct as any).image === 'string') {
        imagesToDelete.push((existingProduct as any).image);
      }
      
      await deleteAdvertisedProduct('wears', productToDelete);
      
      if (imagesToDelete.length > 0) {
        deleteImagesFromCloudinary(imagesToDelete).catch(console.error);
      }
      
      toast.success('Product deleted.');
    } catch (error) {
      toast.error('Failed to delete.');
    } finally {
      setIsDeleting(false);
      setProductToDelete(null);
    }
  };

  const hasFullAccess = isCEO || (adminData?.vip && adminData?.assignedRoutes?.includes('/ADMIN/WEARS'));
  const visibleProducts = hasFullAccess ? products : products.filter(p => (p as any).vendor === user?.email);

  const baseFilteredProducts = visibleProducts.filter(p => {
    if (filterGroup === 'Promo') return Boolean(p.isPromo);
    if (filterGroup === 'Low Stock') {
      const totalQty = (p.quantity ?? 0) + (p.sizeQuantities ? Object.values(p.sizeQuantities).reduce((a: any, b: any) => a + (parseInt(b) || 0), 0) : 0);
      return totalQty <= 5;
    }
    if (filterGroup === 'All') return true;
    return p.group?.toLowerCase() === filterGroup.toLowerCase();
  });

  const { allowShuffle } = useAllowShuffle('wears');

  const filteredProducts = searchProductsWithRamRom(baseFilteredProducts, searchQuery);

  const orderedProducts = useStableShuffle(filteredProducts as any[], allowShuffle) as typeof filteredProducts;

  return (
    <AdminGuard>
      {activeSizeForColors && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-md w-full max-h-[90vh] flex flex-col">
            <h3 className="font-bold text-lg mb-4">Add Colors for Size: {activeSizeForColors}</h3>
            <div className="space-y-4 overflow-y-auto pr-2">
              {!useImagesAsColors && (
                <div>
                   <label className="text-sm font-bold block mb-1">Variant Colors (comma separated)</label>
                   <input value={tempColorsForSize} onChange={e => {
                     const newVal = e.target.value;
                     setTempColorsForSize(newVal);
                     const activeColors = newVal.split(',').map(c => c.trim()).filter(c => c && !isImageColorKey(c));
                     
                     const currentSizeColors = sizeColorQuantities[activeSizeForColors] || {};
                     const newSizeColors: Record<string, number> = {};
                     activeColors.forEach(c => {
                       newSizeColors[c] = currentSizeColors[c] || 0;
                     });
                     
                     setSizeColorQuantities(prev => ({
                       ...prev,
                       [activeSizeForColors]: newSizeColors
                     }));
                     
                     const sizeTotal = Object.values(newSizeColors).reduce((sum, q) => sum + q, 0);
                     setSizeQuantities(prev => ({ ...prev, [activeSizeForColors]: sizeTotal || 1 }));
                   }} type="text" placeholder="e.g. Red, Blue, Black" className="w-full p-2 rounded-md border border-border bg-background text-sm" />
                </div>
              )}
              {(useImagesAsColors ? images.length > 0 : tempColorsForSize.split(',').map(c => c.trim()).filter(c => c && !isImageColorKey(c)).length > 0) && (
                 <table className="w-full text-sm text-left border-collapse border border-border">
                   <thead className="bg-muted text-muted-foreground">
                     <tr>
                       <th className="p-2 border border-border">{useImagesAsColors ? 'Image' : 'Color'}</th>
                       <th className="p-2 border border-border">Quantity</th>
                     </tr>
                   </thead>
                   <tbody>
                     {(useImagesAsColors 
                       ? images.map((img, i) => img.type === 'url' ? img.value as string : `local_image_${i}`) 
                       : tempColorsForSize.split(',').map(c => c.trim()).filter(c => c && !isImageColorKey(c))
                     ).map((colorKey, i) => {
                       const isUrl = colorKey.startsWith('http') || colorKey.startsWith('data:') || colorKey.startsWith('local_image_');
                       const imageSrc = isUrl && colorKey.startsWith('local_image_') ? URL.createObjectURL(images[parseInt(colorKey.replace('local_image_', ''))].value as File) : colorKey;
                       
                       return (
                         <tr key={i} className="bg-background">
                           <td className="p-2 border border-border font-medium capitalize">
                              {useImagesAsColors ? (
                                <img src={imageSrc} alt="Variant" className="w-12 h-12 object-cover rounded" />
                              ) : (
                                <div className="flex items-center gap-2">
                                   <div className="w-4 h-2 rounded-sm border border-black/20" style={{ backgroundColor: getValidColor(colorKey) }} />
                                   {colorKey}
                                </div>
                              )}
                           </td>
                           <td className="p-2 border border-border">
                              <input 
                                type="number" 
                                min="0"
                                value={sizeColorQuantities[activeSizeForColors]?.[colorKey] || 0} 
                                onChange={e => {
                                   const newQty = parseInt(e.target.value) || 0;
                                   const currentMap = sizeColorQuantities[activeSizeForColors] || {};
                                   // Strictly keep only keys belonging to current mode
                                   const cleanedMap: Record<string, number> = {};
                                   for (const [k, q] of Object.entries(currentMap)) {
                                     if (useImagesAsColors ? isImageColorKey(k) : !isImageColorKey(k)) {
                                       cleanedMap[k] = q;
                                     }
                                   }
                                   cleanedMap[colorKey] = newQty;

                                   setSizeColorQuantities(prev => ({
                                     ...prev,
                                     [activeSizeForColors]: cleanedMap
                                   }));
                                   
                                   // auto-update the overall size quantity from current mode's colors
                                   const sizeTotal = Object.values(cleanedMap).reduce((sum, q) => sum + q, 0);
                                   setSizeQuantities(prev => ({ ...prev, [activeSizeForColors]: sizeTotal }));
                                }}
                                className="w-24 p-1 rounded border border-border text-center"
                              />
                           </td>
                         </tr>
                       );
                     })}
                   </tbody>
                 </table>
              )}
            </div>
            <div className="mt-6 flex justify-end">
              <button type="button" onClick={() => setActiveSizeForColors(null)} className="bg-primary text-white px-4 py-2 rounded-md font-bold text-sm">Done</button>
            </div>
          </div>
        </div>
      )}
      <SpecialStoreEditOverlay
        isOpen={isStoreOverlayOpen}
        onClose={() => setIsStoreOverlayOpen(false)}
        adminId={user?.uid || ''}
        adminEmail={user?.email || ''}
      />
      <div className="space-y-8 pb-20 max-w-[1200px] mx-auto ">
        <header className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-3">
              <FaBoxes className="text-purple-600" /> Wears Management
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Manage clothing, shoes, and accessories.</p>
          </div>
          <div className="flex gap-3 items-center w-full md:w-auto">
          </div>
        </header>

        <AdvertManager 
          collectionName="wears" 
          isCEO={isCEO} 
          adminData={adminData} 
          products={products} 
        />

        {/* Form Section */}
        <section className="bg-card py-4 px-2 md:p-8 rounded-[var(--radius)] border border-border shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-lg md:text-xl font-bold">{editingId ? 'Edit Product' : 'Add New Product'}</h2>
            {!isCEO && user && (
              <button
                type="button"
                onClick={() => setIsStoreOverlayOpen(true)}
                className="p-2 md:px-4 md:py-2 text-xs md:text-sm bg-purple-100 hover:bg-purple-200 text-purple-700 font-bold rounded-full flex items-center gap-2 transition-colors shadow-sm"
                title="Edit Special Store"
              >
                <FaEdit /> <span className="hidden md:inline">Edit Store</span>
              </button>
            )}
          </div>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Vendor (auto-filled or dropdown for CEO) */}
            <div className="space-y-2">
              <label className="text-sm font-bold text-purple-700">Vendor</label>
              {isCEO ? (
                <div className="relative">
                  <div
                    onClick={() => setIsVendorDropdownOpen(!isVendorDropdownOpen)}
                    className="w-full p-3 rounded-md border border-purple-200 bg-background flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex flex-col">
                      {selectedVendorEmail ? (
                        (() => {
                          const vendor = admins.find(a => a.email === selectedVendorEmail) || (selectedVendorEmail === user?.email ? user : null);
                          const storeName = vendor?.specialStore?.name || (selectedVendorEmail === user?.email ? 'Me' : null);
                          return (
                            <>
                              {storeName && <span className="text-[10px] md:text-xs font-bold">{storeName}</span>}
                              <span className={`text-[8px] md:text-[10px] font-semibold text-muted-foreground ${!storeName ? 'md:text-xs text-[10px]' : ''}`}>
                                {selectedVendorEmail}
                              </span>
                            </>
                          );
                        })()
                      ) : (
                        <span className="text-sm font-semibold text-muted-foreground">Select Vendor</span>
                      )}
                    </div>
                    <FaChevronDown className="text-purple-400 text-xs" />
                  </div>

                  {isVendorDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-md shadow-xl z-50 max-h-60 overflow-y-auto">
                      <div
                        onClick={() => {
                          setSelectedVendorEmail(user?.email || '');
                          setIsVendorDropdownOpen(false);
                        }}
                        className="p-3 hover:bg-muted cursor-pointer border-b border-border transition-colors"
                      >
                        <div className="flex flex-col">
                          <span className="text-[10px] md:text-xs font-bold">Me</span>
                          <span className="text-[8px] md:text-[10px] font-semibold text-muted-foreground">{user?.email}</span>
                        </div>
                      </div>

                      {admins.filter(a => a.email !== user?.email && (a.assignedRoutes?.includes('/ADMIN/WEARS') || a.role === 'CEO')).map(admin => (
                        <div
                          key={admin.id}
                          onClick={() => {
                            setSelectedVendorEmail(admin.email);
                            setIsVendorDropdownOpen(false);
                          }}
                          className="p-3 hover:bg-muted cursor-pointer border-b border-border last:border-0 transition-colors"
                        >
                          <div className="flex flex-col">
                            {admin.specialStore?.name && (
                              <span className="text-[10px] md:text-xs font-bold">{admin.specialStore.name}</span>
                            )}
                            <span className={`text-[8px] md:text-[10px] font-semibold text-muted-foreground ${!admin.specialStore?.name ? 'md:text-xs text-[10px]' : ''}`}>
                              {admin.email}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <input
                  readOnly
                  value={user?.email || ''}
                  type="text"
                  className="w-full p-3 rounded-md border border-purple-200 bg-muted text-sm font-semibold text-muted-foreground cursor-not-allowed"
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              <div className="space-y-2">
                <label className="text-sm font-bold">Product Name</label>
                <input required value={name} onChange={e => setName(e.target.value)} type="text" placeholder="e.g. Men's Cotton T-Shirt" className="w-full p-3 rounded-md border border-border bg-background text-sm" />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-red-700">Cost Price (₦)</label>
                <input required value={costPrice} onChange={e => setCostPrice(formatPriceInput(e.target.value))} type="text" placeholder="e.g. 2,000" className="w-full p-3 rounded-md border border-red-200 bg-background text-sm font-bold" />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-purple-700 flex justify-between items-center">
                  <span>Selling Price (₦)</span>
                  {costPrice.trim() !== '' && price.trim() !== '' && (parseFloat(costPrice.replace(/,/g, '')) || 0) >= (parseFloat(price.replace(/,/g, '')) || 0) && (
                    <span className="text-[10px] text-red-500 font-bold animate-pulse">⚠️ Cost Price cannot be higher or equal to Sales Price</span>
                  )}
                </label>
                <input required value={price} onChange={e => setPrice(formatPriceInput(e.target.value))} type="text" placeholder="e.g. 3,500" className={`w-full p-3 rounded-md border text-sm font-bold outline-none transition-all ${costPrice.trim() !== '' && price.trim() !== '' && (parseFloat(costPrice.replace(/,/g, '')) || 0) >= (parseFloat(price.replace(/,/g, '')) || 0) ? 'border-red-500 focus:border-red-600 ring-2 ring-red-100' : 'border-purple-200 bg-background'}`} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              {/* Group/Brand */}
              <div className="space-y-2">
                <label className="text-sm font-bold flex justify-between items-center">
                  Group
                  <button type="button" onClick={() => setIsAddingGroup(!isAddingGroup)} className="text-primary text-[0.7rem] flex items-center gap-1 hover:underline">
                    <FaPlus size={10} /> {isAddingGroup ? 'Cancel' : 'Add New'}
                  </button>
                </label>
                {isAddingGroup ? (
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      placeholder="Type new group..."
                      value={newGroupName}
                      onChange={e => setNewGroupName(e.target.value)}
                      className="flex-1 p-3 rounded-md border border-primary bg-primary/5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newGroupName) {
                          const formatted = formatStructure(newGroupName);
                          const existing = findSimilarGroup(formatted, groups);
                          if (existing) {
                            toast.error(`"${formatted}" is too similar to existing group "${existing}". Please use "${existing}" instead.`);
                            return;
                          }
                          setGroup(formatted); setGroups(prev => Array.from(new Set([...prev, formatted])).sort()); setIsAddingGroup(false);
                        }
                      }}
                      className="bg-primary text-white px-4 rounded-md text-xs font-bold"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <SearchableSelect
                    required
                    value={group}
                    onChange={(val) => { setGroup(val); setCategory(''); }}
                    options={groups}
                    placeholder="Select Group"
                  />
                )}
              </div>

              {/* Category */}
              <div className="space-y-2">
                <label className="text-sm font-bold flex justify-between items-center">
                  Category
                  <button
                    type="button"
                    disabled={!group}
                    onClick={() => setIsAddingCategory(!isAddingCategory)}
                    className="text-primary text-[0.7rem] flex items-center gap-1 hover:underline disabled:opacity-50 disabled:no-underline"
                  >
                    <FaPlus size={10} /> {isAddingCategory ? 'Cancel' : 'Add New'}
                  </button>
                </label>
                {isAddingCategory ? (
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      placeholder="Type new category..."
                      value={newCategoryName}
                      onChange={e => setNewCategoryName(e.target.value)}
                      className="flex-1 p-3 rounded-md border border-primary bg-primary/5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newCategoryName && group) {
                          const formatted = formatStructure(newCategoryName);
                          setCategory(formatted);
                          const upperGroup = group.toUpperCase();
                          setCategoriesByGroup({ ...categoriesByGroup, [upperGroup]: [...(categoriesByGroup[upperGroup] || []), formatted] });
                          setIsAddingCategory(false);
                        }
                      }}
                      className="bg-primary text-white px-4 rounded-md text-xs font-bold"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <SearchableSelect
                    required
                    disabled={!group}
                    value={category}
                    onChange={(val) => setCategory(val)}
                    options={group ? (categoriesByGroup[group.toUpperCase()] || []) : []}
                    placeholder={group ? 'Select Category' : 'Choose Group First'}
                  />
                )}
              </div>
            </div>

            
            {/* Promotion */}
            <div className="space-y-2 mb-6">
              <label className="text-xs md:text-sm font-bold">Promotion</label>
              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-sm">
                  <input type="checkbox" checked={isPromo} onChange={e => setIsPromo(e.target.checked)} className="size-4" />
                  Is Promo?
                </label>
              </div>
              {isPromo && (
                <div className="flex flex-col gap-4 animate-[slideIn_0.2s_ease] mt-2">
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <label className="text-[0.65rem] font-bold block mb-1 text-muted-foreground uppercase">Original Price</label>
                      <input readOnly value={price} type="text" className="w-full p-2 rounded-md border border-border bg-muted text-sm opacity-70" />
                    </div>
                    <div className="flex-1">
                      <label className="text-[0.65rem] font-bold block mb-1 text-primary uppercase flex justify-between items-center">
                        <span>Promo Price (₦)</span>
                        {oldPrice.trim() !== '' && (() => {
                          const parsedPromo = parseFloat(oldPrice.replace(/,/g, '')) || 0;
                          const parsedSales = parseFloat(price.replace(/,/g, '')) || 0;
                          const parsedCost = parseFloat(costPrice.replace(/,/g, '')) || 0;
                          if (parsedPromo >= parsedSales) return <span className="text-[10px] text-red-500 font-bold animate-pulse">⚠️ Must be lower than Sales Price</span>;
                          if (parsedCost > 0 && parsedPromo <= parsedCost) return <span className="text-[10px] text-red-500 font-bold animate-pulse">⚠️ Must be higher than Cost Price</span>;
                          return null;
                        })()}
                      </label>
                      <input
                        required
                        value={oldPrice}
                        onChange={e => setOldPrice(formatPriceInput(e.target.value))}
                        type="text"
                        placeholder="e.g. 45,000"
                        className={`w-full p-2 rounded-md border bg-background text-sm font-bold focus:ring-2 outline-none transition-all ${oldPrice.trim() !== '' && (() => {
                          const parsedPromo = parseFloat(oldPrice.replace(/,/g, '')) || 0;
                          const parsedSales = parseFloat(price.replace(/,/g, '')) || 0;
                          const parsedCost = parseFloat(costPrice.replace(/,/g, '')) || 0;
                          return parsedPromo >= parsedSales || (parsedCost > 0 && parsedPromo <= parsedCost);
                        })()
                          ? 'border-red-500 focus:border-red-600 ring-2 ring-red-100'
                          : 'border-primary focus:ring-primary/20'
                          }`}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[0.65rem] font-bold block mb-1 text-secondary uppercase">Promo End Date (Optional)</label>
                    <input
                      value={promoEndDate}
                      onChange={e => setPromoEndDate(e.target.value)}
                      type="datetime-local"
                      className="w-full p-2 rounded-md border border-border bg-background text-sm"
                    />
                  </div>
                </div>
              )}
            </div>


            <div className="space-y-4">
              <label className="text-sm font-bold">Product Images (Max 5)</label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Paste Image URL..."
                      className="flex-1 p-3 rounded-md border border-border bg-background text-xs"
                      value={imageUrlInput}
                      onChange={e => setImageUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                    />
                    <button type="button" onClick={handleAddImageUrl} className="bg-primary text-white p-3 rounded-md hover:bg-primary-hover shadow-sm transition-colors">
                      <FaPlus />
                    </button>
                  </div>
                  {imageUrlInput && (
                    <div className="mt-1 h-12 w-20 rounded border border-border overflow-hidden bg-muted animate-in fade-in slide-in-from-top-1">
                      <img
                        src={imageUrlInput}
                        alt="Live Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => (e.target as HTMLImageElement).style.display = 'none'}
                      />
                    </div>
                  )}
                </div>
                <label className="flex items-center justify-center gap-2 p-3 rounded-md border border-dashed border-primary bg-primary/5 text-primary font-bold cursor-pointer hover:bg-primary/10 text-sm">
                  <FaImage /> Upload Files
                  <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileChange} />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 mt-4">
                {images.map((img, i) => (
                  <div key={i} className="relative flex flex-col gap-2 p-2 rounded-md border border-border bg-muted w-32">
                    <div className="relative w-full h-24 rounded-md overflow-hidden bg-background">
                      <img
                        src={img.type === 'url' ? (img.value as string) : URL.createObjectURL(img.value as File)}
                        alt="preview"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          removeImage(i);
                        }}
                        className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full z-10"
                      >
                        <FaTimes size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {(isShoeGroup || isClothGroup) && (
                <div className="pt-2">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-xs bg-purple-100 hover:bg-purple-200 text-purple-900 p-2.5 rounded-lg border border-purple-200 transition-colors w-fit">
                    <input
                      type="checkbox"
                      checked={useImagesAsColors}
                      onChange={(e) => handleToggleUseImagesAsColors(e.target.checked)}
                      className="size-4 accent-purple-600"
                    />
                    Use Product Images as Colors
                  </label>
                </div>
              )}
            </div>

            {!(isShoeGroup || isClothGroup) && (
              <div className="space-y-2 mb-6">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-sm">
                  <input
                    type="checkbox"
                    checked={includeColor}
                    onChange={(e) => setIncludeColor(e.target.checked)}
                    className="size-4 accent-purple-600"
                  />
                  Include Color Input
                </label>
                {includeColor && (
                  <div className="py-4 px-2 border border-purple-200 rounded-lg bg-purple-50/50 animate-in fade-in slide-in-from-top-2">
                    <label className="text-sm font-bold">Colors (comma separated)</label>
                    <input value={color} onChange={e => setColor(e.target.value)} type="text" placeholder="e.g. Red, Blue, Black, White" className="w-full p-3 rounded-md border border-border bg-background text-sm" />
                    {color && (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {color.split(',').map((c, i) => c.trim() && (
                          <span key={i} className={`text-[10px] font-bold px-2 py-0.5 rounded-full border border-gray-200 bg-white capitalize ${c.toLowerCase().includes('white') ? 'text-gray-300' : ''}`} style={{ color: c.toLowerCase().includes('white') ? undefined : getValidColor(c.trim()) }}>{c.trim()}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {(isShoeGroup || isClothGroup) && (
              <div className="space-y-4 mb-6 py-4 px-2 border border-purple-200 rounded-lg bg-purple-50/50">
                <label className="text-sm font-bold block pb-1 border-b border-purple-200">Available Sizes (tick to add, enter qty)</label>

                {/* Unique Pricing Checkbox */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-purple-100/80 border border-purple-300 rounded-lg">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-sm text-purple-950">
                    <input
                      type="checkbox"
                      checked={useUniquePricing}
                      onChange={(e) => {
                        setUseUniquePricing(e.target.checked);
                        if (e.target.checked) {
                          if (!uniquePrice && price) setUniquePrice(price);
                          if (!uniqueCostPrice && costPrice) setUniqueCostPrice(costPrice);
                        }
                      }}
                      className="size-4 accent-purple-600"
                    />
                    Use Unique pricing
                  </label>
                  {useUniquePricing && (
                    <div className="flex flex-wrap items-center gap-2 animate-in fade-in">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-purple-900">Sell (₦):</span>
                        <input
                          type="text"
                          placeholder="Unique Sell"
                          value={uniquePrice || price}
                          onChange={e => {
                            const formatted = formatPriceInput(e.target.value);
                            setUniquePrice(formatted);
                            setPrice(formatted);
                          }}
                          className="w-28 p-1.5 rounded border border-purple-400 bg-white text-xs font-bold focus:border-purple-600 outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-amber-900">Cost (₦):</span>
                        <input
                          type="text"
                          placeholder="Unique Cost"
                          value={uniqueCostPrice || costPrice}
                          onChange={e => {
                            const formatted = formatPriceInput(e.target.value);
                            setUniqueCostPrice(formatted);
                            setCostPrice(formatted);
                          }}
                          className="w-28 p-1.5 rounded border border-amber-400 bg-white text-xs font-bold focus:border-amber-600 outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {(() => {
                  const renderSizeItem = (szKey: string, label: string = szKey, keyPrefix: string = '') => {
                    const isSelected = sizeQuantities[szKey] !== undefined;
                    return (
                      <div
                        key={`${keyPrefix}-${szKey}`}
                        className={`p-2 rounded border text-xs transition-colors ${
                          isSelected ? 'border-purple-500 bg-purple-100/70 shadow-xs' : 'border-border bg-background hover:bg-muted'
                        }`}
                        onClick={() => toggleSize(szKey)}
                      >
                        <div className="flex items-center justify-between gap-1.5 cursor-pointer">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              readOnly
                              className="accent-purple-600 pointer-events-none"
                            />
                            <span className="font-bold">{label}</span>
                          </div>
                          {isSelected && (
                            <div className="ml-auto flex items-center gap-1" onClick={e => e.stopPropagation()}>
                              <input
                                type="number"
                                min="1"
                                value={sizeQuantities[szKey]}
                                onChange={e => updateSizeQty(szKey, e.target.value)}
                                onBlur={e => handleSizeQtyBlur(szKey, e.target.value)}
                                onKeyDown={(e) => { if (e.key === '-' || e.key === 'e') e.preventDefault(); }}
                                className="w-10 text-center p-0.5 rounded border border-purple-300 text-xs font-bold bg-white"
                                placeholder="Qty"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSizeForColors(szKey);
                                  if (useImagesAsColors) {
                                    setTempColorsForSize('');
                                  } else {
                                    const textColors = Object.keys(sizeColorQuantities[szKey] || {}).filter(k => !isImageColorKey(k));
                                    setTempColorsForSize(textColors.join(', '));
                                  }
                                }}
                                className="text-[9px] font-bold bg-purple-600 hover:bg-purple-700 text-white px-1 py-0.5 rounded uppercase tracking-wider"
                              >
                                Colors
                              </button>
                            </div>
                          )}
                        </div>

                        {isSelected && !useUniquePricing && (
                          <div className="grid grid-cols-2 gap-1.5 mt-2 pt-1.5 border-t border-purple-200/80 animate-in fade-in" onClick={e => e.stopPropagation()}>
                            <div>
                              <label className="text-[9px] font-bold text-green-800 block">Sell (₦)</label>
                              <input
                                type="text"
                                placeholder="Sell"
                                value={customSizePrices[szKey] || ''}
                                onChange={e => setCustomSizePrice(szKey, formatPriceInput(e.target.value))}
                                className="w-full p-1 rounded border border-green-300 bg-white text-[11px] font-bold outline-none focus:border-green-500"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-bold text-amber-700 block">Cost (₦) <span className="opacity-70 font-normal">(Opt)</span></label>
                              <input
                                type="text"
                                placeholder="Auto"
                                value={customSizeCosts[szKey] || ''}
                                onChange={e => setCustomSizeCost(szKey, formatPriceInput(e.target.value))}
                                className="w-full p-1 rounded border border-amber-300 bg-white text-[11px] font-bold outline-none focus:border-amber-500"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  };

                  const sizeGridClass = `grid gap-2 ${useUniquePricing ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5' : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'}`;

                  return (
                    <>
                      {isShoeGroup && (
                        <>
                          {/* Men's Shoe Sizes */}
                          <div>
                            <p className="text-xs font-black text-purple-800 mb-1.5">Men&apos;s Sizes</p>
                            <div className={sizeGridClass}>
                              {menShoeSizes.map(sz => renderSizeItem(sz, sz, 'm'))}
                            </div>
                          </div>
                          {/* Women's Shoe Sizes */}
                          <div>
                            <p className="text-xs font-black text-purple-800 mb-1.5">Women&apos;s Sizes</p>
                            <div className={sizeGridClass}>
                              {womenShoeSizes.map(sz => renderSizeItem(`W${sz}`, sz, 'w'))}
                            </div>
                          </div>
                          {/* Children's Shoe Sizes */}
                          <div>
                            <p className="text-xs font-black text-purple-800 mb-1.5">Children&apos;s Sizes</p>
                            <div className={sizeGridClass}>
                              {childrenShoeSizes.map(sz => renderSizeItem(`C${sz}`, sz, 'c'))}
                            </div>
                          </div>
                        </>
                      )}

                      {isClothGroup && (
                        <>
                          {/* Letter Sizes */}
                          <div>
                            <p className="text-xs font-black text-purple-800 mb-1.5">Letter Sizes</p>
                            <div className={sizeGridClass}>
                              {clothLetterSizes.map(sz => renderSizeItem(sz, sz, 'l'))}
                            </div>
                          </div>
                          {/* Number Sizes */}
                          <div>
                            <h4 className="text-[10px] font-bold text-gray-400 mb-2 uppercase tracking-wider">Number Sizes (UK/US)</h4>
                            <div className={sizeGridClass}>
                              {clothNumberSizes.map(sz => renderSizeItem(sz, sz, 'n'))}
                            </div>
                          </div>
                          {/* Waist Sizes */}
                          <div>
                            <h4 className="text-[10px] font-bold text-gray-400 mb-2 uppercase tracking-wider">Waist Sizes</h4>
                            <div className={sizeGridClass}>
                              {clothWaistSizes.map(sz => renderSizeItem(sz, sz, 'ws'))}
                            </div>
                          </div>
                          {/* Children Sizes */}
                          <div>
                            <h4 className="text-[10px] font-bold text-gray-400 mb-2 uppercase tracking-wider">Children Sizes</h4>
                            <div className={sizeGridClass}>
                              {clothChildrenSizes.map(sz => renderSizeItem(sz, sz, 'cs'))}
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  );
                })()}

                {Object.keys(sizeQuantities).length > 0 && (
                  <div className="text-xs font-bold text-purple-700 pt-2 border-t border-purple-200">
                    Total Stock: {Object.values(sizeQuantities).reduce((a, b) => a + (parseInt(b as any) || 0), 0)} | Selected: {Object.keys(sizeQuantities).join(', ')}
                  </div>
                )}
              </div>
            )}

            {isMaterialGroup && (
              <div className="space-y-2 mb-6">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-sm">
                  <input
                    type="checkbox"
                    checked={includeMeasurements}
                    onChange={(e) => setIncludeMeasurements(e.target.checked)}
                    className="size-4 accent-purple-600"
                  />
                  Add Material Measurements (Yards, Trouser lengths)
                </label>

                {includeMeasurements && (
                  <div className="space-y-4 py-4 px-2 border border-purple-200 rounded-lg bg-purple-50/50 animate-in fade-in slide-in-from-top-2">
                    <label className="text-sm font-bold block">Available Measurements (tick to add)</label>

                    {/* Yards Measurements */}
                    <div>
                      <p className="text-xs font-black text-purple-800 mb-1.5">Yards</p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {materialMeasurements.map(m => (
                          <div key={`ym-${m}`} className={`flex flex-col gap-1.5 p-2 rounded border text-xs transition-colors ${m in selectedMeasurements ? 'border-purple-500 bg-purple-100' : 'border-border bg-background hover:bg-muted'}`}>
                            <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => toggleMeasurement(m)}>
                              <input type="checkbox" checked={m in selectedMeasurements} readOnly className="accent-purple-600 pointer-events-none" />
                              <span className="font-bold">{m}</span>
                            </div>
                            {m in selectedMeasurements && m !== '1 yard' && (
                              <div className="flex flex-col gap-1 animate-in fade-in slide-in-from-top-1 duration-200">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-bold text-purple-800">Sell: ₦</span>
                                  <input
                                    type="text"
                                    placeholder="Price"
                                    value={selectedMeasurements[m]}
                                    onChange={e => setMeasurementPrice(m, formatPriceInput(e.target.value))}
                                    onClick={e => e.stopPropagation()}
                                    className="w-full p-1.5 rounded border border-purple-300 bg-white text-xs font-bold focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 outline-none"
                                  />
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-bold text-amber-700">Cost: ₦</span>
                                  <input
                                    type="text"
                                    placeholder="Cost"
                                    value={selectedMeasurementCosts[m] || ''}
                                    onChange={e => setMeasurementCost(m, formatPriceInput(e.target.value))}
                                    onClick={e => e.stopPropagation()}
                                    className="w-full p-1.5 rounded border border-amber-300 bg-white text-xs font-bold focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 outline-none"
                                  />
                                </div>
                              </div>
                            )}
                            {m in selectedMeasurements && m === '1 yard' && (
                              <span className="text-[10px] font-bold text-purple-700 italic">Uses default product price & cost</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Trouser Lengths */}
                    <div>
                      <p className="text-xs font-black text-purple-800 mb-1.5">Trouser Lengths</p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {trouserMeasurements.map(m => (
                          <div key={`tm-${m}`} className={`flex flex-col gap-1.5 p-2 rounded border text-xs transition-colors ${m in selectedMeasurements ? 'border-purple-500 bg-purple-100' : 'border-border bg-background hover:bg-muted'}`}>
                            <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => toggleMeasurement(m)}>
                              <input type="checkbox" checked={m in selectedMeasurements} readOnly className="accent-purple-600 pointer-events-none" />
                              <span className="font-bold">{m}</span>
                            </div>
                            {m in selectedMeasurements && (
                              <div className="flex flex-col gap-1 animate-in fade-in slide-in-from-top-1 duration-200">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-bold text-purple-800">Sell: ₦</span>
                                  <input
                                    type="text"
                                    placeholder="Price"
                                    value={selectedMeasurements[m]}
                                    onChange={e => setMeasurementPrice(m, formatPriceInput(e.target.value))}
                                    onClick={e => e.stopPropagation()}
                                    className="w-full p-1.5 rounded border border-purple-300 bg-white text-xs font-bold focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 outline-none"
                                  />
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-bold text-amber-700">Cost: ₦</span>
                                  <input
                                    type="text"
                                    placeholder="Cost"
                                    value={selectedMeasurementCosts[m] || ''}
                                    onChange={e => setMeasurementCost(m, formatPriceInput(e.target.value))}
                                    onClick={e => e.stopPropagation()}
                                    className="w-full p-1.5 rounded border border-amber-300 bg-white text-xs font-bold focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 outline-none"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {Object.keys(selectedMeasurements).length > 0 && (
                      <div className="text-xs font-bold text-purple-700 pt-2 border-t border-purple-200 space-y-1">
                        <p>Selected Measurements:</p>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(selectedMeasurements).map(([m, p]) => (
                            <span key={m} className="inline-flex items-center gap-1 bg-purple-200/60 px-2 py-0.5 rounded-full">
                              {m}{m === '1 yard' ? ' — default price' : p ? ` — ₦${p}` : ' (no price)'}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div className="space-y-2">
                <label className="text-sm font-bold">Description (Optional)</label>
                <textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} placeholder="Product details, sizes, colors..." className="w-full p-3 rounded-md border border-border bg-background text-sm" />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold">Shipping Size (Required)</label>
                <select required value={isCustomShipping ? 'custom' : size} onChange={e => {
                  if (e.target.value === 'custom') {
                    setIsCustomShipping(true);
                    setSize('');
                  } else {
                    setIsCustomShipping(false);
                    setSize(e.target.value);
                  }
                }} className="w-full p-3 rounded-md border border-border bg-background text-[11px] md:text-sm">
                  <option value="">Select Shipping Size</option>
                  <option value="extra-large">Extra Large {sizePrices['extra-large'] ? `\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0${sizePrices['extra-large']}` : ''}</option>
                  <option value="large">Large {sizePrices['large'] ? `\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0${sizePrices['large']}` : ''}</option>
                  <option value="medium">Medium {sizePrices['medium'] ? `\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0${sizePrices['medium']}` : ''}</option>
                  <option value="small">Small {sizePrices['small'] ? `\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0${sizePrices['small']}` : ''}</option>
                  <option value="extra-small">Extra Small {sizePrices['extra-small'] ? `\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0${sizePrices['extra-small']}` : ''}</option>
                  <option value="extra-extra-small">Extra Extra Small {sizePrices['extra-extra-small'] ? `\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0${sizePrices['extra-extra-small']}` : ''}</option>
                  <option value="custom" className="text-purple-700 font-bold">Customise Shipping Amount</option>
                </select>
                {isCustomShipping && (
                   <div className="mt-2 animate-[slideIn_0.2s_ease]">
                      <label className="text-[0.65rem] font-bold text-purple-700 mb-1 block uppercase">Custom Shipping Amount (₦)</label>
                      <input
                        type="text"
                        required={isCustomShipping}
                        value={customShippingAmount}
                        onChange={(e) => setCustomShippingAmount(formatPriceInput(e.target.value))}
                        placeholder="e.g. 5,000"
                        className="w-full p-2 rounded-md border border-purple-500/50 bg-background text-sm focus:border-purple-600 outline-none transition-all font-bold"
                      />
                   </div>
                )}
              </div>
            </div>


            <div className="pt-4 border-t border-border mt-4">
              <div className="max-w-[200px] space-y-2">
                <label className="text-xs md:text-sm font-bold text-purple-700">Quantity In Stock</label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, Number(quantity) - 1).toString())}
                    className="size-10 rounded-md border border-border flex items-center justify-center hover:bg-muted transition-colors font-bold"
                  >
                    -
                  </button>
                  <input
                    required
                    value={quantity}
                    onChange={e => setQuantity(e.target.value)}
                    onBlur={e => { const v = parseInt(e.target.value); if (isNaN(v) || v < 1) setQuantity('1'); }}
                    onKeyDown={(e) => { if (e.key === '-' || e.key === 'e') e.preventDefault(); }}
                    type="number"
                    min="1"
                    className="w-20 p-2 rounded-md border border-border bg-background text-sm text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((Number(quantity) + 1).toString())}
                    className="size-10 rounded-md border border-border flex items-center justify-center hover:bg-muted transition-colors font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* MIN SHIPPING QTY */}
            <div className="pt-4 border-t border-border mt-4">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-sm mb-3">
                <input type="checkbox" checked={requiresMinShipping} onChange={e => setRequiresMinShipping(e.target.checked)} className="size-4 accent-purple-600" />
                Require Minimum Quantity for Shipping?
              </label>
              {requiresMinShipping && (
                <div className="max-w-[200px] space-y-2 animate-in slide-in-from-top-2">
                  <label className="text-xs md:text-sm font-bold text-purple-700">Minimum Quantity Required</label>
                  <input
                    required={requiresMinShipping}
                    value={minShippingQty}
                    onChange={e => setMinShippingQty(e.target.value)}
                    type="number"
                    min="1"
                    className="w-full p-2 rounded-md border border-border bg-background text-sm font-bold focus:border-purple-500 outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col md:flex-row gap-4 pt-4 border-t border-border mt-4">
              <button
                type="submit"
                disabled={loading}
                className={`flex-1 bg-purple-600 text-white py-4 rounded-md font-bold flex items-center justify-center gap-2 text-sm transition-colors ${loading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-purple-700'}`}
              >
                {loading ? 'Processing...' : (editingId ? 'Update Product' : 'Add Product')}
              </button>
              {editingId && (
                <button type="button" onClick={resetForm} className="bg-muted px-8 py-4 rounded-md font-bold border border-border text-sm">Cancel</button>
              )}
            </div>
          </form>
        </section>

        {/* List Section */}
        <section className="bg-card py-4 px-1.5 md:p-8 rounded-[var(--radius)] border border-border shadow-sm">
          <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between mb-6">
            <div className="flex flex-col gap-1 w-full md:w-auto">
              <div className="flex items-center justify-between md:justify-start md:gap-4 w-full">
                <h2 className="text-xl md:text-2xl font-bold">Inventory ({filteredProducts.length})</h2>
                <AllowShuffleToggle collectionKey="wears" />
              </div>
              <VendorSalesHistory userEmail={user?.email || null} isCEO={isCEO} inventoryCollection="wears" allowAll />
            </div>
            <div className="flex flex-row gap-2 w-full md:w-auto items-center">
              <div className="relative flex-[2] w-full">
                <input
                  type="text"
                  placeholder="Search..."
                  className="w-full pl-10 pr-4 py-2 rounded-md border border-border bg-background text-sm"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                <FaSearch className="absolute left-3 top-3 text-muted-foreground size-3" />
              </div>
              <div className="relative flex-[1]">
                <select
                  className="w-full appearance-none pl-2 pr-6 py-2 rounded-md border border-border bg-background text-[10px] md:text-sm font-bold uppercase cursor-pointer"
                  value={filterGroup}
                  onChange={e => setFilterGroup(e.target.value)}
                >
                  <option value="All">Groups</option>
                  <option value="Low Stock">Low Stock (≤ 5)</option>
                  {groups.map(g => <option key={g} value={g}>{g}</option>)}
                  <option value="Promo">PROMO</option>
                </select>
                <FaChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-2 h-2 text-muted-foreground pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-1 md:gap-6 items-stretch">
            {orderedProducts.map(product => (
              <div key={product.id} className="relative group bg-card rounded-[var(--radius)] h-full flex flex-col">
                <div className="relative flex-1 flex flex-col mb-2">
                  <ShopCard
                    food={product}
                    isAdmin={true}
                    isFood={false}
                    themeColor="purple"
                    onEdit={handleEdit}
                    onDelete={() => setProductToDelete(product.id)}
                  />
                </div>
              </div>
            ))}
          </div>
          {orderedProducts.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border-2 border-dashed rounded-lg">
              No products found. Add some above!
            </div>
          )}
        </section>

        {/* Delete Confirmation Modal */}
        {productToDelete && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center bg-black/70 px-4">
            <div className="bg-card border border-border rounded-[var(--radius)] shadow-2xl w-full max-w-sm p-6 text-center">
              <div className="text-red-500 mb-4 flex justify-center"><FaTrash size={40} /></div>
              <h3 className="font-bold text-xl mb-2">Delete Product?</h3>
              <p className="text-sm text-muted-foreground mb-6">This action cannot be undone.</p>
              <div className="flex gap-3">
                <button onClick={() => setProductToDelete(null)} className="flex-1 py-3 rounded-md border border-border font-bold hover:bg-muted">Cancel</button>
                <button onClick={confirmDelete} disabled={isDeleting} className="flex-1 py-3 rounded-md bg-red-600 text-white font-bold hover:bg-red-700">
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminGuard>
  );
}
