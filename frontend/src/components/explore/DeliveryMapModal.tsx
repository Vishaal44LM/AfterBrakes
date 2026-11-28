import { lazy, Suspense } from 'react';
import { useDelivery } from '../../context/DeliveryContext';
const DeliveryMap = lazy(() => import('./DeliveryMap'));

export default function DeliveryMapModal() {
  const {
    isMapModalOpen,
    closeMapModal,
    activeDealerCoords,
    activeDealerName,
    activeRadiusKm,
    confirmLocations
  } = useDelivery();

  if (!isMapModalOpen) return null;

  const handleConfirm = () => {
    confirmLocations(activeDealerCoords || undefined);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-3 sm:p-6 animate-in fade-in backdrop-blur-sm font-sans">
      <div className="w-full max-w-xl bg-[#1E1E1E] rounded-3xl border border-gray-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95">
        {/* Header */}
        <div className="p-4 px-5 border-b border-gray-700 bg-[#2A2A2A] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">Select Delivery & Pickup Location</h2>
          </div>
          <button
            type="button"
            onClick={closeMapModal}
            className="px-3.5 py-1.5 text-xs font-semibold bg-gray-700 hover:bg-gray-600 rounded-full text-white transition-colors"
          >
            Close
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <Suspense fallback={<div role="status" className="grid h-64 place-items-center text-sm text-gray-300">Loading map…</div>}>
            <DeliveryMap
              dealerCoords={activeDealerCoords || undefined}
              radiusKm={activeRadiusKm}
              dealerName={activeDealerName || undefined}
              isExpanded
            />
          </Suspense>
        </div>

        {/* Footer */}
        <div className="p-4 bg-[#2A2A2A] border-t border-gray-700 flex justify-end items-center">
          <button
            type="button"
            onClick={handleConfirm}
            className="w-full sm:w-auto bg-[#2B5CE0] hover:bg-blue-600 text-white text-sm font-bold py-2.5 px-8 rounded-xl transition-colors shrink-0 text-center"
          >
            Confirm Location
          </button>
        </div>
      </div>
    </div>
  );
}
