interface LicensePlateProps {
  kenteken: string;
  size?: 'sm' | 'md' | 'lg';
}

export function LicensePlate({ kenteken, size = 'md' }: LicensePlateProps) {
  const sizes = {
    sm: { wrapper: 'h-6 text-[11px] rounded-[4px]', strip: 'w-3.5 text-[7px]', text: 'px-2 tracking-[0.06em]' },
    md: { wrapper: 'h-7 text-xs rounded-[4px]', strip: 'w-4 text-[7px]', text: 'px-2.5 tracking-[0.07em]' },
    lg: { wrapper: 'h-9 text-sm rounded-[5px]', strip: 'w-5 text-[8px]', text: 'px-3 tracking-[0.08em]' },
  }[size];

  return (
    <span
      className={`inline-flex items-stretch overflow-hidden border border-slate-900/25 bg-[#F5C400] font-mono font-bold text-slate-950 select-all whitespace-nowrap shrink-0 tabular-nums ${sizes.wrapper}`}
    >
      <span
        className={`flex flex-col items-center justify-end bg-[#003399] pb-0.5 font-sans font-bold text-white leading-none ${sizes.strip}`}
        aria-hidden="true"
      >
        NL
      </span>
      <span className={`flex items-center justify-center leading-none ${sizes.text}`}>
        {kenteken}
      </span>
    </span>
  );
}
