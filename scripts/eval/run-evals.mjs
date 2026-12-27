import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runStep } from './checks.mjs';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STEP_KINDS = new Set(['file', 'overrides', 'command', 'e2eCount', 'diffGuard', 'workerBench']);

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isStringArray(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);
}

function validateStep(step, index) {
  const label = `grader.steps[${index}]`;
  if (!isPlainObject(step) || !STEP_KINDS.has(step.kind)) {
    return [`${label}.kind가 지원 대상이 아닙니다: ${String(step?.kind)}`];
  }
  if (step.kind === 'file') {
    const errors = [];
    if (!isNonEmptyString(step.path) || path.isAbsolute(step.path) || step.path.split(/[\\/]/).includes('..')) {
      errors.push(`${label}.path는 루트 하위 상대 경로여야 합니다: ${String(step.path)}`);
    }
    const groups = ['includes', 'excludes', 'regexIncludes', 'regexExcludes'];
    if (!groups.some((key) => step[key] !== undefined)) {
      errors.push(`${label}에 검사 조건(includes/excludes/regexIncludes/regexExcludes)이 하나 이상 필요합니다.`);
    }
    for (const key of groups) {
      if (step[key] !== undefined && !isStringArray(step[key])) {
        errors.push(`${label}.${key}는 비어 있지 않은 문자열 배열이어야 합니다.`);
      }
    }
    return errors;
  }
  if (step.kind === 'overrides') {
    return step.packages !== undefined && !isStringArray(step.packages) ? [`${label}.packages 형식 오류`] : [];
  }
  if (step.kind === 'command') {
    return isNonEmptyString(step.command) ? [] : [`${label}.command는 비어 있지 않은 문자열이어야 합니다.`];
  }
  if (step.kind === 'diffGuard') {
    return isStringArray(step.forbiddenDeletedPatterns) ? [] : [`${label}.forbiddenDeletedPatterns 배열이 필요합니다.`];
  }
  return [];
}

export function validateCaseSchema(item) {
  if (!isPlainObject(item)) return ['케이스는 JSON 객체여야 합니다.'];
  const errors = [];
  if (!isNonEmptyString(item.id) || !ID_PATTERN.test(item.id)) errors.push('id는 kebab-case 문자열이어야 합니다.');
  if (!isNonEmptyString(item.category)) errors.push('category는 비어 있지 않은 문자열이어야 합니다.');
  if (!isPlainObject(item.input)
    || !isNonEmptyString(item.input.repo)
    || !isNonEmptyString(item.input.task)
    || !isNonEmptyString(item.input.context)) {
    errors.push('input에는 비어 있지 않은 repo·task·context 문자열이 필요합니다.');
  }
  if (!isNonEmptyString(item.failure_mode)) errors.push('failure_mode 문자열이 필요합니다.');
  if (!isNonEmptyString(item.expected_behavior)) errors.push('expected_behavior 문자열이 필요합니다.');
  const grader = item.grader;
  if (!isPlainObject(grader) || grader.type !== 'deterministic') {
    errors.push('grader.type은 "deterministic"이어야 합니다.');
  } else {
    if (!isStringArray(grader.checks)) errors.push('grader.checks는 비어 있지 않은 문자열 배열이어야 합니다.');
    if (!Array.isArray(grader.steps) || grader.steps.length === 0) {
      errors.push('grader.steps는 비어 있지 않은 배열이어야 합니다.');
    } else {
      grader.steps.forEach((step, index) => errors.push(...validateStep(step, index)));
    }
  }
  return errors;
}

export function parseCasesJsonl(text) {
  const cases = [];
  const errors = [];
  text.split(/\r?\n/).forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (error) {
      errors.push(`JSONL ${idx + 1}행 파싱 실패: ${error.message}`);
      return;
    }
    const schemaErrors = validateCaseSchema(parsed);
    if (schemaErrors.length > 0) {
      errors.push(`JSONL ${idx + 1}행(${parsed?.id ?? 'unknown'}) 스키마 오류: ${schemaErrors.join('; ')}`);
      return;
    }
    cases.push(parsed);
  });
  const ids = new Set();
  for (const item of cases) {
    if (ids.has(item.id)) errors.push(`중복된 케이스 id: ${item.id}`);
    ids.add(item.id);
  }
  if (cases.length === 0 && errors.length === 0) errors.push('유효한 케이스가 없습니다.');
  return { cases, errors };
}

export async function runEvals({ rootDir = DEFAULT_ROOT, cases, casesPath, only } = {}) {
  let selectedPool = cases;
  const schemaErrors = [];
  if (!selectedPool) {
    const resolvedPath = casesPath ?? path.join(rootDir, 'evals', 'cases.jsonl');
    const parsed = parseCasesJsonl(readFileSync(resolvedPath, 'utf8'));
    selectedPool = parsed.cases;
    schemaErrors.push(...parsed.errors);
  } else {
    const ids = new Set();
    for (const item of selectedPool) {
      const errs = validateCaseSchema(item);
      if (errs.length > 0) schemaErrors.push(`${item?.id ?? '?'}: ${errs.join('; ')}`);
      if (item?.id && ids.has(item.id)) schemaErrors.push(`중복된 케이스 id: ${item.id}`);
      ids.add(item?.id);
    }
  }

  const normalizedOnly = only === undefined
    ? []
    : (Array.isArray(only) ? only : [only]).flatMap((v) => String(v).split(',')).map((v) => v.trim()).filter(Boolean);
  const onlyList = normalizedOnly.length > 0 ? normalizedOnly : null;
  const availableIds = selectedPool.map((c) => c.id);
  const unknownOnly = onlyList ? onlyList.filter((id) => !availableIds.includes(id)) : [];
  const targets = onlyList ? selectedPool.filter((c) => onlyList.includes(c.id)) : selectedPool;

  const results = [];
  const commandCache = new Map();
  for (const item of targets) {
    const started = performance.now();
    const stepResults = [];
    for (const step of item.grader.steps) {
      let result;
      if (step.kind === 'command') {
        const key = `${rootDir}\0${step.command}\0${step.timeoutMs ?? ''}\0${step.expectExitCode ?? 0}`;
        if (!commandCache.has(key)) commandCache.set(key, await runStep(rootDir, step));
        result = commandCache.get(key);
      } else {
        result = await runStep(rootDir, step);
      }
      stepResults.push(result);
      if (!result.ok) break;
    }
    const passed = stepResults.every((r) => r.ok) && stepResults.length === item.grader.steps.length;
    results.push({
      id: item.id,
      category: item.category,
      passed,
      durationMs: performance.now() - started,
      steps: stepResults.map((r, i) => ({ index: i, kind: item.grader.steps[i].kind, ...r })),
    });
  }

  const failed = results.filter((r) => !r.passed).length;
  const passed = results.length - failed;
  const ok = schemaErrors.length === 0 && unknownOnly.length === 0 && failed === 0 && results.length > 0;
  return { ok, total: results.length, passed, failed, results, schemaErrors, unknownOnly };
}

function parseArgs(argv) {
  const options = { only: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--only') options.only.push(argv[++i] ?? '');
    else if (arg.startsWith('--only=')) options.only.push(arg.slice('--only='.length));
    else if (arg === '--cases') options.casesPath = argv[++i];
    else if (arg.startsWith('--cases=')) options.casesPath = arg.slice('--cases='.length);
    else if (arg === '--root') options.rootDir = path.resolve(argv[++i]);
    else if (arg.startsWith('--root=')) options.rootDir = path.resolve(arg.slice('--root='.length));
    else throw new Error(`알 수 없는 인자: ${arg}`);
  }
  return options;
}

export async function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`[evals] ${error.message}`);
    return 1;
  }
  const summary = await runEvals(options);
  for (const message of summary.schemaErrors) console.error(`[SCHEMA ERROR] ${message}`);
  if (summary.unknownOnly.length > 0) {
    console.error(`[UNKNOWN --only] 존재하지 않는 케이스 id: ${summary.unknownOnly.join(', ')}`);
  }
  for (const result of summary.results) {
    const status = result.passed ? 'PASS' : 'FAIL';
    console.log(`${status} ${result.id} (${Math.round(result.durationMs)}ms)`);
    for (const step of result.steps) {
      if (!step.ok || step.skipped) {
        console.log(`  - [${step.kind}] ${step.message}`);
      }
    }
  }
  console.log(`[evals] ${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
  return summary.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
