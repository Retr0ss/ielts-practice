// Only read the two public copies of this specific article. The annotations
// are positional, so never align them against modified text or embed HTML.
const expected = '4fedd20888e9b250ff69f590652e3cf662c0fc31524ae1d77206c9310fe2741d';
const sources = [
    'https://api.fxtwitter.com/eladgil/status/2133665154470683001',
    'https://blog.eladgil.com/feed'
];

export async function paragraphs(source) {
    let lines;
    if (source.trimStart().startsWith('{')) {
        lines = JSON.parse(source).tweet.article.content.blocks
            .filter(block => block.type !== 'atomic').map(block => block.text);
    } else {
        const post = source.split('<item>').find(item => item.includes('<link>https://blog.eladgil.com/p/ai-10x-in-2027</link>'));
        const content = post?.split('<content:encoded>')[1]?.split('</content:encoded>')[0] || '';
        lines = Array.from(content.matchAll(/<(?:p|h2)\b[^>]*>(.+?)<\/(?:p|h2)>/gs), m =>
            m[1].replace(/<[^>]*>/g, '').replace(/^\\?\*/, '').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&amp;/g, '&')
        ).slice(0,99);
    }
    lines = lines.map(s => s.trim().replace(/ +/g, ' '));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(lines)));
    const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
    if (actual !== expected) throw new Error('Article does not match the annotated edition');
    return lines;
}

export async function loadReading() {
    for (const url of sources) {
        try {
            const response = await fetch(url, {signal:AbortSignal.timeout(7500)});
            if (response.ok) return await paragraphs(await response.text());
        } catch { /* A changed or unavailable edition must not invalidate the other source. */ }
    }
    throw new Error('No matching copy of the article is available');
}
