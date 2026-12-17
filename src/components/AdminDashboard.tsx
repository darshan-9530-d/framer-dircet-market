import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Enquiry, OrderRequest, Product, ProductReviewStatus, UserAccountStatus } from '../types';

interface AdminDashboardProps {
  onCatalogChanged: () => void;
}

export function AdminDashboard({ onCatalogChanged }: AdminDashboardProps) {
  const [tab, setTab] = useState<'users' | 'products' | 'activity'>('users');
  const [users, setUsers] = useState<
    Array<{
      user_id: number;
      name: string;
      email: string;
      phone: string;
      role: string;
      status: UserAccountStatus;
      created_at: string;
      farmer_id: number | null;
      farm_name: string | null;
      location: string | null;
    }>
  >([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [orders, setOrders] = useState<OrderRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await api.getAdminOverview();
      setUsers(res.users);
      setProducts(res.products);
      setEnquiries(res.enquiries);
      setOrders(res.orders);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load platform overview.',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function handleUserStatus(userId: number, status: UserAccountStatus) {
    setNotice(null);
    try {
      await api.updateUserStatus(userId, status);
      setNotice({ type: 'success', text: `User account #${userId} updated to ${status}.` });
      await loadOverview();
      onCatalogChanged();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update user status.',
      });
    }
  }

  async function handleProductReview(productId: number, review_status: ProductReviewStatus) {
    setNotice(null);
    try {
      await api.updateProductReview(productId, review_status);
      setNotice({ type: 'success', text: `Product #${productId} review status updated to ${review_status}.` });
      await loadOverview();
      onCatalogChanged();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update product review.',
      });
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-[#E2E7E0]">
        <div>
          <div className="text-xs font-medium text-[#5C6B61]">Administrator Console · Platform Oversight</div>
          <h1 className="font-display text-3xl font-semibold text-[#17211B] tracking-tight mt-1">
            Market Review & Moderation
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3F5F2] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'users' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'products' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            Produce Listings ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('activity')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'activity' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            Orders & Enquiries ({orders.length + enquiries.length})
          </button>
        </div>
      </div>

      {/* Platform Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 bg-white border border-[#E2E7E0] rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#E2E7E0]">
        <div className="p-5">
          <div className="text-xs text-[#5C6B61]">Registered Users</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">{users.length}</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#5C6B61]">Product Listings</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">{products.length}</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#5C6B61]">Direct Enquiries</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">{enquiries.length}</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#5C6B61]">Order Requests</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-[#17211B] mt-1">{orders.length}</div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-lg border text-sm ${
            notice.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl p-10 text-center text-sm text-[#5C6B61]">
          Loading platform review data...
        </div>
      ) : tab === 'users' ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E7E0] bg-[#FAFBF9] text-xs font-semibold text-[#3E5245]">
                <th className="py-3.5 px-5">User / Farm</th>
                <th className="py-3.5 px-4">Email & Phone</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Account Status</th>
                <th className="py-3.5 px-5 text-right">Review Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EC] text-sm">
              {users.map((u) => (
                <tr key={u.user_id} className="hover:bg-[#FAFBF9]">
                  <td className="py-3.5 px-5">
                    <div className="font-semibold text-[#17211B]">{u.name}</div>
                    {u.farm_name && (
                      <div className="text-xs text-[#5C6B61] mt-0.5">
                        {u.farm_name} · {u.location}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#4F5D54]">
                    <div>{u.email}</div>
                    <div className="font-mono tabular-nums text-[#5C6B61] mt-0.5">{u.phone}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs capitalize text-[#3E5245] font-medium">{u.role}</td>
                  <td className="py-3.5 px-4 text-xs font-semibold">
                    <span className={u.status === 'Active' ? 'text-[#15803D]' : 'text-[#B91C1C]'}>{u.status}</span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    {u.role !== 'admin' ? (
                      u.status === 'Active' ? (
                        <button
                          type="button"
                          onClick={() => handleUserStatus(u.user_id, 'Suspended')}
                          className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md whitespace-nowrap shrink-0"
                        >
                          Suspend Account
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleUserStatus(u.user_id, 'Active')}
                          className="px-3 py-1.5 text-xs font-medium text-[#15803D] border border-[#BBF7D0] hover:bg-[#F0FDF4] rounded-md whitespace-nowrap shrink-0"
                        >
                          Restore Active
                        </button>
                      )
                    ) : (
                      <span className="text-xs text-[#5C6B61]">Protected</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'products' ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E7E0] bg-[#FAFBF9] text-xs font-semibold text-[#3E5245]">
                <th className="py-3.5 px-5">Product & Grower</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4 text-right">Price</th>
                <th className="py-3.5 px-4">Stock</th>
                <th className="py-3.5 px-4">Review Status</th>
                <th className="py-3.5 px-5 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EC] text-sm">
              {products.map((p) => (
                <tr key={p.product_id} className="hover:bg-[#FAFBF9]">
                  <td className="py-3.5 px-5">
                    <div className="font-semibold text-[#17211B]">{p.product_name}</div>
                    <div className="text-xs text-[#5C6B61] mt-0.5">
                      {p.farm_name} · {p.location}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#4F5D54]">{p.category}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                    ₹{p.price.toFixed(2)} / {p.unit}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#4F5D54]">
                    {p.quantity} {p.unit}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-semibold">
                    <span
                      className={
                        p.review_status === 'Approved'
                          ? 'text-[#15803D]'
                          : p.review_status === 'Under Review'
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]'
                      }
                    >
                      {p.review_status}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <select
                      aria-label={`Review status for ${p.product_name}`}
                      value={p.review_status}
                      onChange={(e) => handleProductReview(p.product_id, e.target.value as ProductReviewStatus)}
                      className="px-2.5 py-1.5 text-xs border border-[#D4DDD2] rounded-md bg-white focus:outline-none focus:border-[#1B4332]"
                    >
                      <option value="Approved">Approved</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Removed">Removed</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#17211B]">Recent Order Requests</h2>
            <div className="divide-y divide-[#EEF2EC]">
              {orders.map((o) => (
                <div key={o.order_id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-[#17211B]">
                      #{o.order_id} · {o.product_name}
                    </div>
                    <div className="text-[#5C6B61] mt-0.5">
                      {o.customer_name} → {o.farm_name}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold text-[#17211B]">₹{o.total_price.toFixed(2)}</div>
                    <div className="text-[#4F5D54] mt-0.5">{o.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#17211B]">Recent Customer Enquiries</h2>
            <div className="divide-y divide-[#EEF2EC]">
              {enquiries.map((e) => (
                <div key={e.enquiry_id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#17211B]">
                      {e.customer_name} → {e.farm_name}
                    </span>
                    <span className="text-[#4F5D54]">{e.status}</span>
                  </div>
                  <p className="text-[#4F5D54] line-clamp-2">{e.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
