import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCasesJsonl, runEvals, validateCaseSchema } from '../scripts/eval/run-evals.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUNNER_PATH = path.join(REPO_ROOT, 'scripts', 'eval', 'run-evals.mjs');

function validCase(id, steps) {
  return {
    id,
    category: 'unit_fixture',
    input: { repo: 'yunyun-page', task: '테스트 과제', context: '테스트 컨텍스트' },
    failure_mode: '테스트 실패 모드',
    expected_behavior: '기대 동작',
    grader: {
      type: 'deterministic',
      checks: ['결정론적 검사가 통과해야 한다'],
      steps,
    },
  };
}

function makeTempRoot(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'yunyun-eval-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe('eval JSONL 스키마 검증', () => {
  test('유효한 케이스를 통과시키고 잘못된 JSON·스키마·중복 id를 행 번호와 함께 거부한다', () => {
    const a = validCase('case-a', [{ kind: 'file', path: 'a.txt', includes: ['ok'] }]);
    const b = validCase('case-b', [{ kind: 'overrides' }]);
    const good = parseCasesJsonl(`\n${JSON.stringify(a)}\n\n${JSON.stringify(b)}\n`);
    assert.equal(good.errors.length, 0);
    assert.deepEqual(good.cases.map((c) => c.id), ['case-a', 'case-b']);

    const badJson = parseCasesJsonl('{broken\n');
    assert.equal(badJson.errors.length, 1);
    assert.match(badJson.errors[0], /1행/);

    const duplicate = parseCasesJsonl(`${JSON.stringify(a)}\n${JSON.stringify(a)}\n`);
    assert.equal(duplicate.errors.length, 1);
    assert.match(duplicate.errors[0], /중복/);
  });

  test('필수 필드·grader·step 규칙 위반을 검출한다', () => {
    assert.ok(validateCaseSchema({ ...validCase('ok-case', [{ kind: 'overrides' }]), failure_mode: '' }).length > 0);
    assert.ok(validateCaseSchema({ ...validCase('ok-case', [{ kind: 'overrides' }]), grader: { type: 'llm', checks: ['x'] } }).length > 0);
    assert.ok(validateCaseSchema({ ...validCase('ok-case', [{ kind: 'overrides' }]), grader: { type: 'deterministic', checks: [] } }).length > 0);
    assert.ok(validateCaseSchema(validCase('ok-case', [{ kind: 'unknown-kind' }])).length > 0);
    assert.ok(validateCaseSchema(validCase('ok-case', [{ kind: 'file', path: '../outside.txt', includes: ['x'] }])).length > 0);
    assert.ok(validateCaseSchema(validCase('ok-case', [{ kind: 'file', path: 'a.txt' }])).length > 0);
    assert.ok(validateCaseSchema(validCase('Bad_Case', [{ kind: 'overrides' }])).length > 0);
  });

  test('실제 저장소 evals/cases.jsonl이 스키마를 통과하고 감사 5개 케이스를 모두 포함한다', () => {
    const raw = readFileSync(path.join(REPO_ROOT, 'evals', 'cases.jsonl'), 'utf8');
    const { cases, errors } = parseCasesJsonl(raw);
    assert.deepEqual(errors, []);
    assert.deepEqual(cases.map((c) => c.id), [
      'ci-audit-high-transitive-001',
      'security-guard-preserved-001',
      'e2e-payload-count-coupling-001',
      'worker-fallback-contract-001',
      'schema-cli-drift-001',
    ]);
    assert.ok(raw.includes('yunyun-page'));
    assert.ok(!/\d{10,}|[A-Za-z0-9_]{40,}/.test(raw), '계정 ID·토큰 등 비밀값이 포함되면 안 된다');
  });
});

describe('eval 결정론적 러너', () => {
  test('file·overrides·command 스텝을 실행하고 --only 필터가 선택한 케이스만 실행한다', async (t) => {
    const rootDir = makeTempRoot(t);
    mkdirSync(path.dirname(path.join(rootDir, 'config', 'app.txt')), { recursive: true });
    writeFileSync(path.join(rootDir, 'config', 'app.txt'), 'safe-mode');
    writeFileSync(path.join(rootDir, 'package.json'), JSON.stringify({ overrides: { 'css-select': '^7.0.0' } }));
    const marker = path.join(rootDir, 'should-not-run.txt');

    const cases = [
      validCase('first-case', [
        { kind: 'file', path: 'config/app.txt', includes: ['safe-mode'], excludes: ['unsafe'] },
        { kind: 'overrides' },
        { kind: 'command', command: `${JSON.stringify(process.execPath)} -e "process.exit(0)"` },
      ]),
      validCase('second-case', [
        { kind: 'command', command: `${JSON.stringify(process.execPath)} -e "require('fs').writeFileSync('should-not-run.txt','x')"` },
      ]),
    ];

    const onlyFirst = await runEvals({ rootDir, cases, only: 'first-case' });
    assert.equal(onlyFirst.ok, true);
    assert.deepEqual(onlyFirst.results.map((r) => r.id), ['first-case']);
    assert.equal(existsSync(marker), false);

    const all = await runEvals({ rootDir, cases });
    assert.equal(all.ok, true);
    assert.equal(all.passed, 2);
    assert.equal(existsSync(marker), true);
  });

  test('조건 불일치·명령 실패·알 수 없는 --only id를 실패로 보고한다', async (t) => {
    const rootDir = makeTempRoot(t);
    writeFileSync(path.join(rootDir, 'target.txt'), 'hello');
    const failing = [
      validCase('file-fail', [{ kind: 'file', path: 'target.txt', includes: ['missing-token'] }]),
      validCase('cmd-fail', [{ kind: 'command', command: `${JSON.stringify(process.execPath)} -e "process.exit(3)"` }]),
    ];

    const failedRun = await runEvals({ rootDir, cases: failing, only: ['file-fail', 'cmd-fail'] });
    assert.equal(failedRun.ok, false);
    assert.equal(failedRun.passed, 0);
    assert.equal(failedRun.failed, 2);
    assert.match(failedRun.results[0].steps[0].message, /missing-token/);
    assert.match(failedRun.results[1].steps[0].message, /exit code 3/);

    const unknownOnly = await runEvals({ rootDir, cases: failing, only: 'no-such-id' });
    assert.equal(unknownOnly.ok, false);
    assert.deepEqual(unknownOnly.unknownOnly, ['no-such-id']);
  });

  test('CLI 엔트리가 성공 시 0, 실패/스키마 오류/--only 미일치 시 1로 종료한다', (t) => {
    const rootDir = makeTempRoot(t);
    writeFileSync(path.join(rootDir, 'ok.txt'), 'pass');
    const casesFile = path.join(rootDir, 'cases.jsonl');
    const passCase = validCase('pass-case', [{ kind: 'file', path: 'ok.txt', includes: ['pass'] }]);
    const failCase = validCase('fail-case', [{ kind: 'file', path: 'ok.txt', includes: ['fail'] }]);
    writeFileSync(casesFile, `${JSON.stringify(passCase)}\n${JSON.stringify(failCase)}\n`);

    const runCli = (args) => spawnSync(process.execPath, [RUNNER_PATH, '--root', rootDir, '--cases', casesFile, ...args], { encoding: 'utf8', windowsHide: true });
    const onlyPass = runCli(['--only', 'pass-case']);
    assert.equal(onlyPass.status, 0, onlyPass.stdout + onlyPass.stderr);
    assert.match(onlyPass.stdout, /PASS pass-case/);
    assert.ok(!onlyPass.stdout.includes('FAIL fail-case'));

    const onlyFail = runCli(['--only=fail-case']);
    assert.equal(onlyFail.status, 1);
    assert.match(onlyFail.stdout, /FAIL fail-case/);

    const unknownOnly = runCli(['--only', 'nope']);
    assert.equal(unknownOnly.status, 1);

    const schemaBrokenFile = path.join(rootDir, 'broken.jsonl');
    writeFileSync(schemaBrokenFile, '{invalid\n');
    const schemaBroken = spawnSync(process.execPath, [RUNNER_PATH, '--root', rootDir, '--cases', schemaBrokenFile], { encoding: 'utf8', windowsHide: true });
    assert.equal(schemaBroken.status, 1);
    assert.match(schemaBroken.stderr, /SCHEMA ERROR/);
  });
});
