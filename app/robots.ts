import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: ['/', '/pricing', '/faq', '/legal', '/demo'], disallow: ['/portal', '/member', '/admin', '/api'] }] };
}
