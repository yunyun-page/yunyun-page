import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const BUILD_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const buildVersionIntegration = {
  name: 'build-version',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      await writeFile(
        new URL('version.json', dir),
        JSON.stringify({ version: BUILD_ID, builtAt: new Date().toISOString() }) + '\n',
        'utf8',
      );
    },
  },
};

// A6: AI 에이전트 발견성 표준(llms.txt) — 빌드 타임에 dist/llms.txt를 생성한다.
// 사이트 구조·공개 API·서비스 목록을 에이전트가 기계적으로 파악할 수 있게 한다.
async function buildLlmsTxt() {
  const { SITE } = await import('./src/config/site.ts').catch(() => ({ SITE: null }));
  const hubUrl = SITE?.url ?? 'https://yunyun.page';
  const lines = [
    '# YunYun (윤윤) — Official Service Hub',
    '',
    `> YunYun operates web services under *.yunyun.page. This hub aggregates every service with automatic Cloudflare DNS discovery, refreshed hourly.`,
    '',
    '## Public endpoints',
    '',
    `- GET [${hubUrl}/projects.json](${hubUrl}/projects.json): Full service directory payload (schemaVersion, updatedAt, projects[]). CORS enabled, cache 5 min + stale-while-revalidate 1 day.`,
    `- GET [${hubUrl}/version.json](${hubUrl}/version.json): Deployed build id and timestamp (no-store).`,
    `- GET [${hubUrl}/health](${hubUrl}/health): Worker and KV health JSON.`,
    '',
    '## Pages',
    '',
    `- [${hubUrl}/](${hubUrl}/): Service directory hub (KO/EN toggle, category filter, search).`,
    `- [${hubUrl}/privacy](${hubUrl}/privacy): Privacy policy.`,
    `- [${hubUrl}/terms](${hubUrl}/terms): Terms of service.`,
    '',
    '## Services',
    '',
  ];
  try {
    const { readFile } = await import('node:fs/promises');
    const payloadPath = new URL('./src/data/projects.generated.json', import.meta.url);
    const payload = JSON.parse(await readFile(payloadPath, 'utf8'));
    for (const project of payload.projects ?? []) {
      const name = project.name?.ko || project.name?.en || project.id;
      const en = project.name?.en && project.name?.en !== name ? ` (${project.name.en})` : '';
      const desc = project.descriptionEn || project.description || '';
      lines.push(`- [${name}${en}](${project.url}): ${desc}`);
    }
  } catch {
    lines.push('(service payload unavailable at build time)');
  }
  return lines.join('\n') + '\n';
}

const llmsTxtIntegration = {
  name: 'llms-txt',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      await writeFile(new URL('llms.txt', dir), await buildLlmsTxt(), 'utf8');
    },
  },
};

// 빌드된 HTML의 인라인 <script> 내용 해시를 CSP script-src에 주입한다.
// _headers의 __INLINE_SCRIPT_HASHES__ 플레이스홀더를 실제 sha256 해시 목록으로 교체.
async function collectHtmlFiles(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const child = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) files.push(...(await collectHtmlFiles(child)));
    else if (entry.name.endsWith('.html')) files.push(child);
  }
  return files;
}

const cspHashIntegration = {
  name: 'csp-inline-script-hashes',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const htmlFiles = await collectHtmlFiles(dir);
      const hashes = new Set();
      for (const file of htmlFiles) {
        const html = await readFile(file, 'utf8');
        for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
          const digest = createHash('sha256').update(match[1], 'utf8').digest('base64');
          hashes.add(`'sha256-${digest}'`);
        }
      }
      const headersPath = new URL('_headers', dir);
      const headers = await readFile(headersPath, 'utf8');
      const joined = hashes.size > 0 ? [...hashes].sort().join(' ') : `'unsafe-inline'`;
      await writeFile(headersPath, headers.replaceAll('__INLINE_SCRIPT_HASHES__', joined), 'utf8');
    },
  },
};

export default defineConfig({
  site: 'https://yunyun.page',
  output: 'static',
  build: {
    sourcemap: false,
  },
  integrations: [sitemap(), buildVersionIntegration, llmsTxtIntegration, cspHashIntegration],
  vite: {
    plugins: [tailwindcss()],
    define: {
      'import.meta.env.PUBLIC_BUILD_ID': JSON.stringify(BUILD_ID),
    },
  },
});
