import { readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadServer, startApi } from './helpers.js';

/**
 * The API as a caller sees it: status codes, JSON shape, and the two promises the
 * privacy section makes — uploads do not outlive the request, and logs say nothing
 * about the photograph.
 */

describe('server api', () => {
  let srv;
  let api;
  let pngBytes;

  beforeAll(async () => {
    srv = await loadServer();
    pngBytes = await sharp({
      create: { width: 120, height: 90, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } },
    })
      .png()
      .toBuffer();
    api = await startApi(srv.createApp);
  });

  afterAll(async () => {
    api.server.close();
    await srv.dispose();
  });

  function imageForm(name = 'portrait.png') {
    const form = new FormData();
    form.append('files', new Blob([pngBytes], { type: 'image/png' }), name);
    return form;
  }

  it('answers health with its ceilings and no filesystem details', async () => {
    const res = await api.request('/api/health');
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.limits.maxBytesPerFile).toBe(srv.config.LIMITS.maxBytesPerFile);
    expect(body.print.defaultDpi).toBe(300);

    const raw = JSON.stringify(body);
    expect(raw).not.toContain(srv.dir);
    expect(raw).not.toContain('photoprint-processed');
  });

  it('reports unknown routes in the same error shape', async () => {
    const res = await api.request('/api/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'not_found', message: 'No such endpoint.' } });
  });

  it('inspects a real upload and keeps no trace of it', async () => {
    const res = await api.request('/api/images/inspect', { method: 'POST', body: imageForm() });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.checked).toBe(1);
    expect(body.results[0]).toMatchObject({ index: 0, valid: true, mime: 'image/png', widthPx: 120, heightPx: 90 });

    expect(await readdir(srv.dir)).toEqual([]);
  });

  it('never echoes a client filename back or into a log line', async () => {
    const logs = [];
    const original = console.log;
    console.log = (...args) => logs.push(args.join(' '));

    try {
      const hostile = '../../../../windows/temp/passport.png';
      const res = await api.request('/api/images/inspect', { method: 'POST', body: imageForm(hostile) });
      const text = await res.text();

      expect(res.status).toBe(200);
      expect(text).not.toContain('passport.png');
      expect(text).not.toContain('..');
      expect(text).not.toContain(srv.dir);
    } finally {
      console.log = original;
    }

    expect(logs.join('\n')).not.toContain('passport.png');
    expect(logs.join('\n')).not.toContain(srv.dir);
    expect(logs.join('\n')).not.toContain(pngBytes.toString('base64').slice(0, 32));
  });

  it('rejects an empty upload with a usable message', async () => {
    const form = new FormData();
    form.append('note', 'no images here');
    const res = await api.request('/api/images/inspect', { method: 'POST', body: form });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'validation_failed' } });
  });

  it('publishes a processed file, serves it, and forgets it on request', async () => {
    const res = await api.request('/api/images/process', { method: 'POST', body: imageForm() });
    expect(res.status).toBe(200);

    const [result] = (await res.json()).results;
    expect(result).toMatchObject({ mime: 'image/png', widthPx: 120, heightPx: 90, hasAlpha: true });

    const fetched = await api.request(`/api/scratch/${result.name}`);
    expect(fetched.status).toBe(200);
    expect(fetched.headers.get('cache-control')).toBe('no-store');
    expect(fetched.headers.get('content-type')).toBe('image/png');
    expect((await fetched.arrayBuffer()).byteLength).toBe(result.bytes);

    expect((await readdir(srv.dir)).filter((name) => name.startsWith('up-'))).toEqual([]);

    const removed = await api.request(`/api/scratch/${result.name}`, { method: 'DELETE' });
    expect(removed.status).toBe(204);
    expect((await api.request(`/api/scratch/${result.name}`)).status).toBe(404);
    expect(await readdir(srv.dir)).toEqual([]);
  });

  it('refuses a scratch reference that is not one it issued', async () => {
    const attempts = [
      '..%2F..%2Fconfig.js',
      '%2e%2e%2f%2e%2e%2fsecrets.json',
      'config.js',
      'img-abc.png',
      'img-abc1234567890ab-definitelynotvalid.png',
      `${encodeURIComponent(srv.dir)}%2Fconfig.js`,
    ];

    for (const attempt of attempts) {
      // eslint-disable-next-line no-await-in-loop
      const res = await api.request(`/api/scratch/${attempt}`);
      expect(res.status, attempt).toBe(400);
      // eslint-disable-next-line no-await-in-loop
      expect((await res.json()).error.code, attempt).toBe('path_rejected');
    }

    // Express folds a plain `..` away before routing, so it must fail without ever
    // being resolved against the scratch directory.
    const upward = await api.request('/api/scratch/..');
    expect(upward.status).toBe(404);
    const text = await upward.text();
    expect(text).not.toContain(srv.dir);
  });

  it('limits how often one address may ask for decoding', async () => {
    const fresh = await startApi(srv.createApp);
    const statusCodes = [];
    try {
      for (let i = 0; i < srv.config.RATE_LIMITS.validate.limit + 1; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        const res = await fresh.request('/api/images/inspect', { method: 'POST', body: new FormData() });
        statusCodes.push(res.status);
      }
    } finally {
      fresh.server.close();
    }

    expect(statusCodes.slice(0, -1).every((status) => status === 400)).toBe(true);
    expect(statusCodes.at(-1)).toBe(429);
  });
});
