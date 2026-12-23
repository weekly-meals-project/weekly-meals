const PATHS = {
  user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.5 3-5 7-5s7 1.5 7 5z" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  shield: <><path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  eye: <><path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.8" /></>,
  eyeOff: <><path d="M3 3l18 18" /><path d="M10.6 6.1A10 10 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3.2 3.7M6.6 7.6A16 16 0 0 0 2.5 12S6 18 12 18c1.4 0 2.7-.3 3.8-.8" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.7 2.7L16 9.5" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  logout: <path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  chart: <path d="M5 20V12M12 20V5M19 20v-5" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  arrowLeft: <path d="M19 12H5M11 18l-6-6 6-6" />,
  cart: <><circle cx="9" cy="20" r="1.6" /><circle cx="17" cy="20" r="1.6" /><path d="M3 4h2l2.4 11h10l2-7H6.1" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  download: <><path d="M12 4v10M8 10l4 4 4-4" /><path d="M5 19h14" /></>,
  heart: <path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z" />,
  leaf: <><path d="M5 19C5 10.7 11 5.5 19.5 5.5 19.5 14 14 19.5 5.8 19.5" /><path d="M5 19c2.5-5.5 5.5-8.5 10-10.5" /></>,
  star: <path d="M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8z" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  dots: <><circle cx="12" cy="5" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="12" cy="19" r="1.4" /></>,
  home: <><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19c0-3.2 2.8-4.6 6-4.6s6 1.4 6 4.6" /><circle cx="16.5" cy="9" r="2.6" /><path d="M17.5 14.7c2.2.4 3.5 1.7 3.5 3.9" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M4.5 5.6l1.7 1.7M17.8 16.7l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.5 18.4l1.7-1.7M17.8 7.3l1.7-1.7" /></>,
  bell: <><path d="M18 16H6c1.2-1.2 1.5-3 1.5-5a4.5 4.5 0 0 1 9 0c0 2 .3 3.8 1.5 5z" /><path d="M10.5 19a1.8 1.8 0 0 0 3 0" /></>,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4-4" /></>,
  export: <><path d="M12 14V4M8 7l4-4 4 4" /><path d="M5 13v6h14v-6" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.6 6.8-4.2M8.6 13.4l6.8 4.2" /></>,
  refresh: <><path d="M21 12a9 9 0 1 1-2.6-6.3" /><path d="M21 3v5h-5" /></>,
  printer: <><path d="M7 8V4h10v4" /><rect x="4" y="8" width="16" height="8" rx="2" /><path d="M7 13h10v7H7z" /></>,
  utensils: <><path d="M7 3v8M5 3v5a2 2 0 0 0 2 2 2 2 0 0 0 2-2V3M7 11v10" /><path d="M17 21V3c-2.2 1.2-3.5 3.6-3.5 6.5V14H17" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  login: <path d="M15 4h4v16h-4M10 8l4 4-4 4M14 12H4" />,
  userPlus: <><circle cx="10" cy="8" r="3.5" /><path d="M3.5 20c0-3.5 3-5 6.5-5s6.5 1.5 6.5 5z" /><path d="M19 8v6M16 11h6" /></>,
};

export default function Icon({ name, size = 18, ...rest }) {
  const icon = PATHS[name] || PATHS.alert;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {icon}
    </svg>
  );
}

export const GoogleLogo = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2 5-4.3 6.5v5.4h7c4.1-3.8 6.5-9.4 6.5-15.9z" />
    <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-7-5.4c-2 1.3-4.5 2.1-7.5 2.1-5.8 0-10.7-3.9-12.4-9.2H4.4v5.6C8 41.7 15.4 46 24 46z" />
    <path fill="#FBBC05" d="M11.6 28.2c-.4-1.3-.7-2.7-.7-4.2s.3-2.9.7-4.2v-5.6H4.4A22 22 0 0 0 2 24c0 3.6.9 7 2.4 10l7.2-5.8z" />
    <path fill="#EA4335" d="M24 10.6c3.3 0 6.2 1.1 8.5 3.3l6.4-6.4C34.9 4 29.9 2 24 2 15.4 2 8 6.3 4.4 14l7.2 5.6c1.7-5.3 6.6-9 12.4-9z" />
  </svg>
);
