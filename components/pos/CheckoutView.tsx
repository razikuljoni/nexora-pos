'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Search,
  Barcode,
  ShoppingBag,
  Trash2,
  Tag,
  Clock,
  User,
  Plus,
  Minus,
  Check,
  Percent,
  Layers,
  ArrowRight,
  Sparkles,
  Banknote,
} from 'lucide-react';
import type {
  Product,
  Category,
  CartItem,
  Customer,
  SelectedModifier,
  HeldOrder,
  Sale,
  Location,
  Register,
  User as StaffUser,
  BusinessMode,
} from '@/lib/types';
import { sound } from '@/lib/audio';
import { completeSale, holdCurrentOrder, deleteHeldOrder } from '@/lib/services/posService';
import { loadAppState, saveAppState } from '@/lib/services/persistenceService';
import { db } from '@/lib/db';
import { ModifierModal } from './ModifierModal';
import { ScannerModal } from './ScannerModal';
import { PaymentModal } from './PaymentModal';
import { ReceiptModal } from './ReceiptModal';
import { HeldOrdersDrawer } from './HeldOrdersDrawer';
import { CustomerSelectModal } from './CustomerSelectModal';
import { QuickActionsFloatingMenu } from './QuickActionsFloatingMenu';
import { QuickReturnModal } from './QuickReturnModal';
import { SaleConfetti } from './SaleConfetti';

interface CheckoutViewProps {
  products: Product[];
  categories: Category[];
  currentLocation: Location;
  currentRegister: Register;
  currentUser: StaffUser;
  businessMode: BusinessMode;
  isOffline: boolean;
  heldOrders: HeldOrder[];
  customers: Customer[];
  onRefreshData: () => Promise<void>;
  pendingAction?: { action: string; payload?: any; timestamp: number } | null;
  onClearPendingAction?: () => void;
  onCartItemsCountChange?: (count: number) => void;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  products,
  categories,
  currentLocation,
  currentRegister,
  currentUser,
  businessMode,
  isOffline,
  heldOrders,
  customers,
  onRefreshData,
  pendingAction,
  onClearPendingAction,
  onCartItemsCountChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<'COUNTER' | 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>('COUNTER');
  const [tableNumber, setTableNumber] = useState<string>('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | undefined>(undefined);
  const [wholeCartDiscountPercent, setWholeCartDiscountPercent] = useState<number>(0);
  const [mobileCheckoutTab, setMobileCheckoutTab] = useState<'catalog' | 'cart'>('catalog');

  // Modals state
  const [activeModifierProduct, setActiveModifierProduct] = useState<Product | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isHeldDrawerOpen, setIsHeldDrawerOpen] = useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isQuickReturnOpen, setIsQuickReturnOpen] = useState(false);
  const [quickNotice, setQuickNotice] = useState<string | null>(null);
  const [lastCompletedSale, setLastCompletedSale] = useState<Sale | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Cart persistence: restore on mount, save on change (survives reload)
  const cartHydratedRef = useRef(false);

  useEffect(() => {
    let ignore = false;
    (async () => {
      const saved = await loadAppState<{
        cartItems: CartItem[];
        orderType: 'COUNTER' | 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
        tableNumber: string;
        wholeCartDiscountPercent: number;
        selectedCustomer?: Customer;
      }>('checkout_cart');
      if (ignore) return;
      if (saved) {
        if (Array.isArray(saved.cartItems) && saved.cartItems.length > 0) setCartItems(saved.cartItems);
        if (saved.orderType) setOrderType(saved.orderType);
        if (saved.tableNumber) setTableNumber(saved.tableNumber);
        if (saved.wholeCartDiscountPercent) setWholeCartDiscountPercent(saved.wholeCartDiscountPercent);
        if (saved.selectedCustomer) setSelectedCustomer(saved.selectedCustomer);
      }
      cartHydratedRef.current = true;
    })();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (!cartHydratedRef.current) return;
    saveAppState('checkout_cart', {
      cartItems,
      orderType,
      tableNumber,
      wholeCartDiscountPercent,
      selectedCustomer,
    });
  }, [cartItems, orderType, tableNumber, wholeCartDiscountPercent, selectedCustomer]);

  // Filter products by mode, category, search tokens
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      if (!p.active) return false;
      if (businessMode === 'CAFE' && p.categoryId === 'cat_merch' && selectedCategory !== 'cat_merch') {
        // Cafe mode prioritizes food/drink
      }
      if (selectedCategory !== 'ALL' && p.categoryId !== selectedCategory) {
        return false;
      }
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.includes(q) ||
        (p.brand && p.brand.toLowerCase().includes(q))
      );
    });
  }, [products, businessMode, selectedCategory, searchQuery]);

  // Handle adding product to cart
  const handleProductClick = (product: Product) => {
    sound.playClick();
    if (product.modifierGroups && product.modifierGroups.length > 0) {
      setActiveModifierProduct(product);
      return;
    }

    addItemToCart(product, [], undefined);
  };

  const addItemToCart = (product: Product, modifiers: SelectedModifier[], notes?: string) => {
    const modifierExtra = modifiers.reduce((acc, m) => acc + m.priceDelta, 0);
    const unitPrice = product.sellingPrice + modifierExtra;

    setCartItems(prev => {
      // Check if exact same product with same modifiers and notes already in cart
      const existingIdx = prev.findIndex(
        it =>
          it.productId === product.id &&
          it.notes === notes &&
          JSON.stringify(it.selectedModifiers || []) === JSON.stringify(modifiers || [])
      );

      if (existingIdx >= 0) {
        const updated = [...prev];
        const item = updated[existingIdx];
        const newQty = item.quantity + 1;
        const discountAmt = (unitPrice * newQty * item.discountPercentage) / 100;
        const taxAmt = (unitPrice * newQty - discountAmt) * product.taxRate;
        const total = unitPrice * newQty - discountAmt + taxAmt;

        updated[existingIdx] = {
          ...item,
          quantity: newQty,
          discountAmount: discountAmt,
          taxAmount: taxAmt,
          total,
        };
        return updated;
      } else {
        const discountAmt = 0;
        const taxAmt = unitPrice * product.taxRate;
        const total = unitPrice + taxAmt;

        const newItem: CartItem = {
          cartItemId: `ci_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
          productId: product.id,
          name: product.name,
          sku: product.sku,
          unitPrice,
          purchaseCost: product.purchaseCost,
          quantity: 1,
          discountPercentage: 0,
          discountAmount: discountAmt,
          taxAmount: taxAmt,
          total,
          notes,
          selectedModifiers: modifiers,
          preparationStation: product.preparationStation,
        };
        return [...prev, newItem];
      }
    });
  };

  const handleUpdateQuantity = (cartItemId: string, delta: number) => {
    sound.playClick();
    setCartItems(prev =>
      prev
        .map(item => {
          if (item.cartItemId !== cartItemId) return item;
          const newQty = item.quantity + delta;
          if (newQty <= 0) return null;

          const lineSub = item.unitPrice * newQty;
          const discountAmt = (lineSub * item.discountPercentage) / 100;
          const taxAmt = (lineSub - discountAmt) * (item.taxAmount / Math.max(1, item.unitPrice * item.quantity));
          const total = lineSub - discountAmt + taxAmt;

          return {
            ...item,
            quantity: newQty,
            discountAmount: discountAmt,
            taxAmount: taxAmt,
            total,
          };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const handleRemoveItem = (cartItemId: string) => {
    sound.playClick();
    setCartItems(prev => prev.filter(it => it.cartItemId !== cartItemId));
  };

  const handleApplyLineDiscount = (cartItemId: string, percent: number) => {
    sound.playClick();
    setCartItems(prev =>
      prev.map(item => {
        if (item.cartItemId !== cartItemId) return item;
        const lineSub = item.unitPrice * item.quantity;
        const discountAmt = (lineSub * percent) / 100;
        const taxRate = item.taxAmount / Math.max(1, item.unitPrice * item.quantity);
        const taxAmt = (lineSub - discountAmt) * taxRate;
        const total = lineSub - discountAmt + taxAmt;

        return {
          ...item,
          discountPercentage: percent,
          discountAmount: discountAmt,
          taxAmount: taxAmt,
          total,
        };
      })
    );
  };

  // Cart Calculations — every money value is rounded to 2 decimals
  const subtotalBeforeDiscounts = Number(
    cartItems.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0).toFixed(2)
  );
  const lineDiscountTotal = Number(
    cartItems.reduce((acc, it) => acc + it.discountAmount, 0).toFixed(2)
  );
  const subtotalAfterLineDiscounts = Math.max(0, subtotalBeforeDiscounts - lineDiscountTotal);
  const cartLevelDiscountAmt = Number(
    ((subtotalAfterLineDiscounts * wholeCartDiscountPercent) / 100).toFixed(2)
  );
  const totalDiscounts = Number((lineDiscountTotal + cartLevelDiscountAmt).toFixed(2));
  const subtotalAfterDiscounts = Math.max(0, subtotalBeforeDiscounts - totalDiscounts);

  // Tax is charged AFTER all discounts. Line discounts are already baked into
  // each item's taxAmount, so scale that by the remaining cart-level discount.
  const taxBeforeCartDiscount = cartItems.reduce((acc, it) => acc + it.taxAmount, 0);
  const taxableRatio =
    subtotalAfterLineDiscounts > 0 ? subtotalAfterDiscounts / subtotalAfterLineDiscounts : 0;
  const totalTax = Number((taxBeforeCartDiscount * taxableRatio).toFixed(2));
  const grandTotal = Number((subtotalAfterDiscounts + totalTax).toFixed(2));

  // Hold Order Action
  const handleHoldOrder = async () => {
    if (cartItems.length === 0) return;
    sound.playClick();

    const title = selectedCustomer
      ? `${selectedCustomer.name} (${cartItems.length} items)`
      : `${orderType} #${Math.floor(100 + Math.random() * 900)}`;

    await holdCurrentOrder(
      title,
      cartItems,
      grandTotal,
      orderType,
      currentUser.id,
      currentRegister.id,
      selectedCustomer?.name,
      selectedCustomer?.id
    );

    setCartItems([]);
    setSelectedCustomer(undefined);
    setWholeCartDiscountPercent(0);
    await onRefreshData();
  };

  const handleResumeHeldOrder = (order: HeldOrder) => {
    sound.playClick();
    setCartItems(order.items);
    setOrderType(order.orderType);
    if (order.customerId) {
      const cust = customers.find(c => c.id === order.customerId);
      setSelectedCustomer(cust);
    }
    deleteHeldOrder(order.id);
    setIsHeldDrawerOpen(false);
    onRefreshData();
  };

  // Quick Actions: Print last receipt (from state or local Dexie database)
  const handlePrintLastReceipt = async () => {
    sound.playClick();
    let targetSale = lastCompletedSale;
    if (!targetSale) {
      try {
        const recent = await db.sales
          .where('locationId')
          .equals(currentLocation.id)
          .reverse()
          .sortBy('createdAt');
        targetSale = recent[0] || (await db.sales.orderBy('createdAt').reverse().first()) || null;
      } catch (err) {
        console.error('[CheckoutView] Failed to retrieve last sale:', err);
      }
    }

    if (targetSale) {
      setLastCompletedSale(targetSale);
      setIsReceiptOpen(true);
    } else {
      sound.playError();
      setQuickNotice('No completed sales found on this register to print receipt.');
      setTimeout(() => setQuickNotice(null), 3500);
    }
  };

  // Quick Actions: Kick cash drawer on no-sale
  const handleDrawerNoSale = async () => {
    sound.playSaleSuccess();
    setQuickNotice('Cash drawer opened (No-Sale kick logged to audit trail)');
    setTimeout(() => setQuickNotice(null), 3500);

    try {
      await db.auditEvents.add({
        id: `aud_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorId: currentUser.id,
        actorName: currentUser.name,
        action: 'DRAWER_KICK_NO_SALE',
        entityType: 'REGISTER',
        entityId: currentRegister.id,
        details: `Cashier ${currentUser.name} triggered No-Sale drawer kick on ${currentRegister.name}`,
        locationId: currentLocation.id,
      });
    } catch (err) {
      console.error('[CheckoutView] Audit event logging failed:', err);
    }
  };

  const handleClearCart = useCallback(() => {
    sound.playClick();
    setCartItems([]);
    setSelectedCustomer(undefined);
    setWholeCartDiscountPercent(0);
  }, []);

  const handleHoldOrderRef = useRef(handleHoldOrder);
  const handlePrintLastReceiptRef = useRef(handlePrintLastReceipt);
  const cartItemsCountRef = useRef(cartItems.length);

  useEffect(() => {
    handleHoldOrderRef.current = handleHoldOrder;
    handlePrintLastReceiptRef.current = handlePrintLastReceipt;
    cartItemsCountRef.current = cartItems.length;
    onCartItemsCountChange?.(cartItems.length);
  });

  // Handle actions triggered from Global Command Palette or hotkeys
  const handleExecuteExternalAction = useCallback(
    (action: string, payload?: any) => {
      if (action === 'OPEN_SCANNER') {
        setIsScannerOpen(true);
      } else if (action === 'REPRINT_LAST_RECEIPT') {
        handlePrintLastReceiptRef.current();
      } else if (action === 'HOLD_ORDER') {
        if (cartItemsCountRef.current > 0) {
          handleHoldOrderRef.current();
        } else {
          sound.playError();
          setQuickNotice('Cart is empty. Add items before holding order.');
          setTimeout(() => setQuickNotice(null), 3000);
        }
      } else if (action === 'VIEW_HELD_ORDERS') {
        setIsHeldDrawerOpen(true);
      } else if (action === 'START_RETURN') {
        setIsQuickReturnOpen(true);
      } else if (action === 'SELECT_CUSTOMER') {
        setIsCustomerModalOpen(true);
      } else if (action === 'CLEAR_CART') {
        if (cartItemsCountRef.current > 0) {
          handleClearCart();
          setQuickNotice('Cart cleared');
          setTimeout(() => setQuickNotice(null), 3000);
        }
      } else if (action === 'APPLY_DISCOUNT') {
        const percent = payload?.percent || 0;
        setWholeCartDiscountPercent(percent);
        sound.playClick();
        setQuickNotice(`Applied ${percent}% cart discount`);
        setTimeout(() => setQuickNotice(null), 3000);
      } else if (action === 'ADD_TO_CART' && payload?.product) {
        const p = payload.product;
        if (p.modifierGroups && p.modifierGroups.length > 0) {
          setActiveModifierProduct(p);
        } else {
          addItemToCart(p, [], undefined);
          sound.playScanBeep();
          setQuickNotice(`Added "${p.name}" to cart`);
          setTimeout(() => setQuickNotice(null), 3000);
        }
      } else if (action === 'FOCUS_SEARCH') {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    },
    [handleClearCart]
  );

  // React to prop-based pendingAction
  useEffect(() => {
    if (pendingAction) {
      const timer = setTimeout(() => {
        handleExecuteExternalAction(pendingAction.action, pendingAction.payload);
        onClearPendingAction?.();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [pendingAction, onClearPendingAction, handleExecuteExternalAction]);

  // React to window custom event 'nexora:pos-action'
  useEffect(() => {
    const handlePosEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ action: string; payload?: any }>;
      if (customEvent.detail?.action) {
        handleExecuteExternalAction(customEvent.detail.action, customEvent.detail.payload);
      }
    };
    window.addEventListener('nexora:pos-action', handlePosEvent);
    return () => window.removeEventListener('nexora:pos-action', handlePosEvent);
  }, [handleExecuteExternalAction]);

  // Keyboard Shortcuts (F2 search, F4 customer, F6 hold, F8 payment, Esc clear)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setIsCustomerModalOpen(true);
      } else if (e.key === 'F6') {
        e.preventDefault();
        if (cartItemsCountRef.current > 0) handleHoldOrderRef.current();
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (cartItemsCountRef.current > 0) setIsPaymentOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Barcode scanned
  const handleBarcodeScanned = (barcode: string) => {
    const found = products.find(p => p.barcode === barcode || p.sku.toLowerCase() === barcode.toLowerCase());
    if (found) {
      sound.playScanBeep();
      if (found.modifierGroups && found.modifierGroups.length > 0) {
        setActiveModifierProduct(found);
      } else {
        addItemToCart(found, [], undefined);
      }
    } else {
      sound.playError();
    }
  };

  // Complete Payment Action
  const handleCompleteSale = async (payments: any[]) => {
    try {
      const sale = await completeSale({
        organizationId: 'org_nexora',
        locationId: currentLocation.id,
        registerId: currentRegister.id,
        cashierId: currentUser.id,
        cashierName: currentUser.name,
        customerId: selectedCustomer?.id,
        customerName: selectedCustomer?.name,
        items: cartItems,
        subtotal: subtotalBeforeDiscounts,
        discountTotal: totalDiscounts,
        taxTotal: totalTax,
        total: grandTotal,
        payments,
        orderType,
        tableNumber: orderType === 'DINE_IN' ? tableNumber : undefined,
        isOffline,
      });

      sound.playSaleSuccess();
      setLastCompletedSale(sale);
      setShowConfetti(true);
      setIsPaymentOpen(false);
      setIsReceiptOpen(true);
      setCartItems([]);
      setSelectedCustomer(undefined);
      setWholeCartDiscountPercent(0);
      setTableNumber('');
      await onRefreshData();
    } catch (err) {
      console.error('[CheckoutView] Sale completion error:', err);
    }
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
      {/* Document heading for the checkout terminal (brand mark carries the visible title) */}
      <h1 className="sr-only">Checkout Terminal</h1>

      {/* Mobile Sub-Navigation Header: Catalog vs Cart */}
      <div className="lg:hidden bg-slate-900 border-b border-slate-800 p-2 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            setMobileCheckoutTab('catalog');
          }}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
            mobileCheckoutTab === 'catalog'
              ? 'bg-sky-700 text-white shadow-md shadow-sky-950'
              : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Catalog ({products.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            setMobileCheckoutTab('cart');
          }}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
            mobileCheckoutTab === 'cart'
              ? 'bg-sky-700 text-white shadow-md shadow-sky-950'
              : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <div className="relative">
            <Banknote className="w-4 h-4" />
            {cartItems.length > 0 && (
              <span className="absolute -top-1 -right-1.5 w-3.5 h-3.5 rounded-full bg-emerald-500 text-[9px] font-black text-white flex items-center justify-center">
                {cartItems.reduce((acc, it) => acc + it.quantity, 0)}
              </span>
            )}
          </div>
          <span>Cart ({currentLocation.currencySymbol}{grandTotal.toFixed(2)})</span>
        </button>
      </div>

      {/* LEFT / CENTER: Catalog & Fast Product Search Column */}
      <div className={`flex-1 flex-col min-w-0 border-r border-slate-800 bg-slate-950 ${mobileCheckoutTab === 'catalog' ? 'flex' : 'hidden lg:flex'}`}>
        {/* Top Control Bar: Search, Barcode trigger, Category pills */}
        <div className="p-4 border-b border-slate-800 space-y-3 bg-slate-900/40">
          <div className="flex items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1">
              <label htmlFor="checkout-product-search" className="sr-only">
                Search products by name, SKU, or brand
              </label>
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                ref={searchInputRef}
                id="checkout-product-search"
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search products by name, SKU, or brand (F2)..."
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-sky-500 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                  aria-label="Clear search query"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Barcode scanner action button */}
            <button
              onClick={() => {
                sound.playClick();
                setIsScannerOpen(true);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 hover:text-sky-300 text-xs font-semibold flex items-center gap-1.5 transition shrink-0"
              title="Open Barcode & Optical Scanner"
            >
              <Barcode className="w-4 h-4" />
              <span className="hidden sm:inline">Scan Barcode</span>
            </button>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            <button
              onClick={() => {
                sound.playClick();
                setSelectedCategory('ALL');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                selectedCategory === 'ALL'
                  ? 'bg-sky-700 text-white shadow-sm'
                  : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
              }`}
            >
              All Items ({products.length})
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => {
                  sound.playClick();
                  setSelectedCategory(cat.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap flex items-center gap-1.5 ${
                  selectedCategory === cat.id
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'bg-slate-800/60 hover:bg-slate-700 text-slate-300 border border-slate-700/50'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div className="flex-1 p-4 overflow-y-auto">
          {filteredProducts.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-center space-y-2">
              <ShoppingBag className="w-10 h-10 text-slate-600 stroke-1" />
              <div className="text-sm font-medium text-slate-400">No products matching your search</div>
              <p className="text-xs max-w-xs">Try clearing search filters or scanning a valid item barcode.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {filteredProducts.map(prod => {
                const isLowStock = prod.stockQuantity <= prod.minStockLevel;
                const hasModifiers = prod.modifierGroups && prod.modifierGroups.length > 0;
                return (
                  <button
                    key={prod.id}
                    onClick={() => handleProductClick(prod)}
                    className="bg-slate-900/90 hover:bg-slate-850 active:scale-[0.98] border border-slate-800 hover:border-sky-500/50 rounded-xl p-3 text-left flex flex-col justify-between transition-all duration-150 group shadow-sm hover:shadow-md"
                  >
                    <div>
                      {prod.image ? (
                        <div className="w-full h-20 sm:h-22 mb-2 rounded-lg overflow-hidden bg-slate-950 border border-slate-800/80 relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={prod.image}
                            alt={prod.name}
                            width={400}
                            height={400}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <div className="absolute top-1 left-1">
                            <span className="text-[9px] font-mono font-bold bg-black/75 px-1.5 py-0.5 rounded text-slate-200">
                              {prod.sku}
                            </span>
                          </div>
                          <div className="absolute top-1 right-1">
                            {hasModifiers ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-500/90 text-white shadow-xs">
                                Custom
                              </span>
                            ) : (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                  isLowStock
                                    ? 'bg-rose-500/90 text-white shadow-xs'
                                    : 'bg-slate-900/80 text-slate-300'
                                }`}
                              >
                                {prod.stockQuantity}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-1 mb-1.5">
                          <span className="text-[10px] font-mono font-semibold text-slate-400 group-hover:text-sky-400">
                            {prod.sku}
                          </span>
                          {hasModifiers ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-500/20 text-purple-300">
                              Custom
                            </span>
                          ) : (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                isLowStock
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {prod.stockQuantity} in stock
                            </span>
                          )}
                        </div>
                      )}

                      <h3 className="font-bold text-xs text-white line-clamp-2 leading-snug group-hover:text-sky-200">
                        {prod.name}
                      </h3>
                      {prod.description && (
                        <p className="text-[10px] text-slate-400 line-clamp-1 mt-1">
                          {prod.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <span className="font-black font-mono text-sm text-emerald-400">
                        {currentLocation.currencySymbol}{prod.sellingPrice.toFixed(2)}
                      </span>
                      <span className="p-1 rounded-md bg-slate-800 group-hover:bg-sky-500 group-hover:text-white text-slate-400 transition">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Current Cart & Payment Summary Column */}
      <div className={`w-full lg:w-96 xl:w-[420px] 2xl:w-[460px] bg-slate-900 border-t lg:border-t-0 border-slate-800 flex-col shrink-0 ${mobileCheckoutTab === 'cart' ? 'flex' : 'hidden lg:flex'}`}>
        {/* Cart Top Bar: Order Type, Table, Customer */}
        <div className="p-3.5 border-b border-slate-800 space-y-2 bg-slate-950/60">
          <div className="flex items-center justify-between gap-2">
            {/* Order Type Selector */}
            <div className="grid grid-cols-4 gap-1 flex-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-[10px] font-bold">
              {(['COUNTER', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'] as const).map(type => (
                <button
                  key={type}
                  onClick={() => {
                    sound.playClick();
                    setOrderType(type);
                  }}
                  className={`py-1.5 rounded-lg uppercase tracking-wider transition ${
                    orderType === type
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {type === 'COUNTER' ? 'Counter' : type === 'DINE_IN' ? 'Dine In' : type === 'TAKEAWAY' ? 'Takeout' : 'Delivery'}
                </button>
              ))}
            </div>

            {/* Table number if dine-in */}
            {orderType === 'DINE_IN' && (
              <input
                type="text"
                value={tableNumber}
                onChange={e => setTableNumber(e.target.value)}
                placeholder="Table #"
                className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-mono text-center focus:outline-hidden"
              />
            )}
          </div>

          {/* Customer Attachment Bar */}
          <div className="flex items-center justify-between text-xs pt-0.5">
            <button
              onClick={() => {
                sound.playClick();
                setIsCustomerModalOpen(true);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                selectedCustomer
                  ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                  : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              {selectedCustomer ? (
                <span>
                  {selectedCustomer.name} ({selectedCustomer.points} pts)
                </span>
              ) : (
                <span>Attach Customer (F4)</span>
              )}
            </button>

            {/* Held Orders quick badge */}
            <button
              onClick={() => {
                sound.playClick();
                setIsHeldDrawerOpen(true);
              }}
              className="min-h-6 px-2 py-1.5 text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 font-semibold"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Held ({heldOrders.length})</span>
            </button>
          </div>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 p-3.5 overflow-y-auto space-y-2">
          {cartItems.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-slate-400 text-center space-y-2">
              <ShoppingBag className="w-9 h-9 text-slate-600 stroke-1" />
              <div className="text-xs font-semibold text-slate-400">Cart is empty</div>
              <p className="text-[11px] text-slate-400 max-w-[200px]">
                Scan a barcode or click products from the catalog to begin.
              </p>
            </div>
          ) : (
            cartItems.map(item => (
              <div
                key={item.cartItemId}
                className="bg-slate-800/60 border border-slate-700/60 rounded-xl p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-xs text-white leading-snug">{item.name}</h4>
                    {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                      <div className="text-[10px] text-sky-400 mt-0.5 space-y-0.5">
                        {item.selectedModifiers.map(m => (
                          <div key={m.optionId}>+ {m.optionName} ({currentLocation.currencySymbol}{m.priceDelta.toFixed(2)})</div>
                        ))}
                      </div>
                    )}
                    {item.notes && (
                      <div className="text-[10px] text-slate-400 italic mt-0.5">
                        &quot;{item.notes}&quot;
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                      {currentLocation.currencySymbol}{item.unitPrice.toFixed(2)} / unit
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono font-bold text-sm text-white">
                      {currentLocation.currencySymbol}{item.total.toFixed(2)}
                    </div>
                    {item.discountAmount > 0 && (
                      <div className="text-[10px] text-emerald-400 font-mono">
                        -{currentLocation.currencySymbol}{item.discountAmount.toFixed(2)} ({item.discountPercentage}%)
                      </div>
                    )}
                  </div>
                </div>

                {/* Quantity Controls & Line Discount */}
                <div className="flex items-center justify-between pt-1 border-t border-slate-700/40">
                  <div className="flex items-center gap-1.5 bg-slate-900/80 p-1 rounded-lg border border-slate-700/50">
                    <button
                      onClick={() => handleUpdateQuantity(item.cartItemId, -1)}
                      className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center font-mono font-bold text-xs text-white">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => handleUpdateQuantity(item.cartItemId, 1)}
                      className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Line discount buttons */}
                  <div className="flex items-center gap-1">
                    {[5, 10].map(pct => (
                      <button
                        key={pct}
                        onClick={() => handleApplyLineDiscount(item.cartItemId, item.discountPercentage === pct ? 0 : pct)}
                        className={`min-h-6 min-w-6 px-2 py-1.5 rounded text-[11px] font-mono font-semibold transition ${
                          item.discountPercentage === pct
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-400'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <button
                      onClick={() => handleRemoveItem(item.cartItemId)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 transition ml-1"
                      title="Remove item"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Financial Summary & Actions Box */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 space-y-3">
          {/* Order-level Discount Pills */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 text-[11px]">Cart Discount:</span>
            <div className="flex items-center gap-1 font-mono text-[11px]">
              {[0, 5, 10, 15].map(pct => (
                <button
                  key={pct}
                  onClick={() => {
                    sound.playClick();
                    setWholeCartDiscountPercent(pct);
                  }}
                  className={`px-2 py-0.5 rounded-md font-semibold transition ${
                    wholeCartDiscountPercent === pct
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {pct === 0 ? 'None' : `${pct}%`}
                </button>
              ))}
            </div>
          </div>

          {/* Subtotal, Tax, Total */}
          <div className="space-y-1 text-xs text-slate-400 border-t border-slate-800/80 pt-2">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span className="font-mono text-slate-200">
                {currentLocation.currencySymbol}{subtotalBeforeDiscounts.toFixed(2)}
              </span>
            </div>
            {totalDiscounts > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Discounts:</span>
                <span className="font-mono">
                  -{currentLocation.currencySymbol}{totalDiscounts.toFixed(2)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Tax ({(currentLocation.taxRate * 100).toFixed(2)}%):</span>
              <span className="font-mono text-slate-200">
                {currentLocation.currencySymbol}{totalTax.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-base font-black text-white pt-1.5 border-t border-slate-800">
              <span className="uppercase tracking-wider">Total Payable:</span>
              <span className="font-mono text-emerald-400 text-xl">
                {currentLocation.currencySymbol}{grandTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Action Buttons: Hold, Clear, Charge */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            <button
              onClick={handleHoldOrder}
              disabled={cartItems.length === 0}
              className="py-3 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-amber-300 font-bold text-xs flex flex-col items-center justify-center transition border border-slate-700"
              title="Suspend this cart to serve next customer (F6)"
            >
              <Clock className="w-4 h-4 mb-0.5" />
              <span>Hold (F6)</span>
            </button>

            <button
              onClick={() => {
                sound.playClick();
                setCartItems([]);
                setSelectedCustomer(undefined);
                setWholeCartDiscountPercent(0);
              }}
              disabled={cartItems.length === 0}
              className="py-3 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-rose-400 font-bold text-xs flex flex-col items-center justify-center transition border border-slate-700"
              title="Clear cart items"
            >
              <Trash2 className="w-4 h-4 mb-0.5" />
              <span>Clear</span>
            </button>

            <button
              onClick={() => {
                sound.playClick();
                setIsPaymentOpen(true);
              }}
              disabled={cartItems.length === 0}
              className="col-span-2 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-950 transition active:scale-[0.98]"
            >
              <span>CHARGE (F8)</span>
              <span className="font-mono text-xs bg-emerald-700 px-2 py-0.5 rounded-md">
                {currentLocation.currencySymbol}{grandTotal.toFixed(2)}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Modals */}
      <ModifierModal
        isOpen={!!activeModifierProduct}
        product={activeModifierProduct}
        currencySymbol={currentLocation.currencySymbol}
        onConfirm={(prod, mods, notes) => {
          addItemToCart(prod, mods, notes);
          setActiveModifierProduct(null);
        }}
        onClose={() => setActiveModifierProduct(null)}
      />

      <ScannerModal
        isOpen={isScannerOpen}
        onScan={handleBarcodeScanned}
        onClose={() => setIsScannerOpen(false)}
      />

      <CustomerSelectModal
        isOpen={isCustomerModalOpen}
        customers={customers}
        selectedCustomerId={selectedCustomer?.id}
        onSelectCustomer={cust => setSelectedCustomer(cust)}
        onCustomerCreated={newCust => onRefreshData()}
        onClose={() => setIsCustomerModalOpen(false)}
      />

      <HeldOrdersDrawer
        isOpen={isHeldDrawerOpen}
        heldOrders={heldOrders}
        currencySymbol={currentLocation.currencySymbol}
        onResume={handleResumeHeldOrder}
        onDelete={async id => {
          await deleteHeldOrder(id);
          await onRefreshData();
        }}
        onClose={() => setIsHeldDrawerOpen(false)}
      />

      <PaymentModal
        isOpen={isPaymentOpen}
        total={grandTotal}
        currencySymbol={currentLocation.currencySymbol}
        onComplete={handleCompleteSale}
        onClose={() => setIsPaymentOpen(false)}
      />

      <ReceiptModal
        isOpen={isReceiptOpen}
        sale={lastCompletedSale}
        location={currentLocation}
        onClose={() => setIsReceiptOpen(false)}
        onNewSale={() => {
          setIsReceiptOpen(false);
          setLastCompletedSale(null);
        }}
      />

      {/* Quick Return Modal */}
      <QuickReturnModal
        isOpen={isQuickReturnOpen}
        onClose={() => setIsQuickReturnOpen(false)}
        currentLocation={currentLocation}
        currentUser={currentUser}
        onSuccess={async (refundedSale) => {
          await onRefreshData();
        }}
        onViewReceipt={(sale) => {
          setLastCompletedSale(sale);
          setIsReceiptOpen(true);
        }}
      />

      {/* Mobile Floating Cart Action Bar */}
      {mobileCheckoutTab === 'catalog' && cartItems.length > 0 && (
        <div className="lg:hidden fixed bottom-16 left-3 right-3 z-30 bg-slate-900/95 border border-slate-700/80 rounded-2xl p-2.5 shadow-2xl backdrop-blur-md flex items-center justify-between gap-2.5 animate-in slide-in-from-bottom-3 duration-200">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setMobileCheckoutTab('cart');
            }}
            className="flex items-center gap-2.5 pl-2 text-left"
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5 text-sky-400" />
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-sky-700 text-[10px] font-black font-mono text-white flex items-center justify-center">
                {cartItems.reduce((acc, it) => acc + it.quantity, 0)}
              </span>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Cart Total</div>
              <div className="text-sm font-black font-mono text-white leading-tight">
                {currentLocation.currencySymbol}{grandTotal.toFixed(2)}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setMobileCheckoutTab('cart');
              }}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700 transition"
            >
              Review
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setIsPaymentOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5 shadow-md shadow-emerald-950 transition"
            >
              <span>Pay</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Quick Actions Speed-Dial Menu */}
      <QuickActionsFloatingMenu
        onHoldOrder={handleHoldOrder}
        canHoldOrder={cartItems.length > 0}
        heldOrdersCount={heldOrders.length}
        onOpenHeldOrders={() => setIsHeldDrawerOpen(true)}
        onPrintLastReceipt={handlePrintLastReceipt}
        lastCompletedSaleNumber={lastCompletedSale?.orderNumber}
        onStartReturn={() => setIsQuickReturnOpen(true)}
        onOpenScanner={() => setIsScannerOpen(true)}
        onClearCart={() => {
          sound.playClick();
          setCartItems([]);
          setSelectedCustomer(undefined);
          setWholeCartDiscountPercent(0);
        }}
        canClearCart={cartItems.length > 0}
        onOpenDrawerNoSale={handleDrawerNoSale}
        cartItemsCount={cartItems.length}
        currencySymbol={currentLocation.currencySymbol}
        grandTotal={grandTotal}
        registerName={currentRegister.name}
      />

      {/* Subtle Confetti Animation with motion library */}
      <SaleConfetti
        isActive={showConfetti}
        orderNumber={lastCompletedSale?.orderNumber}
        totalAmount={
          lastCompletedSale
            ? `${currentLocation.currencySymbol}${lastCompletedSale.total.toFixed(2)}`
            : undefined
        }
        onComplete={() => setShowConfetti(false)}
      />

      {/* Temporary Floating Quick Notice Toast */}
      {quickNotice && (
        <div
          id="checkout-quick-notice-toast"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900/95 border border-slate-700 text-white text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
          <span>{quickNotice}</span>
        </div>
      )}
    </div>
  );
};
