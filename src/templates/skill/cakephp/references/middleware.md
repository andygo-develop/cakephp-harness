# Middleware

Middleware handles cross-cutting HTTP concerns: error handling, assets, routing,
security headers, authentication, CSRF. It wraps every request.

## The queue

Configured in `Application::middleware()`. **Order is significant.**

```php
public function middleware(MiddlewareQueue $middlewareQueue): MiddlewareQueue
{
    $middlewareQueue
        // Outermost: must be first so it can catch everything after it.
        ->add(new ErrorHandlerMiddleware(Configure::read('Error'), $this))

        ->add(new AssetMiddleware([
            'cacheTime' => Configure::read('Asset.cacheTime'),
        ]))

        // Routing must run before anything that needs route parameters.
        ->add(new RoutingMiddleware($this))

        ->add(new BodyParserMiddleware())

        // CSRF protection after routing, before your application logic.
        ->add(new CsrfProtectionMiddleware(['httponly' => true]));

    return $middlewareQueue;
}
```

The mental model is an onion: the first middleware added is the outermost
layer, so it sees the request first and the response last. Error handling goes
outermost precisely so it can catch exceptions thrown further in.

Positioning helpers exist (`insertBefore()`, `insertAfter()`, `prepend()`) for
inserting into a queue you do not fully control, such as from a plugin.

## Writing middleware

Standard PSR-15: implement `MiddlewareInterface`.

```php
namespace App\Middleware;

use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface;

class SecurityHeadersMiddleware implements MiddlewareInterface
{
    public function process(
        ServerRequestInterface $request,
        RequestHandlerInterface $handler
    ): ResponseInterface {
        $response = $handler->handle($request);

        return $response
            ->withHeader('X-Content-Type-Options', 'nosniff')
            ->withHeader('Referrer-Policy', 'same-origin');
    }
}
```

Two rules that follow from PSR-7 immutability:

- Request and response objects are immutable — `withHeader()` returns a *new*
  instance. Assign the result; mutating in place silently does nothing.
- Call `$handler->handle($request)` exactly once for a normal pass-through.
  Return early without calling it only when deliberately short-circuiting
  (a redirect, a rejection).

To pass data to later layers, use `$request->withAttribute('key', $value)` and
hand the new request to `handle()`.

## When not to use middleware

Middleware runs on every request. Logic that applies to a few actions belongs in
a controller, a component, or authorization policies — not the global queue.

Verify exact class names, namespaces and constructor options with the MCP;
middleware classes have moved between namespaces across major versions.
