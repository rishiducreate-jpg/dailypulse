import Parser from 'rss-parser';
import { createClient } from '@supabase/supabase-js';

const SOURCES = [
  { name: 'Global Voices (CC BY 3.0)', url: 'https://globalvoices.org/feed/' },
  { name: 'NASA', url: 'https://www.nasa.gov/feed/' }
];

const key = process.env.SUPABASE_SECRET_KEY;
if (!key) throw new Error('SUPABASE_SECRET_KEY secret is missing');
const db = createClient('https://jtxsujkrvuazqgdrnefd.supabase.co', key);
const parser = new Parser({ customFields: { item: [['content:encoded', 'encoded'], ['media:content', 'media'], ['media:thumbnail', 'thumb']] } });

const image = i =>
  i.media?.$?.url || i.thumb?.$?.url ||
  (i.enclosure?.type?.startsWith('image') && i.enclosure.url) ||
  (i.encoded || i.content || '').match(/<img[^>]+src="(https:[^"]+)"/)?.[1];

let added = 0, failed = 0;
for (const source of SOURCES) {
  try {
    const feed = await parser.parseURL(source.url);
    for (const item of feed.items.slice(0, 8)) {
      const image_url = image(item);
      if (!item.link || !item.title || !image_url) continue;

      const found = await db.from('news').select('id').eq('link', item.link).limit(1);
      if (found.error) throw found.error;
      if (found.data.length) continue;

      let text = (item.contentSnippet || '').replace(/\s+/g, ' ').trim();
      if (text.length > 250) text = text.slice(0, 250) + '…';
      const by = item.creator ? ` | By ${item.creator}` : '';

      const { error } = await db.from('news').insert({
        title: item.title.trim(),
        body: `Source: ${source.name}${by}\n${text}`,
        image_url,
        link: item.link
      });
      if (error) throw error;
      added++;
    }
  } catch (e) {
    failed++;
    console.error(source.name, e.message);
  }
}
console.log(`Added ${added} stories`);
if (failed) process.exit(1);
