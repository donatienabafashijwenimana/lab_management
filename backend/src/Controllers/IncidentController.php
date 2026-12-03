<?php
declare(strict_types=1);
namespace App\Controllers;
use App\Core\{Database,Request,Response,ApiException,Auth};

final class IncidentController extends Controller {
  public function index(Request $request): void {
    $user=Auth::user();
    $where=$user['role']==='staff'?'WHERE i.reported_by = ?':'';
    $stmt=Database::connection()->prepare(
      "SELECT i.*,c.name computer_name,c.inventory_id FROM incidents i
       JOIN computers c ON c.id=i.computer_id $where ORDER BY i.incident_date DESC,i.id DESC"
    );
    $stmt->execute($user['role']==='staff'?[(int)$user['id']]:[]);
    $rows=$stmt->fetchAll();
    Response::success(['items'=>$rows,'meta'=>['total'=>count($rows)]]);
  }
  public function store(Request $request): void {
    $d=$request->all();
    foreach(['computer_id','problem_category','description','incident_date','severity'] as $k)
      if(!isset($d[$k]) || trim((string)$d[$k])==='') throw new ApiException('Required fields are missing.',422);
    $stmt=Database::connection()->prepare("INSERT INTO incidents(computer_id,problem_category,description,incident_date,severity,status,assigned_technician,resolution_details,reported_by) VALUES(?,?,?,?,?,?,?,?,?)");
    $stmt->execute([(int)$d['computer_id'],trim((string)$d['problem_category']),trim((string)$d['description']),$d['incident_date'],
      $d['severity'],$d['status']??'Reported',trim((string)($d['assigned_technician']??''))?:null,
      trim((string)($d['resolution_details']??''))?:null,Auth::id()]);
    $this->showRow((int)Database::connection()->lastInsertId());
  }
  public function update(Request $request): void {
    $id=$this->idFrom($request);$d=$request->all();
    $this->guardStaffOwnership($id);
    $stmt=Database::connection()->prepare("UPDATE incidents SET computer_id=?,problem_category=?,description=?,incident_date=?,severity=?,status=?,assigned_technician=?,resolution_details=? WHERE id=?");
    $stmt->execute([(int)$d['computer_id'],trim((string)$d['problem_category']),trim((string)$d['description']),$d['incident_date'],$d['severity'],
      $d['status']??'Reported',trim((string)($d['assigned_technician']??''))?:null,trim((string)($d['resolution_details']??''))?:null,$id]);
    if(in_array(($d['status']??''),['In Progress','Resolved','Closed'],true)) {
      Database::connection()->prepare("UPDATE computers SET status='Under Maintenance' WHERE id=?")->execute([(int)$d['computer_id']]);
    }
    $this->showRow($id);
  }
  public function destroy(Request $request): void {
    $id=$this->idFrom($request);$this->guardStaffOwnership($id);
    $stmt=Database::connection()->prepare("DELETE FROM incidents WHERE id=?");$stmt->execute([$id]);
    Response::success(null,'Incident deleted.');
  }
  private function guardStaffOwnership(int $id): void {
    $user=Auth::user();
    if($user['role']==='staff') {
      $stmt=Database::connection()->prepare("SELECT id FROM incidents WHERE id=? AND reported_by=?");
      $stmt->execute([$id,(int)$user['id']]);
      if(!$stmt->fetch()) $this->notFound('Incident');
    }
  }
  private function showRow(int $id): never {
    $stmt=Database::connection()->prepare("SELECT i.*,c.name computer_name,c.inventory_id FROM incidents i JOIN computers c ON c.id=i.computer_id WHERE i.id=?");
    $stmt->execute([$id]);$row=$stmt->fetch();if(!$row)$this->notFound('Incident');
    Response::success($row,'Incident saved.',201);
  }
}
