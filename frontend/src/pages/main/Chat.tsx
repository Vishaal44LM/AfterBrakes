import { useSearchParams } from 'react-router-dom';
import PoolingChatView, { refreshPoolingChat } from '../../components/pooling/PoolingChatView';
import PullToRefresh from '../../components/common/PullToRefresh';

export default function Chat() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rideId = searchParams.get('rideId') || undefined;

  return (
    <PullToRefresh onRefresh={refreshPoolingChat}>
      <div
        className="px-4 pt-6 pb-20 min-h-screen bg-[#1E1E1E] text-white max-w-md mx-auto w-full font-sans"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
      >
        <PoolingChatView
          mode="customer"
          initialRideId={rideId}
          onCloseInitialTarget={() => setSearchParams({}, { replace: true })}
        />
      </div>
    </PullToRefresh>
  );
}
