import type { MetadataRoute } from 'next';
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.SITE_URL || 'http://localhost:3100';
  return ['', '/pricing', '/faq', '/legal', '/demo'].map((p) => ({ url: base + p, changeFrequency: 'weekly', priority: p === '' ? 1 : 0.6 }));
}
