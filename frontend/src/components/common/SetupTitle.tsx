/** The title on the first page of both sign-ups, so Pooling and Rentals always match. */
export default function SetupTitle({ service }: { service: 'Pooling' | 'Rentals' }) {
  return (
    <h1 className="pb-2 text-white">
      <span className="flex items-baseline gap-[7px] text-lg leading-[26px] font-semibold tracking-[-0.01em] text-[#A1A1AA]">
        Set up your{' '}
        {/* The Rentals page brings its own copy of the brand face, so the name never flashes in another font */}
        <span className={`${service === 'Rentals' ? 'dealer-setup-wordmark' : 'font-tillana'} text-[22px] font-normal tracking-normal text-white`}>
          After<span className="ml-[0.13em]">Brakes</span>
        </span>{' '}
      </span>
      <span className="-ml-[3px] block text-[52px] leading-[54px] font-extrabold tracking-[-0.045em]">{service}</span>
    </h1>
  );
}
