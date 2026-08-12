# Conventions

CakePHP infers wiring from names. Get the names right and routing, table
mapping and associations work with no configuration. Get them wrong and you pay
in configuration at every layer.

## Database

| Thing | Convention | Example |
|---|---|---|
| Table name | plural, lower snake_case | `articles`, `blog_posts` |
| Primary key | `id` | `id` |
| Foreign key | singular model + `_id` | `user_id`, `blog_post_id` |
| Join table (belongsToMany) | both tables, alphabetical, plural | `articles_tags` |
| Timestamps | `created`, `modified` | populated by `Timestamp` behavior |

## Classes and files

| Layer | Class | File |
|---|---|---|
| Table | `ArticlesTable` (plural) | `src/Model/Table/ArticlesTable.php` |
| Entity | `Article` (singular) | `src/Model/Entity/Article.php` |
| Controller | `ArticlesController` (plural) | `src/Controller/ArticlesController.php` |
| Component | `AuthComponent` | `src/Controller/Component/AuthComponent.php` |
| Behavior | `SluggableBehavior` | `src/Model/Behavior/SluggableBehavior.php` |
| Helper | `LinkHelper` | `src/View/Helper/LinkHelper.php` |
| Command | `ImportCommand` | `src/Command/ImportCommand.php` |
| Middleware | `TrackingMiddleware` | `src/Middleware/TrackingMiddleware.php` |

The plural/singular distinction is load-bearing: Table classes and Controllers
are plural, Entities are singular.

## Templates

```
templates/Articles/index.php        ArticlesController::index()
templates/Articles/view.php         ArticlesController::view()
templates/layout/default.php        default layout
templates/element/nav.php           reusable partial
```

Directory matches the controller name; file matches the action name.

## URLs

```
/articles              → ArticlesController::index()
/articles/view/3       → ArticlesController::view('3')
/blog-posts/add        → BlogPostsController::add()
```

Dashed URL segments map to CamelCase controllers.

## Naming style

- Classes: `StudlyCaps`
- Methods and variables: `camelCase`
- Table columns: `lower_snake_case`
- Entity properties follow their column names (`$article->user_id`)
- Constants: `UPPER_SNAKE_CASE`

## Associations

Property and alias names follow the association type:

```php
$this->belongsTo('Users');        // $article->user   (singular)
$this->hasMany('Comments');       // $article->comments (plural)
$this->belongsToMany('Tags');     // $article->tags     (plural)
```

## When to break convention

Legacy databases sometimes cannot be renamed. Override explicitly and locally:

```php
public function initialize(array $config): void
{
    parent::initialize($config);

    $this->setTable('tbl_legacy_articles');
    $this->setPrimaryKey('article_id');
    $this->setDisplayField('article_title');

    $this->belongsTo('Users', [
        'foreignKey' => 'author_ref',
    ]);
}
```

Override the specific thing that differs, in the class that owns it. Do not
adopt a project-wide alternative naming scheme — new code should follow the
conventions so the framework's defaults keep working.

## Code style

CakePHP follows PSR-12. Projects generated from the app skeleton include
`cakephp/cakephp-codesniffer`:

```bash
composer cs-check
composer cs-fix
```

Match the surrounding code in the project you are editing.
