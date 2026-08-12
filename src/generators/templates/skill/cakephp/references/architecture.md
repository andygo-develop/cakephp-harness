# Architecture

Verify specific signatures with `search_cakephp_manual` before relying on them.

## Application lifecycle

`src/Application.php` is the composition root. It extends `BaseApplication` and
is where the middleware queue, plugins and the DI container are configured.

```php
namespace App;

use Cake\Core\ContainerInterface;
use Cake\Http\BaseApplication;
use Cake\Http\MiddlewareQueue;

class Application extends BaseApplication
{
    public function bootstrap(): void
    {
        parent::bootstrap();
        $this->addPlugin('Authentication');
    }

    public function middleware(MiddlewareQueue $middlewareQueue): MiddlewareQueue
    {
        // Order matters — see references/middleware.md
        return $middlewareQueue;
    }

    public function services(ContainerInterface $container): void
    {
        $container->add(InvoiceService::class);
    }
}
```

## Directory layout

```
src/
├── Application.php
├── Controller/
│   ├── AppController.php
│   └── Component/
├── Model/
│   ├── Table/          collection behaviour, queries, validation, rules
│   ├── Entity/         single records
│   └── Behavior/       reusable Table mixins
├── View/
│   ├── AppView.php
│   ├── Cell/
│   └── Helper/
├── Command/            CLI commands
├── Middleware/
├── Service/            domain logic (not a framework directory — a convention worth adopting)
config/
templates/              view templates (.php)
tests/
```

## Where logic belongs

Decide the layer before writing code:

| Concern | Home |
|---|---|
| Interpreting a request, choosing a response | Controller |
| Reusable query | Custom finder on the Table |
| Rule about one record's data shape | Entity / Table validation |
| Rule needing the database (uniqueness, FK) | Table `buildRules()` |
| Logic across several tables, or external I/O | Service class |
| Behaviour applied to every request | Middleware |
| Reusable Table behaviour | Behavior |
| Reusable view logic | Helper or View Cell |
| Scheduled / operational task | Command |

A service is a plain PHP class. It takes its collaborators via the constructor,
returns values or throws, and knows nothing about HTTP. That is what makes it
testable without booting the framework.

## Dependency injection

CakePHP ships a DI container. Register services in `Application::services()`,
then type-hint them in controller actions or commands and they are injected.

```php
public function services(ContainerInterface $container): void
{
    $container->add(StripeClient::class);
    $container->add(PaymentService::class)
        ->addArgument(StripeClient::class);
}
```

Prefer constructor injection into services over reaching for static access or
registry lookups inside domain code — it keeps the dependency graph explicit.

## Events

CakePHP dispatches events through its lifecycle (`Model.beforeSave`,
`Controller.beforeRender`, and others). Use events for genuinely cross-cutting
reactions — auditing, notifications — not as a substitute for calling a method.
Overusing events makes control flow hard to follow. Look up exact event names
and payloads with the MCP rather than recalling them.

## Configuration

- `config/app.php` and `config/app_local.php` hold configuration; secrets belong
  in the environment, not in version control.
- Read with `Configure::read('Key.subkey')`, write with `Configure::write()`.
- Prefer injecting configuration into services over calling `Configure` deep in
  domain code, so tests can supply their own values.

## Logging

Use `Cake\Log\Log` (or `LogTrait` where available) rather than `error_log()` or
`echo`. Log at a level that matches severity, and never log credentials, tokens
or full request bodies containing personal data.
