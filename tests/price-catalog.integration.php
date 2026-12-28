<?php
declare(strict_types=1);
// Runs only against an isolated CI database, never against Beget credentials.
final class ApiResponse extends RuntimeException { public array $body; public int $status; public function __construct(array $body, int $status) { parent::__construct($body['code'] ?? 'response'); $this->body = $body; $this->status = $status; } }
function eft_json(array $body, int $status = 200): void { throw new ApiResponse($body, $status); }
function check(bool $value, string $label): void { if (!$value) throw new RuntimeException($label); }
function reject(callable $call, string $code): void { try { $call(); } catch (ApiResponse $error) { check(($error->body['code'] ?? '') === $code, 'Expected ' . $code . ', got ' . $error->getMessage()); return; } throw new RuntimeException('Expected rejection ' . $code); }
require __DIR__ . '/../server/beget-api/price-catalog.php';
$dsn = (string)getenv('EFT_PRICE_TEST_DSN');
if (!str_contains($dsn, 'dbname=eft_price_test')) throw new RuntimeException('An isolated eft_price_test database is required');
$pdo = new PDO($dsn, (string)getenv('EFT_PRICE_TEST_USER'), (string)getenv('EFT_PRICE_TEST_PASSWORD'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
foreach (preg_split('/;\s*(?:\r?\n|$)/', file_get_contents(__DIR__ . '/../server/beget-api/schema.sql')) as $sql) if (trim($sql)) $pdo->exec($sql);
$pdo->exec("INSERT INTO eft_users (username, display_name, password_hash, role) VALUES ('price-admin', 'Администратор', 'test', 'admin'), ('price-manager', 'Сотрудник', 'test', 'manager')");
$admin = ['id' => 1, 'role' => 'admin']; $manager = ['id' => 2, 'role' => 'manager']; $_SESSION = [];
check(eft_price_can_edit($admin), 'Admin access'); check(!eft_price_can_edit($manager), 'Manager starts locked'); check(!eft_price_can_edit(['role' => 'viewer']), 'Viewer read-only');
reject(fn() => eft_price_require_edit($manager), 'price_editor_locked');
$_SESSION['price_editor_unlocked'] = true; check(eft_price_can_edit($manager), 'Server unlock');
$_SESSION = ['price_editor_locked' => true]; check(!eft_price_can_edit($admin), 'Admin explicit lock'); $_SESSION = [];
$base = eft_price_read($pdo); check($base['revision'] === 1, 'Seed revision');
check($base['confirmation'] === null, 'No implicit approval on startup');
$review = fn($user, $version) => eft_price_update($pdo, $user, ['confirmRevision' => $version]);
reject(fn() => $review($manager, 1), 'price_editor_locked');
reject(fn() => $review(['role'=>'viewer'], 1), 'price_editor_locked');
reject(fn() => $review($admin, '1'), 'invalid_confirmation');
reject(fn() => eft_price_update($pdo, $admin, ['confirmRevision'=>1, 'changes'=>[]]), 'invalid_confirmation');
$approved = $review($admin, 1);
check($approved['revision'] === 1 && $approved['payload'] === $base['payload'], 'Review does not edit catalog');
check($approved['confirmation']['revision'] === 1 && $approved['confirmation']['by'] === 'Администратор', 'Server reviewer');
$_SESSION['price_editor_unlocked'] = true;
check($review($manager, 1)['confirmation'] === $approved['confirmation'], 'Repeated approval keeps first author');
$a = $base['payload']['priceMat'][0]; $b = $base['payload']['priceMat'][1];
$patch = fn(array $old, float $price): array => ['key' => 'priceMat', 'id' => $old['id'], 'before' => $old, 'after' => array_merge($old, ['price' => $price])];
$result = eft_price_update($pdo, $admin, ['revision' => 1, 'changes' => [$patch($a, 1700)]]);
check($result['revision'] === 2, 'Price revision increment');
check($result['confirmation']['revision'] === 1, 'Review does not carry over');
check($result['confirmedPayload']['priceMat'][0]['price'] == $a['price'], 'Confirmed prices remain a snapshot');
$pdo->exec("UPDATE eft_shared_documents SET payload='{}' WHERE document_key='price-catalog-confirmed'");
$legacy = eft_price_read($pdo);
check(array_column($legacy['confirmedPayload']['priceMat'], 'price', 'id')[$a['id']] == $a['price'], 'Recover a legacy review from recorded history');
reject(fn() => $review($manager, 1), 'price_conflict');
check($review($manager, 2)['confirmation']['by'] === 'Сотрудник', 'Unlocked manager approves');
check(eft_price_read($pdo)['confirmation']['revision'] === 2, 'Approval persists for all users');
// A concurrent edit of another row is allowed even when its revision is older.
$result = eft_price_update($pdo, $manager, ['revision' => 1, 'changes' => [$patch($b, 4100)]]);
check($result['revision'] === 3, 'Disjoint concurrent edit');
reject(fn() => eft_price_update($pdo, $manager, ['changes' => [$patch($a, 1800)]]), 'price_conflict');
check(eft_price_read($pdo)['revision'] === 3, 'Conflict preserves revision');
check((int)$pdo->query('SELECT COUNT(*) FROM eft_price_history')->fetchColumn() === 2, 'Only successful edits have history');
$oldC = $base['payload']['priceMat'][2];
reject(fn() => eft_price_update($pdo, $admin, ['changes' => [$patch($oldC, 500), $patch($a, 2000)]]), 'price_conflict');
check(eft_price_read($pdo)['payload']['priceMat'][2]['price'] == $oldC['price'], 'Atomic rollback of earlier bulk row');
reject(fn() => eft_price_update($pdo, $admin, ['changes' => [$patch($oldC, -1)]]), 'invalid_price');
$wrongUnit = $patch($oldC, 2000); $wrongUnit['after']['unit'] = 'км';
reject(fn() => eft_price_update($pdo, $admin, ['changes' => [$wrongUnit]]), 'unit_change_forbidden');
$wrongName = $patch($oldC, 2000); $wrongName['after']['name'] = 'Другая позиция';
reject(fn() => eft_price_update($pdo, $admin, ['changes' => [$wrongName]]), 'catalog_identity_change_forbidden');
$history = $pdo->query('SELECT * FROM eft_price_history ORDER BY id')->fetchAll();
check(json_decode($history[0]['before_row'], true)['price'] == $a['price'], 'History previous price');
check(json_decode($history[0]['after_row'], true)['price'] === 1700, 'History saved price');
check((int)$history[1]['changed_by'] === 2, 'History author');
$snapshot = eft_price_project($pdo, ['priceMat' => [['id' => $a['id'], 'price' => 1]], 'meta' => ['projectNum' => '5']]);
check($snapshot['priceMat'][0]['price'] === 1700, 'Old project receives current price');
check($snapshot['sharedPriceCatalog']['revision'] === 3, 'Snapshot revision');
eft_price_seed($pdo); check(eft_price_read($pdo)['revision'] === 3, 'Redeploy preserves edited catalog');
// Simulate an older live catalog, then deploy only the newly approved positions.
$legacy = eft_price_read($pdo)['payload'];
foreach (['priceMat'=>['MAT-180'=>9500,'MAT-217'=>900], 'priceLab'=>['LAB-068'=>7500,'LAB-044'=>8000,'LAB-ROOF-SLATE'=>700]] as $key=>$oldRates) {
    foreach ($legacy[$key] as $i=>$row) {
        if (isset($oldRates[$row['id']])) $legacy[$key][$i]['price']=$oldRates[$row['id']];
        if ($row['id']==='MAT-217') $legacy[$key][$i]['name']='Порог межкомнатный';
        if ($row['id']==='LAB-044') $legacy[$key][$i]['unit']='шт';
    }
}
$bundledIds = ['MAT-250', 'MAT-251', 'MAT-252', 'MAT-PILE-KIT-108-2500', 'MAT-PILE-KIT-89-3000', 'MAT-PILE-KIT-89-2500', 'MAT-PILE-KIT-76-2500', 'MAT-SIP-BOARD-KIT-124', 'MAT-SIP-BOARD-KIT-174', 'MAT-SIP-BOARD-KIT-224', 'MAT-TERRACE-BOARD-28-145'];
$bundledIds = array_merge($bundledIds, ['MAT-DELIVERY-CABIN','MAT-DELIVERY-CABIN-TRIP','MAT-DELIVERY-TOTAL','MAT-DELIVERY-WASTE','ENG-MAT-BOREHOLE']);
$legacy['priceMat'] = array_values(array_filter($legacy['priceMat'], static fn($row) => !in_array($row['id'], $bundledIds, true)));
$statement = $pdo->prepare("UPDATE eft_shared_documents SET payload = ? WHERE document_key = 'price-catalog'");
$statement->execute([json_encode($legacy, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
eft_price_add_bundled_positions($pdo);
$bundled = eft_price_read($pdo);
check($bundled['revision'] === 4, 'New package revision');
check(array_column($bundled['payload']['priceMat'], 'price', 'id')['ENG-MAT-BOREHOLE'] == 250000, 'Borehole reference rate');
$rates = array_column(array_merge($bundled['payload']['priceMat'],$bundled['payload']['priceLab']),'price','id');
check($rates['MAT-180'] == 14500 && $rates['LAB-068'] == 9000 && $rates['MAT-217'] == 250 && $rates['LAB-120'] == 300,'Door package and threshold rates');
check($rates['LAB-044'] == 4500 && $rates['LAB-ROOF-SLATE'] == 1350 && array_column($bundled['payload']['priceLab'],'unit','id')['LAB-044']==='м2','Stair footprint and slate rates');
check((int)$pdo->query("SELECT COUNT(*) FROM eft_price_history WHERE revision=4 AND before_row IS NOT NULL AND catalog_id IN ('LAB-044','LAB-ROOF-SLATE')")->fetchColumn()===2,'Stairs and slate history');
check($rates['MAT-DELIVERY-CABIN'] == 45000 && $rates['MAT-DELIVERY-CABIN-TRIP'] == 25000 && $rates['MAT-DELIVERY-WASTE'] == 9000 && $rates['MAT-DELIVERY-TOTAL'] === 0,'Delivery services and manual total');
check((int)$pdo->query("SELECT COUNT(*) FROM eft_price_history WHERE revision=4 AND before_row IS NOT NULL AND catalog_id IN ('MAT-180','LAB-068','MAT-217')")->fetchColumn()===3,'All changed door rates have before images');
check(count(array_filter($bundled['payload']['priceMat'], static fn($row) => in_array($row['id'], $bundledIds, true))) === count($bundledIds), 'All bundled positions inserted');
check($bundled['payload']['priceMat'][0]['price'] === 1700, 'Existing edited price preserved');
eft_price_add_bundled_positions($pdo);
check(eft_price_read($pdo)['revision'] === 4, 'Package migration is idempotent');
$older = $bundled['payload'];
foreach ($older['priceMat'] as $i => $row) {
    if ($row['id'] === 'MAT-FOUNDATION-STONE') {
        $older['priceMat'][$i]['price'] = 0;
        $older['priceMat'][$i]['pricePending'] = true;
        $older['priceMat'][$i]['priceNote'] = 'Позиция добавлена без цены: ориентир из пакета не заменяет действующий прайс.';
    }
    if ($row['id'] === 'MAT-FOUNDATION-XPS') $older['priceMat'][$i]['price'] = 1405;
}
$statement->execute([json_encode($older, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
eft_price_add_bundled_positions($pdo);
eft_price_add_bundled_positions($pdo);
$migrated = eft_price_read($pdo);
$prices = array_column($migrated['payload']['priceMat'], 'price', 'id');
check($migrated['revision'] === 5 && $prices['MAT-FOUNDATION-STONE'] === 2520 && $prices['MAT-FOUNDATION-XPS'] === 1405, 'Only untouched slab placeholders updated once');
check((int)$pdo->query("SELECT COUNT(*) FROM eft_price_history WHERE revision=5 AND before_row IS NOT NULL")->fetchColumn() === 1, 'Placeholder change is reversible');
$later = $migrated['payload'];
foreach ($later['priceLab'] as $i=>$row) if ($row['id']==='LAB-068') $later['priceLab'][$i]['price']=7500;
$statement->execute([json_encode($later, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
eft_price_add_bundled_positions($pdo);
check(array_column(eft_price_read($pdo)['payload']['priceLab'],'price','id')['LAB-068']===7500,'Subsequent edits survive later deployments');
echo "Price catalog integration passed: access, history, atomic edits, concurrent conflicts, current project prices.\n";
