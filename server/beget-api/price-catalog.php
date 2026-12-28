<?php
declare(strict_types=1);

function eft_price_can_edit(array $user): bool {
    if ($user['role'] === 'viewer') return false;
    return !empty($_SESSION['price_editor_unlocked']) || ($user['role'] === 'admin' && empty($_SESSION['price_editor_locked']));
}

function eft_price_require_edit(array $user): void {
    if (!eft_price_can_edit($user)) eft_json(['ok' => false, 'code' => 'price_editor_locked', 'message' => 'Разблокируйте редактор общего прайса.'], 403);
}

function eft_price_seed(PDO $pdo): void {
    $owner = $pdo->query("SELECT id FROM eft_users WHERE role = 'admin' AND active = 1 ORDER BY id LIMIT 1")->fetchColumn();
    if (!$owner) return;
    $seed = file_get_contents(__DIR__ . '/price-catalog.seed.json');
    if (!$seed) throw new RuntimeException('Missing price catalog seed');
    $statement = $pdo->prepare("INSERT IGNORE INTO eft_shared_documents (document_key, revision, payload, updated_by) VALUES ('price-catalog', 1, ?, ?)");
    $statement->execute([$seed, (int)$owner]);
}

// Apply the approved door and threshold rates once, under the catalog row lock.
// Subsequent changes in the price editor take precedence over this release.
function eft_price_interior_doors_514(PDO $pdo, array &$payload, array $seed, array &$before, array &$added): void {
    $done = $pdo->query("SELECT 1 FROM eft_audit_log WHERE entity_type='price-catalog' AND entity_id='interior-doors-514' AND action_name='release.prices' LIMIT 1");
    if ($done->fetchColumn()) return;
    $rates = ['MAT-180' => 14500, 'LAB-068' => 9000, 'MAT-217' => 250, 'LAB-120' => 300];
    foreach ($rates as $id => $price) {
        $key = strncmp($id, 'MAT-', 4) === 0 ? 'priceMat' : 'priceLab';
        // Missing positions are inserted by the normal seed loop below.
        $i = array_search($id, array_column($payload[$key], 'id'), true);
        if ($i === false) continue;
        if ($payload[$key][$i]['unit'] !== 'шт') throw new RuntimeException('Unexpected door catalog unit');
        $row = $payload[$key][$i];
        $row['price'] = $price;
        unset($row['pricePending']);
        if ($id === 'MAT-217') {
            foreach (['name','priceEstimated','priceNote'] as $field) $row[$field] = $seed[$id][$field];
        }
        if ($row == $payload[$key][$i]) continue;
        $before[$id] = json_encode($payload[$key][$i], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        $added[] = $payload[$key][$i] = $row;
    }
    $pdo->prepare("INSERT INTO eft_audit_log (action_name, entity_type, entity_id, details) VALUES ('release.prices', 'price-catalog', 'interior-doors-514', ?)")
        ->execute([json_encode($rates, JSON_THROW_ON_ERROR)]);
}

// Migrate only the previous standard rates, once, within the same price revision.
function eft_price_stairs_slate_521(PDO $pdo, array &$payload, array $seed, array &$before, array &$added): void {
    $done = $pdo->query("SELECT 1 FROM eft_audit_log WHERE entity_type='price-catalog' AND entity_id='stairs-slate-521' AND action_name='release.prices' LIMIT 1");
    if ($done->fetchColumn()) return;
    $oldRates = ['LAB-044' => [8000,'шт'], 'LAB-ROOF-SLATE' => [700,'м2']];
    foreach ($payload['priceLab'] as $i => $old) {
        $id = $old['id'];
        if (!isset($oldRates[$id], $seed[$id])) continue;
        [$price,$unit] = $oldRates[$id];
        if ($old['unit'] !== $unit || (float)$old['price'] !== (float)$price) continue;
        $before[$id] = json_encode($old, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        $row = array_replace($old, $seed[$id]);
        unset($row['pricePending']);
        $added[] = $payload['priceLab'][$i] = $row;
    }
    $pdo->prepare("INSERT INTO eft_audit_log (action_name, entity_type, entity_id, details) VALUES ('release.prices','price-catalog','stairs-slate-521',?)")
        ->execute([json_encode(array_intersect_key($seed, $oldRates), JSON_THROW_ON_ERROR)]);
}

// Append missing IDs, retaining existing rows outside explicit release migrations.
function eft_price_add_bundled_positions(PDO $pdo): void {
    $owner = $pdo->query("SELECT id FROM eft_users WHERE role = 'admin' AND active = 1 ORDER BY id LIMIT 1")->fetchColumn();
    if (!$owner) return;
    $seed = json_decode((string)file_get_contents(__DIR__ . '/price-catalog.seed.json'), true, 512, JSON_THROW_ON_ERROR);
    $newRows = $seed['priceMat'] ?? [];
    $newLabor = $seed['priceLab'] ?? [];
    $pdo->beginTransaction();
    try {
        $statement = $pdo->query("SELECT revision, payload FROM eft_shared_documents WHERE document_key = 'price-catalog' FOR UPDATE");
        $stored = $statement->fetch();
        if (!$stored) { $pdo->commit(); return; }
        $payload = json_decode((string)$stored['payload'], true, 512, JSON_THROW_ON_ERROR);
        $existing = array_column(array_merge($payload['priceMat'] ?? [], $payload['priceLab'] ?? []), null, 'id');
        $added = [];
        $before = [];
        eft_price_interior_doors_514($pdo, $payload, array_column($newRows, null, 'id'), $before, $added);
        eft_price_stairs_slate_521($pdo, $payload, array_column($newLabor, null, 'id'), $before, $added);
        // Only untouched zero placeholders from the pre-485 catalog. An employee
        // edit removes priceNote, even when the new price is intentionally zero.
        $placeholders = [
            'MAT-FOUNDATION-STONE' => 'Позиция добавлена без цены: ориентир из пакета не заменяет действующий прайс.',
            'MAT-FOUNDATION-XPS' => 'Выберите марку и толщину и задайте проектную цену.',
        ];
        $seedById = array_column($newRows, null, 'id');
        foreach ($payload['priceMat'] ?? [] as $i => $old) {
            $id = $old['id'];
            if (!isset($placeholders[$id], $seedById[$id]) || ($old['pricePending'] ?? false) !== true
                || (float)$old['price'] !== 0.0 || ($old['priceNote'] ?? '') !== $placeholders[$id]
                || $old['unit'] !== $seedById[$id]['unit'] || $old['name'] !== $seedById[$id]['name']) continue;
            $before[$id] = json_encode($old, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            $updated = array_replace($old, $seedById[$id]);
            unset($updated['pricePending']);
            $added[] = $payload['priceMat'][$i] = $updated;
        }
        foreach ($newRows as $row) {
            if (isset($existing[$row['id']])) {
                continue;
            }
            $payload['priceMat'][] = $row;
            $added[] = $row;
        }
        foreach ($newLabor as $row) {
            if (isset($existing[$row['id']])) {
                continue;
            }
            $payload['priceLab'][] = $row;
            $added[] = $row;
        }
        if ($added) {
            $revision = (int)$stored['revision'] + 1;
            $update = $pdo->prepare("UPDATE eft_shared_documents SET revision = ?, payload = ?, updated_by = ?, updated_at = NOW() WHERE document_key = 'price-catalog'");
            $update->execute([$revision, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), (int)$owner]);
            $history = $pdo->prepare('INSERT INTO eft_price_history (revision, catalog_key, catalog_id, before_row, after_row, changed_by, changed_at) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())');
            foreach ($added as $row) $history->execute([$revision, $row['kind'] === 'labor' ? 'priceLab' : 'priceMat', $row['id'], $before[$row['id']] ?? null, json_encode($row, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), (int)$owner]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}

// Older confirmations only stored a revision. Require continuous before-images.
function eft_price_previous(PDO $pdo, array $row): ?array {
    $rows = json_decode($row['payload'], true);
    $current = (int)$row['revision'];
    $target = (int)$row['confirmed_revision'];
    $query = $pdo->prepare('SELECT revision,catalog_key,catalog_id,before_row FROM eft_price_history WHERE revision > ? AND revision <= ? ORDER BY revision DESC, id DESC');
    $query->execute([$target,$current]);
    $seen = [];
    foreach ($query as $change) {
        $key = $change['catalog_key'];
        if (!isset($rows[$key])) return null;
        $seen[(int)$change['revision']] = true;
        $i = array_search($change['catalog_id'], array_column($rows[$key], 'id'), true);
        if ($i !== false) array_splice($rows[$key], $i, 1);
        if ($change['before_row'] !== null) {
            $before = json_decode($change['before_row'], true);
            if (!isset($before['id'], $before['price'])) return null;
            $rows[$key][] = $before;
        }
    }
    return count($seen) === $current - $target ? $rows : null;
}

function eft_price_read(PDO $pdo): array {
    // Bundled rows are installed by migrate.php. Polling must not lock or change the price list.
    $sql = "SELECT d.revision, d.payload, d.updated_at, u.display_name AS updated_by,
                   c.revision AS confirmed_revision, c.payload AS confirmed_payload, c.updated_at AS confirmed_at, author.display_name AS confirmed_by
            FROM eft_shared_documents d
            JOIN eft_users u ON u.id = d.updated_by
            LEFT JOIN eft_shared_documents c ON c.document_key = 'price-catalog-confirmed'
            LEFT JOIN eft_users author ON author.id = c.updated_by
            WHERE d.document_key = 'price-catalog'";
    $row = $pdo->query($sql)->fetch();
    if (!$row) {
        eft_price_seed($pdo);
        $row = $pdo->query($sql)->fetch();
        if (!$row) throw new RuntimeException('Price catalog could not be initialized');
    }
    $confirmed = json_decode((string)($row['confirmed_payload'] ?? ''), true);
    if ($row['confirmed_revision'] && (int)$row['confirmed_revision'] < (int)$row['revision']
        && !isset($confirmed['priceLab'], $confirmed['priceMat'])) {
        $confirmed = eft_price_previous($pdo, $row);
    }
    return ['revision' => (int)$row['revision'], 'payload' => json_decode($row['payload'], true),
        'confirmedPayload' => (int)$row['confirmed_revision'] < (int)$row['revision'] ? $confirmed : null,
        'updatedAt' => $row['updated_at'], 'updatedBy' => $row['updated_by'],
        'confirmation' => $row['confirmed_revision'] === null ? null : [
            'revision' => (int)$row['confirmed_revision'], 'by' => $row['confirmed_by'],
            'at' => str_replace(' ', 'T', $row['confirmed_at']) . 'Z'
        ]];
}

// A review is separate from pricing. An unchanged catalog keeps its revision and original reviewer.
function eft_price_confirm(PDO $pdo, array $user, int $revision): array {
    eft_price_require_edit($user);
    eft_price_read($pdo);
    $pdo->beginTransaction();
    try {
        $snapshot = $pdo->query("SELECT revision, payload FROM eft_shared_documents WHERE document_key = 'price-catalog' FOR UPDATE")->fetch();
        $current = (int)$snapshot['revision'];
        if ($current !== $revision) {
            $pdo->rollBack();
            eft_json(['ok' => false, 'code' => 'price_conflict', 'currentRevision' => $current,
                'message' => 'Прайс изменился. Проверьте новую версию перед подтверждением.'], 409);
        }
        $confirmed = (int)$pdo->query("SELECT revision FROM eft_shared_documents WHERE document_key = 'price-catalog-confirmed' FOR UPDATE")->fetchColumn();
        if ($confirmed !== $revision) {
            $save = $pdo->prepare("INSERT INTO eft_shared_documents (document_key, revision, payload, updated_by, updated_at)
                VALUES ('price-catalog-confirmed', ?, ?, ?, UTC_TIMESTAMP())
                ON DUPLICATE KEY UPDATE revision = ?, payload = ?, updated_by = ?, updated_at = UTC_TIMESTAMP()");
            $save->execute([$revision, $snapshot['payload'], (int)$user['id'], $revision, $snapshot['payload'], (int)$user['id']]);
        }
        $result = eft_price_read($pdo);
        $pdo->commit();
        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}

function eft_price_project(PDO $pdo, array $payload): array {
    $catalog = eft_price_read($pdo);
    $payload['priceMat'] = $catalog['payload']['priceMat'];
    $payload['priceLab'] = $catalog['payload']['priceLab'];
    $payload['sharedPriceCatalog'] = ['revision' => $catalog['revision'], 'source' => 'server'];
    return $payload;
}

function eft_price_row(array $row, string $key, string $id): array {
    if (!preg_match('/^[A-Za-z0-9_-]{1,100}$/', $id) || ($row['id'] ?? '') !== $id || !isset($row['price']) || !is_numeric($row['price']) || !is_finite((float)$row['price']) || (float)$row['price'] < 0 || (float)$row['price'] > 1000000000) {
        eft_json(['ok' => false, 'code' => 'invalid_price', 'message' => 'Укажите корректный код и цену от 0 до 1 млрд рублей.'], 422);
    }
    foreach (['name' => 300, 'cat' => 120, 'unit' => 30] as $field => $limit) {
        if (!is_string($row[$field] ?? null) || trim($row[$field]) === '' || mb_strlen($row[$field]) > $limit) eft_json(['ok' => false, 'code' => 'invalid_price_row', 'message' => 'Заполните название, категорию и единицу измерения.'], 422);
    }
    $row['kind'] = $key === 'priceMat' ? 'material' : 'labor';
    $row['price'] = round((float)$row['price'], 2);
    $row['pricePending'] = $row['price'] <= 0;
    unset($row['priceEstimated'], $row['priceNote']);
    return $row;
}

function eft_price_update(PDO $pdo, array $user, array $input): array {
    if (array_key_exists('confirmRevision', $input)) {
        if (array_key_exists('changes', $input) || !is_int($input['confirmRevision']) || $input['confirmRevision'] < 1) {
            eft_json(['ok' => false, 'code' => 'invalid_confirmation', 'message' => 'Сначала сохраните изменения, затем подтвердите версию прайса.'], 422);
        }
        return eft_price_confirm($pdo, $user, $input['confirmRevision']);
    }
    $changes = $input['changes'] ?? null;
    if (!is_array($changes) || !$changes || count($changes) > 2000) eft_json(['ok' => false, 'code' => 'invalid_changes', 'message' => 'Нет корректных изменений прайса.'], 422);
    // Validate before locking: bad input must not leave a partially saved catalog.
    $unique = [];
    foreach ($changes as &$change) {
        $key = (string)($change['key'] ?? ''); $id = (string)($change['id'] ?? '');
        if (!in_array($key, ['priceMat','priceLab'], true) || !is_array($change['after'] ?? null) || isset($unique[$id])) eft_json(['ok' => false, 'code' => 'invalid_changes', 'message' => 'Некорректные или повторные позиции прайса.'], 422);
        $unique[$id] = true;
        $change['after'] = eft_price_row($change['after'], $key, $id);
    }
    unset($change);
    eft_price_read($pdo);
    $pdo->beginTransaction();
    $stored = $pdo->query("SELECT revision, payload FROM eft_shared_documents WHERE document_key = 'price-catalog' FOR UPDATE")->fetch();
    $payload = json_decode($stored['payload'], true);
    $revision = (int)$stored['revision'];
    $saved = [];
    foreach ($changes as $change) {
        $key = $change['key']; $id = $change['id']; $position = null; $old = null;
        foreach ($payload[$key] as $i => $row) if ($row['id'] === $id) { $position = $i; $old = $row; break; }
        // Compare the actual row, allowing disjoint edits from different revisions.
        if ($old != ($change['before'] ?? null)) {
            $pdo->rollBack();
            eft_json(['ok' => false, 'code' => 'price_conflict', 'message' => 'Эта позиция уже изменена другим сотрудником. Обновите прайс и проверьте новую цену.', 'catalogId' => $id, 'currentRevision' => $revision], 409);
        }
        if ($old && $old['unit'] !== $change['after']['unit']) {
            $pdo->rollBack(); eft_json(['ok' => false, 'code' => 'unit_change_forbidden', 'message' => 'Единица существующей позиции связана с расчётами. Создайте новую позицию для другой единицы.'], 422);
        }
        if ($old && $old['name'] !== $change['after']['name']) {
            $pdo->rollBack(); eft_json(['ok' => false, 'code' => 'catalog_identity_change_forbidden', 'message' => 'Название существующей позиции связано с расчётами и не меняется импортом прайса. Создайте отдельную позицию.'], 422);
        }
        $other = $key === 'priceMat' ? 'priceLab' : 'priceMat';
        foreach ($payload[$other] as $row) if ($row['id'] === $id) { $pdo->rollBack(); eft_json(['ok' => false, 'code' => 'duplicate_catalog_id', 'message' => 'Код уже используется в другом разделе.'], 422); }
        if ($old == $change['after']) continue;
        if ($position === null) $payload[$key][] = $change['after']; else $payload[$key][$position] = $change['after'];
        $saved[] = [$key, $id, $old, $change['after']];
    }
    if ($saved) {
        ++$revision;
        $statement = $pdo->prepare("UPDATE eft_shared_documents SET revision = ?, payload = ?, updated_by = ?, updated_at = NOW() WHERE document_key = 'price-catalog'");
        $statement->execute([$revision, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), (int)$user['id']]);
        $history = $pdo->prepare('INSERT INTO eft_price_history (revision, catalog_key, catalog_id, before_row, after_row, changed_by, changed_at) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())');
        foreach ($saved as [$key, $id, $old, $after]) $history->execute([$revision, $key, $id, $old === null ? null : json_encode($old, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), json_encode($after, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), (int)$user['id']]);
    }
    $pdo->commit();
    return eft_price_read($pdo);
}
