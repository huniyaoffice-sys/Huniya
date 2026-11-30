const FILE_ICONS = new Set([
  "ac",
  "gym",
  "kolamrenang",
  "kursi",
  "lemari",
  "meja",
  "shower",
  "toilet",
  "tv",
]);

const ICON_PATHS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </>
  ),
  properties: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9v12h14V9M9 21v-7h6v7" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </>
  ),
  check: (
    <>
      <path d="m5 12 4 4L19 6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12M18 6 6 18" />
    </>
  ),
  rooms: (
    <>
      <path d="M4 20V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v15M4 10h16M8 7h.01M12 7h.01M16 7h.01M9 20v-6h6v6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  filter: (
    <>
      <path d="M4 6h16M7 12h10m-7 6h4" />
    </>
  ),
  edit: (
    <>
      <path d="m14 5 5 5M4 20l4.2-.8L19 8.4 15.6 5 4.8 15.8 4 20Z" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
    </>
  ),
  bed: (
    <>
      <path d="M3 18V7m0 8h18v3M3 11h18v4M7 11V8h5a3 3 0 0 1 3 3" />
    </>
  ),
  window: (
    <>
      <path d="M4 4h16v16H4zM12 4v16M4 12h16" />
    </>
  ),
  wifi: (
    <>
      <path d="M3 9a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0m-9 3a5 5 0 0 1 6 0M12 19h.01" />
    </>
  ),
  security: (
    <>
      <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  kitchen: (
    <>
      <path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18m0-18a4 4 0 0 0-4 4v5h4" />
    </>
  ),
  laundry: (
    <>
      <path d="M5 3h14v18H5zM5 7h14" />
      <circle cx="12" cy="14" r="4" />
    </>
  ),
  parking: (
    <>
      <path d="M6 21V3h7a5 5 0 0 1 0 10H6" />
    </>
  ),
  service: (
    <>
      <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4" />
      <circle cx="12" cy="12" r="4" />
    </>
  ),
  rules: (
    <>
      <path d="M7 4h13v17H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" />
      <path d="M7 4v17m4-12h5m-5 4h5" />
    </>
  ),
  pricing: (
    <>
      <path d="M12 2v20m5-15H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </>
  ),
  photos: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9" r="1.5" />
      <path d="m21 15-5-5L5 20" />
    </>
  ),
  owner: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M3 21v-2a6 6 0 0 1 12 0v2M19 8v6m3-3h-6" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.1A8.5 8.5 0 1 1 20 11.5Z" />
      <path d="M8 8.5c.4 2.3 2.2 4.1 4.5 4.5" />
    </>
  ),
};

function AdminIcon({ name, className = "h-5 w-5" }) {
  if (FILE_ICONS.has(name)) {
    const iconUrl = `/icon/${name}.svg`;
    return (
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 ${className}`}
        style={{
          backgroundColor: "currentColor",
          maskImage: `url("${iconUrl}")`,
          maskPosition: "center",
          maskRepeat: "no-repeat",
          maskSize: "contain",
          WebkitMaskImage: `url("${iconUrl}")`,
          WebkitMaskPosition: "center",
          WebkitMaskRepeat: "no-repeat",
          WebkitMaskSize: "contain",
        }}
      />
    );
  }

  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
      viewBox="0 0 24 24"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

export default AdminIcon;
