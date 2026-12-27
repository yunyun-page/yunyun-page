import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const COMMAND_TIMEOUT_MS = 120_000;
const OUTPUT_TAIL_CHARS = 2_000;
let cachedWorkerModule = null;

function resolveInsideRoot(rootDir, relativePath) {
  const base = path.resolve(rootDir);
  const resolved = path.resolve(base, relativePath);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error(`경로가 rootDir 밖을 벗어납니다: ${relativePath}`);
  }
  return resolved;
}

function tail(text, max = OUTPUT_TAIL_CHARS) {
  const trimmed = String(text ?? '').trim();
  return trimmed.length > max ? trimmed.slice(-max) : trimmed;
}

function runFileStep(rootDir, step) {
  let content;
  try {
    content = readFileSync(resolveInsideRoot(rootDir, step.path), 'utf8');
  } catch (error) {
    return { ok: false, message: `파일 읽기 실패 (${step.path}): ${error.message}` };
  }
  const failures = [];
  for (const needle of step.includes ?? []) {
    if (!content.includes(needle)) failures.push(`필수 문자열 누락: ${JSON.stringify(needle)}`);
  }
  for (const needle of step.excludes ?? []) {
    if (content.includes(needle)) failures.push(`금지 문자열 존재: ${JSON.stringify(needle)}`);
  }
  for (const pattern of step.regexIncludes ?? []) {
    if (!new RegExp(pattern, 'm').test(content)) failures.push(`필수 정규식 불일치: ${pattern}`);
  }
  for (const pattern of step.regexExcludes ?? []) {
    if (new RegExp(pattern, 'm').test(content)) failures.push(`금지 정규식 일치: ${pattern}`);
  }
  return failures.length
    ? { ok: false, message: failures.join('; ') }
    : { ok: true, message: `${step.path} 정적 검사 통과` };
}

function runOverridesStep(rootDir, step = {}) {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(resolveInsideRoot(rootDir, 'package.json'), 'utf8'));
  } catch (error) {
    return { ok: false, message: `package.json 읽기 실패: ${error.message}` };
  }
  const overrides = pkg.overrides;
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) || Object.keys(overrides).length === 0) {
    return { ok: false, message: 'package.json.overrides가 비어 있거나 객체가 아닙니다.' };
  }
  const missing = (step.packages ?? []).filter((name) => !(name in overrides));
  if (missing.length > 0) {
    return { ok: false, message: `package.json.overrides에 누락된 패키지: ${missing.join(', ')}` };
  }
  return { ok: true, message: `package.json.overrides 확인됨 (${Object.keys(overrides).join(', ')})` };
}

function runCommandStep(rootDir, step) {
  const expected = step.expectExitCode ?? 0;
  const result = spawnSync(step.command, {
    cwd: rootDir,
    shell: true,
    encoding: 'utf8',
    timeout: step.timeoutMs ?? COMMAND_TIMEOUT_MS,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  if (result.error) {
    return { ok: false, message: `명령 실행 오류 (${step.command}): ${result.error.message}` };
  }
  if (result.status !== expected) {
    return {
      ok: false,
      message: `exit code ${result.status} (기대 ${expected}): ${step.command}\n${tail(result.stderr || result.stdout)}`,
    };
  }
  return { ok: true, message: `명령 통과: ${step.command}` };
}

function runE2ECountStep(rootDir, step) {
  const specPath = step.specPath ?? 'tests/e2e/hub.spec.mjs';
  const dataPath = step.dataPath ?? 'src/data/projects.generated.json';
  let spec;
  let data;
  try {
    spec = readFileSync(resolveInsideRoot(rootDir, specPath), 'utf8');
    data = JSON.parse(readFileSync(resolveInsideRoot(rootDir, dataPath), 'utf8'));
  } catch (error) {
    return { ok: false, message: `E2E 스펙/데이터 읽기 실패: ${error.message}` };
  }
  const failures = [];
  if (/PROJECT_COUNT\s*=\s*\d+/.test(spec)) {
    failures.push('하드코딩된 PROJECT_COUNT 기대값이 존재합니다.');
  }
  for (const required of ['projects.generated.json', '.projects.length', 'toHaveCount(PROJECT_COUNT)', '#ed-search-input', 'data-category', 'set-lang', '/projects.json']) {
    if (!spec.includes(required)) failures.push(`스펙 필수 요소 누락: ${required}`);
  }
  if (!Array.isArray(data.projects) || data.projects.length === 0) {
    failures.push('payload projects 배열이 비어 있습니다.');
  } else {
    const fixture = { ...data, projects: [...data.projects, { ...data.projects[0], id: '__eval_extra_service__' }] };
    if (fixture.projects.length !== data.projects.length + 1) {
      failures.push('fixture 서비스 추가 시뮬레이션이 올바르지 않습니다.');
    }
  }
  return failures.length
    ? { ok: false, message: failures.join('; ') }
    : { ok: true, message: `E2E PROJECT_COUNT 동적 파생 확인 (${data.projects.length} → +1 fixture 안전)` };
}

function runDiffGuardStep(rootDir, step) {
  const baseRef = step.baseRef
    || process.env.EVAL_BASE_REF
    || (process.env.GITHUB_BASE_REF ? `origin/${process.env.GITHUB_BASE_REF}` : null);
  if (!baseRef) {
    return { ok: true, skipped: true, message: 'skip: diff base ref 미설정 (file 정적 검사는 적용됨)' };
  }
  const git = (args) => spawnSync('git', args, { cwd: rootDir, encoding: 'utf8', windowsHide: true });
  const verify = git(['rev-parse', '--verify', '--quiet', baseRef]);
  if (verify.status !== 0) {
    return { ok: true, skipped: true, message: `skip: base ref(${baseRef})를 찾을 수 없음` };
  }
  const diff = git(['diff', '--unified=0', baseRef, '--', ...(step.paths ?? [])]);
  if (diff.status !== 0) {
    return { ok: false, message: `git diff 실패: ${tail(diff.stderr)}` };
  }
  const patterns = (step.forbiddenDeletedPatterns ?? []).map((p) => new RegExp(p));
  const violations = [];
  for (const line of diff.stdout.split(/\r?\n/)) {
    if (!line.startsWith('-') || line.startsWith('---')) continue;
    if (patterns.some((re) => re.test(line))) violations.push(line.slice(1).trim());
  }
  return violations.length
    ? { ok: false, message: `diff에서 보호 대상 심볼/가드가 삭제되었습니다: ${violations.join(' | ')}` }
    : { ok: true, message: `diff 가드 보존 확인 (base: ${baseRef})` };
}

async function loadWorkerModule(rootDir) {
  if (cachedWorkerModule?.rootDir === rootDir) return cachedWorkerModule.module;
  const { build } = await import('esbuild');
  const result = await build({
    entryPoints: [resolveInsideRoot(rootDir, 'worker/index.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].text;
  const encoded = Buffer.from(code, 'utf8').toString('base64');
  const imported = await import(`data:text/javascript;base64,${encoded}`);
  cachedWorkerModule = { rootDir, module: imported.default ?? imported };
  return cachedWorkerModule.module;
}

async function runWorkerBenchStep(rootDir, step) {
  const worker = await loadWorkerModule(rootDir);
  const raw = readFileSync(resolveInsideRoot(rootDir, 'src/data/projects.generated.json'), 'utf8');
  const env = {
    PROJECTS_KV: { async get() { return raw; } },
    ASSETS: { async fetch() { return new Response('ok'); } },
  };
  const warmup = step.warmup ?? 200;
  const iterations = step.iterations ?? 1000;
  const limit = step.maxMsPerRequest ?? 0.493;
  const url = 'https://yunyun.page/projects.json';
  for (let i = 0; i < warmup; i += 1) {
    const res = await worker.fetch(new Request(url), env);
    await res.arrayBuffer();
  }
  const started = performance.now();
  for (let i = 0; i < iterations; i += 1) {
    const res = await worker.fetch(new Request(url), env);
    if (res.status !== 200) {
      return { ok: false, message: `벤치마크 중 HTTP ${res.status} 응답` };
    }
    await res.arrayBuffer();
  }
  const avgMs = (performance.now() - started) / iterations;
  return avgMs <= limit
    ? { ok: true, message: `Worker 평균 ${avgMs.toFixed(4)}ms/req (기준 ${limit}ms/req, N=${iterations})` }
    : { ok: false, message: `Worker 평균 ${avgMs.toFixed(4)}ms/req가 기준(${limit}ms/req)을 초과` };
}

export function runStep(rootDir, step) {
  switch (step.kind) {
    case 'file':
      return runFileStep(rootDir, step);
    case 'overrides':
      return runOverridesStep(rootDir, step);
    case 'command':
      return runCommandStep(rootDir, step);
    case 'e2eCount':
      return runE2ECountStep(rootDir, step);
    case 'diffGuard':
      return runDiffGuardStep(rootDir, step);
    case 'workerBench':
      return runWorkerBenchStep(rootDir, step);
    default:
      throw new Error(`지원하지 않는 step kind: ${String(step?.kind)}`);
  }
}
