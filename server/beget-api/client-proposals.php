<?php
declare(strict_types=1);

// A public link addresses a client snapshot only. It is never a project identifier.
function eft_proposal_token(string $id, string $secret): string {
    return $id . '.' . substr(hash_hmac('sha256', 'eft-proposal-v1:' . $id, $secret), 0, 40);
}

function eft_proposal_metadata(array $row, string $secret): array {
    return [
        'id' => $row['share_id'], 'token' => eft_proposal_token($row['share_id'], $secret),
        'number' => $row['project_number'], 'prices' => (bool)$row['show_prices'],
        'created' => (int)$row['created_ts'], 'expires' => (int)$row['expires_ts'],
        'views' => (int)$row['open_count'], 'revision' => $row['revision'],
    ];
}

function eft_proposal_check(bool $ok): void {
    if (!$ok) throw new InvalidArgumentException('Invalid presentation');
}
function eft_proposal_fields($value, array $keys): void {
    eft_proposal_check(is_array($value) && !array_diff(array_keys($value), $keys));
}
function eft_proposal_numbers($values): void {
    eft_proposal_check(is_array($values));
    foreach ($values as $number) eft_proposal_check(is_numeric($number) && is_finite((float)$number));
}
function eft_proposal_polygon($points): void {
    eft_proposal_check(is_array($points));
    foreach ($points as $point) eft_proposal_numbers($point);
}
function eft_validate_proposal(array $p): void {
    eft_proposal_fields($p,['number','date','demo','width','length','area','roomsArea','outdoor','floors','model','sections','labor','total','localPrices','specs']);
    eft_proposal_check(is_string($p['number']??null) && strlen($p['number'])<=400 && is_string($p['date']??null));
    eft_proposal_numbers([$p['width']??null,$p['length']??null,$p['area']??null,$p['roomsArea']??null,$p['outdoor']??null]);
    foreach (['labor','demo','localPrices'] as $k) eft_proposal_check(!array_key_exists($k,$p)||is_bool($p[$k]));
    $priced = array_key_exists('total',$p);
    if ($priced) eft_proposal_numbers([$p['total']]);
    else eft_proposal_check(!array_key_exists('localPrices',$p));
    foreach (['floors','specs','sections','model'] as $k) eft_proposal_check(is_array($p[$k]??null));
    eft_proposal_check(!empty($p['floors']));
    foreach ($p['floors'] as $f) {
        eft_proposal_fields($f,['floor','outline','rooms','openings','walls','platforms']);
        eft_proposal_check(is_numeric($f['floor']??null));
        foreach (['outline','rooms','openings','walls','platforms'] as $k) eft_proposal_check(is_array($f[$k]??null));
        eft_proposal_polygon($f['outline']);
        eft_proposal_polygon($f['walls']);
        foreach ($f['platforms'] as $points) eft_proposal_polygon($points);
        foreach ($f['openings'] as $o) {
            eft_proposal_check(is_bool($o[0]??null) && count($o)===5);
            eft_proposal_numbers(array_slice($o,1));
        }
        foreach ($f['rooms'] as $r) {
            eft_proposal_fields($r,['name','points','label','area']);
            eft_proposal_check(is_string($r['name']??null) && is_numeric($r['area']??null));
            eft_proposal_polygon($r['points']??null);
            eft_proposal_numbers($r['label']??null);
        }
    }
    foreach ($p['sections'] as $s) {
        eft_proposal_fields($s,$priced?['title','cost','items']:['title','items']);
        eft_proposal_check(is_string($s['title']??null) && is_array($s['items']??null));
        if ($priced) eft_proposal_numbers([$s['cost']??null]);
        foreach ($s['items'] as $line) eft_proposal_check(is_array($line) && count($line)===3 &&
            is_string($line[0]??null) && is_numeric($line[1]??null) && is_string($line[2]??null));
    }
    foreach ($p['specs'] as $s) {
        eft_proposal_fields($s,['title','rows']);
        eft_proposal_check(is_string($s['title']??null) && is_array($s['rows']??null));
        foreach ($s['rows'] as $line) eft_proposal_check(is_array($line) && count($line)===2 &&
            is_string($line[0]??null) && is_string($line[1]??null));
    }
    eft_validate_proposal_model($p['model']);
}

function eft_validate_proposal_model(array $m): void {
    eft_proposal_fields($m,['meshes','facade','approximate','filtered','incomplete','axesOnly']);
    foreach (['approximate','filtered','incomplete','axesOnly'] as $k) eft_proposal_check(is_bool($m[$k]??null));
    eft_proposal_check(is_array($m['facade']??null) && is_array($m['meshes']??null) && !empty($m['meshes']));
    foreach ($m['facade'] as $name) eft_proposal_check(is_string($name));
    foreach ($m['meshes'] as $mesh) {
        eft_proposal_check(is_array($mesh) && count($mesh)>=4 && count($mesh)<=6 && is_string($mesh[0]??null)
            && is_int($mesh[1]??null) && is_array($mesh[2]??null) && is_array($mesh[3]??null));
        eft_proposal_check(count($mesh[2])%3===0 && count($mesh[3])%3===0);
        eft_proposal_numbers($mesh[2]);
        $size=count($mesh[2])/3;
        foreach ($mesh[3] as $ix) eft_proposal_check(is_int($ix) && $ix>=0 && $ix<$size);
        if (count($mesh)>4) eft_proposal_check(is_string($mesh[4]??null));
        if (count($mesh)===6) {
            if ($mesh[4]==='osb') {
                eft_proposal_check(is_array($mesh[5]??null) && count($mesh[5])===9);
                eft_proposal_numbers($mesh[5]);
            } else eft_proposal_check(($mesh[5]??null)==='gable');
        }
    }
}

function eft_create_proposal(PDO $db, int $user, array $p, int $days, string $secret, int $now): array {
    eft_proposal_check(in_array($days,[7,30,90,0],true));
    eft_validate_proposal($p);
    $snapshot=json_encode($p,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    eft_proposal_check(strlen($snapshot)<=4194304);
    $row=['share_id'=>eft_uuid(),'project_number'=>$p['number'],'show_prices'=>(int)isset($p['total']),
        'created_ts'=>$now,'expires_ts'=>$days ? $now+$days*86400 : 0,'open_count'=>0,'revision'=>hash('sha256',$snapshot)];
    $db->prepare('DELETE FROM eft_client_proposals WHERE expires_ts > 0 AND expires_ts <= ?')->execute([$now]);
    $db->prepare('INSERT INTO eft_client_proposals (share_id,owner_id,project_number,show_prices,created_ts,expires_ts,snapshot) VALUES (?,?,?,?,?,?,?)')
       ->execute([$row['share_id'],$user,$row['project_number'],$row['show_prices'],$now,$row['expires_ts'],$snapshot]);
    return eft_proposal_metadata($row,$secret);
}

function eft_list_proposals(PDO $db, int $user, string $secret, int $now): array {
    $query=$db->prepare('SELECT share_id,project_number,show_prices,created_ts,expires_ts,open_count,SHA2(snapshot,256) AS revision FROM eft_client_proposals
        WHERE owner_id=? AND (expires_ts=0 OR expires_ts>?) ORDER BY created_ts DESC, share_id');
    $query->execute([$user,$now]);
    $links=[];
    foreach ($query as $row) $links[]=eft_proposal_metadata($row,$secret);
    return $links;
}

// Replace only the model. The agreed price, plan and scope belong to the
// original offer even if the calculator has since loaded a newer price list.
function eft_update_proposal_model(PDO $db, int $user, string $id, string $number, string $revision,
                                   array $model, string $secret, int $now): ?array {
    eft_proposal_check((bool)preg_match('/^[0-9a-f]{64}$/D',$revision));
    $active='share_id=? AND owner_id=? AND (expires_ts=0 OR expires_ts>?)';
    $query=$db->prepare('SELECT share_id,project_number,show_prices,created_ts,expires_ts,open_count,snapshot
        FROM eft_client_proposals WHERE '.$active);
    $query->execute([$id,$user,$now]);
    $row=$query->fetch();
    if (!$row) return null;
    eft_proposal_check($row['project_number']===$number);
    if ($revision!==hash('sha256',$row['snapshot'])) throw new RuntimeException('Proposal changed',409);
    eft_validate_proposal_model($model);
    $data=json_decode($row['snapshot'],true,512,JSON_THROW_ON_ERROR);
    $data['model']=$model;
    $snapshot=json_encode($data,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    eft_proposal_check(strlen($snapshot)<=4194304);
    if ($snapshot!==$row['snapshot']) {
        // Compare and swap. Opening the link increments the counter independently.
        $write=$db->prepare('UPDATE eft_client_proposals SET snapshot=? WHERE '.$active.' AND SHA2(snapshot,256)=?');
        $write->execute([$snapshot,$id,$user,$now,$revision]);
        if ($write->rowCount()!==1) throw new RuntimeException('Proposal changed',409);
    }
    $row['revision']=hash('sha256',$snapshot);
    return eft_proposal_metadata($row,$secret);
}

function eft_revoke_proposal(PDO $db, int $user, string $id): bool {
    $query=$db->prepare('DELETE FROM eft_client_proposals WHERE share_id=? AND owner_id=?');
    $query->execute([$id,$user]);
    return $query->rowCount()===1;
}

function eft_open_proposal(PDO $db, string $token, string $secret, int $now): ?array {
    $id=substr($token,0,36);
    if (!preg_match('/^[0-9a-f-]{36}$/D',$id) || !hash_equals(eft_proposal_token($id,$secret),$token)) return null;
    $query=$db->prepare('SELECT snapshot FROM eft_client_proposals WHERE share_id=? AND (expires_ts=0 OR expires_ts>?)');
    $query->execute([$id,$now]);
    $payload=$query->fetchColumn();
    if ($payload===false) return null;
    $counter=$db->prepare('UPDATE eft_client_proposals SET open_count=open_count+1 WHERE share_id=? AND (expires_ts=0 OR expires_ts>?)');
    $counter->execute([$id,$now]);
    return $counter->rowCount()===1 ? json_decode($payload,true,512,JSON_THROW_ON_ERROR) : null;
}

function eft_proposal_action(PDO $db, string $action, string $method, int $user=0): void {
    $secret=(string)eft_config()['app_secret'];
    if ($secret==='') eft_json(['ok'=>false,'message'=>'Ссылки пока не настроены.'],503);
    $now=time();
    if ($action==='proposal.open' && $method==='POST') {
        $input=eft_input(1024);
        $snapshot=eft_open_proposal($db,is_string($input['token']??null)?$input['token']:'',$secret,$now);
        if ($snapshot===null) eft_json(['ok'=>false,'message'=>'Ссылка недействительна или срок её действия истёк.'],404);
        eft_json(['ok'=>true,'snapshot'=>$snapshot]);
    }
    if (!$user) eft_json(['ok'=>false],404);
    if ($action==='proposal.list' && $method==='GET') eft_json(['ok'=>true,'links'=>eft_list_proposals($db,$user,$secret,$now)]);
    if ($action==='proposal.create' && $method==='POST') {
        $input=eft_input(4259840);
        try {
            eft_proposal_check(is_int($input['days']??null) && is_array($input['snapshot']??null));
            $link=eft_create_proposal($db,$user,$input['snapshot'],$input['days'],$secret,$now);
        } catch (InvalidArgumentException $e) {
            eft_json(['ok'=>false,'message'=>'Не удалось проверить данные презентации. Скачайте HTML или проверьте проект.'],422);
        }
        eft_audit_after_commit($user,'proposal.create','proposal',$link['id'],['days'=>$input['days'],'prices'=>$link['prices']]);
        eft_json(['ok'=>true,'link'=>$link]);
    }
    if ($action==='proposal.updateModel' && $method==='POST') {
        $input=eft_input(4259840);
        try {
            eft_proposal_fields($input,['id','number','revision','model']);
            foreach (['id','number','revision'] as $key) eft_proposal_check(is_string($input[$key]??null));
            eft_proposal_check(is_array($input['model']??null));
            $link=eft_update_proposal_model($db,$user,$input['id'],$input['number'],$input['revision'],$input['model'],$secret,$now);
        } catch (InvalidArgumentException $e) {
            eft_json(['ok'=>false,'message'=>'Проверьте номер проекта и данные 3D-модели. Прежняя модель сохранена.'],422);
        } catch (RuntimeException $e) {
            if ($e->getCode()!==409) throw $e;
            eft_json(['ok'=>false,'message'=>'Ссылка уже изменилась. Откройте «Мои ссылки» заново и проверьте модель.'],409);
        }
        if (!$link) eft_json(['ok'=>false,'message'=>'Ссылка недоступна или срок её действия истёк.'],404);
        eft_audit_after_commit($user,'proposal.updateModel','proposal',$link['id']);
        eft_json(['ok'=>true,'link'=>$link]);
    }
    if ($action==='proposal.revoke' && $method==='POST') {
        $input=eft_input(1024);
        $id=is_string($input['id']??null)?$input['id']:'';
        if (!eft_revoke_proposal($db,$user,$id)) eft_json(['ok'=>false,'message'=>'Ссылка уже недоступна.'],404);
        eft_audit_after_commit($user,'proposal.revoke','proposal',$id);
        eft_json(['ok'=>true]);
    }
    eft_json(['ok'=>false],405);
}
