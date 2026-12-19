export const ICONS = {
  // ===== Люди =====
  person:       `<circle cx="12" cy="8" r="3.5"/><path d="M5.2 20c0-3.6 3-6.2 6.8-6.2s6.8 2.6 6.8 6.2"/>`,
  username:     `<circle cx="12" cy="12" r="3.4"/><path d="M15.4 8.6v4.8a2.4 2.4 0 0 0 4.8 0V12a8.2 8.2 0 1 0-3.2 6.5"/>`,
  alias:        `<path d="M4 7V4h16v3M9 20h6M12 4v16"/>`,
  photo:        `<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>`,
  fingerprint:  `<path d="M12 11a1 1 0 0 0-1 1v4a4 4 0 0 0 4 4"/><path d="M18 11v5a6 6 0 0 1-12 0v-5a6 6 0 0 1 12 0z"/><path d="M8 11a4 4 0 0 1 8 0v5"/>`,
  birthday:     `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/><circle cx="12" cy="16" r="1.5"/>`,
  gender:       `<circle cx="12" cy="8.5" r="4.5"/><path d="M12 13v8M8.5 17.5h7"/>`,
  nationality:  `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>`,
  marital:      `<path d="M12 21s-7-5-7-11a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 6-7 11-7 11z"/>`,
  blood:        `<path d="M12 2s-6 8-6 13a6 6 0 0 0 12 0c0-5-6-13-6-13z"/>`,
  height:       `<path d="M12 3v18M9 6l3-3 3 3M9 18l3 3 3-3M4 12h4M16 12h4"/>`,
  eye:          `<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>`,
  tattoo:       `<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M5.6 18.4 18.4 5.6"/>`,
  dna:          `<path d="M6 3c0 6 12 6 12 12S6 21 6 21M18 3c0 6-12 6-12 12s12 6 12 6"/>`,
  iris:         `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.5"/>`,
  signature:    `<path d="M3 17c3 0 4-3 6-6s3-6 5-6 2 2 1 4-3 3-4 5 0 5 2 5 4-2 6-2"/>`,
  voice:        `<path d="M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>`,

  // ===== Биография =====
  bio:          `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><circle cx="12" cy="13" r="2.5"/><path d="M9 19c.8-1.7 1.7-2.5 3-2.5s2.2.8 3 2.5"/>`,
  job:          `<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M2 12h20"/>`,
  education:    `<path d="M12 3 2 8l10 5 10-5z"/><path d="M6 10v5c0 1.5 2.5 3 6 3s6-1.5 6-3v-5"/>`,
  skills:       `<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>`,
  hobby:        `<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/><path d="M8 15c1.3 1 2.7 1.5 4 1.5s2.7-.5 4-1.5"/>`,
  award:        `<circle cx="12" cy="9" r="6"/><path d="M9 15 8 22l4-2 4 2-1-7"/>`,
  publication:  `<path d="M4 4h11l5 5v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M15 4v5h5M8 13h8M8 17h5"/>`,
  religion:     `<path d="M12 2v20M7 7h10"/>`,
  politics:     `<path d="M3 9.5 12 4l9 5.5M5 10v10h14V10M9 20v-6h6v6"/>`,

  // ===== Контакты =====
  phone:        `<rect x="7" y="2.6" width="10" height="18.8" rx="2.6"/><path d="M10.7 18.3h2.6"/>`,
  phone_land:   `<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>`,
  fax:          `<rect x="6" y="3" width="12" height="8" rx="1"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M6 17h4"/>`,
  email:        `<rect x="3" y="5.4" width="18" height="13.2" rx="2.2"/><path d="M3.6 7.4 12 13l8.4-5.6"/>`,
  messenger:    `<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>`,
  social_vk:    `<path d="M3 8c.5 3 1.5 6 5.5 9.5C10 18.5 12 19 13 19h1V14c2 1 3 2 4 3h3c-.5-2-1.5-3.5-3-5 1.5-1.5 2.3-3 2.8-5h-3c-.3 1.5-1.1 3-2.8 4V7h-2c0 3-1.5 5-3 5V7H7c0 1-.2 2.5-1 3.5"/>`,
  social_ig:    `<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/>`,
  social_fb:    `<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>`,
  social_x:     `<path d="M4 4l7.5 8.5L4 20h2l6.2-6.9L17 20h4l-7.8-8.8L20 4h-2l-5.6 6.3L8 4z"/>`,
  social_li:    `<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>`,
  social_tt:    `<path d="M20 7.5a5 5 0 0 1-3-1V15a5 5 0 1 1-5-5"/>`,
  social_tg:    `<path d="M22 3 2 11l6 2 2 6 4-4 6 4 4-16z"/>`,
  social_dc:    `<circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><path d="M5 6a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-2l-1 2-1-2H9a4 4 0 0 1-4-4z"/>`,
  social_gh:    `<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/>`,
  social_yt:    `<rect x="2" y="6" width="20" height="12" rx="3"/><path d="m10 9 5 3-5 3z"/>`,
  social_tw:    `<rect x="2" y="4" width="20" height="16" rx="4"/><path d="M8 8v6M8 12h4M12 12v4M12 12c0-2 3-2 3 0v4M15 12v4"/>`,
  website:      `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>`,
  pgp:          `<path d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6z"/><path d="M9 12l2 2 4-4"/>`,

  // ===== Гео =====
  location:     `<path d="M12 21s6.4-5.7 6.4-10.4a6.4 6.4 0 1 0-12.8 0C5.6 15.3 12 21 12 21Z"/><circle cx="12" cy="10.3" r="2.4"/>`,
  coordinates:  `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18"/><circle cx="12" cy="12" r="2"/>`,
  region:       `<path d="M9 4v16l6-2V2z"/><path d="M3 6l6-2v16l-6 2z"/><path d="M15 4l6 2v16l-6-2z"/>`,
  address:      `<path d="M3 10 12 3l9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-6h6v6"/>`,
  postal:       `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>`,
  celltower:    `<path d="M12 3v6M9 21l3-8 3 8M5 6l14 0M5 6 8 21M19 6l-3 15"/>`,
  route:        `<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M6 17V9a4 4 0 0 1 4-4h4a4 4 0 0 0 4-4"/>`,

  // ===== Документы =====
  document:     `<path d="M6.4 3.2h7.2l4.4 4.4v13.2H6.4z"/><path d="M13.4 3.2v4.4h4.4"/><path d="M9.4 12.8h5.4M9.4 16.2h5.4"/>`,
  doc_passport: `<rect x="4" y="2.5" width="16" height="19" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 16.5h8M8 19h8"/>`,
  doc_snils:    `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h5M7 12h8M7 15h10"/>`,
  doc_inn:      `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h4M7 12h6M7 15h3M15 9v6M18 9v6"/>`,
  doc_driver:   `<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="7.5" cy="12" r="2.5"/><path d="M12 9h6M12 12h6M12 15h4"/>`,
  doc_birth:    `<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v6M9 11h6"/><path d="M8 17h8"/>`,
  doc_death:    `<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v6M8 17h8"/>`,
  doc_marriage: `<path d="M12 21s-7-5-7-11a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 6-7 11-7 11z"/><circle cx="8.5" cy="9" r="1.5"/><circle cx="15.5" cy="9" r="1.5"/>`,
  doc_military: `<rect x="3" y="4" width="18" height="17" rx="2"/><path d="m12 8 1.5 3 3.5.5-2.5 2.5.5 3.5L12 16l-3 1.5.5-3.5L7 11.5l3.5-.5z"/>`,
  doc_education:`<path d="M12 3 2 8l10 5 10-5z"/><path d="M6 10v5c0 1.5 2.5 3 6 3s6-1.5 6-3v-5"/><path d="M22 8v6"/>`,
  doc_medical:  `<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 7v10M7 12h10"/>`,
  doc_license:  `<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="10" r="2"/><path d="M4 16c1-2 3-3 4-3s3 1 4 3M14 9h5M14 13h5"/>`,
  doc_contract: `<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12l5 5 4-4-5-5z"/>`,
  doc_court:    `<path d="M12 3v18M7 7h10M5 21h14M9 7v6a3 3 0 0 0 6 0V7M6 21l1-8M18 21l-1-8"/>`,
  doc_cert:     `<circle cx="12" cy="9" r="6"/><path d="M9 15 8 22l4-2 4 2-1-7"/>`,

  // ===== Организации =====
  company:      `<rect x="3.6" y="3.6" width="8" height="17" rx="1.4"/><rect x="12" y="9.6" width="8.4" height="11" rx="1.4"/><path d="M6.5 7h2.2M6.5 10.6h2.2M6.5 14.2h2.2M15 12.8h2.4M15 16.4h2.4"/>`,
  business:     `<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M12 11v4M10 13h4"/>`,
  government:   `<path d="M3 9.5 12 4l9 5.5M5 10v10h14V10M9 20v-6h6v6"/>`,
  department:   `<path d="M3 21V8l9-5 9 5v13"/><path d="M9 21v-6h6v6M9 10h.01M15 10h.01M12 10h.01"/>`,
  position:     `<path d="M20 7h-4V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM10 5h4v2h-4z"/>`,
  branch:       `<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><path d="M10 6.5h4M6.5 10v4M17.5 10v4"/>`,
  shareholder:  `<circle cx="12" cy="7" r="3"/><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M12 10v4M9.4 16.2l3.6-1.2 3.6 1.2"/>`,
  nko:          `<circle cx="12" cy="12" r="9"/><path d="M8 14c1-3 2-5 4-5s3 2 4 5M7 10h10"/>`,
  party:        `<path d="M3 9.5 12 4l9 5.5M5 10v10h14V10"/><path d="m12 7 1 3 3 .5-2 2 .5 3-2.5-1.5L9.5 15.5 10 12.5 8 10.5l3-.5z"/>`,

  // ===== Финансы =====
  bank:         `<path d="M3.6 9.6 12 4l8.4 5.6M5 10.4v8.2M9.7 10.4v8.2M14.3 10.4v8.2M19 10.4v8.2M3.6 20h16.8"/>`,
  crypto:       `<circle cx="12" cy="12" r="8.6"/><path d="M9.4 8h4a2.4 2.4 0 0 1 0 4.8h-4zM9.4 12.8h4.4a2.4 2.4 0 0 1 0 4.8H9.4zM11 6.4v2M11 17.6v2"/>`,
  card:         `<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>`,
  transaction:  `<path d="M7 10h14M17 14H3M14 7l3 3-3 3M10 17l-3-3 3-3"/>`,
  subscription: `<path d="M21 12a9 9 0 1 1-9-9"/><path d="M21 3v6h-6"/>`,
  crypto_btc:   `<circle cx="12" cy="12" r="9"/><path d="M10 7h3a2 2 0 0 1 0 4h-3zM10 11h3.5a2 2 0 0 1 0 4H10zM11 5v2M11 17v2"/>`,
  crypto_eth:   `<circle cx="12" cy="12" r="9"/><path d="m8 13 4 6 4-6-4-8z"/>`,
  exchange:     `<path d="M3 12h18M8 7l-5 5 5 5M16 7l5 5-5 5"/>`,
  tax:          `<path d="M4 3h16v18H4z"/><path d="M8 7h8M8 11h8M8 15h4"/>`,
  receipt:      `<path d="M5 3h14v18l-2-1.5L15 21l-2-1.5L11 21l-2-1.5L7 21l-2-1.5z"/><path d="M8 8h8M8 12h6M8 16h4"/>`,

  // ===== Технические =====
  ip:           `<rect x="3.2" y="3.8" width="17.6" height="7" rx="1.8"/><rect x="3.2" y="13.2" width="17.6" height="7" rx="1.8"/><path d="M6.6 7.3h.01M6.6 16.7h.01"/>`,
  url:          `<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5"/>`,
  hash:         `<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>`,
  mac:          `<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 18v2M17 18v2M8 10h8v4H8z"/>`,
  port:         `<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="8" cy="12" r="1.5"/><circle cx="16" cy="12" r="1.5"/><path d="M8 12h8"/>`,
  device:       `<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M12 18h.01"/>`,
  vehicle:      `<path d="M3.6 14 5.8 8.6A2 2 0 0 1 7.7 7.3h8.6a2 2 0 0 1 1.9 1.3L20.4 14v3.8h-2.6v-1.6H6.2v1.6H3.6z"/><circle cx="7.6" cy="14.2" r="1.2"/><circle cx="16.4" cy="14.2" r="1.2"/>`,
  wifi:         `<path d="M5 12.5a10 10 0 0 1 14 0M8.5 15.5a5.5 5.5 0 0 1 7 0M12 19h.01"/>`,
  useragent:    `<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M7 14h4M7 17h8"/>`,
  vpn:          `<path d="M12 22s8-4 8-10V6l-8-4-8 4v6c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>`,
  server:       `<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01"/>`,
  cloud:        `<path d="M17 18a4 4 0 0 0 1-7.9 6 6 0 0 0-11.7-1.6A4.5 4.5 0 0 0 7 18z"/>`,
  key:          `<circle cx="8" cy="14" r="4"/><path d="m11 11 8-8M16 6l2 2M19 3l2 2"/>`,
  cert:         `<rect x="4" y="3" width="16" height="14" rx="2"/><circle cx="12" cy="10" r="3"/><path d="m9 21 3-3 3 3v-4.5a5 5 0 0 1-6 0z"/>`,
  cookie:       `<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1"/><circle cx="14" cy="14" r="1"/><circle cx="15" cy="9" r="1"/>`,
  fingerprint_b:`<path d="M12 11a1 1 0 0 0-1 1v4a4 4 0 0 0 4 4"/><path d="M18 11v5a6 6 0 0 1-12 0v-5a6 6 0 0 1 12 0z"/>`,

  // ===== Связь/коммуникации =====
  call:         `<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>`,
  sms:          `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>`,
  email_content:`<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.6 7.4 12 13l8.4-5.6"/>`,
  radio:        `<path d="M9 18v-6a3 3 0 0 1 6 0v6M5 14h4M15 14h4M12 2v4"/>`,
  sdr:          `<rect x="2" y="8" width="20" height="10" rx="2"/><circle cx="8" cy="13" r="2"/><circle cx="16" cy="13" r="2"/><path d="M11 13h2"/>`,
  satellite:    `<circle cx="12" cy="12" r="3"/><path d="M6 6l3 3M18 6l-3 3M6 18l3-3M18 18l-3-3M3 12h3M18 12h3M12 3v3M12 18v3"/>`,

  // ===== События =====
  event:        `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>`,
  meeting:      `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 15h3"/>`,
  arrest:       `<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 21c0-3 2.5-5 6-5s6 2 6 5M12 21c0-3 2.5-5 6-5"/>`,
  border:       `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14M6 9l3 0M15 15l3 0"/>`,
  incident:     `<path d="M12 2 2 20h20z"/><path d="M12 9v4M12 17h.01"/>`,
  birthday_ev:  `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/><path d="M8 16h8"/>`,

  // ===== Связи =====
  family:       `<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="3"/><path d="M2 20c0-3.6 3-6 7-6s7 2.4 7 6M14 20c0-2 1.5-4 4-4 2 0 4 1.5 4 3.5"/>`,
  spouse:       `<path d="M12 21s-7-5-7-11a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 6-7 11-7 11z"/>`,
  relative:     `<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><path d="M2 20c0-3 2.5-5 5-5s5 2 5 5M12 20c0-3 2.5-5 5-5s5 2 5 5"/>`,
  friend:       `<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 3-6.2 6.5-6.2s6.5 2.6 6.5 6.2"/><path d="M17 11h5M19.5 8.5v5"/>`,
  colleague:    `<circle cx="12" cy="8" r="3"/><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6"/><path d="M17 6h4M19 4v4"/>`,
  boss:         `<circle cx="12" cy="8" r="3"/><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6"/><path d="M8 3h8l-2-2M16 6l-3-3"/>`,
  group:        `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>`,
  witness:      `<circle cx="12" cy="8" r="3"/><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6"/><path d="M9 3l3 3 3-3"/>`,
  suspect:      `<circle cx="12" cy="8" r="3"/><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6"/><path d="M8 3l4 4 4-4"/>`,

  // ===== Транспорт =====
  car:          `<path d="M3.6 14 5.8 8.6A2 2 0 0 1 7.7 7.3h8.6a2 2 0 0 1 1.9 1.3L20.4 14v3.8h-2.6v-1.6H6.2v1.6H3.6z"/><circle cx="7.6" cy="14.2" r="1.2"/><circle cx="16.4" cy="14.2" r="1.2"/>`,
  plate:        `<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 11h4M14 11h4"/>`,
  vin:          `<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h2M11 10h2M15 10h2M7 14h4M13 14h4"/>`,
  driverlic:    `<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="7.5" cy="12" r="2.5"/><path d="M12 9h6M12 12h6M12 15h4"/>`,
  insurance:    `<path d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6z"/><path d="M9 11l2 2 4-4"/>`,
  ticket:       `<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v12"/>`,
  flight:       `<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.2.6-.6.5-1z"/>`,

  // ===== Недвижимость =====
  realestate:   `<path d="M3 10 12 3l9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-6h6v6"/>`,
  building:     `<rect x="4" y="3" width="16" height="19" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 22v-3h4v3"/>`,
  land:         `<path d="M3 8 12 4l9 4v12l-9-4-9 4z"/><path d="M12 4v8M3 8v12"/>`,
  garage:       `<path d="M3 20V9l9-5 9 5v11"/><path d="M7 20v-7h10v7M7 16h10"/>`,

  // ===== Юридические =====
  court:        `<path d="M12 3v18M7 7h10M5 21h14M9 7v6a3 3 0 0 0 6 0V7M6 21l1-8M18 21l-1-8"/>`,
  criminal:     `<path d="M12 2 2 20h20z"/><path d="M12 9v4M12 17h.01"/>`,
  civil:        `<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h6M9 16h6"/>`,
  fine:         `<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5c0-1 1-1.5 2.5-1.5s2.5.5 2.5 1.5-1 1.5-2.5 1.5-2.5.5-2.5 1.5 1 1.5 2.5 1.5 2.5-.5 2.5-1.5"/>`,
  sanction:     `<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>`,
  bank_claim:   `<path d="M3 20h18M5 20V8l7-5 7 5v12M9 20v-6h6v6M9 11h.01M15 11h.01M12 11h.01"/>`,
  lawyer:       `<circle cx="12" cy="8" r="3"/><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6"/><path d="M8 3l4 3 4-3"/>`,

  // ===== Здоровье =====
  hospital:     `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M12 9v8M8 13h8"/>`,
  doctor:       `<circle cx="12" cy="8" r="3"/><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6"/><path d="M9 3v3M15 3v3M12 3v3"/>`,
  medcard:      `<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>`,
  vaccine:      `<circle cx="12" cy="12" r="9"/><path d="m9 15 6-6M11 9l4 4M14 6l4 4-8 8-4-4z"/>`,
  invalidity:   `<circle cx="12" cy="5" r="2"/><path d="M12 8v6M7 10h10M9 21l3-7 3 7"/>`,

  // ===== Прочее =====
  note:         `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>`,
  file:         `<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M13 2v7h7"/>`,
  image:        `<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>`,
  video:        `<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m22 8-6 4 6 4z"/>`,
  audio:        `<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`,
  archive:      `<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>`,
  announcement: `<path d="m3 11 18-7v16L3 13z"/><path d="M11.6 16.8 10 22l-3-1 1.6-5.2"/>`,
  source:       `<circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/>`,
  trust:        `<path d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6z"/><path d="m9 12 2 2 4-4"/>`
};

export const ENTITIES = [
  // ============ ИДЕНТИФИКАЦИЯ ============
  { id:'person',       name:'ФИО / Человек',     group:'Идентификация',    ph:'Иванов Иван Иванович',   c:'108,140,255' },
  { id:'alias',        name:'Псевдоним / Кличка',group:'Идентификация',    ph:'Кличка',                 c:'230,120,120' },
  { id:'username',     name:'Никнейм / Username',group:'Идентификация',    ph:'@username',              c:'248,140,80'  },
  { id:'photo',        name:'Фото лица',         group:'Идентификация',    ph:'photo.jpg',              c:'236,140,220' },
  { id:'birthday',     name:'Дата рождения',     group:'Идентификация',    ph:'01.01.1990',             c:'180,150,250' },
  { id:'gender',       name:'Пол',               group:'Идентификация',    ph:'М / Ж',                  c:'160,180,240' },
  { id:'nationality',  name:'Гражданство',       group:'Идентификация',    ph:'РФ',                     c:'200,160,240' },
  { id:'marital',      name:'Семейное положение',group:'Идентификация',    ph:'Женат / Не замужем',     c:'240,140,200' },
  { id:'blood',        name:'Группа крови',      group:'Идентификация',    ph:'A+ / O−',                c:'220,90,90'   },
  { id:'height',       name:'Рост / Вес',        group:'Идентификация',    ph:'185 см / 80 кг',         c:'160,200,180' },
  { id:'eye',          name:'Цвет глаз / волос', group:'Идентификация',    ph:'Карие / Тёмные',         c:'180,140,200' },
  { id:'tattoo',       name:'Особые приметы / Тату',group:'Идентификация',ph:'Шрам, тату',             c:'220,140,140' },
  { id:'dna',          name:'ДНК-профиль',       group:'Идентификация',    ph:'STR / SNP',              c:'140,200,200' },
  { id:'iris',         name:'Радужка / Сетчатка',group:'Идентификация',    ph:'Iris scan',              c:'120,180,220' },
  { id:'signature',    name:'Подпись / Почерк',  group:'Идентификация',    ph:'Образец',                c:'200,180,140' },
  { id:'voice',        name:'Голос / Биометрия', group:'Идентификация',    ph:'Запись',                 c:'180,140,220' },

  // ============ БИОГРАФИЯ ============
  { id:'bio',          name:'Биография',         group:'Биография',        ph:'Описание',               c:'160,180,240' },
  { id:'job',          name:'Место работы',      group:'Биография',        ph:'ООО Ромашка',            c:'180,180,220' },
  { id:'education',    name:'Образование',       group:'Биография',        ph:'МГУ, 2010–2015',         c:'150,200,180' },
  { id:'skills',       name:'Навыки',            group:'Биография',        ph:'Навык',                  c:'200,180,140' },
  { id:'hobby',        name:'Хобби / Увлечения', group:'Биография',        ph:'Футбол',                 c:'180,220,160' },
  { id:'award',        name:'Награды',           group:'Биография',        ph:'Орден',                  c:'240,200,120' },
  { id:'publication',  name:'Публикации',        group:'Биография',        ph:'Статья',                 c:'180,200,220' },
  { id:'religion',     name:'Религия',           group:'Биография',        ph:'Православие',            c:'200,180,240' },
  { id:'politics',     name:'Политические взгляды',group:'Биография',      ph:'Партийность',            c:'220,160,200' },

  // ============ КОНТАКТЫ ============
  { id:'phone',        name:'Телефон (мобильный)',group:'Контакты',        ph:'+7 999 123-45-67',       c:'52,200,150'  },
  { id:'phone_land',   name:'Телефон (городской)',group:'Контакты',        ph:'+7 495 123-45-67',       c:'80,200,180'  },
  { id:'email',        name:'Email',             group:'Контакты',         ph:'user@example.com',       c:'240,180,60'  },
  { id:'messenger',    name:'Мессенджер',        group:'Контакты',         ph:'@telegram',              c:'100,200,250' },
  { id:'social_vk',    name:'ВКонтакте',         group:'Контакты',         ph:'vk.com/id123',           c:'70,130,220'  },
  { id:'social_ig',    name:'Instagram',         group:'Контакты',         ph:'@instagram',             c:'230,120,160' },
  { id:'social_fb',    name:'Facebook',          group:'Контакты',         ph:'facebook.com/…',         c:'80,140,220'  },
  { id:'social_x',     name:'X / Twitter',       group:'Контакты',         ph:'@twitter',               c:'200,200,210' },
  { id:'social_li',    name:'LinkedIn',          group:'Контакты',         ph:'linkedin.com/in/…',      c:'90,150,210'  },
  { id:'social_tt',    name:'TikTok',            group:'Контакты',         ph:'@tiktok',                c:'220,220,240' },
  { id:'social_tg',    name:'Telegram',          group:'Контакты',         ph:'@channel',               c:'80,170,220'  },
  { id:'social_dc',    name:'Discord',           group:'Контакты',         ph:'user#0000',              c:'120,140,230' },
  { id:'social_gh',    name:'GitHub',            group:'Контакты',         ph:'github.com/…',           c:'180,180,200' },
  { id:'social_yt',    name:'YouTube',           group:'Контакты',         ph:'youtube.com/@…',         c:'220,80,80'   },
  { id:'social_tw',    name:'Twitch',            group:'Контакты',         ph:'twitch.tv/…',            c:'170,120,240' },
  { id:'website',      name:'Сайт',              group:'Контакты',         ph:'example.com',            c:'140,220,200' },
  { id:'pgp',          name:'PGP-ключ',          group:'Контакты',         ph:'Fingerprint',            c:'180,200,180' },

  // ============ ДОКУМЕНТЫ ============
  { id:'doc_passport', name:'Паспорт РФ',        group:'Документы',        ph:'45 12 345678',           c:'190,220,120' },
  { id:'doc_inn',      name:'ИНН',               group:'Документы',        ph:'771234567890',           c:'200,200,120' },
  { id:'doc_snils',    name:'СНИЛС',             group:'Документы',        ph:'123-456-789 00',         c:'180,210,140' },
  { id:'doc_driver',   name:'Водительское',      group:'Документы',        ph:'99 АА 123456',           c:'200,210,100' },
  { id:'doc_birth',    name:'Св-во о рождении',  group:'Документы',        ph:'I-МЮ 123456',            c:'210,200,130' },
  { id:'doc_death',    name:'Св-во о смерти',    group:'Документы',        ph:'II-МЮ 123456',           c:'170,180,200' },
  { id:'doc_marriage', name:'Св-во о браке',     group:'Документы',        ph:'III-МЮ 123456',          c:'230,180,200' },
  { id:'doc_military', name:'Военный билет',     group:'Документы',        ph:'АН 1234567',             c:'140,170,140' },
  { id:'doc_education',name:'Диплом / Аттестат', group:'Документы',        ph:'Серия 1234',             c:'180,200,160' },
  { id:'doc_medical',  name:'Медполис ОМС/ДМС',  group:'Документы',        ph:'1234 5678 9012 3456',    c:'200,160,180' },
  { id:'doc_license',  name:'Лицензия / Разрешение',group:'Документы',     ph:'№ 1234-АБ',              c:'220,200,140' },
  { id:'doc_contract', name:'Договор / Контракт',group:'Документы',        ph:'№ 1234/2024',            c:'180,190,210' },
  { id:'doc_court',    name:'Судебное решение',  group:'Документы',        ph:'Дело № 2-1234',          c:'200,170,170' },
  { id:'doc_cert',     name:'Сертификат / Справка',group:'Документы',      ph:'№ 5678',                 c:'200,190,150' },

  // ============ ГЕО ============
  { id:'location',     name:'Локация',           group:'Гео',              ph:'Москва, Тверская 1',     c:'235,100,100' },
  { id:'coordinates',  name:'Координаты',        group:'Гео',              ph:'55.7558, 37.6173',       c:'230,120,140' },
  { id:'region',       name:'Регион / Область',  group:'Гео',              ph:'Московская область',     c:'220,140,120' },
  { id:'address',      name:'Адрес',             group:'Гео',              ph:'ул. Ленина, д. 1',       c:'235,120,90'  },
  { id:'postal',       name:'Почтовый индекс',   group:'Гео',              ph:'101000',                 c:'200,150,130' },
  { id:'celltower',    name:'Базовая станция',   group:'Гео',              ph:'ID / LAC / CID',         c:'210,130,160' },
  { id:'route',        name:'Маршрут',           group:'Гео',              ph:'A → B',                  c:'220,160,140' },

  // ============ ОРГАНИЗАЦИИ ============
  { id:'company',      name:'Организация',       group:'Организации',      ph:'ООО «Ромашка»',          c:'150,120,245' },
  { id:'business',     name:'ИП / Юр. лицо',     group:'Организации',      ph:'ИНН 7712345678',         c:'140,140,240' },
  { id:'government',   name:'Гос. орган',        group:'Организации',      ph:'МВД России',             c:'130,150,240' },
  { id:'department',   name:'Отдел',             group:'Организации',      ph:'Отдел кадров',           c:'150,160,235' },
  { id:'position',     name:'Должность',         group:'Организации',      ph:'Ген. директор',          c:'170,150,230' },
  { id:'branch',       name:'Филиал',            group:'Организации',      ph:'Филиал в СПб',           c:'160,140,220' },
  { id:'shareholder',  name:'Учредитель',        group:'Организации',      ph:'ООО «Гамма»',            c:'180,160,210' },
  { id:'nko',          name:'НКО / Фонд',        group:'Организации',      ph:'Благотворительный фонд', c:'170,180,230' },
  { id:'party',        name:'Партия',            group:'Организации',      ph:'Название партии',        c:'190,160,220' },

  // ============ ФИНАНСЫ ============
  { id:'bank',         name:'Банковский счёт',   group:'Финансы',          ph:'40817810…',              c:'110,200,150' },
  { id:'card',         name:'Банковская карта',  group:'Финансы',          ph:'4276 •••• 1234',         c:'230,150,90'  },
  { id:'transaction',  name:'Транзакция',        group:'Финансы',          ph:'TX id / сумма',          c:'200,170,110' },
  { id:'crypto',       name:'Кошелёк (общий)',   group:'Финансы',          ph:'wallet address',         c:'245,180,90'  },
  { id:'crypto_btc',   name:'BTC-кошелёк',       group:'Финансы',          ph:'bc1q…',                  c:'245,180,90'  },
  { id:'crypto_eth',   name:'ETH-кошелёк',       group:'Финансы',          ph:'0x…',                    c:'190,180,230' },
  { id:'exchange',     name:'Биржа',             group:'Финансы',          ph:'Binance / Coinbase',     c:'200,200,120' },
  { id:'subscription', name:'Подписка',          group:'Финансы',          ph:'Сервис / тариф',         c:'210,160,130' },
  { id:'tax',          name:'Налог',             group:'Финансы',          ph:'Вид / сумма',            c:'210,150,140' },
  { id:'receipt',      name:'Чек / Квитанция',   group:'Финансы',          ph:'№ 1234',                 c:'210,180,120' },

  // ============ ТЕХНИЧЕСКИЕ ============
  { id:'ip',           name:'IP-адрес',          group:'Технические',      ph:'192.168.1.1',            c:'230,120,180' },
  { id:'url',          name:'URL',               group:'Технические',      ph:'https://example.com',    c:'220,130,200' },
  { id:'hash',         name:'Хэш файла',         group:'Технические',      ph:'sha256…',                c:'200,140,220' },
  { id:'mac',          name:'MAC-адрес',         group:'Технические',      ph:'00:1A:2B:3C:4D:5E',      c:'180,150,230' },
  { id:'port',         name:'Порт',              group:'Технические',      ph:'8080/tcp',               c:'170,160,220' },
  { id:'device',       name:'Устройство',        group:'Технические',      ph:'iPhone 14 Pro',          c:'160,170,210' },
  { id:'wifi',         name:'Wi-Fi',             group:'Технические',      ph:'SSID / BSSID',           c:'150,200,180' },
  { id:'useragent',    name:'User-Agent',        group:'Технические',      ph:'Mozilla/5.0',            c:'180,170,200' },
  { id:'vpn',          name:'VPN',               group:'Технические',      ph:'Провайдер',              c:'140,170,220' },
  { id:'server',       name:'Сервер',            group:'Технические',      ph:'IP / хостинг',           c:'160,180,200' },
  { id:'cloud',        name:'Облако',            group:'Технические',      ph:'AWS / GCP',              c:'170,190,220' },
  { id:'key',          name:'API-ключ / Токен',  group:'Технические',      ph:'Ключ',                   c:'220,180,140' },
  { id:'cert',         name:'SSL-сертификат',    group:'Технические',      ph:'Serial / CN',            c:'180,200,170' },
  { id:'cookie',       name:'Cookie / Session',  group:'Технические',      ph:'ID сессии',              c:'200,180,180' },

  // ============ СВЯЗЬ ============
  { id:'call',         name:'Звонок (CDR)',      group:'Связь',            ph:'+7 … → +7 …',            c:'150,180,240' },
  { id:'sms',          name:'SMS / MMS',         group:'Связь',            ph:'Текст сообщения',        c:'170,180,220' },
  { id:'email_content',name:'Email (тело/заголовок)',group:'Связь',        ph:'subject@',               c:'190,180,200' },
  { id:'radio',        name:'Радиоперехват',     group:'Связь',            ph:'Частота',                c:'180,170,220' },
  { id:'sdr',          name:'SDR-перехват',      group:'Связь',            ph:'Spectrum',               c:'170,160,230' },
  { id:'satellite',    name:'Спутниковый канал', group:'Связь',            ph:'Starlink / Iridium',     c:'140,180,220' },

  // ============ СОБЫТИЯ ============
  { id:'event',        name:'Событие',           group:'События',          ph:'Свадьба, дата',          c:'250,180,120' },
  { id:'meeting',      name:'Встреча',           group:'События',          ph:'Встреча, дата',          c:'240,190,150' },
  { id:'arrest',       name:'Задержание / Арест',group:'События',          ph:'Дата, место',            c:'220,120,120' },
  { id:'border',       name:'Пересечение границы',group:'События',         ph:'Дата, КПП',              c:'180,200,180' },
  { id:'incident',     name:'Инцидент',          group:'События',          ph:'Описание',               c:'240,160,120' },
  { id:'birthday_ev',  name:'День рождения',     group:'События',          ph:'Дата',                   c:'230,180,220' },

  // ============ СВЯЗИ ============
  { id:'family',       name:'Семья',             group:'Связи',            ph:'ФИО члена семьи',        c:'240,140,160' },
  { id:'spouse',       name:'Супруг(а)',         group:'Связи',            ph:'ФИО',                    c:'240,130,150' },
  { id:'relative',     name:'Родственник',       group:'Связи',            ph:'ФИО',                    c:'235,150,140' },
  { id:'friend',       name:'Друг',              group:'Связи',            ph:'ФИО',                    c:'200,180,120' },
  { id:'colleague',    name:'Коллега',           group:'Связи',            ph:'ФИО',                    c:'170,190,140' },
  { id:'boss',         name:'Начальник',         group:'Связи',            ph:'ФИО',                    c:'190,160,180' },
  { id:'group',        name:'Группа / Сообщество',group:'Связи',           ph:'Название',               c:'180,180,220' },
  { id:'witness',      name:'Свидетель',         group:'Связи',            ph:'ФИО',                    c:'180,200,200' },
  { id:'suspect',      name:'Подозреваемый',     group:'Связи',            ph:'ФИО',                    c:'220,150,150' },

  // ============ ТРАНСПОРТ ============
  { id:'vehicle',      name:'Транспорт',         group:'Транспорт',        ph:'А123БВ 77',              c:'130,150,180' },
  { id:'plate',        name:'Госномер',          group:'Транспорт',        ph:'А123БВ 77',              c:'180,180,180' },
  { id:'vin',          name:'VIN-номер',         group:'Транспорт',        ph:'XTA21099…',              c:'160,170,200' },
  { id:'driverlic',    name:'Вод. удостоверение',group:'Транспорт',        ph:'99 АА 123456',           c:'180,200,180' },
  { id:'insurance',    name:'ОСАГО / КАСКО',     group:'Транспорт',        ph:'Серия XXX № 123456',     c:'170,190,200' },
  { id:'ticket',       name:'Билет',             group:'Транспорт',        ph:'PNR / номер',            c:'200,180,160' },
  { id:'flight',       name:'Авиарейс',          group:'Транспорт',        ph:'SU 1234',                c:'180,190,220' },

  // ============ НЕДВИЖИМОСТЬ ============
  { id:'realestate',   name:'Недвижимость',      group:'Недвижимость',     ph:'Кадастровый номер',      c:'200,180,140' },
  { id:'building',     name:'Здание',            group:'Недвижимость',     ph:'Адрес',                  c:'190,180,160' },
  { id:'land',         name:'Земельный участок', group:'Недвижимость',     ph:'Кадастровый номер',      c:'180,200,140' },
  { id:'garage',       name:'Гараж / Машиноместо',group:'Недвижимость',    ph:'Адрес',                  c:'170,190,150' },

  // ============ ЮРИДИЧЕСКИЕ ============
  { id:'court',        name:'Суд',               group:'Юридические',      ph:'Название суда',          c:'200,170,170' },
  { id:'criminal',     name:'Уголовное дело',    group:'Юридические',      ph:'№ 1-123/2024',           c:'220,140,140' },
  { id:'civil',        name:'Гражданское дело',  group:'Юридические',      ph:'№ 2-1234/2024',          c:'200,160,180' },
  { id:'fine',         name:'Штраф / Пеня',      group:'Юридические',      ph:'Сумма',                  c:'220,180,140' },
  { id:'sanction',     name:'Санкции',           group:'Юридические',      ph:'Список',                 c:'200,140,160' },
  { id:'bank_claim',   name:'Исполнительное',    group:'Юридические',      ph:'№ ФССП',                 c:'190,170,190' },
  { id:'lawyer',       name:'Адвокат',           group:'Юридические',      ph:'ФИО',                    c:'180,190,200' },

  // ============ ЗДОРОВЬЕ ============
  { id:'hospital',     name:'Больница / Клиника',group:'Здоровье',         ph:'Название',               c:'200,140,140' },
  { id:'doctor',       name:'Врач',              group:'Здоровье',         ph:'ФИО',                    c:'180,200,180' },
  { id:'medcard',      name:'Медкарта / Эпикриз',group:'Здоровье',         ph:'№ карты',                c:'200,160,160' },
  { id:'vaccine',      name:'Вакцинация',        group:'Здоровье',         ph:'Дата, препарат',         c:'180,200,140' },
  { id:'invalidity',   name:'Инвалидность',      group:'Здоровье',         ph:'Группа',                 c:'190,180,200' },

  // ============ БИОМЕТРИЯ ============
  { id:'fingerprint',  name:'Отпечаток',         group:'Биометрия',        ph:'ID отпечатка',           c:'120,180,220' },
  { id:'fingerprint_b',name:'Отпечаток (биометрия)',group:'Биометрия',     ph:'Шаблон',                 c:'140,170,220' },

  // ============ ПРОЧЕЕ ============
  { id:'note',         name:'Заметка',           group:'Прочее',           ph:'Любая информация',       c:'210,210,140' },
  { id:'file',         name:'Файл',              group:'Прочее',           ph:'document.pdf',           c:'190,200,150' },
  { id:'image',        name:'Изображение',       group:'Прочее',           ph:'photo.jpg',              c:'230,180,160' },
  { id:'video',        name:'Видео',             group:'Прочее',           ph:'video.mp4',              c:'220,170,150' },
  { id:'audio',        name:'Аудио',             group:'Прочее',           ph:'audio.mp3',              c:'200,190,140' },
  { id:'archive',      name:'Архив',             group:'Прочее',           ph:'archive.zip',            c:'190,190,170' },
  { id:'announcement', name:'Объявление',        group:'Прочее',           ph:'Avito / OLX',            c:'200,200,180' },
  { id:'source',       name:'Источник',          group:'Прочее',           ph:'Ссылка, дата',           c:'180,190,200' },
  { id:'trust',        name:'Степень доверия',   group:'Прочее',           ph:'Высокая / Низкая',       c:'170,200,180' }
];

export const EMAP = Object.fromEntries(ENTITIES.map(e => [e.id, e]));
export const SVGNS = 'http://www.w3.org/2000/svg';
export const clamp = (v,a,b) => Math.min(b, Math.max(a, v));

export function stableBend(id){
  let h = 0;
  for(let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (h & 1) ? 1 : -1;
}

// Группы (порядок отображения в сайдбаре)
export const GROUP_ORDER = [
  'Идентификация',
  'Биография',
  'Контакты',
  'Документы',
  'Гео',
  'Организации',
  'Финансы',
  'Технические',
  'Связь',
  'События',
  'Связи',
  'Транспорт',
  'Недвижимость',
  'Юридические',
  'Здоровье',
  'Биометрия',
  'Прочее'
];

// Подтипы документов
export const DOC_TYPES = [
  { id:'passport',  name:'Паспорт',            icon:'doc_passport'  },
  { id:'snils',     name:'СНИЛС',              icon:'doc_snils'     },
  { id:'inn',       name:'ИНН',                icon:'doc_inn'       },
  { id:'driver',    name:'Водительское',       icon:'doc_driver'    },
  { id:'birth',     name:'Св-во о рождении',   icon:'doc_birth'     },
  { id:'death',     name:'Св-во о смерти',     icon:'doc_death'     },
  { id:'marriage',  name:'Св-во о браке',      icon:'doc_marriage'  },
  { id:'military',  name:'Военный билет',      icon:'doc_military'  },
  { id:'education', name:'Диплом',             icon:'doc_education' },
  { id:'medical',   name:'Мед. справка',       icon:'doc_medical'   }
];