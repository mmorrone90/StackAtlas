import React from "react";
import {
  siAlgolia,
  siAnthropic,
  siBrevo,
  siClerk,
  siCloudflare,
  siCursor,
  siDatadog,
  siDigitalocean,
  siDocker,
  siElevenlabs,
  siGithub,
  siGodaddy,
  siIcloud,
  siLinear,
  siMailgun,
  siMapbox,
  siMistralai,
  siMongodb,
  siNamecheap,
  siNeon,
  siNetlify,
  siNotion,
  siOpenrouter,
  siPaddle,
  siPlanetscale,
  siPosthog,
  siProton,
  siRailway,
  siRender,
  siReplicate,
  siReplit,
  siResend,
  siSentry,
  siShopify,
  siStripe,
  siUpstash,
  siVercel,
} from "simple-icons";

const fallbackColors = ["#08604c", "#7962ae", "#c46b42", "#386a9d", "#ae5271"];

const simpleIcons = {
  Algolia: [siAlgolia, "#003DFF"],
  Anthropic: [siAnthropic, "#191919"],
  Brevo: [siBrevo, "#0B996E"],
  Clerk: [siClerk, "#6C47FF"],
  Cloudflare: [siCloudflare, "#F38020"],
  Cursor: [siCursor, "#17241f"],
  Datadog: [siDatadog, "#632CA6"],
  DigitalOcean: [siDigitalocean, "#0080FF"],
  Docker: [siDocker, "#2496ED"],
  ElevenLabs: [siElevenlabs, "#17241f"],
  GitHub: [siGithub, "#181717"],
  GoDaddy: [siGodaddy, "#00A4A6"],
  iCloud: [siIcloud, "#3693F3"],
  Linear: [siLinear, "#5E6AD2"],
  Mailgun: [siMailgun, "#F06B66"],
  Mapbox: [siMapbox, "#17241f"],
  Mistral: [siMistralai, "#FA520F"],
  MongoDB: [siMongodb, "#47A248"],
  Namecheap: [siNamecheap, "#DE3723"],
  Neon: [siNeon, "#00A876"],
  Netlify: [siNetlify, "#00AD9F"],
  Notion: [siNotion, "#17241f"],
  OpenRouter: [siOpenrouter, "#64748B"],
  Paddle: [siPaddle, "#D99B00"],
  PlanetScale: [siPlanetscale, "#17241f"],
  PostHog: [siPosthog, "#1D4AFF"],
  Proton: [siProton, "#6D4AFF"],
  Railway: [siRailway, "#13111C"],
  Render: [siRender, "#17241f"],
  Replicate: [siReplicate, "#17241f"],
  Replit: [siReplit, "#F26207"],
  Resend: [siResend, "#17241f"],
  Sentry: [siSentry, "#362D59"],
  Shopify: [siShopify, "#5E8E3E"],
  Stripe: [siStripe, "#635BFF"],
  Upstash: [siUpstash, "#00B67F"],
  Vercel: [siVercel, "#17241f"],
};

const zohoMark = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="6.5" width="5.2" height="5.2" rx="1" fill="#E42527" transform="rotate(-12 4.6 9.1)" />
    <rect x="7.4" y="9.2" width="5.2" height="5.2" rx="1" fill="#089949" transform="rotate(8 10 11.8)" />
    <rect x="12.2" y="6.5" width="5.2" height="5.2" rx="1" fill="#226DB4" transform="rotate(-10 14.8 9.1)" />
    <rect x="16.8" y="10.2" width="5.2" height="5.2" rx="1" fill="#F9B21D" transform="rotate(10 19.4 12.8)" />
    <path d="M3.6 10.6h2.2l-2.1 2.2h2.2M8.7 11.8a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0M13.6 7.5v3.2m2.2-3.2v3.2m-2.2-1.6h2.2M18.2 12.8a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0" fill="none" stroke="#fff" strokeWidth="0.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const customIcons = {
  Google: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.96H1.27v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.27a12 12 0 0 0 0 10.78l4.01-3.1z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  ),
  Gmail: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M2 6.5V19a1.5 1.5 0 0 0 1.5 1.5H6V11.2l6 4.5 6-4.5v9.3h2.5A1.5 1.5 0 0 0 22 19V6.5l-10 7.5L2 6.5z" />
      <path fill="#34A853" d="M18 20.5h2.5A1.5 1.5 0 0 0 22 19V7.5l-4 3v10z" />
      <path fill="#FBBC05" d="M18 10.5l4-3V5.8A2.3 2.3 0 0 0 18.3 4L12 8.75 18 10.5z" />
      <path fill="#EA4335" d="M6 10.5l6 4.5 6-4.5V5.95L12 10.45 6 5.95v4.55z" />
      <path fill="#C5221F" d="M2 7.5V5.8A2.3 2.3 0 0 1 5.7 4L12 8.75 6 10.5l-4-3z" />
    </svg>
  ),
  Zoho: zohoMark,
  "Zoho Europe": zohoMark,
  "Zoho Mail Europe": zohoMark,
  Microsoft: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="9.2" height="9.2" fill="#F25022" />
      <rect x="12.8" y="2" width="9.2" height="9.2" fill="#7FBA00" />
      <rect x="2" y="12.8" width="9.2" height="9.2" fill="#00A4EF" />
      <rect x="12.8" y="12.8" width="9.2" height="9.2" fill="#FFB900" />
    </svg>
  ),
  Figma: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#F24E1E" d="M8.5 2H12v6.67H8.5a3.33 3.33 0 1 1 0-6.67z" />
      <path fill="#FF7262" d="M12 2h3.5a3.33 3.33 0 1 1 0 6.67H12V2z" />
      <path fill="#A259FF" d="M8.5 8.67H12v6.66H8.5a3.33 3.33 0 1 1 0-6.66z" />
      <circle cx="15.33" cy="12" r="3.33" fill="#1ABCFE" />
      <path fill="#0ACF83" d="M8.5 15.33H12v3.34a3.33 3.33 0 1 1-3.5-3.34z" />
    </svg>
  ),
  "Google Cloud": (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M15.6 8.3l2.6-2.6.2-1.1A8.5 8.5 0 0 0 5.3 9.7l1-.1 3-.5.2-.3A4.7 4.7 0 0 1 15.6 8.3z" />
      <path fill="#4285F4" d="M19.8 10.6a8.5 8.5 0 0 0-1.4-4.9l-2.7 2.7a4.7 4.7 0 0 1 1.7 3.7v.5a2.4 2.4 0 1 1 0 4.8h-4.7l-.5.5v2.8l.5.5h4.7a6.2 6.2 0 0 0 2.4-11.6z" />
      <path fill="#34A853" d="M7.5 21.2h4.7v-3.8H7.5a2.4 2.4 0 0 1-1-.2l-.7.2-1.9 1.9-.2.7a6.2 6.2 0 0 0 3.8 1.2z" />
      <path fill="#FBBC05" d="M7.5 8.9a6.2 6.2 0 0 0-3.8 11.1l2.8-2.8a2.4 2.4 0 1 1 3.1-3.1l2.8-2.8A6.2 6.2 0 0 0 7.5 8.9z" />
    </svg>
  ),
  Firebase: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#FFA000" d="M4.5 18.2 7.2 2.4c.1-.6.9-.8 1.2-.2l2.9 5.5-6.8 10.5z" />
      <path fill="#F57F17" d="M4.5 18.2 14.2 8.7l-2.9-5.5L4.5 18.2z" />
      <path fill="#FFCA28" d="M4.5 18.2 17.1 5.9c.5-.5 1.3-.2 1.4.5l1.8 11.8L12.6 22.4a1.2 1.2 0 0 1-1.2 0L4.5 18.2z" />
    </svg>
  ),
  Gemini: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="sa-gemini" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4E82EE" />
          <stop offset="55%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        fill="url(#sa-gemini)"
        d="M12 1.5c.3 5.9 4.6 10.2 10.5 10.5-5.9.3-10.2 4.6-10.5 10.5-.3-5.9-4.6-10.2-10.5-10.5C7.4 11.7 11.7 7.4 12 1.5z"
      />
    </svg>
  ),
  Supabase: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#249361" d="M13.5 21.8c-.6.8-1.8.3-1.8-.6V13.8h8.1c1.1 0 1.7 1.3 1 2.2l-7.3 5.8z" />
      <path fill="#3ECF8E" d="M10.5 2.2c.6-.8 1.8-.3 1.8.6v7.4H4.2c-1.1 0-1.7-1.3-1-2.2l7.3-5.8z" />
    </svg>
  ),
  "Hugging Face": (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#FFD21E" />
      <circle cx="8.6" cy="9.8" r="1.25" fill="#18342D" />
      <circle cx="15.4" cy="9.8" r="1.25" fill="#18342D" />
      <path d="M7.6 13.4c.9 2.2 2.5 3.3 4.4 3.3s3.5-1.1 4.4-3.3" fill="none" stroke="#18342D" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M5.2 14.8c-.8-1.2-.2-2.7 1-2.5m12.6 2.5c.8-1.2.2-2.7-1-2.5" fill="none" stroke="#18342D" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  ),
  OpenAI: (
    <svg viewBox="-15 -15 30 30" aria-hidden="true">
      {[0, 60, 120, 180, 240, 300].map((x) => (
        <path
          key={x}
          transform={"rotate(" + x + ")"}
          d="M-5 3V-7a6 6 0 0 1 11-3L9-5"
          fill="none"
          stroke="#17241f"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      ))}
    </svg>
  ),
  AWS: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 14.5c4.6 3.5 11.4 3.5 16.5-.2" fill="none" stroke="#FF9900" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M18.2 13.3l2.6.3-1 2.5" fill="none" stroke="#FF9900" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <text x="12" y="11.5" textAnchor="middle" fill="#232F3E" fontSize="8.2" fontWeight="800" fontFamily="system-ui, sans-serif">aws</text>
    </svg>
  ),
  Twilio: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="#F22F46" strokeWidth="2.6" />
      <circle cx="9.2" cy="9.2" r="1.8" fill="#F22F46" />
      <circle cx="14.8" cy="9.2" r="1.8" fill="#F22F46" />
      <circle cx="9.2" cy="14.8" r="1.8" fill="#F22F46" />
      <circle cx="14.8" cy="14.8" r="1.8" fill="#F22F46" />
    </svg>
  ),
  SendGrid: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="9" width="6" height="6" fill="#99E1F4" />
      <rect x="3" y="15" width="6" height="6" fill="#1A82E2" />
      <rect x="9" y="9" width="6" height="6" fill="#1A82E2" />
      <rect x="9" y="15" width="6" height="6" fill="#99E1F4" />
      <rect x="9" y="3" width="6" height="6" fill="#99E1F4" />
      <rect x="15" y="3" width="6" height="6" fill="#1A82E2" />
      <rect x="15" y="9" width="6" height="6" fill="#00B2E3" />
    </svg>
  ),
  Groq: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#F55036" />
      <path d="M12 7a5 5 0 1 0 5 5v-1h-4" fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Pinecone: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l6.5 5.2L15 21H9L5.5 8.2 12 3z" fill="none" stroke="#0B3B3C" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M7.5 11.5L12 14l4.5-2.5M8.5 15.8L12 18l3.5-2.2M12 3v18" fill="none" stroke="#00A6A6" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
  Lovable: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="sa-lovable" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF7A18" />
          <stop offset="50%" stopColor="#FF3D77" />
          <stop offset="100%" stopColor="#6C5CE7" />
        </linearGradient>
      </defs>
      <path fill="url(#sa-lovable)" d="M12 20.6C7 17 3 13.7 3 9.2A4.8 4.8 0 0 1 12 6.8a4.8 4.8 0 0 1 9 2.4c0 4.5-4 7.8-9 11.4z" />
    </svg>
  ),
  Canva: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="sa-canva" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00C4CC" />
          <stop offset="100%" stopColor="#7D2AE8" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10.2" fill="url(#sa-canva)" />
      <text x="12" y="15.5" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="700" fontStyle="italic" fontFamily="Georgia, serif">C</text>
    </svg>
  ),
  Heroku: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="2" width="18" height="20" rx="3" fill="#430098" />
      <path d="M8 17.5V6.5h2v4.6c2.5-1 5.6-1.2 5.6 1.5v4.9h-2v-4.2c0-1.1-1.7-1.1-3.6-.3v4.5H8zM14 6.5h2L14.5 9h-1.6L14 6.5z" fill="#fff" />
    </svg>
  ),
  Yahoo: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#6001D2" />
      <text x="12" y="16" textAnchor="middle" fill="#fff" fontSize="12.5" fontWeight="800" fontFamily="system-ui, sans-serif">y!</text>
    </svg>
  ),
  Fastmail: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="4.5" width="20" height="15" rx="2.5" fill="#1E4DB7" />
      <path d="M3.2 6.5l8.8 6.4 8.8-6.4" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 12.9l8.8 5.2" fill="none" stroke="#F6C343" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  AOL: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#18181B" />
      <text x="12" y="15.2" textAnchor="middle" fill="#fff" fontSize="8.6" fontWeight="800" fontFamily="system-ui, sans-serif">Aol.</text>
    </svg>
  ),
};

export const supportedLogoNames = [
  ...new Set([...Object.keys(customIcons), ...Object.keys(simpleIcons)]),
];

export function hasBrandLogo(name) {
  return (
    Object.hasOwn(customIcons, name) || Object.hasOwn(simpleIcons, name)
  );
}

export function Logo({ name = "", plain = false }) {
  let glyph;
  if (Object.hasOwn(customIcons, name)) {
    glyph = customIcons[name];
  } else if (Object.hasOwn(simpleIcons, name)) {
    const [icon, color] = simpleIcons[name];
    glyph = (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={icon.path} fill={color} />
      </svg>
    );
  } else {
    glyph = (
      <b style={{ color: fallbackColors[name.length % fallbackColors.length] }}>
        {name[0] || "?"}
      </b>
    );
  }
  return (
    <span className={"logo" + (plain ? " plain" : "")} aria-hidden="true">
      {glyph}
    </span>
  );
}
