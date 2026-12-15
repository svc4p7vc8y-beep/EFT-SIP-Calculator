<?php
declare(strict_types=1);
require __DIR__.'/../server/beget-api/bootstrap.php';
require __DIR__.'/../server/beget-api/client-proposals.php';

function check_share(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}
$dsn = getenv('EFT_PRICE_TEST_DSN') ?: 'sqlite::memory:';
$db = new PDO($dsn,getenv('EFT_PRICE_TEST_USER')?:null,getenv('EFT_PRICE_TEST_PASSWORD')?:null,
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
if ($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite') {
    $db->exec('CREATE TEMPORARY TABLE eft_client_proposals (share_id TEXT PRIMARY KEY,owner_id INTEGER,project_number TEXT,show_prices INTEGER,created_ts INTEGER,expires_ts INTEGER,open_count INTEGER DEFAULT 0,snapshot TEXT)');
} else {
    preg_match('/CREATE TABLE IF NOT EXISTS eft_client_proposals .*?;/s',file_get_contents(__DIR__.'/../server/beget-api/schema.sql'),$match);
    $db->exec(str_replace('CREATE TABLE IF NOT EXISTS','CREATE TEMPORARY TABLE',$match[0]));
}
$secret=bin2hex(random_bytes(32)); $now=1760000000;
$project=[
    'number'=>'DEMO','date'=>'01.01.2026','demo'=>true,'width'=>8,'length'=>6,'area'=>48,'roomsArea'=>42,'outdoor'=>0,
    'specs'=>[],'sections'=>[['title'=>'Стены','items'=>[['Панель',1,'шт']]]],
    'model'=>['facade'=>[],'meshes'=>[['wall',2,[0,0,0,0,1,0,1,0,0],[0,1,2],'osb',[0,0,0,1,0,0,0,1,0]]],
        'approximate'=>false,'filtered'=>false,'incomplete'=>false,'axesOnly'=>false],
    'floors'=>[['floor'=>1,'outline'=>[[0,0],[0,6000],[8000,6000]],'rooms'=>[],'openings'=>[],'walls'=>[],'platforms'=>[]]]
];
foreach ([7,30,90,0] as $days) {
    $link=eft_create_proposal($db,1,$project,$days,$secret,$now);
    check_share($link['expires']===($days?$now+$days*86400:0),'expiry');
    check_share(eft_list_proposals($db,2,$secret,$now)===[],'owner isolation');
    check_share(!eft_revoke_proposal($db,2,$link['id']),'wrong owner');
    check_share(eft_open_proposal($db,$link['token'].'x',$secret,$now)===null,'invalid link');
    check_share(eft_open_proposal($db,$link['token'],$secret,$now)===$project,'snapshot round trip');
    check_share(eft_list_proposals($db,1,$secret,$now)[0]['views']===1,'only valid opens');
    check_share((eft_open_proposal($db,$link['token'],$secret,$now+86400*max(1,$days))===null)===(bool)$days,'expired');
    check_share(eft_revoke_proposal($db,1,$link['id']),'revoke');
    check_share(eft_open_proposal($db,$link['token'],$secret,$now)===null,'revoked');
}
$bad=$project; $bad['sections'][0]['cost']=999;
foreach ([$bad,$project+['meta'=>['phone'=>'private']],$project+['priceMat'=>[]]] as $item) {
    try { eft_validate_proposal($item); throw new RuntimeException('invalid payload accepted'); }
    catch (InvalidArgumentException $expected) {}
}
echo "Proposal lifetime, scope, views, revocation and privacy OK\n";
