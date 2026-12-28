const RELEASES = {
  '/downloads/cloudclip-macos.dmg': {
    chunks: [
      'releases/1.0.0/dmg.part.00',
      'releases/1.0.0/dmg.part.01',
      'releases/1.0.0/dmg.part.02',
    ],
    size: 120631265,
    etag: '"sha256-26d89eeffbbc0ca793aa4d3a1829b5a300a07b0ef3a572e60750b6433515765a"',
    filename: 'CloudClip-1.0.0-arm64.dmg',
    contentType: 'application/x-apple-diskimage',
  },
} as const;

const APP_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; manifest-src 'self'; connect-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";

function securityHeaders(response: Response) {
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', APP_CSP);
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function download(request: Request, env: Env, release: (typeof RELEASES)[keyof typeof RELEASES]) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (request.headers.get('If-None-Match') === release.etag) return new Response(null, { status: 304 });
  const headers = new Headers();
  headers.set('Content-Type', release.contentType);
  headers.set('Content-Disposition', `attachment; filename="${release.filename}"`);
  headers.set('Cache-Control', 'public, max-age=3600');
  headers.set('ETag', release.etag);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Length', String(release.size));
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });

  let chunkIndex = 0;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (true) {
          if (!reader) {
            if (chunkIndex >= release.chunks.length) { controller.close(); return; }
            const object = await env.RELEASES.get(release.chunks[chunkIndex]);
            if (!object) throw new Error(`Missing release chunk ${chunkIndex}`);
            reader = object.body.getReader();
          }
          const result = await reader.read();
          if (result.done) { reader = null; chunkIndex += 1; continue; }
          controller.enqueue(result.value);
          return;
        }
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel(reason) { await reader?.cancel(reason); },
  });
  return new Response(body, { status: 200, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === 'www.cclip.cc') {
      url.hostname = 'cclip.cc';
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 308);
    }
    const release = RELEASES[url.pathname as keyof typeof RELEASES];
    if (release) return download(request, env, release);
    if (url.pathname === '/s' || url.pathname.startsWith('/s/')) {
      const upstream = new URL(url.pathname + url.search, 'https://api-us.cclip.cc');
      return fetch(new Request(upstream, request));
    }
    if (/^\/t\/[A-Z0-9]{4}\/?$/i.test(url.pathname)) {
      return Response.redirect(`https://us.cclip.cc${url.pathname}${url.search}`, 302);
    }
    return securityHeaders(await env.ASSETS.fetch(request));
  },
} satisfies ExportedHandler<Env>;
