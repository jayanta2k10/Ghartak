import { Link } from 'react-router-dom';

export function BrandLogo({
  size = 'md',
  dark = false,
  to = '/',
}: {
  size?: 'sm' | 'md' | 'lg';
  dark?: boolean;
  to?: string;
}) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const titleSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <Link to={to} className="inline-flex items-center gap-2.5 group shrink-0" aria-label="GHARTAK Home">
      <img
        src="/images/logo-mark.png"
        alt="GHARTAK logo"
        className={`${iconSize} rounded-xl object-cover shadow-sm transition-transform duration-200 group-hover:scale-105`}
      />
      <div className="leading-none">
        <div
          className={`${titleSize} font-display font-extrabold tracking-tight flex items-center gap-1 ${
            dark ? 'text-white' : 'text-[#087333]'
          }`}
        >
          <span>GHAR</span>
          <span className={dark ? 'text-[#FFD600]' : 'text-[#159447]'}>TAK</span>
        </div>
        <div
          className={`text-[10px] font-semibold tracking-wider uppercase mt-0.5 ${
            dark ? 'text-[#FFD600]' : 'text-[#5C635F]'
          }`}
        >
          Anything in Minutes
        </div>
      </div>
    </Link>
  );
}
