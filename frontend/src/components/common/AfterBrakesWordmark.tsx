export default function AfterBrakesWordmark({ className = '' }: { className?: string }) {
  return (
    <span
      style={{ fontFamily: "'Tillana', cursive" }}
      className={`font-tillana font-normal tracking-normal text-[1.14em] text-white inline-block align-baseline ${className}`}
    >
      After<span className="ml-[3.5px]">Brakes</span>
    </span>
  );
}
