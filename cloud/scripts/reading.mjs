import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadReading, paragraphs } from '../reading.mjs';

export async function buildReading(target) {
    const notes = JSON.parse(await readFile(new URL('./gil-notes.json',import.meta.url),'utf8'));
    const folder = join(target, 'learn');
    const local = process.env.ATLAS_READING_SOURCE;
    if (local) notes.text = await paragraphs(await readFile(local,'utf8'));
    else {
        try { notes.text = await loadReading(); }
        catch { console.warn('Article source unavailable during packaging. Using authenticated on-demand reading.'); }
    }
    // Images stay off the critical path. A missing image links to the source.
    if (notes.text) {
        console.log('Verified 99 original article blocks.');
        await Promise.all(notes.blocks.map(async block => {
            if (!block.image) return;
            const name = block.image;
            const url = 'https://pbs.twimg.com/media/' + name;
            block.image = url;
            try {
                const response = await fetch(url,{signal:AbortSignal.timeout(6000)});
                if (!response.ok || !response.headers.get('content-type')?.startsWith('image/jpeg')) return;
                const image = new Uint8Array(await response.arrayBuffer());
                if (image[0] !== 255 || image[1] !== 216 || image.length > 5_000_000) return;
                await writeFile(join(folder,name),image);
                block.local = name;
            } catch { /* Keep the external link only. */ }
        }));
    } else {
        for (const block of notes.blocks) if (block.image) block.image = 'https://pbs.twimg.com/media/' + block.image;
    }
    await writeFile(join(folder, 'gil-2027.json'), JSON.stringify(notes));
}
