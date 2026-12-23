'use client';

import { useCartStore } from '@/store/useCartStore';
import { FaShoppingCart, FaEllipsisV, FaEdit, FaTrash } from 'react-icons/fa';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { createPortal } from 'react-dom';
import { getAvailableVariantQuantity } from '@/lib/cartUtils';
import LikeButton from './LikeButton';
import { useNewTagDurationDays } from '@/hooks/useNewTagDurationDays';
import { getValidColor } from './ShopCard';
import { normalizeExpiredPromo } from '@/lib/promoUtils';
import { getProductRamRom } from '@/lib/searchUtils';

export interface CategoryProduct {
  id: string;
  name: string;
  costPrice: number;
  price: number;
  description: string;
  group: string;
  category: string;
  quantity?: number;
  images?: string[];
  image?: string;
  itemSize?: string;
  color?: string;
  sizeQuantities?: Record<string, number>;
  sizeColorQuantities?: Record<string, Record<string, number>>;
  sizePrices?: string | Record<string, number>;
  sizeCostPrices?: string | Record<string, number>;
  selectedSize?: string;
  updatedAt?: string;
  requiresMinShipping?: boolean;
  minShippingQty?: number;
  measurements?: string;
  measurementQuantities?: string | Record<string, number>;
  measurementCostPrices?: string | Record<string, number>;
  measurementMinShippingQuantities?: string | Record<string, number>;
  vendor?: string;
  ram?: string | number;
  rom?: string | number;
  ramRom?: string;
  uniqueDesigns?: Record<string, number>;
  hasUniqueImageVariants?: boolean;
  uniqueImageVariants?: Record<string, number>;
}

interface CategoryProductCardProps {
  product: CategoryProduct;
  isAdmin?: boolean;
  priority?: boolean;
  onEdit?: (product: CategoryProduct) => void;
  onDelete?: (id: string) => void;
  themeClass: string;
  categoryName: string;
  detailPath: string; // e.g. /shop/cosmetics/
}

export default function CategoryProductCard({
  product: rawProduct,
  isAdmin,
  priority = false,
  onEdit,
  onDelete,
  themeClass,
  categoryName,
  detailPath
}: CategoryProductCardProps) {
  const product = normalizeExpiredPromo(rawProduct) as CategoryProduct;
  const isUkUsed = categoryName.toLowerCase().replace(/[^a-z0-9]/g, '') === 'ukused';
  const ramRom = isUkUsed ? getProductRamRom(product) : null;
  const newTagDurationDays = useNewTagDurationDays();
  const addItem = useCartStore((state) => state.addItem);
  const cartItems = useCartStore((state) => state.items);
  const [currentImgIndex, setCurrentImgIndex] = useState(0);

  const cycleImage = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (product.images && product.images.length > 0) {
      setCurrentImgIndex((prev) => (prev + 1) % product.images!.length);
    }
  };

  const [imgError, setImgError] = useState(false);
  const [showDescription, setShowDescription] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [showSizeOverlay, setShowSizeOverlay] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [tempSelectedSize, setTempSelectedSize] = useState<string>('');
  const [tempSelectedColor, setTempSelectedColor] = useState<string>('');
  const [tempSelectedMeasurement, setTempSelectedMeasurement] = useState<string>('');
  const [tempSelectedUnique, setTempSelectedUnique] = useState<string>('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setImgError(false);
  }, [currentImgIndex]);

  const sanitizeImageUrl = (url: string) => {
    if (!url) return '/images/placeholder.png';
    try {
      if (url.includes('_next/image?url=')) {
        const urlObj = new URL(url.startsWith('http') ? url : `http://localhost${url}`);
        const actualUrl = urlObj.searchParams.get('url');
        if (actualUrl) return actualUrl;
      }
    } catch (e) { }
    return url;
  };

  const rawImgUrl = imgError ? '/images/placeholder.png' : (product.images && product.images.length > 0 ? product.images[currentImgIndex] : product.image || '/images/placeholder.png');
  const safeImgUrl = sanitizeImageUrl(rawImgUrl);

  // Parse colors
  let colors = product.color ? product.color.split(',').map(c => c.trim()).filter(Boolean) : [];
  if (product.hasUniqueImageVariants && product.uniqueImageVariants) {
    colors = Object.keys(product.uniqueImageVariants);
  }

  // Scrollbar color matching the top border theme
  const scrollbarColor = (() => {
    if (themeClass.includes('purple')) return '#9333ea';
    if (themeClass.includes('teal')) return '#0d9488';
    if (themeClass.includes('pink')) return '#db2777';
    if (themeClass.includes('amber')) return '#d97706';
    if (themeClass.includes('green')) return '#16a34a';
    if (themeClass.includes('blue')) return '#2563eb';
    if (themeClass.includes('rose')) return '#e11d48';
    if (themeClass.includes('indigo')) return '#4f46e5';
    return '#6b7280';
  })();

  // Compute size display
  const sizeKeys = product.sizeQuantities ? Object.keys(product.sizeQuantities).filter(k => (product.sizeQuantities as Record<string, number>)[k] > 0) : [];
  const getSizeDisplay = () => {
    if (sizeKeys.length === 0 && product.itemSize) {
      const parts = product.itemSize.split(',').map(s => s.trim()).filter(Boolean);
      if (parts.length === 1) return `Size: ${parts[0]}`;
      if (parts.length > 1) {
        const nums = parts.map(p => parseInt(p.replace(/\D/g, ''))).filter(n => !isNaN(n));
        if (nums.length >= 2) return `Sizes: ${Math.min(...nums)} - ${Math.max(...nums)}`;
        return `Sizes: ${parts[0]} - ${parts[parts.length - 1]}`;
      }
    }
    if (sizeKeys.length === 1) return `Size: ${sizeKeys[0]}`;
    if (sizeKeys.length > 1) {
      const nums = sizeKeys.map(k => parseInt(k.replace(/\D/g, ''))).filter(n => !isNaN(n));
      if (nums.length >= 2) return `Sizes: ${Math.min(...nums)} - ${Math.max(...nums)}`;
      return `Sizes: ${sizeKeys[0]} - ${sizeKeys[sizeKeys.length - 1]}`;
    }
    return null;
  };
  const sizeLabel = getSizeDisplay();

  let parsedMeasurements: Record<string, string> = {};
  if (product.measurements) {
    try {
      const parsed = JSON.parse(product.measurements);
      Object.entries(parsed).forEach(([k, v]) => {
        parsedMeasurements[k] = String(v);
      });
    } catch {
      product.measurements.split(',').forEach((m: string) => {
        const trimmed = m.trim();
        if (trimmed) parsedMeasurements[trimmed] = '';
      });
    }
  }
  const measurementKeys = Object.keys(parsedMeasurements);

  let parsedMeasurementQuantities: Record<string, number> = {};
  if ((product as any).measurementQuantities) {
    try {
      const parsed = typeof (product as any).measurementQuantities === 'string'
        ? JSON.parse((product as any).measurementQuantities)
        : (product as any).measurementQuantities;
      Object.entries(parsed).forEach(([k, v]) => {
        parsedMeasurementQuantities[k] = Number(v) || 0;
      });
    } catch {}
  }

  const CardContent = (
    <div className={`relative h-45 max-md:h-40 w-full cursor-pointer bg-muted/20 p-0.5 dark:bg-muted/10`}>
      <div className="relative w-full h-full overflow-hidden rounded-[calc(var(--radius)-2px)] md:rounded-[calc(var(--radius)-1px)]">
        <Image
          src={safeImgUrl}
          alt={product.name}
          fill
          className={`${categoryName === 'UkUsed' ? 'object-cover object-center md:object-contain md:object-top md:group-hover:scale-110' : 'object-cover object-top md:object-contain group-hover:scale-110'} transition-all duration-300`}
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          onError={() => setImgError(true)}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
        />
        {(product as any).isPromo && (
          <div className="absolute top-2 left-2 z-10 animate-in fade-in zoom-in duration-300">
            <span className="bg-red-500 text-white text-[10px] font-black px-2 py-1 rounded-sm shadow-md uppercase tracking-wider">
              Promo
            </span>
          </div>
        )}
        {sizeLabel && (
          <div className="absolute top-1 left-1 bg-white dark:bg-zinc-800 py-1 px-1.5 rounded z-30 shadow-sm border border-gray-100 dark:border-zinc-700 text-[8px] md:text-[10px] leading-tight">
            <span className="font-bold text-gray-800 dark:text-zinc-200">{sizeLabel}</span>
          </div>
        )}
        {(() => {
          let showNewTag = false;
          let createdAtTime = 0;
          if ((product as any).createdAt) {
             if (typeof (product as any).createdAt === 'object' && 'seconds' in (product as any).createdAt) {
                createdAtTime = (product as any).createdAt.seconds * 1000;
             } else if (typeof (product as any).createdAt.toMillis === 'function') {
                createdAtTime = (product as any).createdAt.toMillis();
             } else {
                createdAtTime = new Date((product as any).createdAt).getTime();
             }
          }
          if ((product as any).isNewItem === true) {
             showNewTag = true;
          } else if (createdAtTime > 0 && (Date.now() - createdAtTime <= newTagDurationDays * 24 * 60 * 60 * 1000)) {
             showNewTag = true;
          }
          return showNewTag ? (
            <span className={`absolute top-0.5 ${sizeLabel ? 'left-[65px] md:left-[70px]' : 'left-0.5'} bg-red-600 text-white px-1.5 md:px-2 py-0.5 rounded text-[8px] md:text-xs font-bold z-30 shadow-sm flex items-center animate-pulse`}>
              NEW
            </span>
          ) : null;
        })()}
        {(product.quantity ?? 0) <= 0 && (
          <div className="absolute inset-0 bg-background/70 backdrop-blur-[2px] flex flex-col items-center justify-center z-20 p-2 text-center select-none">
            <div className="bg-red-600/90 text-white font-black text-[10px] md:text-xs tracking-widest uppercase px-3 py-1.5 rounded-full shadow-lg border border-white/20 transform rotate-[-5deg] animate-pulse">
              Out of Stock
            </div>
          </div>
        )}
        {isAdmin && (product.quantity ?? 0) <= 5 && (
          <div className="absolute top-1 right-10 bg-red-600 text-white w-7 h-7 rounded-full flex items-center justify-center text-xs font-black z-[40] shadow-lg border-2 border-white animate-bounce">
            {product.quantity}
          </div>
        )}
        {product.images && product.images.length > 1 && (
          <>
            <button
              onClick={cycleImage}
              className="absolute top-2.5 right-2.5 bg-white/90 dark:bg-zinc-800/90 p-1.5 rounded-full flex items-center justify-center z-30 shadow-sm hover:bg-white dark:hover:bg-zinc-700 transition-colors"
              title="See next image"
            >
              <FaEllipsisV size={14} className="text-slate-800 dark:text-zinc-200" />
            </button>
            <div className="absolute bottom-4 left-3 flex gap-1.5 max-md:gap-2.5 z-20">
              {product.images.map((_, i) => (
                <button
                  key={i}
                  onClick={(e) => { e.stopPropagation(); setCurrentImgIndex(i); }}
                  className={`h-1 rounded-full transition-all duration-300 ${currentImgIndex === i
                    ? `${themeClass} w-4`
                    : 'bg-white/60 dark:bg-zinc-400/60 w-1.5 hover:bg-white dark:hover:bg-zinc-300'
                    }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div id={`product-${product.id}`} className={`relative bg-white dark:bg-zinc-900 border-x border-b border-muted dark:border-zinc-800 shadow-[0_4px_20px_rgba(0,0,0,0.06)] dark:shadow-none hover:shadow-[0_8px_30px_rgba(0,0,0,0.12)] dark:hover:shadow-[0_8px_30px_rgba(0,0,0,0.3)] rounded-lg md:rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-1 h-full flex flex-col group`}>
      {isAdmin && onEdit && onDelete && (
        <div className="absolute top-14 right-2 z-[40] flex flex-col gap-2 transition-all duration-300 opacity-100 translate-x-0 md:opacity-0 md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto md:group-hover:translate-x-0 md:translate-x-4">
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEdit(product); }}
            className={`bg-primary text-white p-2.5 rounded-full shadow-lg hover:scale-110 transition-transform flex items-center justify-center border border-white/20 dark:border-zinc-700`}
            title="Edit Product"
          >
            <FaEdit size={14} />
          </button>
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(product.id); }}
            className="bg-red-500 text-white p-2.5 rounded-full shadow-lg hover:scale-110 transition-transform flex items-center justify-center border border-white/20 dark:border-zinc-700"
            title="Delete Product"
          >
            <FaTrash size={14} />
          </button>
        </div>
      )}

      <div className={`w-full h-[3px] shrink-0 ${themeClass}`} />

      {!isAdmin ? (
        <Link href={`${detailPath}${product.id}`}>
          {CardContent}
        </Link>
      ) : (
        CardContent
      )}

      {/* Color bar below image */}
      {colors.length > 0 && (
        <div className="flex overflow-x-auto gap-1 mx-1 md:py-2 py-1 bg-gray-50 dark:bg-zinc-800/50 max-md:[&::-webkit-scrollbar]:hidden max-md:[-ms-overflow-style:none] max-md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:h-[3px] md:[&::-webkit-scrollbar-track]:bg-transparent md:[&::-webkit-scrollbar-thumb]:rounded-full" style={{ scrollbarColor: `${scrollbarColor} transparent`, ['--scrollbar-thumb' as string]: scrollbarColor } as React.CSSProperties}>
          {colors.map((c, i) => {
            const isImage = c.startsWith('http') || c.startsWith('data:');
            return isImage ? (
              <img key={i} src={c} alt={(c.match(/[a-zA-Z0-9]{6,}/g)?.pop()?.slice(-6).toUpperCase() || "VARIANT")} title="Image Color" className="shrink-0 w-5 h-5 rounded-md border border-gray-200 dark:border-zinc-700 object-cover" />
            ) : (
              <span key={i} title={c} className={`shrink-0 w-3 h-3 rounded-full border shadow-sm ${c.toLowerCase().includes('white') ? 'border-gray-200 dark:border-zinc-700' : 'border-transparent'}`} style={{ backgroundColor: getValidColor(c) }} />
            );
          })}
        </div>
      )}

      <div className="p-3 max-md:p-2 flex-1 flex flex-col">
        <div className="flex justify-between items-center mb-1.5">
          <div className="text-[0.65rem] text-muted-foreground dark:text-zinc-400 uppercase tracking-wider">
            {product.category}
          </div>
          {!isAdmin && <LikeButton productId={product.id} />}
        </div>

        <div className="flex flex-col mb-0.5">
          <h3
            className={`capitalize text-[0.95rem] max-md:text-[0.75rem] font-bold whitespace-nowrap overflow-hidden text-ellipsis leading-tight text-slate-900 dark:text-zinc-100`}
            title={product.name}
          >
            {product.name}
          </h3>
          {ramRom && (
            <span className="mt-1 text-[0.6rem] max-md:text-[0.55rem] font-semibold text-slate-600 dark:text-zinc-300">
              {ramRom.ram}GB RAM / {ramRom.rom}GB ROM
            </span>
          )}
        </div>

        <div className="mt-2 flex flex-col md:flex-row justify-between items-start w-full">
          <div className="flex flex-col justify-start items-start gap-1 mb-2">
            {product.group && (
              <span className="text-[0.65rem] text-muted-foreground dark:text-zinc-400 font-medium italic">
                {categoryName.toLowerCase().replace(/[^a-z0-9]/g, '') === 'ukused' ? product.group.toUpperCase() : `By ${product.group.toUpperCase()}`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2 items-center justify-end">
            {(product.category === 'uk_used' || product.category === 'uk-used' || categoryName.toLowerCase().replace(/[^a-z0-9]/g, '') === 'ukused') && (
              <button
                type="button"
                onClick={() => setShowIssues(true)}
                className={`font-bold text-[11px] md:text-xs ${
                  (product as any).hasIssues 
                    ? 'text-red-800 dark:text-red-400 hover:opacity-80' 
                    : 'text-emerald-700 dark:text-emerald-400 hover:opacity-80'
                }`}
              >
                {(product as any).hasIssues ? 'Check Issues' : 'No Issues'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDescription(true)}
              className="underline font-semibold text-[11px] md:text-xs text-primary dark:text-primary-400"
            >
              Description
            </button>
          </div>
        </div>
        {product.minShippingQty && product.minShippingQty > 0 ? (
          <p className="mt-0 text-[9px] text-muted-foreground dark:text-zinc-400 font-medium">
            Min. shipping qty: {product.minShippingQty}
          </p>
        ) : null}

        {showDescription && (
          <div
            className="absolute inset-0 bg-background/40 dark:bg-zinc-950/60 backdrop-blur-[3px] z-50 p-2 max-md:p-1 flex items-center justify-center animate-in fade-in duration-200"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowDescription(false); }}
          >
            <div
              className="bg-card dark:bg-zinc-900 w-full max-h-[90%] rounded-md shadow-xl border border-border dark:border-zinc-800 p-3 max-md:p-2 flex flex-col relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowDescription(false); }}
                className="absolute top-1.5 right-1.5 text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full hover:bg-muted dark:hover:bg-zinc-800 text-foreground dark:text-zinc-300 z-10"
              >
                ✕
              </button>
              <h3 className="text-[0.75rem] font-bold mb-1.5 pr-6 text-foreground dark:text-zinc-100 leading-tight">{product.name}</h3>
              <div className="overflow-y-auto flex-1 pr-1 custom-scrollbar">
                <p className="text-[0.7rem] text-foreground/90 dark:text-zinc-300 whitespace-pre-wrap break-words overflow-hidden">
                  {product.description?.split(/(https?:\/\/nomo-store[^\s]*)/g).map((part, i) => 
                    part.match(/^https?:\/\/nomo-store/) ? (
                      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline cursor-pointer" onClick={(e) => e.stopPropagation()}>
                         {part}
                      </a>
                    ) : (
                      <span key={i}>{part}</span>
                    )
                  )}
                </p>
              </div>
            </div>
          </div>
        )}

        {showIssues && (
          <div
            className="absolute inset-0 bg-background/40 dark:bg-zinc-950/60 backdrop-blur-[3px] z-50 p-2 max-md:p-1 flex items-center justify-center animate-in fade-in duration-200"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowIssues(false); }}
          >
            <div
              className="bg-card dark:bg-zinc-900 w-full max-h-[90%] rounded-md shadow-xl border border-border dark:border-zinc-800 p-3 max-md:p-2 flex flex-col relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowIssues(false); }}
                className="absolute top-1.5 right-1.5 text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full hover:bg-muted dark:hover:bg-zinc-800 text-foreground dark:text-zinc-300 z-10"
              >
                ✕
              </button>
              <h3 className={`text-[0.75rem] font-bold mb-1.5 pr-6 leading-tight ${
                (product as any).hasIssues ? 'text-red-800 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}>
                {(product as any).hasIssues ? 'Product Issues' : 'Product Status'} - {product.name}
              </h3>
              <div className="overflow-y-auto flex-1 pr-1 custom-scrollbar">
                <p className="text-[0.7rem] text-foreground/90 dark:text-zinc-300 whitespace-pre-wrap break-words overflow-hidden font-medium">
                  {(product as any).hasIssues 
                    ? ((product as any).issuesDescription || "No specific issue description provided.") 
                    : "No issue with this product."}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className='flex items-end justify-between mt-auto pt-2'>
          <div className="flex flex-col">
            {(product as any).oldPrice && (
              <span className="text-[0.75rem] text-muted-foreground dark:text-zinc-400 line-through -mb-1 opacity-70">
                &#8358;{(product as any).oldPrice.toLocaleString()}
              </span>
            )}
            <span className={`text-lg max-md:text-[0.95rem] font-bold text-slate-900 dark:text-zinc-100`}>
              &#8358;{product.price.toLocaleString()}
            </span>
            {isAdmin && product.costPrice && (
              <span className="text-[11px] md:text-xs font-bold text-black dark:text-zinc-400">
                Cost: &#8358;{product.costPrice.toLocaleString()}
              </span>
            )}
          </div>
          {isAdmin && (
            <div className="flex flex-col">
              <div className={`px-2 py-0.5 rounded-full text-[0.65rem] font-black border transition-colors ${(product.quantity ?? 0) <= 5
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800'
                  : 'bg-muted dark:bg-zinc-800 text-muted-foreground dark:text-zinc-400 border-border dark:border-zinc-700'
                }`}>
                Stock: {product.quantity}
              </div>
            </div>
          )}
          {!isAdmin && (
            <button
              disabled={(product.quantity ?? 0) <= 0}
              className={`flex items-center justify-center gap-1.5 rounded md:rounded-md font-bold transition-all duration-200 px-3 py-1.5 max-md:px-2 max-md:py-1 max-md:text-[0.65rem] text-[0.8rem] ${(product.quantity ?? 0) <= 0
                  ? 'bg-muted dark:bg-zinc-800 text-muted-foreground dark:text-zinc-500 border border-border dark:border-zinc-700 cursor-not-allowed opacity-50'
                  : `${themeClass} text-white`
                }`}
              onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();

                // If product has sizes, colors, or measurements, show selection overlay
                if (sizeKeys.length > 0 || colors.length > 0 || measurementKeys.length > 0) {
                  setShowSizeOverlay(true);
                  setTempSelectedSize('');
                  setTempSelectedColor('');
                  setTempSelectedMeasurement('');
                  return;
                }

                const existing = cartItems.find(item => item.id === product.id);
                const currentInCart = existing ? existing.quantity : 0;
                const liveQty = getAvailableVariantQuantity(product);

                if (currentInCart + 1 > liveQty) {
                  toast.error(`Only ${liveQty} available in stock`);
                  return;
                }

                addItem({
                  id: product.id,
                  name: product.name,
                  price: product.price,
                  image: safeImgUrl,
                  images: product.images || [safeImgUrl],
                  quantity: product.quantity,
                  category: product.category as any,
                  description: product.description,
                  productCode: 'N/A',
                  rdpPrice: product.costPrice,
                  manufacturer: product.group,
                  shipping: 0
                });
                toast.success(`${product.name} added to cart`, {
                  style: { fontSize: '11px', padding: '4px 8px', minWidth: '120px', marginTop: '20px' },
                  position: 'bottom-center',
                  duration: 2000,
                });
              }}
            >
              <FaShoppingCart size={13} />
            </button>
          )}
        </div>

        {/* Size & Color Selection Overlay */}
        {mounted && showSizeOverlay && (sizeKeys.length > 0 || colors.length > 0 || measurementKeys.length > 0) && createPortal(
          <div
            className="fixed inset-0 bg-black/50 dark:bg-zinc-950/80 backdrop-blur-sm z-[100] flex items-center justify-center animate-in fade-in duration-200"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSizeOverlay(false); }}
          >
            <div
              className={`bg-white dark:bg-zinc-900 w-[calc(100%-16px)] md:w-full mb-2 md:mb-0 md:mx-0 ${measurementKeys.length > 0 ? 'max-w-[560px] md:max-w-[620px]' : 'md:max-w-sm'} max-h-[85vh] md:max-h-[90vh] rounded-2xl md:rounded-xl shadow-2xl border border-border dark:border-zinc-800 p-4 sm:p-5 flex flex-col relative animate-in slide-in-from-bottom-4 md:slide-in-from-bottom-0 duration-300`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSizeOverlay(false); }}
                className="absolute top-3 right-3 text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full hover:bg-muted dark:hover:bg-zinc-800 text-foreground dark:text-zinc-300 z-10"
              >
                ✕
              </button>
              
              <div className="overflow-y-auto pr-2 custom-scrollbar">
                {(() => {
                  const getContrastTextColor = (colorName: string) => {
                    const lightColors = ['white', 'yellow', 'lime', 'cyan', 'gold', 'silver', 'pink', 'beige', 'ivory', 'light', 'cream', 'peach', 'wheat', 'lemon'];
                    if (lightColors.some(lc => colorName.toLowerCase().includes(lc))) return 'text-black';
                    return 'text-white';
                  };

                  return (
                    <>
                      {sizeKeys.length > 0 && (
                  <div className="mb-5">
                    <h3 className="text-sm font-bold mb-3 text-foreground dark:text-zinc-100 leading-tight">Select Size</h3>
                    <div className="flex flex-wrap gap-2">
                      {sizeKeys.map(sz => {
                        const finalColorForRender = tempSelectedColor === 'Any Color' ? undefined : tempSelectedColor;
                        const qty = finalColorForRender ? getAvailableVariantQuantity(product, sz, finalColorForRender) : (product.sizeQuantities as Record<string, number>)?.[sz] || 0;
                        let sPriceDisplay = '';
                        if (sz && (product as any).sizePrices) {
                          try {
                            const sp = typeof (product as any).sizePrices === 'string'
                              ? JSON.parse((product as any).sizePrices)
                              : (product as any).sizePrices;
                            const sPrice = Number(sp[sz]);
                            if (!isNaN(sPrice) && sPrice > 0) {
                              sPriceDisplay = ` - ₦${sPrice.toLocaleString()}`;
                            }
                          } catch (e) {}
                        }
                        return (
                          <button
                            key={sz}
                            disabled={qty <= 0}
                            className={`px-3 py-2 rounded-md text-xs font-bold border transition-colors ${qty <= 0 ? 'opacity-40 cursor-not-allowed bg-muted text-muted-foreground border-border' : tempSelectedSize === sz ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-500 border-gray-400 hover:bg-gray-50 hover:text-gray-700 dark:bg-zinc-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-zinc-700'}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setTempSelectedSize(sz);
                              setTempSelectedColor('');
                            }}
                          >
                            {sz}{sPriceDisplay} {qty > 0 && <span className="opacity-70">({qty})</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                      {(() => {
                        const scq = (product as any).sizeColorQuantities as Record<string, Record<string, number>> | undefined;
                        const hasSizeColors = scq && Object.keys(scq).length > 0;
                        
                        // If product has per-size colors, only show after size is selected
                        if (hasSizeColors && sizeKeys.length > 0) {
                          if (!tempSelectedSize) return null; // wait for size selection
                          const sizeColors = scq[tempSelectedSize];
                          if (!sizeColors || Object.keys(sizeColors).length === 0) return null;
                          const availableColors = Object.entries(sizeColors).filter(([, qty]) => qty > 0).map(([c]) => c);
                          if (availableColors.length === 0) return null;
                          
                          return (
                            <div className="mb-2">
                              <h3 className="text-sm font-bold mb-3 text-foreground dark:text-zinc-100 leading-tight">Select Color</h3>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  className={`px-3 py-2 rounded-md text-xs font-bold border transition-colors ${tempSelectedColor === 'Any Color' ? 'bg-gray-500 text-white border-transparent' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-zinc-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-zinc-700'}`}
                                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setTempSelectedColor('Any Color'); }}
                                >
                                  Any Color
                                </button>
                                {availableColors.map((c, i) => {
                                  const isImageUrl = c.startsWith('http') || c.startsWith('data:');
                                  return (
                                    <button
                                      key={i}
                                      className={`relative rounded-md overflow-hidden transition-all duration-200 border-2 ${isImageUrl ? 'w-8 h-12 shrink-0' : 'px-3 py-2 text-xs font-bold capitalize'} ${tempSelectedColor === c
                                        ? `${!isImageUrl ? getContrastTextColor(c) : ''} ${isImageUrl ? 'border-purple-600 scale-105 shadow-md' : c.toLowerCase().includes('white') ? 'border-gray-300' : 'border-transparent'}`
                                        : `${isImageUrl ? 'border-transparent opacity-80 hover:opacity-100' : 'bg-white border-gray-300 hover:bg-gray-50 dark:bg-zinc-800 dark:border-gray-600 dark:hover:bg-zinc-700'}`
                                        }`}
                                      style={!isImageUrl ? (tempSelectedColor === c ? { backgroundColor: getValidColor(c) } : { color: c.toLowerCase().includes('white') ? '#9ca3af' : getValidColor(c), borderLeftColor: c.toLowerCase().includes('white') ? '#ccc' : getValidColor(c), borderLeftWidth: '4px' }) : undefined}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setTempSelectedColor(c);
                                      }}
                                    >
                                      {isImageUrl ? (
                                        <img src={c} alt="Color Variant" className="w-full h-full object-cover" />
                                      ) : (
                                        c
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                        
                        // Fallback: global colors (non-size products)
                        if (colors.length > 0) {
                          return (
                            <div className="mb-2">
                              <h3 className="text-sm font-bold mb-3 text-foreground dark:text-zinc-100 leading-tight">Select Color</h3>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  className={`px-3 py-2 rounded-md text-xs font-bold border transition-colors ${tempSelectedColor === 'Any Color' ? 'bg-gray-500 text-white border-transparent' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-zinc-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-zinc-700'}`}
                                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setTempSelectedColor('Any Color'); }}
                                >
                                  Any Color
                                </button>
                                {colors.map((c, i) => {
                                  const isImageUrl = c.startsWith('http') || c.startsWith('data:');
                                  return (
                                    <button
                                      key={i}
                                      className={`relative rounded-md overflow-hidden transition-all duration-200 border-2 ${isImageUrl ? 'w-8 h-12 shrink-0' : 'px-3 py-2 text-xs font-bold capitalize'} ${tempSelectedColor === c
                                        ? `${!isImageUrl ? getContrastTextColor(c) : ''} ${isImageUrl ? 'border-purple-600 scale-105 shadow-md' : c.toLowerCase().includes('white') ? 'border-gray-300' : 'border-transparent'}`
                                        : `${isImageUrl ? 'border-transparent opacity-80 hover:opacity-100' : 'bg-white border-gray-300 hover:bg-gray-50 dark:bg-zinc-800 dark:border-gray-600 dark:hover:bg-zinc-700'}`
                                        }`}
                                      style={!isImageUrl ? (tempSelectedColor === c ? { backgroundColor: getValidColor(c) } : { color: c.toLowerCase().includes('white') ? '#9ca3af' : getValidColor(c), borderLeftColor: c.toLowerCase().includes('white') ? '#ccc' : getValidColor(c), borderLeftWidth: '4px' }) : undefined}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setTempSelectedColor(c);
                                      }}
                                    >
                                      {isImageUrl ? (
                                        <img src={c} alt="Color Variant" className="w-full h-full object-cover" />
                                      ) : (
                                        c
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                        
                        return null;
                      })()}

                {measurementKeys.length > 0 && (
                  <div className="mb-2">
                    <h3 className="text-sm font-bold mb-3 text-foreground dark:text-zinc-100 leading-tight">Select Measurement</h3>
                    <div className="grid grid-cols-2 gap-2 sm:gap-2.5 overflow-y-auto max-h-60 sm:max-h-72 mb-2 p-0.5">
                      {measurementKeys.map((m, i) => {
                        const mPrice = parsedMeasurements[m];
                        const hasCustomQty = parsedMeasurementQuantities[m] !== undefined;
                        const rawStock = hasCustomQty ? parsedMeasurementQuantities[m] : (product.quantity ?? 0);
                        const cartItem = cartItems.find(item => item.id === product.id && (item as any).selectedMeasurement === m);
                        const inCart = cartItem ? cartItem.quantity : 0;
                        const available = Math.max(0, rawStock - inCart);
                        const isOutOfStock = available <= 0;

                        return (
                          <button
                            key={i}
                            disabled={isOutOfStock}
                            className={`p-2.5 sm:p-3 rounded-xl border transition-all flex flex-col justify-between text-left ${
                              isOutOfStock
                                ? 'opacity-40 cursor-not-allowed bg-muted text-muted-foreground border-border'
                                : tempSelectedMeasurement === m
                                ? 'bg-purple-600 text-white border-purple-600 shadow-sm ring-2 ring-purple-500/40'
                                : 'bg-card text-foreground border-border hover:border-purple-500/50 hover:bg-muted/40'
                            }`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (isOutOfStock) return;
                              setTempSelectedMeasurement(m);
                            }}
                          >
                            <div className="flex flex-col gap-1 w-full">
                              <span className="text-[11px] sm:text-xs font-bold leading-snug line-clamp-2">
                                {m}
                              </span>
                              {mPrice && Number(mPrice) > 0 && (
                                <span className={`text-sm sm:text-base font-extrabold ${
                                  tempSelectedMeasurement === m ? 'text-white' : 'text-purple-600 dark:text-purple-400'
                                }`}>
                                  ₦{Number(mPrice).toLocaleString()}
                                </span>
                              )}
                            </div>
                            {hasCustomQty && (
                              <div className="mt-1.5 pt-1 border-t border-current/10 flex items-center justify-between">
                                <span className={`text-[10px] sm:text-[11px] font-semibold ${
                                  isOutOfStock
                                    ? 'text-red-500 font-bold'
                                    : tempSelectedMeasurement === m
                                    ? 'text-purple-100'
                                    : 'text-muted-foreground'
                                }`}>
                                  {isOutOfStock ? 'Sold Out' : `${available} left`}
                                </span>
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                </>
              );
            })()}
            </div>

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-zinc-800 shrink-0">
                <button
                  className={`w-full py-2.5 rounded-lg font-bold text-white transition-all ${(() => {
                    if (sizeKeys.length > 0 && !tempSelectedSize) return true;
                    if (measurementKeys.length > 0 && !tempSelectedMeasurement) return true;
                    const scq = (product as any).sizeColorQuantities as Record<string, Record<string, number>> | undefined;
                    const hasSizeColors = scq && Object.keys(scq).length > 0 && tempSelectedSize && scq[tempSelectedSize] && Object.keys(scq[tempSelectedSize]).some(c => scq[tempSelectedSize][c] > 0);
                    if (hasSizeColors && !tempSelectedColor) return true;
                    if (!hasSizeColors && colors.length > 0 && !tempSelectedColor) return true;
                    return false;
                  })() ? 'bg-gray-300 cursor-not-allowed dark:bg-zinc-700 text-gray-500' : 'bg-purple-600 hover:bg-purple-700'}`}
                  disabled={(() => {
                    if (sizeKeys.length > 0 && !tempSelectedSize) return true;
                    if (measurementKeys.length > 0 && !tempSelectedMeasurement) return true;
                    const scq = (product as any).sizeColorQuantities as Record<string, Record<string, number>> | undefined;
                    const hasSizeColors = scq && Object.keys(scq).length > 0 && tempSelectedSize && scq[tempSelectedSize] && Object.keys(scq[tempSelectedSize]).some(c => scq[tempSelectedSize][c] > 0);
                    if (hasSizeColors && !tempSelectedColor) return true;
                    if (!hasSizeColors && colors.length > 0 && !tempSelectedColor) return true;
                    return false;
                  })()}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    if (sizeKeys.length > 0 && !tempSelectedSize) return;
                    if (measurementKeys.length > 0 && !tempSelectedMeasurement) return;
                    const scq2 = (product as any).sizeColorQuantities as Record<string, Record<string, number>> | undefined;
                    const hasSizeColors2 = scq2 && Object.keys(scq2).length > 0 && tempSelectedSize && scq2[tempSelectedSize] && Object.keys(scq2[tempSelectedSize]).some(c => scq2[tempSelectedSize][c] > 0);
                    if (hasSizeColors2 && !tempSelectedColor) return;
                    if (!hasSizeColors2 && colors.length > 0 && !tempSelectedColor) return;

                    const finalColor = tempSelectedColor === 'Any Color' ? undefined : tempSelectedColor;
                    const qtyToCheck = getAvailableVariantQuantity(product, tempSelectedSize || undefined, finalColor, tempSelectedMeasurement || undefined);
                    
                    const existing = cartItems.find(item => item.id === product.id && item.selectedSize === tempSelectedSize && (item as any).selectedColor === finalColor && (item as any).selectedMeasurement === (tempSelectedMeasurement || undefined));
                    const currentInCart = existing ? existing.quantity : 0;
                    
                    if (currentInCart + 1 > qtyToCheck) {
                      toast.error(`Only ${qtyToCheck} available`);
                      return;
                    }

                    const measurePriceStr = tempSelectedMeasurement ? parsedMeasurements[tempSelectedMeasurement] : null;
                    const parsedMPrice = Number(measurePriceStr);
                    let finalPrice = (parsedMPrice && !isNaN(parsedMPrice) && parsedMPrice > 0) ? parsedMPrice : product.price;

                    if (tempSelectedSize && (product as any).sizePrices) {
                      try {
                        const sp = typeof (product as any).sizePrices === 'string'
                          ? JSON.parse((product as any).sizePrices)
                          : (product as any).sizePrices;
                        const sPrice = Number(sp[tempSelectedSize]);
                        if (!isNaN(sPrice) && sPrice > 0) {
                          finalPrice = sPrice;
                        }
                      } catch (e) {}
                    }

                    addItem({
                      id: product.id,
                      name: product.name,
                      price: finalPrice,
                      image: safeImgUrl,
                      images: product.images || [safeImgUrl],
                      quantity: product.quantity,
                      category: product.category as any,
                      description: product.description,
                      productCode: 'N/A',
                      rdpPrice: product.costPrice,
                      manufacturer: product.group,
                      shipping: 0,
                      selectedSize: tempSelectedSize,
                      selectedColor: tempSelectedColor,
                      selectedMeasurement: tempSelectedMeasurement || undefined,
                      measurementPrice: measurePriceStr ? finalPrice : undefined,
                      measurementQuantities: (product as any).measurementQuantities,
                    } as any);

                    let successMsg = `${product.name}`;
                    if (tempSelectedSize || tempSelectedColor || tempSelectedMeasurement) {
                       const parts = [];
                       if (tempSelectedSize) parts.push(tempSelectedSize);
                       if (tempSelectedColor) parts.push(tempSelectedColor);
                       if (tempSelectedMeasurement) parts.push(tempSelectedMeasurement);
                       successMsg += ` (${parts.join(', ')})`;
                    }
                    successMsg += ` added to cart`;

                    toast.success(successMsg, {
                      style: { fontSize: '11px', padding: '4px 8px', minWidth: '120px', marginTop: '20px' },
                      position: 'bottom-center',
                      duration: 2000,
                    });
                    setShowSizeOverlay(false);
                  }}
                >
                  Add to Cart
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    </div>
  );
}