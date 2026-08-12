# Testing

CakePHP tests run on PHPUnit. Run them with `vendor/bin/phpunit`.

## Layout

```
tests/
├── Fixture/                      table fixtures
└── TestCase/
    ├── Controller/               integration tests
    ├── Model/Table/              table/query/validation tests
    ├── Model/Entity/
    ├── Service/                  plain unit tests
    └── Middleware/
```

## Integration tests

`IntegrationTestTrait` exercises the full stack — routing, middleware,
controller, view — through simulated HTTP requests. This is the right tool for
"does this endpoint behave correctly".

```php
namespace App\Test\TestCase\Controller;

use Cake\TestSuite\IntegrationTestTrait;
use Cake\TestSuite\TestCase;

class ArticlesControllerTest extends TestCase
{
    use IntegrationTestTrait;

    protected array $fixtures = ['app.Articles', 'app.Users'];

    public function testIndexShowsPublishedArticles(): void
    {
        $this->get('/articles');

        $this->assertResponseOk();
        $this->assertResponseContains('First Article');
    }

    public function testAddPersistsArticle(): void
    {
        $this->enableCsrfToken();
        $this->enableSecurityToken();

        $this->post('/articles/add', [
            'title' => 'New article',
            'body' => 'Body text',
        ]);

        $this->assertRedirect(['controller' => 'Articles', 'action' => 'index']);
        $this->assertSame(1, $this->getTableLocator()->get('Articles')
            ->find()->where(['title' => 'New article'])->count());
    }

    public function testAddRequiresAuthentication(): void
    {
        $this->post('/articles/add', ['title' => 'x']);

        $this->assertRedirectContains('/users/login');
    }
}
```

Useful assertions: `assertResponseOk()`, `assertResponseCode()`,
`assertRedirect()`, `assertResponseContains()`, `assertFlashMessage()`,
`assertResponseError()`.

Enable CSRF and security tokens for POST tests, or requests will be rejected by
middleware and you will misread that as an application failure.

## Unit tests

For Tables, Entities and services, test directly — no HTTP involved.

```php
class ArticlesTableTest extends TestCase
{
    protected array $fixtures = ['app.Articles'];

    protected ArticlesTable $Articles;

    public function setUp(): void
    {
        parent::setUp();
        $this->Articles = $this->getTableLocator()->get('Articles');
    }

    public function testFindPublishedExcludesDrafts(): void
    {
        $titles = $this->Articles->find('published')
            ->all()
            ->extract('title')
            ->toList();

        $this->assertNotContains('Draft article', $titles);
    }

    public function testTitleIsRequired(): void
    {
        $article = $this->Articles->newEntity(['body' => 'no title']);

        $this->assertArrayHasKey('title', $article->getErrors());
    }
}
```

Service classes that take their dependencies through the constructor need no
fixtures and no framework boot — that is the payoff for keeping domain logic out
of controllers.

## Fixtures

Fixtures define test table state. Reference them as `app.Articles` for
application fixtures and `plugin.PluginName.Articles` for plugin ones. In
CakePHP 5 the property is typed:

```php
protected array $fixtures = ['app.Articles', 'app.Users'];
```

Keep fixture data minimal and meaningful. Large fixture sets slow the suite and
obscure which row a test depends on.

## What to test

Worth testing:

- Custom finders return the right rows.
- Validation rejects bad input and accepts good input.
- Application rules (uniqueness, foreign keys) actually block violations.
- Authorization: forbidden users get redirected or refused.
- Domain/service logic, including error paths.
- Anything that has broken before.

Not worth testing: that the framework itself works.

Test behaviour, not implementation. Asserting on the exact SQL a finder produces
makes refactoring painful for no safety gain — assert on the rows returned.
