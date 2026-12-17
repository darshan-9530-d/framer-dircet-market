import { MapPin, Phone, Star, ArrowRight } from 'lucide-react';
import type { FarmerProfile } from '../types';

interface FarmsDirectoryViewProps {
  farmers: FarmerProfile[];
  onViewFarmProducts: (farmerId: number) => void;
}

export function FarmsDirectoryView({ farmers, onViewFarmProducts }: FarmsDirectoryViewProps) {
  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <div className="pb-6 border-b border-[#E2E7E0] max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-[#17211B] tracking-tight text-balance">
          Registered Regional Farms
        </h1>
        <p className="text-sm text-[#4F5D54] mt-2 leading-relaxed">
          Every farm on Farmer Direct Market manages its own harvest inventory, pricing, and direct buyer communication without intermediary brokers.
        </p>
      </div>

      {farmers.length === 0 ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center text-sm text-[#4F5D54]">
          No active farms registered yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {farmers.map((farm) => (
            <article
              key={farm.farmer_id}
              className="bg-white border border-[#E2E7E0] rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4 text-xs text-[#5C6B61]">
                  <span>{farm.specialty || 'Mixed Harvest'}</span>
                  <span className="font-mono tabular-nums inline-flex items-center gap-1 text-[#1B4332]">
                    <Star className="w-3.5 h-3.5 fill-[#1B4332]" />
                    {farm.avg_rating ? `${farm.avg_rating} (${farm.review_count})` : 'New Farm'}
                  </span>
                </div>
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#17211B]">{farm.farm_name}</h2>
                  <div className="text-xs text-[#4F5D54] mt-0.5">Managed by {farm.owner_name}</div>
                </div>
                <p className="text-sm text-[#4F5D54] leading-relaxed">
                  {farm.bio || 'Independent agricultural producer offering direct farm-gate harvest lots.'}
                </p>
              </div>

              <div className="pt-4 border-t border-[#EEF2EC] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4F5D54]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1B4332]" />
                    {farm.address}, {farm.location}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-[#1B4332]" />
                    {farm.owner_phone}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-mono tabular-nums text-[#5C6B61]">
                    {farm.product_count ?? 0} active produce lots
                  </span>
                  <button
                    type="button"
                    onClick={() => onViewFarmProducts(farm.farmer_id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    View Farm Produce
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
