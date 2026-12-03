<?php
declare(strict_types=1);
namespace App\Controllers;
use App\Core\{Database,Request,Response,ApiException,Auth};

final class SoftwareController extends Controller {
  public function index(Request $request): void {
    $user=Auth::user();
    $where=$user['role']==='staff'?'WHERE si.created_by = ?':'';
    $stmt=Database::connection()->prepare(
      "SELECT si.*, c.name computer_name, c.inventory_id FROM software_installations si
       JOIN computers c ON c.id=si.computer_id $where ORDER BY si.installation_date DESC, si.id DESC"
    );
    $stmt->execute($user['role']==='staff'?[(int)$user['id']]:[]);
    $rows=$stmt->fetchAll();
    Response::success(['items'=>$rows,'meta'=>['total'=>count($rows)]]);
  }
  public function store(Request $request): void {
    $d=$request->all();
    foreach(['computer_id','software_name','installation_date','technician'] as $k)
      if(!isset($d[$k]) || trim((string)$d[$k])==='') throw new ApiException('Required fields are missing.',422,['$k'=>'Required']);
    $pdo=Database::connection();
    $stmt=$pdo->prepare("INSERT INTO software_installations
      (computer_id,software_name,version,category,license_type,installation_date,license_expiry,status,technician,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?)");
    try {
      $stmt->execute([(int)$d['computer_id'],trim((string)$d['software_name']),trim((string)($d['version']??'')),
        trim((string)($d['category']??'General')),trim((string)($d['license_type']??'Open Source')),
        $d['installation_date'],$d['license_expiry']?:null,trim((string)($d['status']??'Installed')),
        trim((string)$d['technician']),Auth::id()]);
    } catch(\PDOException $e) { throw new ApiException('This software version is already assigned to the computer.',409); }
    $id=(int)$pdo->lastInsertId();
    $this->showRow($id);
  }
  public function update(Request $request): void {
    $id=$this->idFrom($request); $d=$request->all();
    $this->guardStaffOwnership($id);
    $stmt=Database::connection()->prepare("UPDATE software_installations SET
      computer_id=?,software_name=?,version=?,category=?,license_type=?,installation_date=?,license_expiry=?,status=?,technician=? WHERE id=?");
    $stmt->execute([(int)$d['computer_id'],trim((string)$d['software_name']),trim((string)($d['version']??'')),
      trim((string)($d['category']??'General')),trim((string)($d['license_type']??'Open Source')),
      $d['installation_date'],$d['license_expiry']?:null,trim((string)($d['status']??'Installed')),
      trim((string)$d['technician']),$id]);
    $this->showRow($id);
  }
  public function destroy(Request $request): void {
    $id=$this->idFrom($request); $this->guardStaffOwnership($id);
    $stmt=Database::connection()->prepare("DELETE FROM software_installations WHERE id=?");
    $stmt->execute([$id]);
    Response::success(null,'Software installation deleted.');
  }
  private function showRow(int $id): never {
    $stmt=Database::connection()->prepare("SELECT si.*,c.name computer_name,c.inventory_id FROM software_installations si JOIN computers c ON c.id=si.computer_id WHERE si.id=?");
    $stmt->execute([$id]); $row=$stmt->fetch();
    if(!$row) $this->notFound('Software installation');
    Response::success($row,'Software installation saved.',201);
  }
  private function guardStaffOwnership(int $id): void {
    $user=Auth::user();
    if($user['role']==='staff') {
      $stmt=Database::connection()->prepare("SELECT id FROM software_installations WHERE id=? AND created_by=?");
      $stmt->execute([$id,(int)$user['id']]);
      if(!$stmt->fetch()) $this->notFound('Software installation');
    }
  }
}
