# Controllers

## Keep them thin

A controller action should read input, delegate, and choose a response. If an
action contains business rules, multi-step domain logic or complex queries,
that logic belongs on a Table, an Entity or a service.

```php
class ArticlesController extends AppController
{
    public function index()
    {
        $articles = $this->paginate($this->Articles->find('published'));
        $this->set(compact('articles'));
    }

    public function view(string $id)
    {
        $article = $this->Articles->get($id, contain: ['Users', 'Comments']);
        $this->set(compact('article'));
    }

    public function add()
    {
        $article = $this->Articles->newEmptyEntity();

        if ($this->request->is('post')) {
            $article = $this->Articles->patchEntity($article, $this->request->getData());

            if ($this->Articles->save($article)) {
                $this->Flash->success('The article has been saved.');

                return $this->redirect(['action' => 'index']);
            }

            $this->Flash->error('The article could not be saved.');
        }

        $this->set(compact('article'));
    }
}
```

Note the shape: guard on request method, patch, save, branch, redirect on
success. Deviating from it is usually a sign logic is leaking into the wrong
layer.

## Request

```php
$this->request->getData('title');        // POST/PUT body, optional key
$this->request->getQuery('page');        // query string
$this->request->getParam('id');          // route parameter
$this->request->is('post');              // method test
$this->request->getAttribute('identity');// set by authentication middleware
```

Never trust request data. Filter what reaches `patchEntity()` via
`$_accessible` and/or the `fields` option.

## Response

```php
return $this->redirect(['action' => 'index']);
return $this->response->withType('application/json')->withStringBody($json);
```

For JSON APIs prefer view serialization over hand-building responses:

```php
$this->set(compact('articles'));
$this->viewBuilder()->setOption('serialize', ['articles']);
```

## `get()` and missing records

`get()` throws `RecordNotFoundException` when nothing matches, which the error
handler turns into a 404. That is usually what you want — don't wrap it in a
null check that produces a 200 with empty content.

## AppController

`src/Controller/AppController.php` is for genuinely shared behaviour: loading
common components, authentication setup, shared `beforeFilter()` logic. Resist
letting it accumulate helpers used by one or two controllers.

```php
public function initialize(): void
{
    parent::initialize();

    $this->loadComponent('Flash');
    $this->loadComponent('Authentication.Authentication');
}
```

## Components

Components share *controller-layer* logic — things that need the request or
response. Logic that does not touch HTTP belongs in a service class instead,
where it can be tested without a controller.

## Pagination

Always paginate unbounded lists.

```php
protected array $paginate = [
    'limit' => 25,
    'order' => ['Articles.created' => 'desc'],
];
```

Restrict sortable fields (`sortableFields`) so users cannot sort by arbitrary
columns. Confirm the current option names with the MCP — pagination
configuration changed across major versions.
