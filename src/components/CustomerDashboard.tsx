import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Enquiry, OrderRequest, User } from '../types';

interface CustomerDashboardProps {
  user: User;
  onBrowseMarket: () => void;
}

export function CustomerDashboard({ user, onBrowseMarket }: CustomerDashboardProps) {
  const [tab, setTab] = useState<'orders' | 'enquiries'>('orders');
  const [orders, setOrders] = useState<OrderRequest[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const [oRes, eRes] = await Promise.all([api.getOrders(), api.getEnquiries()]);
      setOrders(oRes.orders);
      setEnquiries(eRes.enquiries);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load your workspace.',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleCancelOrder(orderId: number) {
    setNotice(null);
    try {
      await api.updateOrderStatus(orderId, 'Cancelled');
      setNotice({ type: 'success', text: `Order request #${orderId} cancelled.` });
      await loadData();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to cancel order request.',
      });
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-[#E2E7E0]">
        <div>
          <div className="text-xs font-medium text-[#5C6B61]">Customer Workspace · {user.email}</div>
          <h1 className="font-display text-3xl font-semibold text-[#17211B] tracking-tight mt-1">
            Welcome, {user.name}
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3F5F2] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'orders' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            My Order Requests ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('enquiries')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'enquiries' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            My Enquiries ({enquiries.length})
          </button>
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
          Loading your requests...
        </div>
      ) : tab === 'orders' ? (
        orders.length === 0 ? (
          <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center space-y-3">
            <div className="text-base font-semibold text-[#17211B]">No order requests submitted yet</div>
            <p className="text-sm text-[#4F5D54]">Browse regional farm produce to send your first direct order request.</p>
            <button
              type="button"
              onClick={onBrowseMarket}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1B4332] rounded-lg"
            >
              Browse Marketplace
            </button>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E7E0] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E7E0] bg-[#FAFBF9] text-xs font-semibold text-[#3E5245]">
                  <th className="py-3.5 px-5">Produce & Farm</th>
                  <th className="py-3.5 px-4 text-right">Quantity</th>
                  <th className="py-3.5 px-4 text-right">Estimated Total</th>
                  <th className="py-3.5 px-4">Requested On</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EC] text-sm">
                {orders.map((o) => (
                  <tr key={o.order_id} className="hover:bg-[#FAFBF9]">
                    <td className="py-4 px-5">
                      <div className="font-semibold text-[#17211B]">
                        #{o.order_id} · {o.product_name}
                      </div>
                      <div className="text-xs text-[#5C6B61] mt-0.5">
                        {o.farm_name} ({o.farmer_name})
                      </div>
                      {o.delivery_note && <div className="text-xs text-[#4F5D54] mt-1">Note: {o.delivery_note}</div>}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-xs">
                      {o.quantity} {o.unit}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-[#17211B]">
                      ₹{o.total_price.toFixed(2)}
                    </td>
                    <td className="py-4 px-4 text-xs font-mono tabular-nums text-[#5C6B61]">
                      {new Date(o.request_date).toLocaleDateString()}
                    </td>
                    <td className="py-4 px-4 text-xs font-semibold">
                      <span
                        className={
                          o.status === 'Fulfilled' || o.status === 'Accepted'
                            ? 'text-[#15803D]'
                            : o.status === 'Pending'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-right">
                      {o.status === 'Pending' ? (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(o.order_id)}
                          className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md whitespace-nowrap shrink-0"
                        >
                          Cancel Request
                        </button>
                      ) : (
                        <span className="text-xs text-[#5C6B61]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : enquiries.length === 0 ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center space-y-3">
          <div className="text-base font-semibold text-[#17211B]">No enquiries sent yet</div>
          <p className="text-sm text-[#4F5D54]">Open any produce listing to message a farmer directly.</p>
          <button
            type="button"
            onClick={onBrowseMarket}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1B4332] rounded-lg"
          >
            Browse Marketplace
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {enquiries.map((enq) => (
            <div key={enq.enquiry_id} className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-[#4F5D54]">
                  <span className="font-semibold text-[#17211B]">{enq.farm_name}</span>
                  {enq.product_name && (
                    <>
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span>{enq.product_name}</span>
                    </>
                  )}
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{new Date(enq.created_at).toLocaleDateString()}</span>
                </div>
                <span className={`font-semibold ${enq.status === 'Replied' ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                  {enq.status}
                </span>
              </div>
              <p className="text-sm text-[#17211B] leading-relaxed">{enq.message}</p>
              {enq.reply ? (
                <div className="pt-3 border-t border-[#EEF2EC] text-sm text-[#3E5245]">
                  <span className="text-xs font-semibold text-[#1B4332] block mb-1">
                    Reply from {enq.farmer_name}
                  </span>
                  {enq.reply}
                </div>
              ) : (
                <div className="pt-2 text-xs text-[#5C6B61]">Awaiting farmer response</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
