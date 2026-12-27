const Icon = ({ path }: { path: string }) => (
  <svg
    aria-hidden="true"
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={path} />
  </svg>
);

export const PenIcon = () => <Icon path="M12.5 4.5l3 3L7 16l-3.6.6L4 13z" />;
export const DownloadIcon = () => <Icon path="M10 3v10M5.5 9 10 13.5 14.5 9M4 17h12" />;
export const SendIcon = () => <Icon path="M17 3 9 11M17 3l-5 14-3-6-6-3z" />;
export const SearchIcon = () => <Icon path="M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12zM13.5 13.5 17 17" />;
