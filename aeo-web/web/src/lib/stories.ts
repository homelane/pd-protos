// A customer story's photos, from src/assets/stories/<story>/ (resized at build).
const photos = import.meta.glob<{ default: ImageMetadata }>('../assets/stories/**/*.{png,jpg,jpeg,webp}', { eager: true });

export function storyImage(story: string, file: string): ImageMetadata {
  const hit = Object.entries(photos).find(([k]) => k.endsWith(`/stories/${story}/${file}`));
  if (!hit) throw new Error(`No photo ${file} for story ${story} in src/assets/stories/${story}/`);
  return hit[1].default;
}

export const TIER_NAME = { essential: 'Essential', comfort: 'Comfort', luxury: 'Luxury' } as const;
