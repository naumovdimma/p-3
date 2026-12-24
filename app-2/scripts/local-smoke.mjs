import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
// Node 22+. Run only against the isolated preview with seeded users,
// local file storage, notifications confined to the test DB, no external services.
// This writes sample CRM data. Never proxy port 8098 to a shared server.
// Set P3_LOCAL_PASSWORD for the fixtures, then run
// node app-2/scripts/local-smoke.mjs --disposable-db
if (!process.argv.includes('--disposable-db') || !process.env.P3_LOCAL_PASSWORD) {
  throw Error('A disposable local preview and P3_LOCAL_PASSWORD are required');
}
const skipUploads = process.argv.includes('--skip-uploads');
if (skipUploads) console.log('SKIP task and contract file upload/download checks');
const root = 'http://127.0.0.1:8098';
let pass = 0,
  failed = 0;
const sessions = {};
const id = Date.now().toString().slice(-6);
const request = async (path, method = 'GET', data, role = 'director', expect = [200, 201, 204]) => {
  const headers = { Accept: 'application/json' };
  if (role && sessions[role]) headers.Authorization = 'Bearer ' + sessions[role].token;
  let body = data;
  if (data && !(data instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(data);
  }
  const r = await fetch(root + '/api/' + path, {
    method,
    headers,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  const text = await r.text();
  if (!expect.includes(r.status)) throw Error(method + ' ' + path + ' ' + role + ' ' + r.status);
  pass++;
  return text ? JSON.parse(text) : null;
};
const check = async (name, fn) => {
  try {
    await fn();
    console.log('OK', name);
  } catch (e) {
    console.error('FAIL', name, e.message.slice(0, 350));
    failed++;
  }
};
const get = (p, r) => request(p, 'GET', undefined, r),
  post = (p, d, r) => request(p, 'POST', d, r),
  patch = (p, d, r) => request(p, 'PATCH', d, r);
const deny = (p, r, method = 'GET', body) => request(p, method, body, r, [403, 404]);
const rows = (x) => x.items ?? x;
for (const [, p, status, m] of readFileSync(new URL('./api-baseline.sh', import.meta.url), 'utf8').matchAll(
  /^check_status ['"]?\/api\/([^\s'"]+)['"]? (\d+)(?: (POST|PATCH))?/gm,
)) {
  await check('baseline ' + p, async () => {
    const data = await request(p, m ?? 'GET', undefined, null, [+status]);
    if (p === 'health') {
      assert.equal(data.ok, true);
      assert.equal(data.db, 'up', 'The API did not confirm database readiness');
    }
  });
}
if (failed) throw Error('API preflight failed. Stopping before logging in to test accounts.');
for (const role of [
  'director',
  'engineer',
  'accountant',
  'designer',
  'head_manager',
  'admin',
  'object_manager',
  'deputy',
]) {
  await check('login ' + role, async () => {
    sessions[role] = await post(
      'auth/login',
      { username: role, password: process.env.P3_LOCAL_PASSWORD },
      null,
    );
    assert.equal((await get('auth/me', role)).user.username, role);
  });
}
for (const path of 'role user employee task/contract-assignees lead project project-stage-data project-assignee project-timeline task task-pattern task-status-override file questionnaire stage-deadline monthly-project monthly-service-cycle finance-plan object-passport maintenance-visit catalog-price-item legal-entity checklist-template checklist-item document-template chat/conversations notifications contact/search?q=test'.split(
  ' ',
)) {
  await check(path, () => get(path));
}
if (failed) throw Error('Preflight failed. Stopping before creating records.');
await check('BTI access and local gateway disabled', async () => {
  await request('bti-draft', 'POST', {}, 'designer', [503]);
  await request('bti-draft?id=missing', 'GET', undefined, 'director', [404]);
  await request('bti-draft', 'POST', {}, 'engineer', [403]);
});
await check('role boundaries', async () => {
  for (const r of ['engineer', 'designer']) {
    await deny('finance-plan', r);
    await deny('task/contract-assignees', r);
    await deny('user', r);
  }
  await deny('project', 'accountant');
  await deny('lead', 'engineer');
  await deny('task/contract', 'engineer', 'POST', {});
});
if (failed) throw Error('Unexpected permissions or gateway configuration. Stopping before creating records.');
await check('lead + project + stages', async () => {
  const lead = await post('lead', {
    name: 'Клиент ' + id,
    phones: ['+79000000011', '+79000000012'],
    emails: ['one@example.test', 'two@example.test'],
    address: 'Москва, Улица QA',
    work_directions: ['sps', 'soue'],
    status: 'called',
  });
  const read = await get('lead/' + lead.id);
  assert.equal(read.phones?.length, 2);
  const { project } = await post('lead/' + lead.id + '/convert', {});
  assert.equal(+project.lead_id, +lead.id);
  const p = project.id;
  await get('comment?entity_type=project&entity_id=' + p);
  await get('document-folder?project_id=' + p);
  await post('project-stage-data/upsert', { project_id: p, stage: 'sales_quiz', data: { qa: id } });
  await post('project-stage-data/patch', { project_id: p, stage: 'sales_quiz', data: { extra: 'ok' } });
  const before = await get('project/' + p + '?expand=stageData');
  const stage = before.stageData.find((s) => s.stage === 'sales_quiz');
  assert.equal(stage.data.qa, id);
  assert.equal(stage.data.extra, 'ok');
  const result = await patch('project/' + p, {
    column: 'sales_quiz',
    project_folder_url: 'https://example.test/qa',
  });
  assert.equal(result.column, 'sales_quiz');
  const log = rows(await get('project-timeline?project_id=' + p));
  assert.ok(
    log.some((x) => x.to_column === 'sales_quiz'),
    'stage change missing from history',
  );
  await request('project/' + p, 'PATCH', { column: 'wrong' }, 'director', [400]);
  const saved = await get('project/' + p);
  assert.equal(saved.column, 'sales_quiz');
  assert.ok(saved.updated_at > before.updated_at, 'Project edit did not advance updated_at');
  const task = await post('task', {
    project_id: p,
    stage: 'sales_quiz',
    title: 'Задача QA ' + id,
    assignee_role: 'Инженер',
  });
  await patch('project/' + p, { column: 'archived' });
  assert.ok(!rows(await get('task')).some((x) => x.id === task.id));
  assert.ok(rows(await get('task?project_id=' + p)).some((x) => x.id === task.id));
  await patch('project/' + p, { column: 'incoming' });
  assert.ok(rows(await get('task')).some((x) => x.id === task.id));
});
await check('monthly + tasks', async () => {
  const contract = await post('monthly-project', {
    title: 'QA Договор ' + id,
    client_name: 'Клиент ' + id,
    client_inn: '7700000000',
    status: 'recurring',
    contract_start_date: '2026-01-01',
    contract_end_date: '2035-01-01',
    monthly_amount: 55000,
    addresses: [{ address: 'Москва, QA' }],
  });
  const cid = contract.id;
  const emp = sessions.engineer.user.employee_id;
  assert.ok((await get('task/contract-assignees', 'accountant')).find((e) => e.id === emp));
  const input = {
    monthly_project_id: cid,
    assignee_employee_id: emp,
    title: 'Проверить договор ' + id,
    deadline: '2027-01-28',
  };
  await request('task/contract', 'POST', { ...input, deadline: '' }, 'accountant', [400, 422]);
  const t = await post('task/contract', input, 'accountant');
  console.log('Test task', t.id, 'contract', cid, 'sample', id);
  const tid = 'task/' + t.id;
  assert.equal((await get(tid, 'engineer')).deadline, input.deadline);
  await deny(tid, 'designer');
  await deny(tid, 'designer', 'PATCH', { status: 'done' });
  assert.equal((await patch(tid, { status: 'in_progress' }, 'engineer')).status, 'in_progress');
  await patch(tid, { status: 'done' }, 'engineer');
  assert.ok(
    rows(await get('task?project_id=' + (9000000 + Number(cid)), 'accountant')).find(
      (x) => x.id === t.id && x.status === 'done',
    ),
  );
  if (!skipUploads) {
    const privateFile = new FormData();
    privateFile.set('file', new Blob(['QA private ' + id], { type: 'text/plain' }), 'qa-task.txt');
    privateFile.set('entity_type', 'task');
    privateFile.set('entity_id', String(t.id));
    privateFile.set('task_id', String(t.id));
    privateFile.set('category', 'task_attachment');
    await deny('file', 'designer', 'POST', privateFile);
    const upload = await post('file', privateFile, 'engineer');
    assert.equal(upload.project_id, null);
    assert.ok((await get(tid + '?expand=files', 'engineer')).files.some((f) => f.id === upload.id));
    assert.ok((await get(tid + '?expand=files', 'accountant')).files.some((f) => f.id === upload.id));
    await deny(tid + '?expand=files', 'designer');
    await deny('file/' + upload.id, 'head_manager');
    assert.equal(rows(await get('file?task_id=' + t.id, 'head_manager')).length, 0);
  }
  const body = { entity_type: 'task', entity_id: t.id, text: 'QA ' + id };
  const privateComment = await post('comment', body, 'engineer');
  const discussion = 'comment?entity_type=task&entity_id=' + t.id;
  assert.ok(rows(await get(discussion, 'accountant')).some((c) => c.id === privateComment.id));
  await deny(discussion, 'designer');
  await deny('comment/' + privateComment.id, 'designer');
  await deny('comment', 'designer', 'POST', body);
  const comment = await post('comment', {
    entity_type: 'monthly_project',
    entity_id: cid,
    author_name: 'QA',
    text: 'Проверка',
  });
  assert.ok(comment.id);
  if (!skipUploads) {
    const fd = new FormData();
    fd.set('file', new Blob(['QA file ' + id], { type: 'text/plain' }), 'qa.txt');
    fd.set('entity_type', 'monthly_project');
    fd.set('entity_id', String(cid));
    fd.set('category', 'upload');
    const f = await post('file', fd);
    assert.ok(f.id);
    const full = await get('monthly-project/' + cid + '?expand=addresses,cycles,documents');
    assert.ok(full.documents.some((doc) => doc.id === f.id));
    const u = new URL(f.path, root);
    assert.equal(u.origin, root);
    const download = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(12000) });
    assert.equal(download.status, 200);
    assert.equal(await download.text(), 'QA file ' + id);
  }
});
await check('cash flow', async () => {
  const plan = {
    direction: 'expense',
    amount: 1200.23,
    purpose: 'Проверка',
    counterparty: 'QA ' + id,
    project_name: 'QA',
    planned_date: '2027-02-01',
  };
  const f = await post('finance-plan', plan, 'accountant');
  assert.equal(Number(f.amount), 1200.23);
  await patch('finance-plan/update', { id: f.id, amount: 1500.23 }, 'accountant');
  assert.ok(
    (await get('finance-plan?start=2027-02-01&end=2027-02-01')).some(
      (x) => x.id === f.id && Number(x.amount) === 1500.23,
    ),
  );
  await post('finance-plan/cancel', { id: f.id }, 'accountant');
  await request('finance-plan/update', 'PATCH', { id: f.id, amount: 0 }, 'director', [409]);
  await request('finance-plan', 'POST', { ...plan, amount: -1 }, 'director', [422]);
});
await check('object + visit', async () => {
  const o = await post('object-passport', { address: 'Москва, QA ' + id, client_name: 'QA ' + id });
  const v = await post(
    'maintenance-visit',
    { object_id: o.id, visit_date: '2026-12-24', data: { qa: id } },
    'engineer',
  );
  const repeat = await post(
    'maintenance-visit',
    { object_id: o.id, visit_date: '2026-12-24', data: { qa: 'repeat' } },
    'engineer',
  );
  assert.notEqual(repeat.id, v.id);
  await request('maintenance-visit/' + v.id, 'PUT', { visit_date: '2026-11-24' }, 'engineer', [409]);
  await patch('maintenance-visit/' + repeat.id, { data: { qa: 'updated' } }, 'engineer');
  const visits = rows(await get('maintenance-visit?object_id=' + o.id, 'engineer'));
  assert.equal(visits.length, 2);
  assert.equal(visits.find((x) => x.id === v.id)?.data.qa, id);
  assert.equal(visits.find((x) => x.id === repeat.id)?.data.qa, 'updated');
  await deny('maintenance-visit?object_id=' + o.id, 'accountant');
});
await check('local chat', async () => {
  const c = await post('chat/conversations', {
    kind: 'direct',
    participant_ids: [sessions.engineer.user.id],
  });
  const route = 'chat/conversations/' + c.id + '/messages';
  const msg = await post(route, { text: 'Тест ' + id });
  assert.ok(rows(await get(route, 'engineer')).some((x) => x.text === 'Тест ' + id));
});
console.log({ pass, failed });
process.exitCode = failed ? 1 : 0;
