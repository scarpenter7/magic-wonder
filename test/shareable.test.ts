import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// The artifact host reviews the page before it can be shared outside the organization, and accepts only JPEG, PNG,
// GIF and WebP pictures (MP4 or WebM video, MP3 or WAV audio). An AVIF picture made the review fail.
describe('the published page passes the sharing review', () => {
  it('embeds pictures only as JPEG, PNG, GIF, WebP or SVG drawings', () => {
    const html = readFileSync('dist/index.html', 'utf8');
    const kinds = new Set([...html.matchAll(/data:(image\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+|audio\/[a-z0-9.+-]+)/g)].map((m) => m[1]));
    for (const k of kinds) expect(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']).toContain(k);
    expect(html).not.toContain('image/avif');
  });
});
