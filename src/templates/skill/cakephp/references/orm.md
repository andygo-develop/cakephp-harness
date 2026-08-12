# ORM

The ORM is the part of CakePHP most often misremembered. Verify method names
and options with `search_cakephp_manual` before writing non-trivial queries.

## Table vs Entity

- **Table** (`src/Model/Table/ArticlesTable.php`) — the collection. Queries,
  associations, validation, rules, saving.
- **Entity** (`src/Model/Entity/Article.php`) — one record. Accessors, mutators,
  virtual properties, mass-assignment control.

```php
class ArticlesTable extends Table
{
    public function initialize(array $config): void
    {
        parent::initialize($config);

        $this->setTable('articles');
        $this->setDisplayField('title');
        $this->setPrimaryKey('id');

        $this->addBehavior('Timestamp');

        $this->belongsTo('Users');
        $this->hasMany('Comments');
        $this->belongsToMany('Tags');
    }
}
```

## Associations

| Type | Meaning | FK location |
|---|---|---|
| `belongsTo` | Article belongs to User | on articles |
| `hasOne` | User has one Profile | on profiles |
| `hasMany` | Article has many Comments | on comments |
| `belongsToMany` | Article ↔ Tags | join table (`articles_tags`) |

Load associated data explicitly — `contain()` — rather than relying on lazy
access in loops, which produces N+1 queries.

```php
$articles = $this->Articles->find()
    ->contain(['Users', 'Tags'])
    ->where(['Articles.published' => true])
    ->orderBy(['Articles.created' => 'DESC']);
```

## Queries

Queries are lazy; nothing executes until you iterate or call an execution
method (`all()`, `first()`, `toArray()`, `count()`).

```php
$query = $this->Articles->find()
    ->select(['id', 'title'])
    ->where(['published' => true, 'created >=' => $since])
    ->orderBy(['created' => 'DESC'])   // 5.x: orderBy(), not order()
    ->limit(10);

$results = $query->all();
```

Conditions arrays are parameterised — this is the safe way to build SQL.
Operators go inside the key: `'created >=' => $date`, `'id IN' => $ids`,
`'title LIKE' => "%{$term}%"` (the *value* is still bound, so this is safe).

## Custom finders

Reusable query logic belongs on the Table, not repeated in controllers.

```php
public function findPublished(SelectQuery $query, array $options = []): SelectQuery
{
    return $query->where(['Articles.published' => true]);
}
```

Then `$this->Articles->find('published')`. Finders compose:
`->find('published')->find('recent')`.

## Saving

```php
$article = $this->Articles->newEmptyEntity();
$article = $this->Articles->patchEntity($article, $this->request->getData());

if ($this->Articles->save($article)) {
    // saved
} else {
    $errors = $article->getErrors();
}
```

`save()` runs validation and then application rules. It returns the entity or
`false` — always check. For multi-step writes that must succeed together, wrap
them in a transaction.

## Validation vs rules

Two distinct mechanisms, and using the wrong one is a common design error.

**Validation** — shape of incoming data, no database needed. Runs on
`newEntity()`/`patchEntity()`.

```php
public function validationDefault(Validator $validator): Validator
{
    $validator
        ->requirePresence('title', 'create')
        ->notEmptyString('title', 'A title is required')
        ->maxLength('title', 255)
        ->email('contact_email', false, 'Invalid email');

    return $validator;
}
```

**Rules** — integrity that requires the database. Runs during `save()`.

```php
public function buildRules(RulesChecker $rules): RulesChecker
{
    $rules->add($rules->isUnique(['email']), ['errorField' => 'email']);
    $rules->add($rules->existsIn(['user_id'], 'Users'));

    return $rules;
}
```

Uniqueness in `validationDefault()` is a bug: validation may run without a
database round trip, and it races. Put it in `buildRules()`.

## Entities

```php
class Article extends Entity
{
    protected array $_accessible = [
        'title' => true,
        'body' => true,
        'published' => true,
        // 'user_id' deliberately omitted — never mass-assignable
        '*' => false,
    ];

    protected function _getSlug(): string
    {
        return Text::slug(strtolower($this->title));
    }
}
```

`$_accessible` is a security control, not a formality — see
`references/security.md`.

## Performance

- `contain()` what you need; avoid N+1 access inside loops.
- `select()` only the columns required for large result sets.
- Use `->all()` and collection methods rather than materialising huge arrays.
- Paginate anything unbounded.
- For bulk updates, prefer a single `updateAll()`/`deleteAll()` over per-entity
  saves — but note these bypass rules and events by design.
