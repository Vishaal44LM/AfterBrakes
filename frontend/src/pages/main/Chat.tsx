import { useSearchParams } from 'react-router-dom';
import PoolingChatView from '../../components/pooling/PoolingChatView';

export default function Chat() {
  const [searchParams] = useSearchParams();
  const rideId = searchParams.get('rideId') || undefined;

  return (
    <div
      className="px-4 pt-6 pb-20 min-h-screen bg-[#1E1E1E] text-white overflow-y-auto max-w-md mx-auto w-full font-sans"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
    >
      <PoolingChatView mode="customer" initialRideId={rideId} />
    </div>
  );
}
