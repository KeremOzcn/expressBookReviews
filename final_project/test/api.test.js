const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { afterEach, beforeEach, test } = require('node:test');
const { createApp } = require('../index');
const { createBookClient } = require('../router/general');

let server;
let baseURL;
const password = randomBytes(16).toString('hex');
const credentials = (username) => ({ username, password });

beforeEach(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseURL = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

async function request(path, { method = 'GET', body, cookie } = {}) {
  const headers = new Headers();
  if (cookie) headers.set('Cookie', cookie);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(baseURL + path, { method, headers, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

async function signIn(username) {
  const registration = await request('/register', { method: 'POST', body: credentials(username) });
  assert.equal(registration.status, 201);
  const login = await request('/customer/login', { method: 'POST', body: credentials(username) });
  assert.equal(login.status, 200);
  assert.match(login.cookie, /^bookshop\.sid=/);
  return login.cookie;
}

test('the public catalog uses the starter data and supports all search routes', async () => {
  assert.equal(Object.keys((await request('/')).data).length, 10);
  assert.equal((await request('/isbn/1')).data.title, 'Things Fall Apart');
  assert.deepEqual(Object.keys((await request('/author/unknown')).data), ['4', '5', '6', '7']);
  assert.equal((await request('/title/Pride%20and%20Prejudice')).data['8'].author, 'Jane Austen');
  assert.deepEqual((await request('/review/1')).data, {});
});

test('unmatched catalog searches return JSON 404 responses', async () => {
  for (const path of ['/isbn/11', '/author/No%20Such%20Author', '/title/No%20Such%20Title', '/review/11']) {
    const response = await request(path);
    assert.equal(response.status, 404);
    assert.equal(typeof response.data.message, 'string');
  }
});

test('all four Axios methods call the running API and surface not-found responses', async () => {
  const client = createBookClient(baseURL);
  assert.equal(Object.keys(await client.getAllBooks()).length, 10);
  assert.equal((await client.getBooksByISBN(3)).title, 'The Divine Comedy');
  assert.deepEqual(Object.keys(await client.getBooksByAuthor('Unknown')), ['4', '5', '6', '7']);
  assert.equal((await client.getBooksByTitle("Njál's Saga"))['7'].author, 'Unknown');
  await assert.rejects(client.getBooksByISBN(11), /Book not found/);
  await assert.rejects(client.getBooksByAuthor('Nobody'), /No books found/);
});

test('concurrent registration only creates one account per username', async () => {
  const registration = { method: 'POST', body: credentials('duplicate-reader') };
  const results = await Promise.all([request('/register', registration), request('/register', registration)]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  const failed = await request('/customer/login', {
    method: 'POST',
    body: { username: 'duplicate-reader', password: randomBytes(16).toString('hex') },
  });
  assert.equal(failed.status, 401);
  assert.equal(failed.cookie, undefined);
});

test('a reader can add, update and delete one review using their session', async () => {
  const path = '/customer/auth/review/1';
  assert.equal((await request(path, { method: 'PUT', body: { review: 'First read.' } })).status, 401);
  const cookie = await signIn('review-tester');
  const add = await request(path, { method: 'PUT', cookie, body: { review: 'First read.' } });
  assert.deepEqual(add.data, { message: 'Review added', reviews: { 'review-tester': 'First read.' } });
  const update = await request(path + '?review=Second%20read.', { method: 'PUT', cookie });
  assert.deepEqual(update.data, { message: 'Review updated', reviews: { 'review-tester': 'Second read.' } });
  assert.deepEqual((await request('/review/1')).data, { 'review-tester': 'Second read.' });
  assert.deepEqual((await request(path, { method: 'DELETE', cookie })).data, { message: 'Review deleted', reviews: {} });
  assert.deepEqual((await request('/review/1')).data, {});
});

test('parallel reviews are retained and one account can delete only its own review', async () => {
  const [first, second] = await Promise.all([signIn('reader-one'), signIn('reader-two')]);
  const path = '/customer/auth/review/1';
  const writes = await Promise.all([
    request(path, { method: 'PUT', cookie: first, body: { review: 'Thoughtful debut.' } }),
    request(path, { method: 'PUT', cookie: second, body: { review: 'A layered novel.' } }),
  ]);
  assert.deepEqual(writes.map(({ status }) => status), [200, 200]);
  assert.deepEqual((await request('/review/1')).data, {
    'reader-one': 'Thoughtful debut.',
    'reader-two': 'A layered novel.',
  });
  assert.equal((await request(path, { method: 'DELETE', cookie: first })).status, 200);
  assert.equal((await request(path, { method: 'DELETE', cookie: first })).status, 404);
  assert.deepEqual((await request('/review/1')).data, { 'reader-two': 'A layered novel.' });
});
