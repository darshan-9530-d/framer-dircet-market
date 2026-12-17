import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, ArrowRight, Check, Scale, SlidersHorizontal, ShoppingCart, Leaf, Store, ShieldCheck, LogOut } from 'lucide-react';
import { api } from './api';
import type { FarmerProfile, MarketStats, Product, User } from './types';
import { ProduceImage } from './components/ProduceImage';
import { AuthView } from './components/AuthView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { PriceCompareView } from './components/PriceCompareView';
import { FarmsDirectoryView } from './components/FarmsDirectoryView';
import { CartView, type CartEntry } from './components/CartView';
import { FarmerDashboard } from './components/FarmerDashboard';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminDashboard } from './components/AdminDashboard';

type AppView = 'landing' | 'market' | 'compare' | 'farms' | 'cart' | 'workspace' | 'auth';

const CATEGORIES = ['All', 'Vegetables', 'Fruits', 'Grains & Pulses', 'Dairy & Honey'];
const CART_STORAGE_KEY = 'fdm_cart_items';

function loadInitialCart(): CartEntry[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => ({
        product_id: Number(entry?.product_id),
        quantity: Number(entry?.quantity),
      }))
      .filter((entry) => entry.product_id > 0 && entry.quantity > 0);
  } catch {
    return [];
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [farmers, setFarmers] = useState<FarmerProfile[]>([]);
  const [stats, setStats] = useState<MarketStats>({
    active_farms: 0,
    listed_products: 0,
    fulfilled_orders: 0,
    total_enquiries: 0,
  });
  const [loadingMarket, setLoadingMarket] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [availability, setAvailability] = useState('All');
  const [sort, setSort] = useState('newest');
  const [filterFarmerId, setFilterFarmerId] = useState<number | null>(null);

  // Selection, Cart & Modal
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [cartItems, setCartItems] = useState<CartEntry[]>(loadInitialCart);
  const [authReturnView, setAuthReturnView] = useState<'workspace' | 'cart'>('workspace');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage restrictions
    }
  }, [cartItems]);

  const cartQuantities = useMemo(() => {
    const map: Record<number, number> = {};
    for (const item of cartItems) {
      map[item.product_id] = item.quantity;
    }
    return map;
  }, [cartItems]);

  const cartTotalCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const loadMarketplace = useCallback(async () => {
    setLoadingMarket(true);
    try {
      const [prodRes, farmRes, statsRes] = await Promise.all([
        api.getProducts(),
        api.getFarmers(),
        api.getStats(),
      ]);
      setProducts(prodRes.products);
      setFarmers(farmRes.farmers);
      setStats(statsRes);
    } finally {
      setLoadingMarket(false);
    }
  }, []);

  useEffect(() => {
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        if (res.user) setView('workspace');
      })
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));

    loadMarketplace();
  }, [loadMarketplace]);

  useEffect(() => {
    if (authChecked && view === 'workspace' && !user) {
      setAuthReturnView('workspace');
      setView('auth');
    }
  }, [authChecked, view, user]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (availability !== 'All' && p.availability !== availability) return false;
      if (filterFarmerId && p.farmer_id !== filterFarmerId) return false;
      if (q) {
        const hay = `${p.product_name} ${p.farm_name} ${p.location} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === 'price_asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sort === 'price_desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, search, category, availability, filterFarmerId, sort]);

  const activeFarmFilter = useMemo(
    () => (filterFarmerId ? farmers.find((f) => f.farmer_id === filterFarmerId) || null : null),
    [filterFarmerId, farmers]
  );

  function toggleCompare(productId: number) {
    setCompareIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }

  function handleAddToCart(product: Product, addQty = 1) {
    if (product.availability === 'Out of Stock' || product.quantity <= 0) return;
    setCartItems((prev) => {
      const existing = prev.find((item) => item.product_id === product.product_id);
      if (existing) {
        const nextQty = Math.min(product.quantity, existing.quantity + addQty);
        return prev.map((item) =>
          item.product_id === product.product_id ? { ...item, quantity: nextQty } : item
        );
      }
      return [...prev, { product_id: product.product_id, quantity: Math.min(product.quantity, Math.max(1, addQty)) }];
    });
  }

  function handleUpdateCartQuantity(productId: number, nextQuantity: number) {
    if (nextQuantity <= 0) {
      setCartItems((prev) => prev.filter((item) => item.product_id !== productId));
      return;
    }
    const product = products.find((p) => p.product_id === productId);
    const maxAllowed = product ? Math.max(1, product.quantity) : nextQuantity;
    const clamped = Math.min(maxAllowed, Math.max(1, Math.floor(nextQuantity)));
    setCartItems((prev) =>
      prev.map((item) => (item.product_id === productId ? { ...item, quantity: clamped } : item))
    );
  }

  function handleRemoveFromCart(productId: number) {
    setCartItems((prev) => prev.filter((item) => item.product_id !== productId));
  }

  function handleClearCart() {
    setCartItems([]);
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setView('landing');
  }

  function handleNavigateWorkspace() {
    if (!user) {
      setAuthReturnView('workspace');
      setView('auth');
    } else {
      setView('workspace');
    }
  }

  const workspaceLabel = user?.role === 'admin' ? 'Admin Review' : 'Workspace';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBF9] text-[#17211B]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E2E7E0]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setView(user ? 'workspace' : 'landing')}
            className="font-display text-lg md:text-xl font-semibold tracking-tight text-[#17211B] whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B4332]"
          >
            Farmer Direct Market
          </button>

          {/* Zone 2: 4 Concise Single-Line Nav Links */}
          {view !== 'landing' && view !== 'auth' && (
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4F5D54]" aria-label="Primary">
            <button
              type="button"
              onClick={() => setView('market')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                view === 'market'
                  ? 'text-[#17211B] border-[#1B4332]'
                  : 'border-transparent hover:text-[#17211B]'
              }`}
            >
              Marketplace
            </button>
            <button
              type="button"
              onClick={() => setView('compare')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                view === 'compare'
                  ? 'text-[#17211B] border-[#1B4332]'
                  : 'border-transparent hover:text-[#17211B]'
              }`}
            >
              Compare Prices{compareIds.length > 0 ? ` (${compareIds.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setView('farms')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                view === 'farms'
                  ? 'text-[#17211B] border-[#1B4332]'
                  : 'border-transparent hover:text-[#17211B]'
              }`}
            >
              Farms
            </button>
            <button
              type="button"
              onClick={() => setView('cart')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                view === 'cart'
                  ? 'text-[#17211B] border-[#1B4332]'
                  : 'border-transparent hover:text-[#17211B]'
              }`}
            >
              Cart{cartItems.length > 0 ? ` (${cartItems.length})` : ''}
            </button>
            <button
              type="button"
              onClick={handleNavigateWorkspace}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                view === 'workspace'
                  ? 'text-[#17211B] border-[#1B4332]'
                  : 'border-transparent hover:text-[#17211B]'
              }`}
            >
              {workspaceLabel}
            </button>
          </nav>
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {!authChecked ? (
              <span className="text-xs text-[#5C6B61]">...</span>
            ) : user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setView('workspace')}
                  className="hidden sm:flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F3F5F2] transition-colors"
                  aria-label="Open your workspace"
                >
                  <span className="w-8 h-8 rounded-full bg-[#1B4332] text-white flex items-center justify-center text-xs font-semibold uppercase">
                    {user.name.charAt(0)}
                  </span>
                  <span className="text-left">
                    <span className="block text-xs font-semibold text-[#17211B] leading-tight">{user.name}</span>
                    <span className="block text-[10px] text-[#5C6B61] capitalize leading-tight">{user.role}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-9 h-9 inline-flex items-center justify-center text-[#4F5D54] border border-[#D4DDD2] hover:text-[#991B1B] hover:border-[#FECACA] rounded-lg transition-colors"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              (view === 'landing' || view === 'auth') ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthInitialMode('login');
                      setAuthReturnView('workspace');
                      setView('auth');
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-[#17211B] border border-[#D4DDD2] hover:border-[#1B4332] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthInitialMode('register');
                      setAuthReturnView('workspace');
                      setView('auth');
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Create Account
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthInitialMode('login');
                    setAuthReturnView('workspace');
                    setView('auth');
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )
            )}
          </div>
        </div>

        {/* Compact Mobile Navigation Row */}
        {view !== 'landing' && view !== 'auth' && (
        <div className="md:hidden border-t border-[#EEF2EC] px-6 py-2 flex items-center justify-between gap-4 overflow-x-auto text-xs font-medium text-[#4F5D54]">
          <button
            type="button"
            onClick={() => setView('market')}
            className={`whitespace-nowrap shrink-0 py-1 ${view === 'market' ? 'text-[#1B4332] font-semibold' : ''}`}
          >
            Marketplace
          </button>
          <button
            type="button"
            onClick={() => setView('compare')}
            className={`whitespace-nowrap shrink-0 py-1 ${view === 'compare' ? 'text-[#1B4332] font-semibold' : ''}`}
          >
            Compare Prices
          </button>
          <button
            type="button"
            onClick={() => setView('farms')}
            className={`whitespace-nowrap shrink-0 py-1 ${view === 'farms' ? 'text-[#1B4332] font-semibold' : ''}`}
          >
            Farms
          </button>
          <button
            type="button"
            onClick={() => setView('cart')}
            className={`whitespace-nowrap shrink-0 py-1 ${view === 'cart' ? 'text-[#1B4332] font-semibold' : ''}`}
          >
            Cart{cartItems.length > 0 ? ` (${cartItems.length})` : ''}
          </button>
          <button
            type="button"
            onClick={handleNavigateWorkspace}
            className={`whitespace-nowrap shrink-0 py-1 ${view === 'workspace' ? 'text-[#1B4332] font-semibold' : ''}`}
          >
            {workspaceLabel}
          </button>
        </div>
        )}
      </header>

      <main className="flex-1">
        {view === 'landing' && (
          <div className="overflow-hidden">
            <section className="relative border-b border-[#E2E7E0] bg-[#F7F9F5]">
              <div className="absolute inset-0 opacity-[0.035]" style={{ backgroundImage: 'radial-gradient(#1B4332 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
              <div className="relative max-w-6xl mx-auto px-6 py-16 md:py-24">
                <div className="grid lg:grid-cols-12 gap-12 items-center">
                  <div className="lg:col-span-7 space-y-7">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#C9D7C7] bg-white text-xs font-semibold text-[#31533C]">
                      <Leaf className="w-3.5 h-3.5" />
                      Karnataka&apos;s direct farm marketplace
                    </div>
                    <h1 className="font-display text-5xl md:text-6xl lg:text-[68px] leading-[1.02] font-semibold tracking-tight text-[#17211B] max-w-3xl">
                      From local farms, <span className="text-[#1B4332]">straight to your table.</span>
                    </h1>
                    <p className="text-lg text-[#4F5D54] leading-relaxed max-w-2xl">
                      Discover seasonal produce, compare transparent prices, and build direct relationships with verified regional growers.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthInitialMode('login');
                          setAuthReturnView('workspace');
                          setView(user ? 'workspace' : 'auth');
                        }}
                        className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg shadow-sm transition-colors"
                      >
                        {user ? 'Open Your Dashboard' : 'Sign In'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthInitialMode('register');
                          setAuthReturnView('workspace');
                          setView(user ? 'workspace' : 'auth');
                        }}
                        className="px-6 py-3.5 text-sm font-semibold text-[#17211B] bg-white border border-[#D4DDD2] hover:border-[#1B4332] rounded-lg transition-colors"
                      >
                        {user ? 'Go to Dashboard' : 'Create Account'}
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="relative rounded-2xl overflow-hidden border border-[#D7DED4] shadow-[0_24px_60px_rgba(27,67,50,0.12)]">
                      <ProduceImage
                        src="/assets/aistudio/WhatsApp_Image_2026-11-19_at_3.21.55_AM_21ab3e0e.jpeg"
                        alt="Farmer marketplace produce harvest"
                        className="w-full aspect-[4/3] object-cover"
                      />
                      <div className="absolute bottom-4 left-4 right-4 grid grid-cols-3 gap-2">
                        <div className="bg-white/95 backdrop-blur-sm rounded-lg p-3 text-center">
                          <div className="text-lg font-semibold font-mono text-[#17211B]">{stats.active_farms}</div>
                          <div className="text-[10px] text-[#5C6B61]">Active farms</div>
                        </div>
                        <div className="bg-white/95 backdrop-blur-sm rounded-lg p-3 text-center">
                          <div className="text-lg font-semibold font-mono text-[#17211B]">{stats.listed_products}</div>
                          <div className="text-[10px] text-[#5C6B61]">Fresh listings</div>
                        </div>
                        <div className="bg-white/95 backdrop-blur-sm rounded-lg p-3 text-center">
                          <div className="text-lg font-semibold font-mono text-[#17211B]">{stats.fulfilled_orders}</div>
                          <div className="text-[10px] text-[#5C6B61]">Orders fulfilled</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="max-w-6xl mx-auto px-6 py-16">
              <div className="text-center max-w-2xl mx-auto mb-10">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#5C6B61]">Built for every part of the market</div>
                <h2 className="font-display text-3xl md:text-4xl font-semibold text-[#17211B] mt-3">One account. The right tools.</h2>
              </div>
              <div className="grid md:grid-cols-3 gap-5">
                <div className="bg-white border border-[#E2E7E0] rounded-xl p-6">
                  <div className="w-10 h-10 rounded-lg bg-[#EEF4EE] text-[#1B4332] flex items-center justify-center"><Store className="w-5 h-5" /></div>
                  <h3 className="font-semibold text-[#17211B] mt-5">Customers</h3>
                  <p className="text-sm text-[#5C6B61] leading-relaxed mt-2">Track orders, compare market prices, and manage enquiries from a personal dashboard.</p>
                </div>
                <div className="bg-white border border-[#E2E7E0] rounded-xl p-6">
                  <div className="w-10 h-10 rounded-lg bg-[#EEF4EE] text-[#1B4332] flex items-center justify-center"><Leaf className="w-5 h-5" /></div>
                  <h3 className="font-semibold text-[#17211B] mt-5">Farmers</h3>
                  <p className="text-sm text-[#5C6B61] leading-relaxed mt-2">Publish harvest listings, respond to buyers, and manage incoming orders in one workspace.</p>
                </div>
                <div className="bg-white border border-[#E2E7E0] rounded-xl p-6">
                  <div className="w-10 h-10 rounded-lg bg-[#EEF4EE] text-[#1B4332] flex items-center justify-center"><ShieldCheck className="w-5 h-5" /></div>
                  <h3 className="font-semibold text-[#17211B] mt-5">Platform administrators</h3>
                  <p className="text-sm text-[#5C6B61] leading-relaxed mt-2">Review users and listings, monitor activity, and keep the marketplace dependable.</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {view === 'auth' && (
          <AuthView
            initialMode={authInitialMode}
            onSuccess={(loggedInUser) => {
              setUser(loggedInUser);
              setView(authReturnView === 'cart' ? 'cart' : 'workspace');
              setAuthReturnView('workspace');
            }}
            onCancel={() => {
              setView(authReturnView === 'cart' ? 'cart' : 'landing');
              setAuthReturnView('workspace');
            }}
          />
        )}

        {view === 'compare' && (
          <PriceCompareView
            products={products}
            selectedIds={compareIds}
            cartQuantities={cartQuantities}
            onAddToCart={handleAddToCart}
            onToggleSelect={toggleCompare}
            onClearSelected={() => setCompareIds([])}
            onInspectProduct={(p) => setSelectedProduct(p)}
          />
        )}

        {view === 'farms' && (
          <FarmsDirectoryView
            farmers={farmers}
            onViewFarmProducts={(farmerId) => {
              setFilterFarmerId(farmerId);
              setCategory('All');
              setSearch('');
              setView('market');
            }}
          />
        )}

        {view === 'cart' && (
          <CartView
            items={cartItems}
            products={products}
            user={user}
            onUpdateQuantity={handleUpdateCartQuantity}
            onRemoveItem={handleRemoveFromCart}
            onClearCart={handleClearCart}
            onBrowseMarket={() => setView('market')}
            onRequireAuth={() => {
              setAuthReturnView('cart');
              setView('auth');
            }}
            onOpenWorkspace={() => setView('workspace')}
            onOrderCompleted={loadMarketplace}
            onInspectProduct={(p) => setSelectedProduct(p)}
          />
        )}

        {view === 'workspace' && user && (
          <>
            {user.role === 'farmer' && (
              <FarmerDashboard
                user={user}
                onUserUpdated={(updated) => setUser(updated)}
                onCatalogChanged={loadMarketplace}
              />
            )}
            {user.role === 'customer' && (
              <CustomerDashboard user={user} onBrowseMarket={() => setView('market')} />
            )}
            {user.role === 'admin' && <AdminDashboard onCatalogChanged={loadMarketplace} />}
          </>
        )}

        {view === 'market' && (
          <div className="max-w-6xl mx-auto px-6 py-10 space-y-14">
            {/* Hero Split Section */}
            <section className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-[#E2E7E0] rounded-xl p-8 md:p-10">
                  <div className="space-y-5">
                    <div className="text-xs font-medium text-[#3E5245]">
                      Karnataka Direct-to-Consumer Produce Exchange
                    </div>
                    <h1
                      className="font-display font-semibold text-[#17211B] tracking-tight leading-[1.12] text-balance"
                      style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.25rem)' }}
                    >
                      Fresh Karnataka harvest, priced below today&apos;s market.
                    </h1>
                    <p className="text-base text-[#4F5D54] leading-relaxed max-w-prose">
                      Browse farm-fresh Indian vegetables and orchard fruits directly from growers in Kolar, Kodagu, Mandya, and Chikkamagaluru. Check today&apos;s Karnataka market rates side by side and order directly with zero middlemen.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-8">
                    <a
                      href="#produce-catalog"
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Browse Produce
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setView('compare')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-[#17211B] bg-[#F3F5F2] hover:bg-[#EAEFE8] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Scale className="w-4 h-4 text-[#1B4332]" />
                      Compare Farm Prices
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-xl overflow-hidden border border-[#E2E7E0] bg-[#EEF2EC] min-h-[300px]">
                  <ProduceImage
                    src="/assets/aistudio/WhatsApp_Image_2026-11-19_at_3.21.55_AM_21ab3e0e.jpeg"
                    alt="Direct-to-consumer agricultural marketplace: local farmer holding a fresh vegetable harvest basket and mobile ordering app beside a sign highlighting better prices for farmers, zero middlemen, and direct connection to customers"
                    className="w-full h-full lg:h-full object-cover object-center"
                  />
                </div>
              </div>

              {/* 4-Column Summary Strip Below Hero */}
              <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E7E0] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E7E0]">
                <div className="p-5">
                  <div className="text-xs text-[#5C6B61]">Active Regional Farms</div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">
                    {stats.active_farms}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[#5C6B61]">Available Produce Lots</div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">
                    {stats.listed_products}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[#5C6B61]">Direct Customer Enquiries</div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">
                    {stats.total_enquiries}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-[#5C6B61]">Confirmed & Fulfilled Orders</div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">
                    {stats.fulfilled_orders}
                  </div>
                </div>
              </div>
            </section>

            {/* Produce Catalog Section */}
            <section id="produce-catalog" className="space-y-6 scroll-mt-20">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                      <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#17211B] tracking-tight">
                        Karnataka Farm Produce &amp; Today&apos;s Market Rates
                      </h2>
                      <p className="text-sm text-[#4F5D54] mt-1">
                        Compare direct farm-gate prices against today&apos;s Karnataka retail market rates across verified growers.
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {cartItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setView('cart')}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1B4332] bg-[#F3F7F4] border border-[#1B4332] hover:bg-[#EAEFE8] rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          View Cart ({cartItems.length} · {cartTotalCount} units)
                        </button>
                      )}
                      {compareIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setView('compare')}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Scale className="w-3.5 h-3.5" />
                          Compare {compareIds.length} Selected
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Filter & Search Toolbar */}
                  <div className="bg-white border border-[#E2E7E0] rounded-xl p-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-6 relative">
                        <Search className="w-4 h-4 text-[#5C6B61] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Search Indian produce, farm name, or Karnataka district..."
                          aria-label="Search agricultural products"
                          className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FAFBF9] border border-[#D4DDD2] rounded-lg focus:outline-none focus:bg-white focus:border-[#1B4332]"
                        />
                  </div>
                  <div className="md:col-span-3">
                    <div className="relative flex items-center">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#5C6B61] absolute left-3 pointer-events-none" />
                      <select
                        aria-label="Filter by availability"
                        value={availability}
                        onChange={(e) => setAvailability(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FAFBF9] border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      >
                        <option value="All">All Availability</option>
                        <option value="Available">Available</option>
                        <option value="Limited Stock">Limited Stock</option>
                        <option value="Out of Stock">Out of Stock</option>
                      </select>
                    </div>
                  </div>
                  <div className="md:col-span-3">
                    <select
                      aria-label="Sort produce"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                    >
                      <option value="newest">Sort: Latest Harvest</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F5F2] rounded-lg">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          category === cat
                            ? 'bg-white text-[#17211B] shadow-xs'
                            : 'text-[#4F5D54] hover:text-[#17211B]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  {activeFarmFilter && (
                    <div className="flex items-center gap-2 text-xs text-[#3E5245]">
                      <span>Filtering by farm: <strong>{activeFarmFilter.farm_name}</strong></span>
                      <button
                        type="button"
                        onClick={() => setFilterFarmerId(null)}
                        className="text-[#1B4332] underline hover:no-underline"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 3-Column Produce Grid */}
              {loadingMarket ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="bg-white border border-[#E2E7E0] rounded-xl overflow-hidden animate-pulse">
                      <div className="aspect-[4/3] bg-[#EEF2EC]" />
                      <div className="p-5 space-y-3">
                        <div className="h-3 w-1/2 bg-[#EEF2EC] rounded" />
                        <div className="h-5 w-3/4 bg-[#EEF2EC] rounded" />
                        <div className="h-4 w-1/3 bg-[#EEF2EC] rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center space-y-3">
                  <div className="text-base font-semibold text-[#17211B]">No matching produce listings</div>
                  <p className="text-sm text-[#4F5D54]">
                    Try clearing your search query or switching to All categories.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCategory('All');
                      setAvailability('All');
                      setFilterFarmerId(null);
                    }}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#1B4332] rounded-lg"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.map((item) => {
                    const isCompared = compareIds.includes(item.product_id);
                    return (
                      <article
                        key={item.product_id}
                        className="group bg-white border border-[#E2E7E0] rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                      >
                        <div>
                          <div
                            onClick={() => setSelectedProduct(item)}
                            className="aspect-[4/3] w-full overflow-hidden bg-[#F3F5F2] cursor-pointer"
                          >
                            <ProduceImage
                              src={item.image_url}
                              alt={item.product_name}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                            />
                          </div>

                          <div className="p-5 space-y-2.5">
                            <div className="text-xs text-[#5C6B61] truncate">
                              <span>{item.category}</span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span>{item.location}</span>
                            </div>

                            <div>
                              <h3
                                onClick={() => setSelectedProduct(item)}
                                className="text-base font-semibold text-[#17211B] cursor-pointer hover:text-[#1B4332] transition-colors"
                              >
                                {item.product_name}
                              </h3>
                              <div className="text-xs text-[#4F5D54] mt-0.5">{item.farm_name}</div>
                            </div>

                            <div className="pt-1 space-y-1">
                              <div className="flex items-baseline justify-between">
                                <div className="font-mono tabular-nums text-base font-semibold text-[#17211B]">
                                  ₹{item.price.toFixed(2)}{' '}
                                  <span className="text-xs font-sans font-normal text-[#5C6B61]">/ {item.unit}</span>
                                </div>
                                <div className="text-xs font-mono tabular-nums text-[#4F5D54]">
                                  {item.quantity} {item.unit}
                                </div>
                              </div>
                              {item.market_price && item.market_price > item.price && (
                                <div className="text-xs text-[#4F5D54] font-mono tabular-nums">
                                  <span className="font-sans">Karnataka market today: </span>
                                  <span className="line-through text-[#5C6B61]">₹{item.market_price.toFixed(0)}</span>
                                  <span className="mx-1.5 text-[#D4DDD2]" aria-hidden="true">·</span>
                                  <span className="font-sans font-medium text-[#15803D]">
                                    Save {Math.round(((item.market_price - item.price) / item.market_price) * 100)}%
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-3 border-t border-[#EEF2EC] flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-semibold ${
                              item.availability === 'Available'
                                ? 'text-[#15803D]'
                                : item.availability === 'Limited Stock'
                                ? 'text-[#B45309]'
                                : 'text-[#B91C1C]'
                            }`}
                          >
                            {item.availability}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleCompare(item.product_id)}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                                isCompared
                                  ? 'border-[#1B4332] bg-[#F3F7F4] text-[#1B4332]'
                                  : 'border-[#D4DDD2] text-[#4F5D54] hover:border-[#1B4332]'
                              }`}
                            >
                              {isCompared ? (
                                <span className="inline-flex items-center gap-1">
                                  <Check className="w-3 h-3" /> Comparing
                                </span>
                              ) : (
                                'Compare'
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={item.availability === 'Out of Stock' || item.quantity <= 0}
                              onClick={() => handleAddToCart(item, 1)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                                cartQuantities[item.product_id]
                                  ? 'border-[#1B4332] bg-[#F3F7F4] text-[#1B4332]'
                                  : 'border-[#D4DDD2] text-[#1B4332] hover:border-[#1B4332] hover:bg-[#F3F7F4]'
                              }`}
                            >
                              <ShoppingCart className="w-3 h-3" />
                              {cartQuantities[item.product_id] ? `In Cart (${cartQuantities[item.product_id]})` : 'Add'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(item)}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              Request
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Editorial Workflow Section */}
            <section className="pt-8 border-t border-[#E2E7E0]">
              <div className="max-w-2xl mb-8">
                <h2 className="font-display text-2xl font-semibold text-[#17211B] tracking-tight">
                  How Direct Farm Trade Works
                </h2>
                <p className="text-sm text-[#4F5D54] mt-1.5">
                  Designed to eliminate intermediary layers and connect buyers directly with growers.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="space-y-2">
                  <div className="text-xs font-mono text-[#1B4332] font-medium">01. Farmer Inventory</div>
                  <h3 className="text-base font-semibold text-[#17211B]">Growers publish harvest batches</h3>
                  <p className="text-sm text-[#4F5D54] leading-relaxed">
                    Farmers maintain their farm profile and list real-time quantities, unit pricing, and pickup location directly.
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-mono text-[#1B4332] font-medium">02. Price Transparency</div>
                  <h3 className="text-base font-semibold text-[#17211B]">Customers compare farm prices</h3>
                  <p className="text-sm text-[#4F5D54] leading-relaxed">
                    Shoppers search across regional farms, evaluate unit rates side-by-side, and read verified grower feedback.
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-mono text-[#1B4332] font-medium">03. Direct Coordination</div>
                  <h3 className="text-base font-semibold text-[#17211B]">Enquiries & order requests</h3>
                  <p className="text-sm text-[#4F5D54] leading-relaxed">
                    Customers submit direct enquiries or quantity order requests that farmers confirm and fulfill without broker fees.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-[#E2E7E0] bg-white mt-16">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5C6B61]">
          <div>
            <span className="font-semibold text-[#17211B]">Farmer Direct Market</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Direct Agricultural Produce Exchange</span>
          </div>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => setView('market')} className="hover:text-[#17211B]">
              Marketplace
            </button>
            <button type="button" onClick={() => setView('compare')} className="hover:text-[#17211B]">
              Compare Prices
            </button>
            <button type="button" onClick={() => setView('farms')} className="hover:text-[#17211B]">
              Farms Directory
            </button>
            <button type="button" onClick={() => setView('cart')} className="hover:text-[#17211B]">
              Cart{cartItems.length > 0 ? ` (${cartItems.length})` : ''}
            </button>
            <button type="button" onClick={handleNavigateWorkspace} className="hover:text-[#17211B]">
              {user ? workspaceLabel : 'Farmer & Customer Sign In'}
            </button>
          </div>
        </div>
      </footer>

      {selectedProduct && (
        <ProductDetailModal
          product={selectedProduct}
          user={user}
          cartQuantity={cartQuantities[selectedProduct.product_id] || 0}
          onAddToCart={handleAddToCart}
          onClose={() => setSelectedProduct(null)}
          onRequireAuth={() => {
            setSelectedProduct(null);
            setAuthReturnView('workspace');
            setView('auth');
          }}
          onActionCompleted={loadMarketplace}
        />
      )}
    </div>
  );
}
