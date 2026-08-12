# Security

## Mass assignment

`patchEntity()` writes request data onto an entity. Without limits, a crafted
request can set fields the user must not control — `role`, `user_id`,
`is_admin`. Control this in two places:

```php
// Entity: the durable allow-list
protected array $_accessible = [
    'title' => true,
    'body' => true,
    '*' => false,
];
```

```php
// Patch site: narrow further for a specific action
$user = $this->Users->patchEntity($user, $this->request->getData(), [
    'fields' => ['name', 'email'],
]);
```

Never set `'*' => true`. Fields such as `id` and foreign keys that establish
ownership should be assigned in code, not accepted from input:

```php
$article->user_id = $this->request->getAttribute('identity')->getIdentifier();
```

## SQL injection

The query builder and conditions arrays bind values. Use them.

```php
// Safe — the value is bound
$this->Articles->find()->where(['title LIKE' => "%{$term}%"]);
$this->Articles->find()->where(['id IN' => $ids]);
```

```php
// Unsafe — interpolated into SQL
$this->Articles->find()->where(["title LIKE '%{$term}%'"]);
```

The difference is which side of the `=>` the user input lands on. Values are
bound; keys and raw expression strings are not. If you must use a raw
expression, pass user input through bound parameters rather than string
interpolation, and verify the API with the MCP first.

Identifiers — table names, column names, sort directions — cannot be bound.
Validate them against an allow-list before use. This is why pagination should
restrict sortable fields.

## Authentication and authorization

They are different concerns and CakePHP splits them across two plugins:

- **Authentication** — who is this? Middleware-based; the identity ends up on
  the request (`$request->getAttribute('identity')`).
- **Authorization** — may they do this? Policy classes per resource.

Authorization must be enforced server-side on every protected action. Hiding a
button in a template is not authorization.

Look up the current configuration for both plugins with the MCP rather than
recalling it — their setup has changed across versions.

## CSRF

Enable `CsrfProtectionMiddleware` for session-authenticated form applications.
Use `FormHelper` to build forms so tokens are included automatically. In tests,
call `enableCsrfToken()`.

Token-authenticated stateless APIs generally do not need CSRF protection;
session-authenticated endpoints do.

## Passwords and secrets

- Hash passwords with CakePHP's hasher (bcrypt-based by default) — never
  `md5()`/`sha1()`, never a home-grown scheme.
- Keep secrets in the environment, not in `config/app.php` in version control.
- `config/app_local.php` is for local machine configuration and belongs in
  `../../../../../../.gitignore`.

## Output escaping

Template output is escaped by default via `h()`. Only bypass it for content you
generated or have sanitised, and be explicit when you do. Passing user HTML
through unescaped is stored XSS.

## Errors in production

Set `debug` to `false` in production. Debug mode exposes stack traces,
configuration and query contents. Log the detail; show the user a generic
error page.

## Reviewing code

Check for: `'*' => true` in `$_accessible`; string-interpolated conditions;
missing authorization on state-changing actions; secrets in tracked files;
`debug` left enabled; unescaped output; unbounded queries without pagination.
